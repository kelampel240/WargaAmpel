import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  Check,
  Copy,
  ExternalLink,
  HandHeart,
  Info,
  QrCode,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { SIKELUARGAMISKIN_URL } from '../shared/sikeluargamiskin';

interface CekKeluargaMiskinViewProps {
  isAndroid?: boolean;
  onStartBantuan?: () => void;
}

export const CekKeluargaMiskinView: React.FC<CekKeluargaMiskinViewProps> = ({
  isAndroid = false,
  onStartBantuan,
}) => {
  const [nik, setNik] = useState('');
  const [copiedNik, setCopiedNik] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [nikNotice, setNikNotice] = useState('');

  const cleanedNik = nik.replace(/[^0-9]/g, '').slice(0, 16);
  const isValidNik = cleanedNik.length === 16;

  const copyText = async (value: string): Promise<boolean> => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(value);
        return true;
      }
    } catch {
      // Fallback below
    }
    try {
      const textarea = document.createElement('textarea');
      textarea.value = value;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      return ok;
    } catch {
      return false;
    }
  };

  const handleNikChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digits = e.target.value.replace(/[^0-9]/g, '').slice(0, 16);
    setNik(digits);
    setCopiedNik(false);
    if (nikNotice) setNikNotice('');
  };

  const handleCopyNik = async () => {
    if (!cleanedNik) {
      setNikNotice('Ketik NIK terlebih dahulu untuk disalin.');
      return;
    }
    const ok = await copyText(cleanedNik);
    if (ok) {
      setCopiedNik(true);
      setNikNotice(
        isValidNik
          ? 'NIK 16 digit tersalin. Tempelkan pada kolom NIK di situs resmi.'
          : 'NIK tersalin. Pastikan berjumlah 16 digit angka saat ditempelkan.'
      );
      window.setTimeout(() => setCopiedNik(false), 3000);
    } else {
      setNikNotice('Gagal menyalin otomatis. Silakan blok lalu salin NIK secara manual.');
    }
  };

  const handleOpenWithAutoCopy = () => {
    if (isValidNik) {
      void copyText(cleanedNik).then((ok) => {
        if (ok) {
          setCopiedNik(true);
          setNikNotice(
            'NIK tersalin otomatis dan situs resmi dibuka di tab baru. Tempel NIK lalu centang reCAPTCHA.'
          );
          window.setTimeout(() => setCopiedNik(false), 3500);
        }
      });
    }
  };

  const handleCopyUrl = async () => {
    const ok = await copyText(SIKELUARGAMISKIN_URL);
    if (ok) {
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2500);
    }
  };

  return (
    <main
      className={`w-full ${
        isAndroid ? 'px-4 pt-4 pb-8 max-w-lg mx-auto' : 'px-4 sm:px-8 pt-8 sm:pt-12 pb-16 max-w-4xl mx-auto'
      }`}
    >
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
        className="space-y-6"
      >
        {/* Header Card */}
        <section className="bg-white/92 backdrop-blur-md border border-slate-200/90 rounded-3xl p-5 sm:p-8 shadow-[0_14px_38px_-20px_rgba(15,41,66,0.22)] space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[#0B6E4F]/10 text-[#0B6E4F] border border-[#0B6E4F]/20 flex items-center justify-center shrink-0">
              <Users className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[#0B6E4F] tracking-wide uppercase">
                Terhubung ke Portal Resmi Pemkot Surabaya
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F2942] leading-tight">
                Cek Keluarga Miskin / Keluarga Pra Miskin
              </h1>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                Pemeriksaan status Keluarga Miskin, Keluarga Pra Miskin, dan Stiker QR dilakukan
                langsung di situs resmi Dinas Sosial Kota Surabaya agar verifikasi keamanan{' '}
                <strong className="font-semibold text-[#0F2942]">reCAPTCHA</strong> tampil dan
                berfungsi normal.
              </p>
            </div>
          </div>

          {/* Info explaining why Google reCAPTCHA opens directly */}
          <div
            role="note"
            className="flex items-start gap-3 p-4 rounded-2xl bg-sky-50/90 border border-sky-200/80 text-sky-950 text-sm leading-relaxed"
          >
            <Info className="w-5 h-5 text-sky-700 shrink-0 mt-0.5" aria-hidden="true" />
            <p>
              Google reCAPTCHA pada <span className="font-semibold">sikeluargamiskin.surabaya.go.id</span>{' '}
              hanya diizinkan aktif langsung pada domain resmi Pemkot Surabaya, sehingga tidak dapat
              ditampilkan di dalam bingkai aplikasi lain. Klik tombol di bawah untuk membuka halaman
              resmi dengan CAPTCHA yang berjalan normal.
            </p>
          </div>

          {/* NIK Preparation Helper */}
          <div className="bg-slate-50/90 border border-slate-200/80 rounded-2xl p-4 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="cek-gakin-nik"
                className="text-sm font-bold text-[#0F2942]"
              >
                Siapkan Nomor Induk Kependudukan (NIK)
              </label>
              <span
                className={`text-xs font-semibold tabular-nums ${
                  isValidNik ? 'text-[#0B6E4F]' : 'text-slate-500'
                }`}
              >
                {cleanedNik.length} / 16 digit
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <input
                  id="cek-gakin-nik"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={16}
                  value={cleanedNik}
                  onChange={handleNikChange}
                  placeholder="Masukkan 16 digit NIK (opsional)"
                  className="w-full h-12 pl-4 pr-10 bg-white border border-slate-300 rounded-xl text-base tabular-nums text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0B6E4F] focus:ring-2 focus:ring-[#0B6E4F]/20"
                />
                {cleanedNik && (
                  <button
                    type="button"
                    onClick={() => {
                      setNik('');
                      setCopiedNik(false);
                      setNikNotice('');
                    }}
                    aria-label="Hapus NIK"
                    className="absolute inset-y-0 right-0 px-3 flex items-center text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={handleCopyNik}
                disabled={!cleanedNik}
                className="h-12 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-semibold text-[#0F2942] inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                {copiedNik ? (
                  <>
                    <Check className="w-4 h-4 text-[#0B6E4F]" aria-hidden="true" />
                    <span className="text-[#0B6E4F]">NIK Tersalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" aria-hidden="true" />
                    <span>Salin NIK</span>
                  </>
                )}
              </button>
            </div>

            {nikNotice && (
              <p role="status" className="text-xs font-medium text-[#0B6E4F]">
                {nikNotice}
              </p>
            )}

            <p className="text-xs text-slate-500 flex items-start gap-1.5 leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-[#0B6E4F] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                NIK yang Anda ketik di sini hanya membantu penyalinan di perangkat Anda dan tidak
                disimpan ke server WARGA AMPEL.
              </span>
            </p>
          </div>

          {/* Primary Actions */}
          <div className="flex flex-col sm:flex-row gap-3">
            <a
              href={SIKELUARGAMISKIN_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleOpenWithAutoCopy}
              className="flex-1 min-h-[52px] px-6 py-3 rounded-2xl bg-[#0B6E4F] hover:bg-[#08553d] active:scale-[0.99] text-white text-sm sm:text-base font-bold inline-flex items-center justify-center gap-2.5 shadow-sm transition-all cursor-pointer"
            >
              <span>
                {isValidNik
                  ? 'Salin NIK & Buka Situs Resmi'
                  : 'Buka Situs Resmi Cek Keluarga Miskin'}
              </span>
              <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
            </a>

            <button
              type="button"
              onClick={handleCopyUrl}
              className="min-h-[52px] px-5 py-3 rounded-2xl border border-slate-300 bg-white hover:bg-slate-50 text-[#0F2942] text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              {copiedUrl ? (
                <>
                  <Check className="w-4 h-4 text-[#0B6E4F]" aria-hidden="true" />
                  <span className="text-[#0B6E4F]">Tautan Tersalin</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" aria-hidden="true" />
                  <span>Salin Tautan Situs</span>
                </>
              )}
            </button>
          </div>
        </section>

        {/* Steps & Secondary Features */}
        <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="bg-white/92 backdrop-blur-md border border-slate-200/90 rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#0B6E4F] border border-emerald-200/70 flex items-center justify-center shrink-0">
                <Users className="w-4 h-4" aria-hidden="true" />
              </div>
              <h2 className="font-display text-base font-bold text-[#0F2942]">
                Cara Cek Status via NIK
              </h2>
            </div>
            <ol className="space-y-2 text-sm text-slate-600 list-decimal list-inside leading-relaxed">
              <li>Klik tombol <strong className="text-[#0F2942]">Buka Situs Resmi</strong> di atas.</li>
              <li>Pilih tab <strong className="text-[#0F2942]">Cek Keluarga Miskin / Keluarga Pra Miskin</strong>.</li>
              <li>Tempel atau ketik <strong className="text-[#0F2942]">16 digit NIK</strong> warga.</li>
              <li>Centang kotak <strong className="text-[#0F2942]">&ldquo;Saya bukan robot&rdquo;</strong> lalu tekan <strong className="text-[#0F2942]">Cari</strong>.</li>
            </ol>
          </div>

          <div className="bg-white/92 backdrop-blur-md border border-slate-200/90 rounded-2xl p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-sky-50 text-[#0F2942] border border-sky-200/70 flex items-center justify-center shrink-0">
                  <QrCode className="w-4 h-4" aria-hidden="true" />
                </div>
                <h2 className="font-display text-base font-bold text-[#0F2942]">
                  Cek Stiker &amp; Pendampingan
                </h2>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">
                Fitur pindai QR <strong className="text-[#0F2942]">Cek Stiker</strong> juga langsung
                tersedia di situs resmi karena memerlukan akses kamera peramban. Butuh bantuan
                pengusulan atau verifikasi warga?
              </p>
            </div>

            {onStartBantuan && (
              <button
                type="button"
                onClick={onStartBantuan}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0F2942] hover:bg-[#173b5e] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <HandHeart className="w-4 h-4" aria-hidden="true" />
                <span>Ajukan Usulan / Bantuan Warga</span>
              </button>
            )}
          </div>
        </section>
      </motion.div>
    </main>
  );
};
