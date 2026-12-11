import React, { useEffect, useState } from 'react';
import {
  ArrowUp,
  HeartHandshake,
  Home,
  LayoutGrid,
  Megaphone,
  SearchCheck,
  Users,
} from 'lucide-react';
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
  const [isScrolled, setIsScrolled] = useState(false);
  const [showBottomBar, setShowBottomBar] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      const y = window.scrollY || window.pageYOffset || 0;
      setIsScrolled(y > 24);
      setShowBottomBar(y > 120);
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const bottomTabs: Array<{
    route: PublicRoute;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    prefetch?: boolean;
  }> = [
    { route: 'home', label: 'Beranda', icon: Home },
    { route: 'services', label: 'Layanan', icon: LayoutGrid },
    { route: 'track', label: 'Cek Laporan', icon: SearchCheck },
    { route: 'announcements', label: 'Pengumuman', icon: Megaphone },
    { route: 'struktur', label: 'Struktur', icon: Users },
    { route: 'cek-gakin', label: 'Cek Gakin', icon: HeartHandshake, prefetch: true },
  ];

  return (
    <>
      <header
        className={`no-print sticky top-0 z-30 w-full transition-all duration-300 ease-out ${
          isScrolled
            ? 'pt-2.5 sm:pt-3 px-3 sm:px-6 bg-transparent pointer-events-none'
            : 'bg-white/85 backdrop-blur-md border-b border-slate-200/80 supports-[backdrop-filter]:bg-white/75'
        }`}
      >
        <div
          className={`mx-auto flex items-center justify-between transition-all duration-300 ease-out ${
            isScrolled
              ? 'pointer-events-auto max-w-5xl px-4 sm:px-6 h-[52px] rounded-full bg-white/92 backdrop-blur-xl border border-slate-200/90 shadow-[0_14px_36px_-12px_rgba(15,41,66,0.2)] gap-4 lg:gap-6'
              : 'max-w-7xl px-4 sm:px-8 h-[68px] gap-6 lg:gap-8'
          }`}
        >
          {/* Zone 1: Single-line brand mark */}
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className={`inline-flex items-center font-display font-extrabold tracking-tight text-[#0F2942] whitespace-nowrap shrink-0 cursor-pointer hover:text-[#0B6E4F] transition-all duration-300 ${
              isScrolled ? 'gap-2 text-sm sm:text-base' : 'gap-2.5 text-lg sm:text-xl'
            }`}
          >
            <img
              src="./assets/aistudio/logo_icon_ampel_45a82445.png"
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className={`object-contain shrink-0 transition-all duration-300 ${
                isScrolled ? 'w-6 h-6' : 'w-8 h-8'
              }`}
            />
            <span>WARGA AMPEL</span>
          </button>

          {/* Zone 2: Clean typographic navigation links */}
          <nav
            aria-label="Navigasi Utama"
            className={`hidden md:flex items-center font-medium text-slate-600 transition-all duration-300 ${
              isScrolled ? 'gap-3 lg:gap-5 text-xs lg:text-[13px]' : 'gap-5 lg:gap-7 text-[13px] lg:text-sm'
            }`}
          >
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className={`relative transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                isScrolled ? 'px-2.5 py-1 rounded-full' : 'py-2'
              } ${
                activeRoute === 'home'
                  ? isScrolled
                    ? 'bg-emerald-50 text-[#0B6E4F] font-semibold'
                    : 'text-[#0F2942] font-semibold after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-[#0B6E4F] after:rounded-full'
                  : 'hover:text-[#0F2942]'
              }`}
            >
              Beranda
            </button>
            <button
              type="button"
              onClick={() => onNavigate('services')}
              className={`relative transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                isScrolled ? 'px-2.5 py-1 rounded-full' : 'py-2'
              } ${
                activeRoute === 'services'
                  ? isScrolled
                    ? 'bg-emerald-50 text-[#0B6E4F] font-semibold'
                    : 'text-[#0F2942] font-semibold after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-[#0B6E4F] after:rounded-full'
                  : 'hover:text-[#0F2942]'
              }`}
            >
              Layanan
            </button>
            <button
              type="button"
              onClick={() => onNavigate('track')}
              className={`relative transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                isScrolled ? 'px-2.5 py-1 rounded-full' : 'py-2'
              } ${
                activeRoute === 'track'
                  ? isScrolled
                    ? 'bg-emerald-50 text-[#0B6E4F] font-semibold'
                    : 'text-[#0F2942] font-semibold after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-[#0B6E4F] after:rounded-full'
                  : 'hover:text-[#0F2942]'
              }`}
            >
              Cek Laporan
            </button>
            <button
              type="button"
              onClick={() => onNavigate('announcements')}
              className={`relative transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                isScrolled ? 'px-2.5 py-1 rounded-full' : 'py-2'
              } ${
                activeRoute === 'announcements'
                  ? isScrolled
                    ? 'bg-emerald-50 text-[#0B6E4F] font-semibold'
                    : 'text-[#0F2942] font-semibold after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-[#0B6E4F] after:rounded-full'
                  : 'hover:text-[#0F2942]'
              }`}
            >
              Pengumuman
            </button>
            <button
              type="button"
              onClick={() => onNavigate('struktur')}
              className={`relative transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                isScrolled ? 'px-2.5 py-1 rounded-full' : 'py-2'
              } ${
                activeRoute === 'struktur'
                  ? isScrolled
                    ? 'bg-amber-50 text-[#0F2942] font-semibold'
                    : 'text-[#0F2942] font-semibold after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-[#D4AF37] after:rounded-full'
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
              className={`relative transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                isScrolled ? 'px-2.5 py-1 rounded-full' : 'py-2'
              } ${
                activeRoute === 'cek-gakin'
                  ? isScrolled
                    ? 'bg-emerald-50 text-[#0B6E4F] font-semibold'
                    : 'text-[#0F2942] font-semibold after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-[#0B6E4F] after:rounded-full'
                  : 'hover:text-[#0F2942]'
              }`}
            >
              Cek Keluarga Miskin
            </button>
          </nav>

          {/* Zone 3: Primary action */}
          <div className="flex items-center gap-2 shrink-0">
            {user ? (
              <div className="flex items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate(isStaff ? 'admin' : 'citizen-dashboard')}
                  className={`font-semibold text-white bg-[#0F2942] hover:bg-[#173b5e] shadow-xs transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer ${
                    isScrolled ? 'px-3.5 py-1.5 text-xs rounded-full' : 'px-4 py-2 text-sm rounded-xl'
                  }`}
                >
                  {isStaff ? 'Panel Petugas' : 'Akun Saya'}
                </button>
                <button
                  type="button"
                  onClick={onLogout}
                  className={`font-medium text-slate-700 border border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300 transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer ${
                    isScrolled ? 'px-3 py-1.5 text-xs rounded-full' : 'px-3.5 py-2 text-sm rounded-xl'
                  }`}
                >
                  Keluar
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className={`font-semibold text-white bg-[#0F2942] hover:bg-[#0B6E4F] shadow-xs transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer ${
                  isScrolled ? 'px-4 py-1.5 text-xs sm:text-[13px] rounded-full' : 'px-5 py-2.5 text-sm rounded-xl'
                }`}
              >
                Masuk Akun
              </button>
            )}
          </div>
        </div>

        {/* Mobile compact secondary bar (collapses on scroll when Bottom Tab Bar takes over) */}
        {!isScrolled && (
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
        )}
      </header>

      {/* FLOATING BOTTOM TAB BAR (Muncul saat scroll ke bawah agar navigasi langsung tersedia) */}
      <div
        aria-hidden={!showBottomBar}
        className={`no-print fixed bottom-3 sm:bottom-4 inset-x-0 z-30 px-3 flex justify-center pointer-events-none transition-all duration-300 ease-out ${
          showBottomBar ? 'translate-y-0 opacity-100' : 'translate-y-6 opacity-0'
        }`}
      >
        <nav
          aria-label="Navigasi Cepat Bawah"
          className={`${
            showBottomBar ? 'pointer-events-auto' : 'pointer-events-none'
          } max-w-full overflow-x-auto flex items-center gap-1 sm:gap-1.5 p-1.5 rounded-2xl sm:rounded-full bg-[#0F2942]/92 text-slate-200 backdrop-blur-xl border border-white/15 shadow-[0_18px_40px_-12px_rgba(15,41,66,0.45)]`}
        >
          {bottomTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeRoute === tab.route;
            return (
              <button
                key={tab.route}
                type="button"
                tabIndex={showBottomBar ? 0 : -1}
                onClick={() => onNavigate(tab.route)}
                onMouseEnter={tab.prefetch ? prefetchSikeluargamiskinHtml : undefined}
                onTouchStart={tab.prefetch ? prefetchSikeluargamiskinHtml : undefined}
                className={`min-h-[40px] sm:min-h-[42px] px-3 sm:px-3.5 py-1.5 rounded-xl sm:rounded-full inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer ${
                  active
                    ? 'bg-[#0B6E4F] text-white shadow-xs'
                    : 'text-slate-200 hover:text-white hover:bg-white/10'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}

          <span className="w-px h-5 bg-white/15 mx-0.5 shrink-0" aria-hidden="true" />

          <button
            type="button"
            tabIndex={showBottomBar ? 0 : -1}
            onClick={scrollToTop}
            aria-label="Kembali ke atas"
            title="Kembali ke atas"
            className="min-h-[40px] sm:min-h-[42px] px-3 py-1.5 rounded-xl sm:rounded-full inline-flex items-center gap-1 text-xs font-semibold text-emerald-200 hover:text-white hover:bg-white/10 whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer"
          >
            <ArrowUp className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">Atas</span>
          </button>
        </nav>
      </div>
    </>
  );
};
