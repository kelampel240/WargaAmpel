import { Component, ErrorInfo, ReactNode, Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { Clock, Loader2, Mail, MapPin, Phone } from 'lucide-react';
import {
  DEFAULT_KELURAHAN_SECTION_ITEMS,
  DEFAULT_KELURAHAN_SECTIONS,
  KelurahanSectionItem,
  PublicBerandaResponse,
  PublicUserSession,
  ServiceGroup,
  ServiceWithForm,
  SheetContohFile,
  SheetPengumuman,
} from './shared/types';
import { normalizeKelurahanSectionItems } from './shared/siwargaLogic';
import { apiFetch, clearAuth, getStoredToken, getStoredUser, persistAuth } from './lib/api';
import { AppHashState, buildHashFromState, parseHashToState } from './lib/hashRouter';
import { Navbar, PublicRoute } from './components/Navbar';
import { CitizenHome, WizardEntryMode } from './components/CitizenHome';
import { VantaBackdrop } from './components/VantaBackdrop';
import type { SidebarModule } from './components/AdminDashboard';
import { useDeviceMode } from './lib/deviceMode';

const ReportWizard = lazy(() =>
  import('./components/ReportWizard').then((m) => ({ default: m.ReportWizard }))
);
const TrackReportView = lazy(() =>
  import('./components/TrackReportView').then((m) => ({ default: m.TrackReportView }))
);
const AuthModal = lazy(() =>
  import('./components/AuthModal').then((m) => ({ default: m.AuthModal }))
);
const CitizenDashboard = lazy(() =>
  import('./components/CitizenDashboard').then((m) => ({ default: m.CitizenDashboard }))
);
const AdminDashboard = lazy(() =>
  import('./components/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);
const OrgPublicPortal = lazy(() =>
  import('./components/OrgPublicPortal').then((m) => ({ default: m.OrgPublicPortal }))
);
const CekKeluargaMiskinView = lazy(() =>
  import('./components/CekKeluargaMiskinView').then((m) => ({ default: m.CekKeluargaMiskinView }))
);
const SayangWargaView = lazy(() =>
  import('./components/SayangWargaView').then((m) => ({ default: m.SayangWargaView }))
);

const RouteLoadingFallback = () => (
  <div className="min-h-[50vh] flex flex-col items-center justify-center gap-3 p-6 text-slate-600">
    <Loader2 className="w-7 h-7 text-[#0B6E4F] animate-spin" aria-hidden="true" />
    <p className="text-sm font-medium">Memuat halaman...</p>
  </div>
);

class AppErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Terjadi kesalahan tampilan.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('WARGA AMPEL render error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h1 className="font-display text-xl font-bold text-[#0F2942]">
              Gagal Memuat Halaman
            </h1>
            <p className="text-sm text-slate-700">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 bg-[#0B6E4F] text-white text-sm font-bold rounded-lg cursor-pointer"
            >
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const { isAndroid } = useDeviceMode();
  const initialUser = getStoredUser();
  const initialParsed = parseHashToState(typeof window !== 'undefined' ? window.location.hash : '');

  const resolveAuthorizedState = (
    parsed: AppHashState,
    currentUser: PublicUserSession | null
  ): AppHashState => {
    if (parsed.kind === 'route') {
      if (parsed.route === 'admin' && (!currentUser || currentUser.role === 'WARGA')) {
        return { kind: 'route', route: 'home' };
      }
      if (parsed.route === 'citizen-dashboard' && !currentUser) {
        return { kind: 'route', route: 'home' };
      }
    }
    return parsed;
  };

  const bootState = resolveAuthorizedState(initialParsed, initialUser);

  const [route, setRoute] = useState<PublicRoute>(
    bootState.kind === 'route' ? (bootState.route as PublicRoute) : 'home'
  );
  const [wizardState, setWizardState] = useState<{
    open: boolean;
    mode: WizardEntryMode;
    preselected?: ServiceWithForm;
    serviceId?: string;
  }>(
    bootState.kind === 'wizard'
      ? { open: true, mode: bootState.mode, serviceId: bootState.serviceId }
      : { open: false, mode: 'pengaduan' }
  );

  const [selectedServiceId, setSelectedServiceId] = useState<string | null>(
    bootState.kind === 'route' && bootState.route === 'services' ? bootState.serviceId || null : null
  );
  const [trackPrefill, setTrackPrefill] = useState(
    bootState.kind === 'route' && bootState.route === 'track' ? bootState.ticketId || '' : ''
  );
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [adminInitialTab, setAdminInitialTab] = useState<SidebarModule>(
    bootState.kind === 'route' && bootState.route === 'admin' && bootState.adminTab
      ? (bootState.adminTab as SidebarModule)
      : 'dashboard'
  );
  const [servicesResetNonce, setServicesResetNonce] = useState(0);
  const [serviceCatalogGroup, setServiceCatalogGroup] = useState<ServiceGroup | 'ALL'>('ALL');

  const [user, setUser] = useState<PublicUserSession | null>(() => initialUser);
  const userRef = useRef<PublicUserSession | null>(initialUser);
  userRef.current = user;

  const hasInternalHistoryRef = useRef(false);

  const PUBLIC_CACHE_KEY = 'warga_ampel_public_cache_v1';
  const PUBLIC_CACHE_MAX_AGE_MS = 12 * 60 * 60 * 1000;

  type PublicCachePayload = {
    savedAt: number;
    services: ServiceWithForm[];
    reportSectionItems: KelurahanSectionItem[];
    announcements: SheetPengumuman[];
    templateFiles: SheetContohFile[];
    beranda: PublicBerandaResponse | null;
  };

  const readPublicCache = (): PublicCachePayload | null => {
    try {
      const raw = localStorage.getItem(PUBLIC_CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<PublicCachePayload>;
      if (!parsed || typeof parsed.savedAt !== 'number') return null;
      if (Date.now() - parsed.savedAt > PUBLIC_CACHE_MAX_AGE_MS) return null;
      if (!Array.isArray(parsed.services) || parsed.services.length === 0) return null;
      return {
        savedAt: parsed.savedAt,
        services: parsed.services,
        reportSectionItems: Array.isArray(parsed.reportSectionItems) && parsed.reportSectionItems.length > 0
          ? normalizeKelurahanSectionItems(parsed.reportSectionItems)
          : DEFAULT_KELURAHAN_SECTION_ITEMS,
        announcements: Array.isArray(parsed.announcements) ? parsed.announcements : [],
        templateFiles: Array.isArray(parsed.templateFiles) ? parsed.templateFiles : [],
        beranda: parsed.beranda || null,
      };
    } catch {
      return null;
    }
  };

  const writePublicCache = (data: Omit<PublicCachePayload, 'savedAt'>) => {
    try {
      localStorage.setItem(PUBLIC_CACHE_KEY, JSON.stringify({ ...data, savedAt: Date.now() }));
    } catch {
      // Ignore quota or storage errors
    }
  };

  const initialCacheRef = useRef<PublicCachePayload | null>(null);
  if (initialCacheRef.current === null && typeof window !== 'undefined') {
    initialCacheRef.current = readPublicCache();
  }
  const bootCache = initialCacheRef.current;

  const [services, setServices] = useState<ServiceWithForm[]>(() => bootCache?.services || []);
  const [reportSections, setReportSections] = useState<string[]>(() =>
    bootCache ? bootCache.reportSectionItems.map((i) => i.nama) : DEFAULT_KELURAHAN_SECTIONS
  );
  const [reportSectionItems, setReportSectionItems] = useState<KelurahanSectionItem[]>(
    () => bootCache?.reportSectionItems || DEFAULT_KELURAHAN_SECTION_ITEMS
  );
  const [announcements, setAnnouncements] = useState<SheetPengumuman[]>(() => bootCache?.announcements || []);
  const [templateFiles, setTemplateFiles] = useState<SheetContohFile[]>(() => bootCache?.templateFiles || []);
  const [beranda, setBeranda] = useState<PublicBerandaResponse | null>(() => bootCache?.beranda || null);
  const [berandaLoading, setBerandaLoading] = useState(() => !bootCache?.beranda);
  const [publicLoading, setPublicLoading] = useState(() => !bootCache);
  const [publicError, setPublicError] = useState('');

  const applyHashState = useCallback(
    (nextState: AppHashState, currentUser: PublicUserSession | null) => {
      const safe = resolveAuthorizedState(nextState, currentUser);
      if (safe.kind === 'wizard') {
        setWizardState((prev) => ({
          open: true,
          mode: safe.mode,
          serviceId: safe.serviceId,
          preselected:
            prev.preselected && prev.preselected.ID_LAYANAN === safe.serviceId
              ? prev.preselected
              : undefined,
        }));
        return;
      }

      setWizardState((w) => ({ ...w, open: false }));
      setRoute(safe.route as PublicRoute);
      if (safe.route === 'services') {
        setSelectedServiceId(safe.serviceId || null);
      } else {
        setSelectedServiceId(null);
      }
      if (safe.route === 'track') {
        setTrackPrefill(safe.ticketId || '');
      }
      if (safe.route === 'admin') {
        setAdminInitialTab((safe.adminTab as SidebarModule) || 'dashboard');
      }
    },
    []
  );

  const commitHashNavigation = useCallback(
    (nextState: AppHashState, options?: { replace?: boolean; scrollTop?: boolean; userOverride?: PublicUserSession | null }) => {
      const effectiveUser =
        options && 'userOverride' in options ? options.userOverride ?? null : userRef.current;
      const safe = resolveAuthorizedState(nextState, effectiveUser);
      const nextHash = buildHashFromState(safe);
      const nextUrl = `${window.location.pathname}${window.location.search}${nextHash}`;

      if (options?.replace) {
        window.history.replaceState({ siwargaInternal: true }, '', nextUrl);
      } else if (window.location.hash !== nextHash) {
        window.history.pushState({ siwargaInternal: true }, '', nextUrl);
        hasInternalHistoryRef.current = true;
      }

      applyHashState(safe, effectiveUser);
      if (options?.scrollTop !== false) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [applyHashState]
  );

  const loadPublicData = async (silent = false) => {
    if (!silent) {
      setPublicLoading(true);
      setBerandaLoading(true);
    }
    setPublicError('');
    try {
      const [svcRes, annRes, berandaRes, filesRes] = await Promise.all([
        apiFetch<{
          services: ServiceWithForm[];
          reportSections?: string[];
          reportSectionItems?: KelurahanSectionItem[];
        }>('/api/public/services'),
        apiFetch<{ announcements: SheetPengumuman[] }>('/api/public/announcements'),
        apiFetch<PublicBerandaResponse>('/api/public/beranda').catch(() => null),
        apiFetch<{ files: SheetContohFile[] }>('/api/public/template-files').catch(() => ({ files: [] })),
      ]);
      const nextServices = Array.isArray(svcRes?.services) ? svcRes.services : [];
      setServices(nextServices);
      let nextSectionItems = reportSectionItems;
      if (Array.isArray(svcRes?.reportSectionItems) && svcRes.reportSectionItems.length > 0) {
        nextSectionItems = normalizeKelurahanSectionItems(svcRes.reportSectionItems);
        setReportSectionItems(nextSectionItems);
        setReportSections(nextSectionItems.map((item) => item.nama));
      } else if (Array.isArray(svcRes?.reportSections) && svcRes.reportSections.length > 0) {
        nextSectionItems = normalizeKelurahanSectionItems(svcRes.reportSections);
        setReportSectionItems(nextSectionItems);
        setReportSections(nextSectionItems.map((item) => item.nama));
      } else {
        const secRes = await apiFetch<{
          sections?: string[];
          sectionItems?: KelurahanSectionItem[];
        }>('/api/public/report-sections').catch(() => null);
        if (Array.isArray(secRes?.sectionItems) && secRes.sectionItems.length > 0) {
          nextSectionItems = normalizeKelurahanSectionItems(secRes.sectionItems);
          setReportSectionItems(nextSectionItems);
          setReportSections(nextSectionItems.map((item) => item.nama));
        } else if (Array.isArray(secRes?.sections) && secRes.sections.length > 0) {
          nextSectionItems = normalizeKelurahanSectionItems(secRes.sections);
          setReportSectionItems(nextSectionItems);
          setReportSections(nextSectionItems.map((item) => item.nama));
        }
      }
      const nextAnnouncements = Array.isArray(annRes?.announcements) ? annRes.announcements : [];
      const nextFiles = Array.isArray(filesRes?.files) ? filesRes.files : [];
      setAnnouncements(nextAnnouncements);
      setTemplateFiles(nextFiles);
      if (berandaRes) setBeranda(berandaRes);
      if (nextServices.length > 0) {
        writePublicCache({
          services: nextServices,
          reportSectionItems: nextSectionItems,
          announcements: nextAnnouncements,
          templateFiles: nextFiles,
          beranda: berandaRes || beranda,
        });
      }
    } catch (err) {
      const msg = (err as Error).message || 'Gagal memuat data layanan dan pengumuman.';
      console.error('Gagal memuat data publik WARGA AMPEL:', err);
      if (!silent) {
        setPublicError(msg);
      }
    } finally {
      setPublicLoading(false);
      setBerandaLoading(false);
    }
  };

  useEffect(() => {
    loadPublicData(Boolean(bootCache));

    // Ensure initial URL has an explicit internal hash without breaking query params
    if (!window.location.hash || window.location.hash === '#' || window.location.hash === '#/') {
      const defaultHash = buildHashFromState(bootState);
      window.history.replaceState(
        { siwargaInternal: true },
        '',
        `${window.location.pathname}${window.location.search}${defaultHash}`
      );
    }

    const handlePopOrHashChange = () => {
      const parsed = parseHashToState(window.location.hash);
      const safe = resolveAuthorizedState(parsed, userRef.current);
      const safeHash = buildHashFromState(safe);
      if (window.location.hash !== safeHash) {
        window.history.replaceState(
          { siwargaInternal: true },
          '',
          `${window.location.pathname}${window.location.search}${safeHash}`
        );
      }
      applyHashState(safe, userRef.current);
      window.scrollTo({ top: 0, behavior: 'auto' });
    };

    window.addEventListener('popstate', handlePopOrHashChange);
    window.addEventListener('hashchange', handlePopOrHashChange);

    const token = getStoredToken();
    if (token) {
      apiFetch<{ user: PublicUserSession }>('/api/auth/me')
        .then((res) => {
          if (res?.user) {
            setUser(res.user);
            userRef.current = res.user;
            persistAuth(token, res.user);
          }
        })
        .catch(() => {
          clearAuth();
          setUser(null);
          userRef.current = null;
          const current = parseHashToState(window.location.hash);
          if (
            current.kind === 'route' &&
            (current.route === 'admin' || current.route === 'citizen-dashboard')
          ) {
            commitHashNavigation({ kind: 'route', route: 'home' }, { replace: true, userOverride: null });
          }
        });
    }

    return () => {
      window.removeEventListener('popstate', handlePopOrHashChange);
      window.removeEventListener('hashchange', handlePopOrHashChange);
    };
  }, []);

  const handleNavigate = (nextRoute: PublicRoute) => {
    if (nextRoute === 'admin' && (!user || user.role === 'WARGA')) {
      setShowAuthModal(true);
      return;
    }
    if (nextRoute === 'services') {
      setServiceCatalogGroup('ALL');
      setServicesResetNonce((n) => n + 1);
      commitHashNavigation({ kind: 'route', route: 'services', serviceId: undefined });
      return;
    }
    if (nextRoute === 'admin') {
      commitHashNavigation({ kind: 'route', route: 'admin', adminTab: 'dashboard' });
      return;
    }
    commitHashNavigation({ kind: 'route', route: nextRoute });
  };

  const handleStartWizard = (mode: WizardEntryMode, preselected?: ServiceWithForm) => {
    setWizardState({
      open: true,
      mode,
      preselected,
      serviceId: preselected?.ID_LAYANAN,
    });
    const nextHash = buildHashFromState({
      kind: 'wizard',
      mode,
      serviceId: preselected?.ID_LAYANAN,
    });
    if (window.location.hash !== nextHash) {
      window.history.pushState(
        { siwargaInternal: true },
        '',
        `${window.location.pathname}${window.location.search}${nextHash}`
      );
      hasInternalHistoryRef.current = true;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleWizardCancel = () => {
    if (hasInternalHistoryRef.current) {
      window.history.back();
      return;
    }
    const fallbackRoute: PublicRoute = user?.role === 'WARGA' ? 'citizen-dashboard' : 'home';
    commitHashNavigation({ kind: 'route', route: fallbackRoute });
  };

  const handleAuthSuccess = (authedUser: PublicUserSession) => {
    setUser(authedUser);
    userRef.current = authedUser;
    setShowAuthModal(false);
    const targetRoute: PublicRoute = authedUser.role === 'WARGA' ? 'citizen-dashboard' : 'admin';
    commitHashNavigation(
      { kind: 'route', route: targetRoute, adminTab: targetRoute === 'admin' ? 'dashboard' : undefined },
      { userOverride: authedUser }
    );
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleLogout = () => {
    clearAuth();
    setUser(null);
    userRef.current = null;
    commitHashNavigation({ kind: 'route', route: 'home' }, { userOverride: null });
  };

  const resolvedWizardPreselected =
    wizardState.preselected ||
    (wizardState.serviceId ? services.find((s) => s.ID_LAYANAN === wizardState.serviceId) : undefined);

  const viewTransitionKey = wizardState.open
    ? `wizard-${wizardState.mode}`
    : route === 'services' && selectedServiceId
    ? `services-${selectedServiceId}`
    : route;
  const showVantaAmbient = route !== 'admin' || wizardState.open;

  return (
    <AppErrorBoundary>
      <MotionConfig reducedMotion="user">
        <div className="relative min-h-screen flex flex-col bg-slate-50 text-slate-900">
          {showVantaAmbient && (
            <div className="no-print fixed inset-0 z-0 pointer-events-none" aria-hidden="true">
              <VantaBackdrop effect="fog" variant="ambient-light" className="w-full h-full" />
            </div>
          )}

          <div className="relative z-10 min-h-screen flex flex-col">
            <Navbar
              activeRoute={route}
              onNavigate={handleNavigate}
              user={user}
              onOpenAuth={() => setShowAuthModal(true)}
              onLogout={handleLogout}
              isAndroid={isAndroid}
            />

            <div className="flex-1">
              <AnimatePresence mode="wait">
                <motion.div
                  key={viewTransitionKey}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.12, ease: [0.16, 1, 0.3, 1] }}
                >
                  <Suspense fallback={<RouteLoadingFallback />}>
            {wizardState.open ? (
              <ReportWizard
                mode={wizardState.mode}
                services={services}
                reportSections={reportSections}
                reportSectionItems={reportSectionItems}
                preselectedService={resolvedWizardPreselected}
                user={user}
                onCancel={handleWizardCancel}
                onTrackTicket={(ticketId) => {
                  commitHashNavigation({ kind: 'route', route: 'track', ticketId });
                }}
                onGoAdministrasiServices={() => {
                  setServiceCatalogGroup('C. Administrasi');
                  setServicesResetNonce((n) => n + 1);
                  commitHashNavigation({ kind: 'route', route: 'services', serviceId: undefined });
                }}
              />
            ) : route === 'track' ? (
              <TrackReportView key={trackPrefill} initialTicketId={trackPrefill} />
            ) : route === 'struktur' ? (
              <OrgPublicPortal />
            ) : route === 'cek-gakin' ? (
              <CekKeluargaMiskinView
                isAndroid={isAndroid}
                onStartBantuan={() => handleStartWizard('bantuan')}
              />
            ) : route === 'sayang-warga' ? (
              <SayangWargaView isAndroid={isAndroid} />
            ) : route === 'citizen-dashboard' && user ? (
              <CitizenDashboard
                user={user}
                templateFiles={templateFiles}
                onNewReport={() => handleStartWizard('pengaduan')}
                onGoServices={() => handleNavigate('services')}
              />
            ) : route === 'admin' && user && user.role !== 'WARGA' ? (
              <AdminDashboard
                user={user}
                initialTab={adminInitialTab}
                onTabChange={(tab) => {
                  commitHashNavigation(
                    { kind: 'route', route: 'admin', adminTab: tab },
                    { scrollTop: false }
                  );
                }}
                onServicesChanged={loadPublicData}
              />
            ) : (
              <CitizenHome
                services={services}
                announcements={announcements}
                templateFiles={templateFiles}
                beranda={beranda}
                berandaLoading={berandaLoading}
                loading={publicLoading}
                loadError={publicError}
                onRetry={loadPublicData}
                isAndroid={isAndroid}
                activeSection={
                  route === 'services'
                    ? 'services'
                    : route === 'announcements'
                    ? 'announcements'
                    : 'home'
                }
                selectedServiceId={selectedServiceId}
                onSelectServiceForForms={(svc) => {
                  if (svc) {
                    commitHashNavigation({
                      kind: 'route',
                      route: 'services',
                      serviceId: svc.ID_LAYANAN,
                    });
                  } else if (hasInternalHistoryRef.current) {
                    window.history.back();
                  } else {
                    commitHashNavigation({
                      kind: 'route',
                      route: 'services',
                      serviceId: undefined,
                    });
                  }
                }}
                onStartWizard={handleStartWizard}
                onGoTrack={() => handleNavigate('track')}
                onGoAllAnnouncements={() => handleNavigate('announcements')}
                onGoAllServices={(initialGroup) => {
                  setServiceCatalogGroup(initialGroup || 'ALL');
                  setServicesResetNonce((n) => n + 1);
                  commitHashNavigation({ kind: 'route', route: 'services', serviceId: undefined });
                }}
                onGoStruktur={() => handleNavigate('struktur')}
                servicesResetNonce={servicesResetNonce}
                preferredServiceGroup={serviceCatalogGroup}
              />
            )}
                  </Suspense>
                </motion.div>
              </AnimatePresence>
            </div>

            {/* 7. FOOTER KONTAK KANTOR KELURAHAN & JAM LAYANAN */}
            <footer
              className={`no-print bg-white/90 backdrop-blur-md border-t border-slate-200/80 pt-10 ${
                isAndroid ? 'pb-28' : 'pb-24'
              } ${(route === 'cek-gakin' || route === 'sayang-warga') && !wizardState.open ? '' : 'mt-14'}`}
            >
          <div className="max-w-7xl mx-auto px-4 sm:px-8 grid grid-cols-1 md:grid-cols-12 gap-8 text-sm text-slate-600">
            <div className="md:col-span-5 space-y-2">
              <div className="flex items-center gap-2.5">
                <img
                  src="./assets/aistudio/Logo_Warga_Ampel_APK1_f311ff60.png"
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 object-cover object-center rounded-lg bg-white shrink-0"
                />
                <p className="font-display font-bold text-base text-[#0F2942]">
                  {beranda?.footer?.namaKantor || 'Balai Kelurahan Ampel'}
                </p>
              </div>
              <p className="text-slate-600 flex items-start gap-2 leading-relaxed">
                <MapPin className="w-4 h-4 text-[#0B6E4F] shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  {beranda?.footer?.alamat || 'Jl. Raya Kelurahan Ampel No. 01, Kecamatan Wuluhan, Kabupaten Jember'}
                </span>
              </p>
            </div>
            <div className="md:col-span-4 space-y-2">
              <p className="font-semibold text-[#0F2942] flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#0B6E4F] shrink-0" aria-hidden="true" />
                <span>Jam Layanan Kantor</span>
              </p>
              <p className="text-slate-600 leading-relaxed">
                {beranda?.footer?.jamLayanan || 'Senin–Jumat, 08.00–14.30 WIB (Portal online aktif 24 jam)'}
              </p>
            </div>
            <div className="md:col-span-3 space-y-2">
              <p className="font-semibold text-[#0F2942]">Kontak Pelayanan</p>
              <p className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-[#0B6E4F] shrink-0" aria-hidden="true" />
                <span className="tabular-nums">{beranda?.footer?.telepon || '(0336) 621-104 / 0811-0000-0003'}</span>
              </p>
              <p className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#0B6E4F] shrink-0" aria-hidden="true" />
                <span>{beranda?.footer?.email || 'pelayanan@ampel.kelurahan.id'}</span>
              </p>
            </div>
          </div>
          <div className="max-w-7xl mx-auto px-4 sm:px-8 mt-8 pt-6 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
            <p>WARGA AMPEL — Sistem Informasi Pelayanan &amp; Kegiatan Warga Kelurahan Ampel</p>
            <div className="flex flex-wrap items-center gap-5">
              <button type="button" onClick={() => handleNavigate('services')} className="hover:text-[#0B6E4F] transition-colors cursor-pointer">
                Layanan
              </button>
              <button type="button" onClick={() => handleNavigate('track')} className="hover:text-[#0B6E4F] transition-colors cursor-pointer">
                Cek Laporan
              </button>
              <button type="button" onClick={() => handleNavigate('struktur')} className="hover:text-[#0B6E4F] transition-colors cursor-pointer">
                Struktur Organisasi
              </button>
            </div>
          </div>
        </footer>

            <AnimatePresence>
              {showAuthModal && (
                <Suspense fallback={null}>
                  <AuthModal
                    onClose={() => setShowAuthModal(false)}
                    onSuccess={handleAuthSuccess}
                  />
                </Suspense>
              )}
            </AnimatePresence>
          </div>
        </div>
      </MotionConfig>
    </AppErrorBoundary>
  );
}
