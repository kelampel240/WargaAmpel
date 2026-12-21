import React from 'react';
import { ExternalLink, Info, ShieldCheck, Users } from 'lucide-react';
import { SIKELUARGAMISKIN_HOST, SIKELUARGAMISKIN_URL } from '../shared/sikeluargamiskin';

interface CekKeluargaMiskinViewProps {
  isAndroid?: boolean;
  onStartBantuan?: () => void;
}

const LANGKAH = [
  'Tekan tombol "Buka Situs Resmi" di bawah.',
  'Pilih tab "Cek Keluarga Miskin / Keluarga Pra Miskin".',
  'Masukkan 16 digit NIK, centang "Saya bukan robot", lalu tekan CARI.',
];

export const CekKeluargaMiskinView: React.FC<CekKeluargaMiskinViewProps> = ({
  isAndroid = false,
}) => {
  return (
    <main
      className={`w-full bg-slate-50 px-4 py-8 sm:px-6 sm:py-14 ${
        isAndroid ? 'min-h-[calc(100vh-7.5rem)] pb-24' : 'min-h-[calc(100vh-4rem)]'
      }`}
    >
      <div className="max-w-xl mx-auto bg-white border border-slate-200 rounded-2xl shadow-sm p-6 sm:p-8 space-y-6">
        <div className="flex items-start gap-3">
          <span className="w-11 h-11 rounded-xl bg-[#0B6E4F]/10 text-[#0B6E4F] inline-flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" aria-hidden="true" />
          </span>
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0F2942]">
              Cek Keluarga Miskin / Keluarga Pra Miskin
            </h1>
            <p className="mt-1 text-sm text-slate-600 leading-relaxed">
              Pengecekan status dilakukan langsung di situs resmi Dinas Sosial Kota Surabaya.
            </p>
          </div>
        </div>

        <ol className="space-y-2.5">
          {LANGKAH.map((teks, i) => (
            <li key={i} className="flex items-start gap-3 text-sm text-slate-700">
              <span className="w-6 h-6 rounded-full bg-[#0F2942] text-white text-xs font-bold inline-flex items-center justify-center shrink-0">
                {i + 1}
              </span>
              <span className="pt-0.5">{teks}</span>
            </li>
          ))}
        </ol>

        <a
          href={SIKELUARGAMISKIN_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-[#0B6E4F] hover:bg-[#08553d] text-white font-semibold text-sm sm:text-base transition-colors"
        >
          <span>Buka Situs Resmi</span>
          <ExternalLink className="w-4 h-4" aria-hidden="true" />
        </a>
        <p className="-mt-3 text-center text-xs text-slate-500">{SIKELUARGAMISKIN_HOST}</p>

        <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-900 flex items-start gap-2.5 leading-relaxed">
          <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Verifikasi "Saya bukan robot" (reCAPTCHA) hanya berfungsi di situs resmi, sehingga
            halaman dibuka di tab baru. NIK Anda tidak dikirim ke server WARGA AMPEL.
          </span>
        </div>

        <div className="pt-4 border-t border-slate-100 text-xs text-slate-500 space-y-1">
          <p className="flex items-center gap-1.5 font-semibold text-slate-700">
            <ShieldCheck className="w-3.5 h-3.5 text-[#0B6E4F]" aria-hidden="true" />
            Dinas Sosial Kota Surabaya
          </p>
          <p>Jl. Arief Rahman Hakim no. 131-133 Surabaya · Telp: 031-59174855</p>
          <p>Pengaduan (chat WhatsApp): +62 821-4077-7600</p>
        </div>

      </div>
    </main>
  );
};
