import React from 'react';
import { PublicUserSession } from '../shared/types';
import { prefetchSikeluargamiskinHtml } from '../lib/sikeluargamiskinCache';

export type PublicRoute =
  | 'home'
  | 'services'
  | 'track'
  | 'announcements'
  | 'struktur'
  | 'cek-gakin'
  | 'citizen-dashboard'
  | 'admin';

interface NavbarProps {
  activeRoute: PublicRoute;
  onNavigate: (route: PublicRoute) => void;
  user: PublicUserSession | null;
  onOpenAuth: () => void;
  onLogout: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeRoute,
  onNavigate,
  user,
  onOpenAuth,
  onLogout,
}) => {
  const isStaff = user && user.role !== 'WARGA';

  return (
    <header className="no-print sticky top-0 z-30 bg-white/85 backdrop-blur-md border-b border-slate-200/80 supports-[backdrop-filter]:bg-white/75">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 h-[68px] flex items-center justify-between gap-6 lg:gap-8">
        {/* Zone 1: Single-line brand mark */}
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="inline-flex items-center gap-2.5 font-display text-lg sm:text-xl font-extrabold tracking-tight text-[#0F2942] whitespace-nowrap shrink-0 cursor-pointer hover:text-[#0B6E4F] transition-colors duration-150"
        >
          <img
            src="./assets/aistudio/logo_icon_ampel_45a82445.png"
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="w-8 h-8 object-contain shrink-0"
          />
          <span>WARGA AMPEL</span>
        </button>

        {/* Zone 2: Clean typographic navigation links */}
        <nav aria-label="Navigasi Utama" className="hidden md:flex items-center gap-5 lg:gap-7 text-[13px] lg:text-sm font-medium text-slate-600">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className={`relative py-2 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
              activeRoute === 'home'
                ? 'text-[#0F2942] font-semibold after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-[#0B6E4F] after:rounded-full'
                : 'hover:text-[#0F2942]'
            }`}
          >
            Beranda
          </button>
          <button
            type="button"
            onClick={() => onNavigate('services')}
            className={`relative py-2 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
              activeRoute === 'services'
                ? 'text-[#0F2942] font-semibold after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-[#0B6E4F] after:rounded-full'
                : 'hover:text-[#0F2942]'
            }`}
          >
            Layanan
          </button>
          <button
            type="button"
            onClick={() => onNavigate('track')}
            className={`relative py-2 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
              activeRoute === 'track'
                ? 'text-[#0F2942] font-semibold after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-[#0B6E4F] after:rounded-full'
                : 'hover:text-[#0F2942]'
            }`}
          >
            Cek Laporan
          </button>
          <button
            type="button"
            onClick={() => onNavigate('announcements')}
            className={`relative py-2 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
              activeRoute === 'announcements'
                ? 'text-[#0F2942] font-semibold after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-[#0B6E4F] after:rounded-full'
                : 'hover:text-[#0F2942]'
            }`}
          >
            Pengumuman
          </button>
          <button
            type="button"
            onClick={() => onNavigate('struktur')}
            className={`relative py-2 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
              activeRoute === 'struktur'
                ? 'text-[#0F2942] font-semibold after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-[#D4AF37] after:rounded-full'
                : 'hover:text-[#0F2942]'
            }`}
          >
            Struktur Organisasi
          </button>
          <button
            type="button"
            onClick={() => onNavigate('cek-gakin')}
            onMouseEnter={prefetchSikeluargamiskinHtml}
            onFocus={prefetchSikeluargamiskinHtml}
            className={`relative py-2 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
              activeRoute === 'cek-gakin'
                ? 'text-[#0F2942] font-semibold after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-[#0B6E4F] after:rounded-full'
                : 'hover:text-[#0F2942]'
            }`}
          >
            Cek Keluarga Miskin
          </button>
        </nav>

        {/* Zone 3: Primary action */}
        <div className="flex items-center gap-2.5 shrink-0">
          {user ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate(isStaff ? 'admin' : 'citizen-dashboard')}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#0F2942] rounded-xl hover:bg-[#173b5e] shadow-xs transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isStaff ? 'Panel Petugas' : 'Akun Saya'}
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="px-3.5 py-2 text-sm font-medium text-slate-700 border border-slate-200 bg-white rounded-xl hover:bg-slate-50 hover:border-slate-300 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Keluar
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0F2942] hover:bg-[#0B6E4F] rounded-xl shadow-xs transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Masuk Akun
            </button>
          )}
        </div>
      </div>

      {/* Mobile compact secondary bar */}
      <nav
        aria-label="Navigasi Seluler"
        className="flex md:hidden items-center gap-1 overflow-x-auto border-t border-slate-100 px-3 py-1.5 bg-white/95 text-xs font-medium text-slate-600"
      >
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className={`px-2.5 py-1.5 rounded-lg whitespace-nowrap shrink-0 transition-colors ${
            activeRoute === 'home' ? 'text-[#0B6E4F] font-semibold bg-emerald-50/90' : ''
          }`}
        >
          Beranda
        </button>
        <button
          type="button"
          onClick={() => onNavigate('services')}
          className={`px-2.5 py-1.5 rounded-lg whitespace-nowrap shrink-0 transition-colors ${
            activeRoute === 'services' ? 'text-[#0B6E4F] font-semibold bg-emerald-50/90' : ''
          }`}
        >
          Layanan
        </button>
        <button
          type="button"
          onClick={() => onNavigate('track')}
          className={`px-2.5 py-1.5 rounded-lg whitespace-nowrap shrink-0 transition-colors ${
            activeRoute === 'track' ? 'text-[#0B6E4F] font-semibold bg-emerald-50/90' : ''
          }`}
        >
          Cek Laporan
        </button>
        <button
          type="button"
          onClick={() => onNavigate('announcements')}
          className={`px-2.5 py-1.5 rounded-lg whitespace-nowrap shrink-0 transition-colors ${
            activeRoute === 'announcements' ? 'text-[#0B6E4F] font-semibold bg-emerald-50/90' : ''
          }`}
        >
          Pengumuman
        </button>
        <button
          type="button"
          onClick={() => onNavigate('struktur')}
          className={`px-2.5 py-1.5 rounded-lg whitespace-nowrap shrink-0 transition-colors ${
            activeRoute === 'struktur' ? 'text-[#0F2942] font-semibold bg-amber-50' : ''
          }`}
        >
          Struktur
        </button>
        <button
          type="button"
          onClick={() => onNavigate('cek-gakin')}
          onTouchStart={prefetchSikeluargamiskinHtml}
          className={`px-2.5 py-1.5 rounded-lg whitespace-nowrap shrink-0 transition-colors ${
            activeRoute === 'cek-gakin' ? 'text-[#0B6E4F] font-semibold bg-emerald-50/90' : ''
          }`}
        >
          Cek Keluarga Miskin
        </button>
      </nav>
    </header>
  );
};
