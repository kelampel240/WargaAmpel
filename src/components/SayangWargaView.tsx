import React, { useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Globe,
  Info,
  Lock,
  ShieldCheck,
} from 'lucide-react';

export const SAYANG_WARGA_LOGIN_URL = 'https://sayangwarga.surabaya.go.id/login';
export const SAYANG_WARGA_HOST = 'sayangwarga.surabaya.go.id';

interface PortalShortcut {
  id: string;
  label: string;
  host: string;
  description: string;
  url: string;
}

const PORTAL_SHORTCUTS: PortalShortcut[] = [
  {
    id: 'sayang-warga',
    label: 'Sayang Warga',
    host: 'sayangwarga.surabaya.go.id/login',
    description: 'Login utama portal pendampingan & data warga Surabaya.',
    url: SAYANG_WARGA_LOGIN_URL,
  },
  {
    id: 'kantorku',
    label: 'Kantorku',
    host: 'kantorku.surabaya.go.id',
    description: 'Akses masuk SSO resmi untuk pegawai & perangkat kelurahan.',
    url: 'https://kantorku.surabaya.go.id',
  },
  {
    id: 'wargaku',
    label: 'Wargaku',
    host: 'wargaku.surabaya.go.id',
    description: 'Akses masuk SSO resmi untuk akun warga Kota Surabaya.',
    url: 'https://wargaku.surabaya.go.id',
  },
];

interface SayangWargaViewProps {
  isAndroid?: boolean;
}

const LANGKAH = [
  'Tekan tombol "Buka Sayang Warga" atau pilih tab Kantorku / Wargaku di bawah.',
  'Halaman resmi terbuka di tab browser baru agar autofill akun dan sesi login berjalan normal.',
  'Gunakan fitur berdampingan (split-screen) di browser bila ingin membuka bersamaan dengan WARGA AMPEL.',
];

export const SayangWargaView: React.FC<SayangWargaViewProps> = ({ isAndroid = false }) => {
  const [activePortalId, setActivePortalId] = useState<string>(PORTAL_SHORTCUTS[0].id);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const activePortal =
    PORTAL_SHORTCUTS.find((item) => item.id === activePortalId) ?? PORTAL_SHORTCUTS[0];

  const handleCopyUrl = async (portal: PortalShortcut) => {
    let ok = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(portal.url);
        ok = true;
      }
    } catch {
      // Fallback below
    }
    if (!ok) {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = portal.url;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        ok = document.execCommand('copy');
        document.body.removeChild(textarea);
      } catch {
        ok = false;
      }
    }
    if (ok) {
      setCopiedId(portal.id);
      window.setTimeout(() => {
        setCopiedId((current) => (current === portal.id ? null : current));
      }, 2500);
    }
  };

  return (
    <main
      className={`w-full bg-slate-50 px-4 py-6 sm:px-6 sm:py-10 ${
        isAndroid ? 'min-h-[calc(100vh-7.5rem)] pb-24' : 'min-h-[calc(100vh-4rem)]'
      }`}
    >
      <div className="max-w-4xl mx-auto bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        {/* Bilah tab bergaya browser untuk pintasan resmi */}
        <div
          className="bg-slate-100 border-b border-slate-200 px-3 pt-2.5 flex items-center gap-1.5 overflow-x-auto"
          role="tablist"
          aria-label="Pintasan portal resmi Pemkot Surabaya"
        >
          {PORTAL_SHORTCUTS.map((portal) => {
            const isActive = portal.id === activePortal.id;
            return (
              <button
                key={portal.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActivePortalId(portal.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-t-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-white text-[#0F2942] border border-b-0 border-slate-200'
                    : 'text-slate-600 hover:text-[#0F2942] hover:bg-slate-200/70'
                }`}
              >
                <Globe className="w-3.5 h-3.5 shrink-0 text-[#0B6E4F]" aria-hidden="true" />
                <span>{portal.label}</span>
              </button>
            );
          })}
        </div>

        {/* Bilah alamat URL resmi */}
        <div className="bg-white border-b border-slate-200 px-3 py-2.5 sm:px-4 flex flex-col sm:flex-row sm:items-center gap-2">
          <div className="flex-1 min-w-0 flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-700">
            <Lock className="w-3.5 h-3.5 text-[#0B6E4F] shrink-0" aria-hidden="true" />
            <span className="truncate font-medium select-all">{activePortal.url}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleCopyUrl(activePortal)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#0F2942] font-semibold text-xs sm:text-sm whitespace-nowrap cursor-pointer transition-colors"
            >
              {copiedId === activePortal.id ? (
                <>
                  <Check className="w-4 h-4 text-[#0B6E4F]" aria-hidden="true" />
                  <span className="text-[#0B6E4F]">Tersalin</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" aria-hidden="true" />
                  <span>Salin URL</span>
                </>
              )}
            </button>

            <a
              href={activePortal.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B6E4F] hover:bg-[#08553d] text-white font-semibold text-xs sm:text-sm whitespace-nowrap transition-colors"
            >
              <span>Buka {activePortal.label}</span>
              <ExternalLink className="w-4 h-4" aria-hidden="true" />
            </a>
          </div>
        </div>

        {/* Konten utama */}
        <div className="p-6 sm:p-8 space-y-6">
          <div className="flex items-start gap-3">
            <span className="w-11 h-11 rounded-xl bg-[#0B6E4F]/10 text-[#0B6E4F] inline-flex items-center justify-center shrink-0">
              <Globe className="w-5 h-5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0F2942]">
                {activePortal.label} Surabaya
              </h1>
              <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                {activePortal.description}
              </p>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-950 flex items-start gap-2.5 leading-relaxed">
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
            <span>
              Situs resmi <strong>{SAYANG_WARGA_HOST}</strong> tidak dapat dimuat langsung di
              dalam bingkai browser pada aplikasi web ini karena server Pemkot Surabaya membatasi
              penyematan hanya untuk domain resmi <strong>kantorku</strong>,{' '}
              <strong>wargaku</strong>, <strong>sibunda</strong>, dan <strong>sicantik</strong>
              .surabaya.go.id serta melindungi sesi login. Membukanya lewat tab baru adalah cara
              resmi agar proses masuk tetap berjalan normal dan aman.
            </span>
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

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            {PORTAL_SHORTCUTS.map((portal) => (
              <a
                key={portal.id}
                href={portal.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group p-4 rounded-xl border border-slate-200 hover:border-[#0B6E4F]/50 hover:bg-emerald-50/40 transition-colors flex flex-col justify-between gap-2"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-[#0F2942] group-hover:text-[#0B6E4F]">
                      {portal.label}
                    </span>
                    <ExternalLink
                      className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#0B6E4F] shrink-0"
                      aria-hidden="true"
                    />
                  </div>
                  <p className="mt-1 text-xs text-slate-500 break-all">{portal.host}</p>
                </div>
                <span className="text-xs font-semibold text-[#0B6E4F]">Buka di tab baru</span>
              </a>
            ))}
          </div>

          <div className="pt-4 border-t border-slate-100 text-xs text-slate-500">
            <p className="flex items-center gap-1.5 font-semibold text-slate-700">
              <ShieldCheck className="w-3.5 h-3.5 text-[#0B6E4F]" aria-hidden="true" />
              Username dan kata sandi Anda hanya dimasukkan langsung pada situs resmi *.surabaya.go.id, tidak pernah disimpan atau diteruskan melalui WARGA AMPEL.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
};

