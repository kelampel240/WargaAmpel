import React, { useEffect, useState } from 'react';
import {
  ArrowUp,
  ChevronRight,
  HeartHandshake,
  Home,
  LayoutGrid,
  LogIn,
  LogOut,
  Megaphone,
  Menu,
  SearchCheck,
  UserCheck,
  Users,
  X,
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
  isAndroid?: boolean;
}

const ROUTE_TITLES: Record<PublicRoute, string> = {
  home: 'WARGA AMPEL',
  services: 'Layanan Warga',
  track: 'Cek Laporan',
  announcements: 'Pengumuman',
  struktur: 'Struktur Organisasi',
  'cek-gakin': 'Cek Keluarga Miskin',
  'citizen-dashboard': 'Akun Saya',
  admin: 'Panel Petugas',
};

export const Navbar: React.FC<NavbarProps> = ({
  activeRoute,
  onNavigate,
  user,
  onOpenAuth,
  onLogout,
  isAndroid = false,
}) => {
  const isStaff = user && user.role !== 'WARGA';
  const [isScrolled, setIsScrolled] = useState(false);
  const [showBottomBar, setShowBottomBar] = useState(false);
  const [androidMenuOpen, setAndroidMenuOpen] = useState(false);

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

  useEffect(() => {
    setAndroidMenuOpen(false);
  }, [activeRoute, isAndroid]);

  useEffect(() => {
    if (!androidMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAndroidMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [androidMenuOpen]);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAndroidNav = (nextRoute: PublicRoute) => {
    setAndroidMenuOpen(false);
    onNavigate(nextRoute);
  };

  // =========================================================================
  // VERSI ANDROID (Native App Top Bar + Persistent Material Bottom Nav + Sheet)
  // =========================================================================
  if (isAndroid) {
    const androidPrimaryTabs: Array<{
      route: PublicRoute;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      prefetch?: boolean;
    }> = [
      { route: 'home', label: 'Beranda', icon: Home },
      { route: 'services', label: 'Layanan', icon: LayoutGrid },
      { route: 'track', label: 'Lacak', icon: SearchCheck },
      { route: 'cek-gakin', label: 'Cek Gakin', icon: HeartHandshake, prefetch: true },
    ];

    const sheetLinks: Array<{
      route: PublicRoute;
      title: string;
      subtitle: string;
      icon: React.ComponentType<{ className?: string }>;
      prefetch?: boolean;
    }> = [
      {
        route: 'announcements',
        title: 'Pengumuman Kelurahan',
        subtitle: 'Jadwal layanan & info resmi warga',
        icon: Megaphone,
      },
      {
        route: 'struktur',
        title: 'Struktur Organisasi',
        subtitle: 'Kelurahan, TP PKK, LPMK, RW/RT & Kader',
        icon: Users,
      },
      {
        route: 'cek-gakin',
        title: 'Cek Keluarga Miskin',
        subtitle: 'Portal verifikasi NIK Kota Surabaya',
        icon: HeartHandshake,
        prefetch: true,
      },
      {
        route: 'services',
        title: 'Semua Layanan & Formulir',
        subtitle: 'Pengaduan, bantuan & syarat surat',
        icon: LayoutGrid,
      },
    ];

    const isSecondaryRouteActive =
      activeRoute === 'announcements' || activeRoute === 'struktur';

    return (
      <>
        {/* Android Compact App Top Bar (shrinks into floating pill on scroll) */}
        <header
          className={`no-print sticky top-0 z-30 w-full transition-all duration-300 ease-out ${
            isScrolled
              ? 'pt-2 px-3 bg-transparent pointer-events-none'
              : 'bg-white/95 backdrop-blur-md border-b border-slate-200/80'
          }`}
        >
          <div
            className={`mx-auto flex items-center justify-between gap-3 transition-all duration-300 ease-out ${
              isScrolled
                ? 'pointer-events-auto h-12 px-3.5 rounded-full bg-white/95 backdrop-blur-xl border border-slate-200 shadow-[0_10px_28px_-10px_rgba(15,41,66,0.22)]'
                : 'h-14 px-4'
            }`}
          >
            <button
              type="button"
              onClick={() => handleAndroidNav('home')}
              className="min-h-[44px] inline-flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer"
            >
              <img
                src="./assets/aistudio/Logo_Warga_Ampel_APK1_f311ff60.png"
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className={`object-cover object-center rounded-lg bg-white shrink-0 transition-all duration-200 ${
                  isScrolled ? 'w-7 h-7' : 'w-8 h-8'
                }`}
              />
              <span className="font-display font-extrabold tracking-tight text-[#0F2942] text-base truncate max-w-[180px]">
                {ROUTE_TITLES[activeRoute] || 'WARGA AMPEL'}
              </span>
            </button>

            <div className="flex items-center gap-2 shrink-0">
              {user ? (
                <button
                  type="button"
                  onClick={() => handleAndroidNav(isStaff ? 'admin' : 'citizen-dashboard')}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-full bg-[#0F2942] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isStaff ? 'Panel' : 'Akun'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="min-h-[40px] px-4 py-1.5 rounded-full bg-[#0B6E4F] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Masuk</span>
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Android Persistent Material-3 Bottom Navigation Bar */}
        <nav
          aria-label="Navigasi Android"
          className="no-print fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-lg border-t border-slate-200/90 shadow-[0_-6px_24px_-10px_rgba(15,41,66,0.14)] pb-[env(safe-area-inset-bottom)]"
        >
          <div className="grid grid-cols-5 items-center h-16 max-w-lg mx-auto px-1">
            {androidPrimaryTabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeRoute === tab.route;
              return (
                <button
                  key={tab.route}
                  type="button"
                  onClick={() => handleAndroidNav(tab.route)}
                  onTouchStart={tab.prefetch ? prefetchSikeluargamiskinHtml : undefined}
                  className="min-h-[48px] flex flex-col items-center justify-center gap-0.5 text-center cursor-pointer active:scale-95 transition-transform"
                >
                  <span
                    className={`w-12 h-7 rounded-full flex items-center justify-center transition-colors duration-150 ${
                      active ? 'bg-emerald-100 text-[#0B6E4F]' : 'text-slate-600'
                    }`}
                  >
                    <Icon className="w-[19px] h-[19px]" aria-hidden="true" />
                  </span>
                  <span
                    className={`text-[11px] leading-none tracking-tight whitespace-nowrap ${
                      active ? 'font-bold text-[#0F2942]' : 'font-medium text-slate-600'
                    }`}
                  >
                    {tab.label}
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setAndroidMenuOpen(true)}
              aria-expanded={androidMenuOpen}
              aria-label="Menu lainnya"
              className="min-h-[48px] flex flex-col items-center justify-center gap-0.5 text-center cursor-pointer active:scale-95 transition-transform"
            >
              <span
                className={`w-12 h-7 rounded-full flex items-center justify-center transition-colors duration-150 ${
                  androidMenuOpen || isSecondaryRouteActive
                    ? 'bg-emerald-100 text-[#0B6E4F]'
                    : 'text-slate-600'
                }`}
              >
                <Menu className="w-[19px] h-[19px]" aria-hidden="true" />
              </span>
              <span
                className={`text-[11px] leading-none tracking-tight whitespace-nowrap ${
                  androidMenuOpen || isSecondaryRouteActive
                    ? 'font-bold text-[#0F2942]'
                    : 'font-medium text-slate-600'
                }`}
              >
                Menu
              </span>
            </button>
          </div>
        </nav>

        {/* Android Bottom Sheet Drawer ("Menu Lainnya") */}
        {androidMenuOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Menu Navigasi Android"
            className="no-print fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-end justify-center"
            onClick={() => setAndroidMenuOpen(false)}
          >
            <div
              className="w-full max-w-lg bg-white rounded-t-3xl shadow-2xl border-t border-slate-200 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto my-3" aria-hidden="true" />

              <div className="px-5 pb-3 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <img
                    src="./assets/aistudio/Logo_Warga_Ampel_APK1_f311ff60.png"
                    alt=""
                    aria-hidden="true"
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 object-cover object-center rounded-lg bg-white shrink-0"
                  />
                  <div>
                    <p className="font-display font-bold text-base text-[#0F2942]">WARGA AMPEL</p>
                    <p className="text-xs text-slate-500">Menu Portal Kelurahan Ampel</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAndroidMenuOpen(false)}
                  aria-label="Tutup menu"
                  className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

              <div className="divide-y divide-slate-100 px-3 py-1 max-h-[60vh] overflow-y-auto">
                {sheetLinks.map((item) => {
                  const Icon = item.icon;
                  const active = activeRoute === item.route;
                  return (
                    <button
                      key={item.route}
                      type="button"
                      onClick={() => handleAndroidNav(item.route)}
                      onTouchStart={item.prefetch ? prefetchSikeluargamiskinHtml : undefined}
                      className={`w-full min-h-[60px] px-3 py-2.5 flex items-center gap-3.5 text-left rounded-2xl transition-colors cursor-pointer ${
                        active ? 'bg-emerald-50/80' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                          active
                            ? 'bg-[#0B6E4F] text-white'
                            : 'bg-slate-100 text-[#0F2942]'
                        }`}
                      >
                        <Icon className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-display text-sm font-bold text-[#0F2942] truncate">
                          {item.title}
                        </p>
                        <p className="text-xs text-slate-500 truncate">{item.subtitle}</p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                    </button>
                  );
                })}
              </div>

              <div className="px-5 pt-3 border-t border-slate-100 flex items-center gap-2.5">
                {user ? (
                  <>
                    <button
                      type="button"
                      onClick={() => handleAndroidNav(isStaff ? 'admin' : 'citizen-dashboard')}
                      className="flex-1 min-h-[48px] rounded-xl bg-[#0F2942] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <UserCheck className="w-4 h-4" aria-hidden="true" />
                      <span>{isStaff ? 'Buka Panel Petugas' : 'Buka Akun Saya'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAndroidMenuOpen(false);
                        onLogout();
                      }}
                      className="min-h-[48px] px-4 rounded-xl border border-slate-200 text-slate-700 text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" aria-hidden="true" />
                      <span>Keluar</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setAndroidMenuOpen(false);
                      onOpenAuth();
                    }}
                    className="w-full min-h-[48px] rounded-xl bg-[#0B6E4F] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <LogIn className="w-4 h-4" aria-hidden="true" />
                    <span>Masuk Akun Warga / Petugas</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  // =========================================================================
  // VERSI WEB DESKTOP (Floating Pill Mengecil Saat Scroll + Bottom Dock)
  // =========================================================================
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
              src="./assets/aistudio/Logo_Warga_Ampel_APK1_f311ff60.png"
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className={`object-cover object-center rounded-lg bg-white shrink-0 transition-all duration-300 ${
                isScrolled ? 'w-7 h-7' : 'w-9 h-9'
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
      </header>

      {/* FLOATING BOTTOM TAB BAR (Web Desktop - muncul saat scroll ke bawah) */}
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
