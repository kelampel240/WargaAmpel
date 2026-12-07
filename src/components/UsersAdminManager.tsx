import React, { useEffect, useState } from 'react';
import {
  Check,
  Download,
  Edit3,
  Eye,
  EyeOff,
  Plus,
  Search,
  Trash2,
  Upload,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { PublicAdminUser, UserRole } from '../shared/types';
import { apiFetch } from '../lib/api';
import { downloadUsersTemplate, exportUsersToExcel } from '../lib/excelExport';
import { ParsedImportRow, parseUsersImportExcel } from '../lib/excelImport';
import { ExcelImportModal } from './ExcelImportModal';

interface UsersAdminManagerProps {
  currentUserId: string;
  userRole: UserRole;
  onUpdated?: () => void;
}

const ROLE_OPTIONS: Array<{ value: UserRole; label: string }> = [
  { value: 'WARGA', label: 'Warga' },
  { value: 'PETUGAS', label: 'Petugas' },
  { value: 'OPERATOR', label: 'Operator' },
  { value: 'KEPALA_DESA', label: 'Kepala Kelurahan' },
  { value: 'SUPER_ADMIN', label: 'Super Admin' },
];

function formatRoleLabel(role: UserRole): string {
  return ROLE_OPTIONS.find((r) => r.value === role)?.label || role;
}

export const UsersAdminManager: React.FC<UsersAdminManagerProps> = ({
  currentUserId,
  userRole,
  onUpdated,
}) => {
  const isSuperAdmin = userRole === 'SUPER_ADMIN';
  const [users, setUsers] = useState<PublicAdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterRole, setFilterRole] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Form Add/Edit state
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [idUser, setIdUser] = useState('');
  const [username, setUsername] = useState('');
  const [namaLengkap, setNamaLengkap] = useState('');
  const [email, setEmail] = useState('');
  const [noHp, setNoHp] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<UserRole>('WARGA');
  const [statusAkun, setStatusAkun] = useState<'AKTIF' | 'NONAKTIF'>('AKTIF');
  const [saving, setSaving] = useState(false);

  // Import & Delete confirmation
  const [showImport, setShowImport] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<{ users: PublicAdminUser[] }>('/api/admin/users');
      setUsers(Array.isArray(res?.users) ? res.users : []);
    } catch (err) {
      setError((err as Error).message || 'Gagal memuat daftar akun login.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setIdUser('');
    setUsername('');
    setNamaLengkap('');
    setEmail('');
    setNoHp('');
    setPassword('');
    setShowPassword(false);
    setRole('WARGA');
    setStatusAkun('AKTIF');
    setShowForm(false);
  };

  const openAddForm = () => {
    resetForm();
    setError('');
    setNotice('');
    setShowForm(true);
  };

  const openEditForm = (u: PublicAdminUser) => {
    setEditingId(u.ID_USER);
    setIdUser(u.ID_USER);
    setUsername(u.USERNAME);
    setNamaLengkap(u.NAMA_LENGKAP);
    setEmail(u.EMAIL || '');
    setNoHp(u.NO_HP || '');
    setPassword('');
    setShowPassword(false);
    setRole(u.ROLE || 'WARGA');
    setStatusAkun(u.STATUS_AKUN === 'NONAKTIF' ? 'NONAKTIF' : 'AKTIF');
    setError('');
    setNotice('');
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSaving(true);
    try {
      if (editingId) {
        await apiFetch(`/api/admin/users/${encodeURIComponent(editingId)}`, {
          method: 'PUT',
          body: JSON.stringify({
            username: username.trim(),
            namaLengkap: namaLengkap.trim(),
            email: email.trim(),
            noHp: noHp.trim(),
            ...(password ? { password } : {}),
            role: isSuperAdmin ? role : 'WARGA',
            statusAkun,
          }),
        });
        setNotice(`Akun "${username.trim()}" berhasil diperbarui.`);
      } else {
        await apiFetch('/api/admin/users', {
          method: 'POST',
          body: JSON.stringify({
            idUser: idUser.trim() || undefined,
            username: username.trim(),
            namaLengkap: namaLengkap.trim(),
            email: email.trim(),
            noHp: noHp.trim(),
            password,
            role: isSuperAdmin ? role : 'WARGA',
            statusAkun,
          }),
        });
        setNotice(`Akun login "${username.trim()}" berhasil ditambahkan dan langsung siap digunakan.`);
      }
      resetForm();
      await load();
      onUpdated?.();
    } catch (err) {
      setError((err as Error).message || 'Gagal menyimpan akun user.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (u: PublicAdminUser) => {
    setError('');
    setNotice('');
    const nextStatus = u.STATUS_AKUN === 'NONAKTIF' ? 'AKTIF' : 'NONAKTIF';
    try {
      await apiFetch(`/api/admin/users/${encodeURIComponent(u.ID_USER)}`, {
        method: 'PUT',
        body: JSON.stringify({ statusAkun: nextStatus }),
      });
      setNotice(`Status akun "${u.USERNAME}" diubah menjadi ${nextStatus}.`);
      await load();
      onUpdated?.();
    } catch (err) {
      setError((err as Error).message || 'Gagal mengubah status akun.');
    }
  };

  const handleDelete = async (u: PublicAdminUser) => {
    setError('');
    setNotice('');
    try {
      await apiFetch(`/api/admin/users/${encodeURIComponent(u.ID_USER)}`, {
        method: 'DELETE',
      });
      setConfirmDeleteId(null);
      setNotice(`Akun "${u.USERNAME}" berhasil dihapus.`);
      await load();
      onUpdated?.();
    } catch (err) {
      setError((err as Error).message || 'Gagal menghapus akun.');
    }
  };

  const handleConfirmImport = async (validRows: ParsedImportRow[]) => {
    const res = await apiFetch<{ ok: boolean; count: number; skipped?: string[] }>('/api/admin/users/import', {
      method: 'POST',
      body: JSON.stringify({ items: validRows.map((row) => row.payload) }),
    });
    setShowImport(false);
    const skippedNote =
      res.skipped && res.skipped.length > 0 ? ` (${res.skipped.length} username duplikat dilewati)` : '';
    setNotice(`${res.count || validRows.length} akun login berhasil diimpor dari Excel${skippedNote}.`);
    await load();
    onUpdated?.();
  };

  const filteredUsers = users.filter((u) => {
    if (filterRole && u.ROLE !== filterRole) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        u.ID_USER.toLowerCase().includes(q) ||
        u.USERNAME.toLowerCase().includes(q) ||
        u.NAMA_LENGKAP.toLowerCase().includes(q) ||
        (u.EMAIL || '').toLowerCase().includes(q) ||
        (u.NO_HP || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#0F2942]">Kelola Akun Login (Users)</h2>
          <p className="text-sm text-slate-600">
            Tambahkan akun login secara manual atau impor massal dari Excel untuk warga, pengurus RW/RT, petugas, maupun admin.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => exportUsersToExcel(users)}
            disabled={loading || users.length === 0}
            title="Export Excel Daftar User"
            className="px-3 py-2 border border-emerald-300 bg-emerald-50 text-emerald-800 text-sm font-semibold rounded-lg hover:bg-emerald-100 disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>Export Excel</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setError('');
              setShowImport(true);
            }}
            className="px-3 py-2 border border-sky-300 bg-sky-50 text-sky-900 text-sm font-semibold rounded-lg hover:bg-sky-100 flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-4 h-4" aria-hidden="true" />
            <span>Import Excel</span>
          </button>
          <button
            type="button"
            onClick={openAddForm}
            className="px-4 py-2 bg-[#0B6E4F] text-white text-sm font-bold rounded-lg hover:bg-[#08553d] flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Tambah User Manual</span>
          </button>
        </div>
      </div>

      <div className="p-3.5 bg-slate-100 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-700">
        Email dan Nomor HP bersifat opsional (boleh dikosongkan). Jika Anda mengisi langsung baris baru di tab{' '}
        <span className="font-mono font-semibold text-[#0F2942]">USERS</span> pada Google Sheets (seperti{' '}
        <span className="font-mono">rw1ampel</span> dengan kata sandi manual dan kolom Role/Status kosong), akun tersebut juga otomatis aktif sebagai Warga dan siap digunakan untuk masuk.
      </div>

      {error && (
        <div role="alert" className="p-3.5 bg-rose-50 border border-rose-300 rounded-xl text-sm font-medium text-rose-900">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-300 rounded-xl text-sm font-medium text-emerald-950">
          {notice}
        </div>
      )}

      {showForm && (
        <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <h3 className="font-display text-lg font-bold text-[#0F2942]">
              {editingId ? `Ubah Akun: ${username}` : 'Tambah Akun Login Baru'}
            </h3>
            <button
              type="button"
              onClick={resetForm}
              aria-label="Tutup form user"
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {!editingId && (
              <div>
                <label htmlFor="usr-id" className="block text-xs font-semibold text-slate-700 mb-1">
                  ID User (Opsional)
                </label>
                <input
                  id="usr-id"
                  type="text"
                  value={idUser}
                  onChange={(e) => setIdUser(e.target.value)}
                  placeholder="Misal: USR-WRG-03 (atau kosongkan)"
                  className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
            )}
            <div>
              <label htmlFor="usr-username" className="block text-xs font-semibold text-slate-700 mb-1">
                Username *
              </label>
              <input
                id="usr-username"
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Misal: rw1ampel"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="usr-nama" className="block text-xs font-semibold text-slate-700 mb-1">
                Nama Lengkap *
              </label>
              <input
                id="usr-nama"
                type="text"
                required
                value={namaLengkap}
                onChange={(e) => setNamaLengkap(e.target.value)}
                placeholder="Misal: Warga Ampel RW 1"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="usr-password" className="block text-xs font-semibold text-slate-700 mb-1">
                {editingId ? 'Kata Sandi Baru (Kosongkan jika tetap)' : 'Kata Sandi (min. 6 karakter) *'}
              </label>
              <div className="relative">
                <input
                  id="usr-password"
                  type={showPassword ? 'text' : 'password'}
                  required={!editingId}
                  minLength={editingId && !password ? undefined : 6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={editingId ? 'Isi hanya jika ingin ganti sandi' : 'Misal: 123456789'}
                  className="w-full px-3.5 py-2 pr-10 text-sm border border-slate-300 rounded-lg"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                  className="absolute inset-y-0 right-0 px-3 flex items-center text-slate-500 hover:text-[#0F2942] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div>
              <label htmlFor="usr-role" className="block text-xs font-semibold text-slate-700 mb-1">
                Role / Hak Akses
              </label>
              <select
                id="usr-role"
                value={isSuperAdmin ? role : 'WARGA'}
                disabled={!isSuperAdmin}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
              >
                {ROLE_OPTIONS.filter((opt) => isSuperAdmin || opt.value === 'WARGA').map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label} ({opt.value})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="usr-status" className="block text-xs font-semibold text-slate-700 mb-1">
                Status Akun
              </label>
              <select
                id="usr-status"
                value={statusAkun}
                onChange={(e) => setStatusAkun(e.target.value as 'AKTIF' | 'NONAKTIF')}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="AKTIF">AKTIF</option>
                <option value="NONAKTIF">NONAKTIF</option>
              </select>
            </div>
            <div>
              <label htmlFor="usr-email" className="block text-xs font-semibold text-slate-700 mb-1">
                Email (Opsional)
              </label>
              <input
                id="usr-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Boleh dikosongkan"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="usr-hp" className="block text-xs font-semibold text-slate-700 mb-1">
                Nomor HP / WhatsApp (Opsional)
              </label>
              <input
                id="usr-hp"
                type="text"
                value={noHp}
                onChange={(e) => setNoHp(e.target.value)}
                placeholder="Boleh dikosongkan"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={resetForm}
              className="px-4 py-2 text-sm font-semibold border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 bg-[#0F2942] text-white text-sm font-bold rounded-lg hover:bg-[#173b5e] disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Buat Akun Login'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari ID User, username, nama, email, atau no. HP..."
            className="w-full pl-9 pr-4 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          />
        </div>
        {isSuperAdmin && (
          <select
            value={filterRole}
            onChange={(e) => setFilterRole(e.target.value)}
            aria-label="Filter role akun"
            className="px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="">Semua Role ({users.length})</option>
            {ROLE_OPTIONS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
              <th className="py-3 px-4">ID User</th>
              <th className="py-3 px-4">Username</th>
              <th className="py-3 px-4">Nama Lengkap</th>
              <th className="py-3 px-4">Email / No. HP</th>
              <th className="py-3 px-4">Role</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {loading ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-slate-500">
                  Memuat daftar akun login...
                </td>
              </tr>
            ) : filteredUsers.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-slate-500">
                  Tidak ada akun user yang cocok dengan pencarian.
                </td>
              </tr>
            ) : (
              filteredUsers.map((u) => {
                const isSelf = u.ID_USER === currentUserId;
                const isConfirmingDelete = confirmDeleteId === u.ID_USER;
                return (
                  <tr key={u.ID_USER} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">{u.ID_USER}</td>
                    <td className="py-3 px-4 font-mono font-semibold text-[#0F2942] whitespace-nowrap">
                      {u.USERNAME}
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-900">{u.NAMA_LENGKAP}</td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      <div>{u.EMAIL || '-'}</div>
                      <div className="font-mono">{u.NO_HP || '-'}</div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="px-2.5 py-1 text-xs font-semibold rounded-md bg-slate-100 text-slate-800 border border-slate-200">
                        {formatRoleLabel(u.ROLE)}
                      </span>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`px-2.5 py-1 text-xs font-bold rounded-md ${
                          u.STATUS_AKUN === 'AKTIF'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-rose-50 text-rose-800 border border-rose-200'
                        }`}
                      >
                        {u.STATUS_AKUN}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditForm(u)}
                          title="Edit / Ubah Kata Sandi"
                          className="p-1.5 text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(u)}
                            title={u.STATUS_AKUN === 'AKTIF' ? 'Nonaktifkan Akun' : 'Aktifkan Akun'}
                            className={`p-1.5 border rounded-lg cursor-pointer ${
                              u.STATUS_AKUN === 'AKTIF'
                                ? 'text-amber-800 border-amber-300 hover:bg-amber-50'
                                : 'text-emerald-800 border-emerald-300 hover:bg-emerald-50'
                            }`}
                          >
                            {u.STATUS_AKUN === 'AKTIF' ? (
                              <UserX className="w-3.5 h-3.5" aria-hidden="true" />
                            ) : (
                              <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                          </button>
                        )}
                        {!isSelf &&
                          (isConfirmingDelete ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleDelete(u)}
                                className="px-2 py-1 text-xs font-bold bg-rose-600 text-white rounded-lg hover:bg-rose-700 flex items-center gap-1 cursor-pointer"
                              >
                                <Check className="w-3 h-3" aria-hidden="true" />
                                <span>Yakin</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(u.ID_USER)}
                              title="Hapus Akun"
                              className="p-1.5 text-rose-700 border border-rose-200 rounded-lg hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          ))}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {showImport && (
        <ExcelImportModal
          title="Import Akun Login (Users) dari Excel"
          subtitle="Unduh contoh file Excel (.xlsx), isi daftar username dan kata sandi (minimal 6 karakter), lalu unggah untuk menambah banyak akun sekaligus."
          onClose={() => setShowImport(false)}
          onDownloadTemplate={downloadUsersTemplate}
          onParseFile={(buf) => parseUsersImportExcel(buf, isSuperAdmin)}
          onConfirmImport={handleConfirmImport}
        />
      )}
    </div>
  );
};
