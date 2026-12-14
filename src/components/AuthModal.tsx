import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Eye, EyeOff, X } from 'lucide-react';
import { PublicUserSession } from '../shared/types';
import { apiFetch, persistAuth } from '../lib/api';

interface AuthModalProps {
  onClose: () => void;
  onSuccess: (user: PublicUserSession) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ onClose, onSuccess }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: PublicUserSession }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      persistAuth(res.token, res.user);
      onSuccess(res.user);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 8 }}
        transition={{ type: 'spring', stiffness: 360, damping: 28 }}
        className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg p-6 sm:p-8 my-8 relative shadow-2xl"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup jendela masuk"
          className="absolute top-5 right-5 p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>

        <h2 id="auth-modal-title" className="font-display text-2xl font-extrabold text-[#0F2942]">
          Masuk ke WARGA AMPEL
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Gunakan akun Warga, Petugas, Operator, Kepala Kelurahan, atau Super Admin.
        </p>

        {error && (
          <div role="alert" className="mt-4 p-3.5 bg-rose-50 border border-rose-300 rounded-xl text-rose-900 text-sm font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleLogin} className="mt-5 space-y-4">
          <div>
            <label htmlFor="login-username" className="block text-sm font-semibold text-slate-900 mb-1">
              Username atau Nomor HP
            </label>
            <input
              id="login-username"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Masukkan username atau nomor HP"
              className="w-full px-4 py-3 text-base border border-slate-300 rounded-xl"
            />
          </div>
          <div>
            <label htmlFor="login-password" className="block text-sm font-semibold text-slate-900 mb-1">
              Kata Sandi
            </label>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan kata sandi"
                className="w-full px-4 py-3 pr-12 text-base border border-slate-300 rounded-xl"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                title={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                className="absolute inset-y-0 right-0 px-3.5 flex items-center text-slate-500 hover:text-[#0F2942] cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="w-5 h-5" aria-hidden="true" />
                ) : (
                  <Eye className="w-5 h-5" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 bg-[#0B6E4F] text-white text-base font-bold rounded-xl hover:bg-[#08553d] transition-colors cursor-pointer"
          >
            {loading ? 'Memeriksa...' : 'Masuk Sekarang'}
          </button>
        </form>
      </motion.div>
    </motion.div>
  );
};
