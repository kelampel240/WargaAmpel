import React from 'react';
import { ExternalLink } from 'lucide-react';
import { SIKELUARGAMISKIN_HOST, SIKELUARGAMISKIN_URL } from '../shared/sikeluargamiskin';

const SIKELUARGAMISKIN_PREVIEW_IMG = '/assets/aistudio/image_4d66d71f.png';

interface CekKeluargaMiskinViewProps {
  isAndroid?: boolean;
  onStartBantuan?: () => void;
}

export const CekKeluargaMiskinView: React.FC<CekKeluargaMiskinViewProps> = ({
  isAndroid = false,
}) => {
  return (
    <main
      className={`w-full bg-slate-50 px-3 py-4 sm:px-6 sm:py-8 ${
        isAndroid ? 'min-h-[calc(100vh-7.5rem)] pb-24' : 'min-h-[calc(100vh-4rem)]'
      }`}
    >
      <div className="max-w-4xl mx-auto bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <a
          href={SIKELUARGAMISKIN_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="group block focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0B6E4F]"
          aria-label="Pratinjau Sistem Informasi Keluarga Miskin — klik untuk membuka situs resmi di tab baru"
        >
          <img
            src={SIKELUARGAMISKIN_PREVIEW_IMG}
            alt="Sistem Informasi Keluarga Miskin — Cek Stiker dan Cek Keluarga Miskin / Pra Miskin"
            decoding="async"
            className="w-full h-auto block"
          />
          <div className="bg-[#0F2942] text-white px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm">
            <span className="truncate">
              Pratinjau resmi — klik untuk mengisi NIK di{' '}
              <strong className="font-semibold">{SIKELUARGAMISKIN_HOST}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300 shrink-0 group-hover:underline">
              <span>Buka Situs</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
          </div>
        </a>
      </div>
    </main>
  );
};


