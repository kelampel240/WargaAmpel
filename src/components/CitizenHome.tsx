import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Calendar,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  FileDown,
  FileText,
  HandHeart,
  Megaphone,
  PlayCircle,
  SearchCheck,
  Users,
  X,
} from 'lucide-react';
import {
  ProgramStatus,
  PublicBerandaResponse,
  ServiceGroup,
  ServiceWithForm,
  SheetContohFile,
  SheetGaleri,
  SheetPengumuman,
  SheetProgram,
} from '../shared/types';
import { formatTanggalIndo } from '../lib/api';
import { VantaBackdrop } from './VantaBackdrop';

gsap.registerPlugin(ScrollTrigger);

const ServiceFormDownloadView = lazy(() =>
  import('./ServiceFormDownloadView').then((m) => ({ default: m.ServiceFormDownloadView }))
);

import heroFallbackImg from '../assets/images/hero_desa_ampel_1795122998295.jpg';
import kerjaBaktiFallbackImg from '../assets/images/program_kerja_bakti_1795123000265.jpg';
import posyanduFallbackImg from '../assets/images/program_posyandu_sehat_1795123000134.jpg';
import umkmFallbackImg from '../assets/images/program_umkm_desa_1795122999705.jpg';

const BUNDLED_IMAGE_MAP: Record<string, string> = {
  '/src/assets/images/hero_desa_ampel_1795122998295.jpg': heroFallbackImg,
  '/src/assets/images/program_kerja_bakti_1795123000265.jpg': kerjaBaktiFallbackImg,
  '/src/assets/images/program_posyandu_sehat_1795123000134.jpg': posyanduFallbackImg,
  '/src/assets/images/program_umkm_desa_1795122999705.jpg': umkmFallbackImg,
};

function resolveBerandaImageUrl(url?: string, defaultFallback?: string): string {
  const clean = String(url || '').trim();
  if (!clean) return defaultFallback || '';
  if (BUNDLED_IMAGE_MAP[clean]) return BUNDLED_IMAGE_MAP[clean];
  return clean;
}

export type WizardEntryMode = 'pengaduan' | 'bantuan' | 'administrasi' | 'tidak-tahu';

interface CitizenHomeProps {
  services: ServiceWithForm[];
  announcements: SheetPengumuman[];
  templateFiles?: SheetContohFile[];
  beranda?: PublicBerandaResponse | null;
  berandaLoading?: boolean;
  loading?: boolean;
  loadError?: string;
  onRetry?: () => void;
  onStartWizard: (mode: WizardEntryMode, preselectedService?: ServiceWithForm) => void;
  onGoTrack: () => void;
  onGoAllAnnouncements: () => void;
  onGoAllServices?: (initialGroup?: ServiceGroup | 'ALL') => void;
  onGoStruktur?: () => void;
  activeSection?: 'home' | 'services' | 'announcements';
  servicesResetNonce?: number;
  preferredServiceGroup?: ServiceGroup | 'ALL';
  selectedServiceId?: string | null;
  onSelectServiceForForms?: (svc: ServiceWithForm | null) => void;
  isAndroid?: boolean;
}

const BerandaImageFrame: React.FC<{
  src: string;
  alt: string;
  fallbackTitle: string;
  className?: string;
  imgClassName?: string;
  eager?: boolean;
}> = ({
  src,
  alt,
  fallbackTitle,
  className = '',
  imgClassName = 'w-full h-full object-cover',
  eager = false,
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`bg-gradient-to-br from-[#0F2942] via-[#134E5E] to-[#0B6E4F] flex flex-col items-center justify-center p-6 text-center text-white ${className}`}
      >
        <Camera className="w-8 h-8 text-emerald-200 mb-2" aria-hidden="true" />
        <p className="font-display font-bold text-sm leading-snug line-clamp-2">{fallbackTitle}</p>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={imgClassName}
    />
  );
};

export const CitizenHome: React.FC<CitizenHomeProps> = ({
  services = [],
  announcements = [],
  templateFiles = [],
  beranda = null,
  berandaLoading = false,
  loading = false,
  loadError = '',
  onRetry,
  onStartWizard,
  onGoTrack,
  onGoAllAnnouncements,
  onGoAllServices,
  onGoStruktur,
  activeSection = 'home',
  servicesResetNonce = 0,
  preferredServiceGroup = 'ALL',
  selectedServiceId,
  onSelectServiceForForms,
  isAndroid = false,
}) => {
  const [selectedGroup, setSelectedGroup] = useState<ServiceGroup | 'ALL'>(preferredServiceGroup);
  const [localSelectedServiceId, setLocalSelectedServiceId] = useState<string | null>(null);
  const [programFilter, setProgramFilter] = useState<ProgramStatus | 'SEMUA'>('SEMUA');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const homeScopeRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setLocalSelectedServiceId(null);
    setSelectedGroup(preferredServiceGroup || 'ALL');
  }, [activeSection, servicesResetNonce, preferredServiceGroup]);

  const safeServices = Array.isArray(services) ? services : [];
  const effectiveSelectedServiceId =
    onSelectServiceForForms !== undefined ? selectedServiceId || null : localSelectedServiceId;
  const selectedServiceForForms = useMemo(
    () =>
      effectiveSelectedServiceId
        ? safeServices.find((s) => s.ID_LAYANAN === effectiveSelectedServiceId) || null
        : null,
    [effectiveSelectedServiceId, safeServices]
  );

  const selectService = (svc: ServiceWithForm | null) => {
    if (onSelectServiceForForms) {
      onSelectServiceForForms(svc);
    } else {
      setLocalSelectedServiceId(svc ? svc.ID_LAYANAN : null);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const safeAnnouncements = Array.isArray(announcements) ? announcements : [];
  const groups = Array.from(new Set(safeServices.map((s) => s.KATEGORI_GRUP)));
  const filteredServices =
    selectedGroup === 'ALL'
      ? safeServices
      : safeServices.filter((s) => s.KATEGORI_GRUP === selectedGroup);

  const programs: SheetProgram[] = useMemo(() => {
    const raw = Array.isArray(beranda?.program) ? beranda.program : [];
    return raw;
  }, [beranda]);

  const filteredPrograms = useMemo(() => {
    if (programFilter === 'SEMUA') return programs;
    return programs.filter((p) => p.STATUS === programFilter);
  }, [programs, programFilter]);

  const galeriList: SheetGaleri[] = useMemo(() => {
    return Array.isArray(beranda?.galeri) ? beranda.galeri : [];
  }, [beranda]);

  const topAnnouncements = useMemo(() => {
    if (Array.isArray(beranda?.pengumuman) && beranda.pengumuman.length > 0) {
      return beranda.pengumuman.slice(0, 3);
    }
    return safeAnnouncements.slice(0, 3);
  }, [beranda, safeAnnouncements]);

  const isLoadingHome = (berandaLoading || loading) && !beranda;

  useEffect(() => {
    if (activeSection !== 'home' || isLoadingHome) return;
    const scope = homeScopeRef.current;
    if (!scope || typeof window === 'undefined') return;

    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const ctx = gsap.context(() => {
      const heroEls = scope.querySelectorAll<HTMLElement>('[data-gsap="hero-card"]');
      if (heroEls.length > 0) {
        gsap.fromTo(
          heroEls,
          { y: 16, opacity: 0.2 },
          {
            y: 0,
            opacity: 1,
            duration: 0.48,
            stagger: 0.08,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
          }
        );
      }

      const foldThreshold = window.innerHeight * 0.92;
      const revealBlocks = Array.from(
        scope.querySelectorAll<HTMLElement>('[data-gsap="reveal-block"]')
      ).filter((el) => el.getBoundingClientRect().top > foldThreshold);

      if (revealBlocks.length > 0) {
        gsap.set(revealBlocks, { y: 22, opacity: 0 });
        ScrollTrigger.batch(revealBlocks, {
          start: 'top 90%',
          once: true,
          onEnter: (batch) => {
            gsap.to(batch, {
              y: 0,
              opacity: 1,
              duration: 0.52,
              stagger: 0.08,
              ease: 'power3.out',
              clearProps: 'transform,opacity',
              overwrite: true,
            });
          },
        });
      }

      const staggerCards = Array.from(
        scope.querySelectorAll<HTMLElement>('[data-gsap="stagger-card"]')
      ).filter((el) => el.getBoundingClientRect().top > foldThreshold);

      if (staggerCards.length > 0) {
        gsap.set(staggerCards, { y: 18, opacity: 0 });
        ScrollTrigger.batch(staggerCards, {
          start: 'top 92%',
          once: true,
          onEnter: (batch) => {
            gsap.to(batch, {
              y: 0,
              opacity: 1,
              duration: 0.45,
              stagger: 0.055,
              ease: 'power2.out',
              clearProps: 'transform,opacity',
              overwrite: true,
            });
          },
        });
      }

      const statCounters = scope.querySelectorAll<HTMLElement>('[data-gsap-count]');
      statCounters.forEach((el) => {
        const target = Number(el.dataset.gsapCount || 0);
        if (!Number.isFinite(target) || target <= 0) return;
        const counterObj = { val: 0 };
        gsap.to(counterObj, {
          val: target,
          duration: 0.85,
          ease: 'power2.out',
          scrollTrigger: {
            trigger: el,
            start: 'top 94%',
            once: true,
          },
          onUpdate: () => {
            el.textContent = String(Math.round(counterObj.val));
          },
        });
      });

      ScrollTrigger.refresh();
    }, scope);

    return () => ctx.revert();
  }, [activeSection, isAndroid, isLoadingHome, beranda?.stats?.programBerjalan, beranda?.stats?.pengaduanSelesaiBulanIni, beranda?.stats?.totalProgram]);

  useEffect(() => {
    if (lightboxIndex === null) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIndex(null);
      if (e.key === 'ArrowRight' && galeriList.length > 1) {
        setLightboxIndex((prev) => (prev === null ? null : (prev + 1) % galeriList.length));
      }
      if (e.key === 'ArrowLeft' && galeriList.length > 1) {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev - 1 + galeriList.length) % galeriList.length
        );
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [lightboxIndex, galeriList.length]);

  // --------------------------------------------------------------------------
  // PRESERVED VIEW: DAFTAR LAYANAN (/services) -> FORM DOWNLOAD & KANTOR VIEW
  // --------------------------------------------------------------------------
  if (activeSection === 'services') {
    if (selectedServiceForForms) {
      return (
        <Suspense fallback={<div className="p-10 text-center text-sm text-slate-600">Memuat formulir layanan...</div>}>
          <ServiceFormDownloadView
            service={selectedServiceForForms}
            footer={beranda?.footer}
            templateFiles={templateFiles}
            onBack={() => selectService(null)}
          />
        </Suspense>
      );
    }

    return (
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="mb-8">
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0F2942] text-balance">
            Layanan Kelurahan Ampel
          </h1>
          <p className="mt-2 text-base sm:text-lg text-slate-700 max-w-2xl">
            Pilih layanan yang Anda butuhkan untuk melihat persyaratan serta mengunduh formulir yang diajukan di Kantor Kelurahan Ampel.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 mb-6">
          <button
            type="button"
            onClick={() => setSelectedGroup('ALL')}
            className={`relative px-4 py-2.5 text-sm font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedGroup === 'ALL'
                ? 'text-white border-[#0F2942]'
                : 'bg-white/90 text-slate-700 border-slate-300 hover:bg-slate-100'
            }`}
          >
            {selectedGroup === 'ALL' && (
              <motion.span
                layoutId="services-filter-pill"
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                className="absolute inset-0 rounded-lg bg-[#0F2942]"
              />
            )}
            <span className="relative z-10">Semua Layanan ({services.length})</span>
          </button>
          {groups.map((grp) => (
            <button
              key={grp}
              type="button"
              onClick={() => setSelectedGroup(grp)}
              className={`relative px-4 py-2.5 text-sm font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedGroup === grp
                  ? 'text-white border-[#0B6E4F]'
                  : 'bg-white/90 text-slate-700 border-slate-300 hover:bg-slate-100'
              }`}
            >
              {selectedGroup === grp && (
                <motion.span
                  layoutId="services-filter-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-lg bg-[#0B6E4F]"
                />
              )}
              <span className="relative z-10">{grp}</span>
            </button>
          ))}
        </div>

        {selectedGroup === 'C. Administrasi' && (
          <div className="mb-6 bg-emerald-50/90 backdrop-blur-sm border border-emerald-200 rounded-xl p-4 sm:p-5 flex items-start gap-3.5">
            <Building2 className="w-5 h-5 text-[#0B6E4F] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-display text-base font-bold text-[#0F2942]">
                Ketentuan Pengajuan Layanan C. Administrasi
              </p>
              <p className="text-sm text-slate-700 leading-relaxed">
                Semua pengajuan yang ada di layanan <span className="font-semibold text-[#0F2942]">C. Administrasi</span> hanya dapat dilakukan pada{' '}
                <span className="font-semibold text-[#0F2942]">Kantor Kelurahan Ampel</span>, melalui{' '}
                <span className="font-semibold text-[#0F2942]">Petugas Balai RW</span>, atau secara mandiri melalui aplikasi{' '}
                <span className="font-semibold text-[#0F2942]">KLAMPID</span>. Silakan pilih layanan di bawah untuk melihat{' '}
                <span className="font-semibold text-[#0B6E4F]">persyaratan yang dibutuhkan untuk kelurahan</span>.
              </p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredServices.map((svc) => {
            const isLayananC = svc.KATEGORI_GRUP === 'C. Administrasi';
            const cleanPjName = String(svc.NAMA_PETUGAS_PJ || '').replace(
              /Desa Ampel/gi,
              'Kelurahan Ampel'
            );
            return (
              <motion.div
                key={svc.ID_LAYANAN}
                whileHover={{ y: -3, transition: { type: 'spring', stiffness: 360, damping: 24 } }}
                className="bg-white/92 backdrop-blur-sm border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-4 hover:border-[#0B6E4F] transition-colors"
              >
                <div>
                  <p className="text-sm font-medium text-slate-500">
                    {svc.KATEGORI_GRUP} · PJ: {cleanPjName}
                  </p>
                  <h2 className="mt-1.5 font-display text-xl font-bold text-slate-900">
                    {svc.NAMA_LAYANAN}
                  </h2>
                  <p className="mt-2 text-base text-slate-700 leading-relaxed">
                    {svc.DESKRIPSI}
                  </p>
                  <p className="mt-3 text-sm text-slate-600">
                    Persyaratan: <span className="font-medium text-slate-800">{svc.PERSYARATAN_DOKUMEN || 'Opsional'}</span>
                  </p>
                  {isLayananC && (
                    <p className="mt-3 p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 leading-relaxed">
                      Pengajuan hanya dilakukan di <span className="font-semibold text-[#0F2942]">Kantor Kelurahan Ampel</span>,{' '}
                      <span className="font-semibold text-[#0F2942]">Petugas Balai RW</span>, atau aplikasi{' '}
                      <span className="font-semibold text-[#0F2942]">KLAMPID</span> secara mandiri.
                    </p>
                  )}
                </div>
                <motion.button
                  whileTap={{ scale: 0.98 }}
                  type="button"
                  onClick={() => selectService(svc)}
                  className="w-full py-3 px-4 bg-[#0B6E4F] text-white text-sm sm:text-base font-semibold rounded-lg hover:bg-[#08553d] transition-colors flex items-center justify-center gap-2 text-center cursor-pointer"
                >
                  <span>
                    {isLayananC
                      ? 'Persyaratan yang Dibutuhkan untuk Kelurahan'
                      : 'Ajukan Layanan Ini'}
                  </span>
                  <ArrowRight className="w-5 h-5 shrink-0" aria-hidden="true" />
                </motion.button>
              </motion.div>
            );
          })}
        </div>

        {/* Public Contoh File Download Center for Akun Warga & Akun Orang Awam */}
        <section
          aria-labelledby="contoh-file-publik-heading"
          className="mt-12 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-[#0B6E4F]">
                Terbuka untuk Akun Warga &amp; Masyarakat Umum (Tanpa Login)
              </p>
              <h2
                id="contoh-file-publik-heading"
                className="mt-1 font-display text-2xl font-bold text-[#0F2942] flex items-center gap-2.5"
              >
                <FileDown className="w-6 h-6 text-[#0B6E4F]" aria-hidden="true" />
                <span>Contoh File &amp; Blangko Resmi Kelurahan Ampel</span>
              </h2>
              <p className="mt-1 text-sm sm:text-base text-slate-600 max-w-2xl">
                Unduh contoh pengisian surat, blangko PDF, Word, atau dokumen panduan yang disediakan resmi oleh pengelola Kelurahan Ampel.
              </p>
            </div>
          </div>

          {templateFiles.filter((f) => f.AKTIF !== false).length === 0 ? (
            <div className="p-6 border border-dashed border-slate-300 rounded-xl bg-slate-50 text-sm text-slate-600">
              Belum ada contoh file tambahan yang diterbitkan pengelola kelurahan. Anda tetap dapat mengunduh formulir bawaan masing-masing layanan dengan menekan tombol{' '}
              <span className="font-semibold text-[#0F2942]">Ajukan Layanan Ini</span> di atas.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {templateFiles
                .filter((f) => f.AKTIF !== false)
                .map((file) => {
                  const kb =
                    Number(file.UKURAN_BYTES) > 0
                      ? Number(file.UKURAN_BYTES) >= 1024 * 1024
                        ? `${(Number(file.UKURAN_BYTES) / (1024 * 1024)).toFixed(2)} MB`
                        : `${Math.max(1, Math.round(Number(file.UKURAN_BYTES) / 1024))} KB`
                      : 'Tautan';
                  return (
                    <article
                      key={file.ID_FILE}
                      className="border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-[#0B6E4F] transition-colors"
                    >
                      <div>
                        <p className="font-mono text-xs font-semibold text-[#0B6E4F]">
                          {file.NAMA_LAYANAN || 'Semua Layanan / Umum'} · {kb}
                        </p>
                        <h3 className="mt-1 font-display text-lg font-bold text-[#0F2942]">
                          {file.JUDUL_FILE}
                        </h3>
                        {file.KETERANGAN && (
                          <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                            {file.KETERANGAN}
                          </p>
                        )}
                        {file.NAMA_FILE_ASLI && (
                          <p className="mt-2 font-mono text-xs text-slate-500 truncate">
                            {file.NAMA_FILE_ASLI}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                        <a
                          href={file.FILE_URL}
                          download={file.NAMA_FILE_ASLI || undefined}
                          target="_blank"
                          rel="noreferrer"
                          className="px-4 py-2 bg-[#0B6E4F] hover:bg-[#08553d] text-white text-sm font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                        >
                          <Download className="w-4 h-4" aria-hidden="true" />
                          <span>Unduh Contoh File</span>
                        </a>
                        {file.PREVIEW_URL && file.PREVIEW_URL !== file.FILE_URL && (
                          <a
                            href={file.PREVIEW_URL}
                            target="_blank"
                            rel="noreferrer"
                            className="px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-[#0F2942] text-sm font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                          >
                            <ExternalLink className="w-4 h-4" aria-hidden="true" />
                            <span>Pratinjau</span>
                          </a>
                        )}
                      </div>
                    </article>
                  );
                })}
            </div>
          )}
        </section>
      </main>
    );
  }

  // --------------------------------------------------------------------------
  // PRESERVED VIEW: SEMUA PENGUMUMAN (/announcements)
  // --------------------------------------------------------------------------
  if (activeSection === 'announcements') {
    return (
      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="mb-8">
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0F2942] text-balance">
            Informasi &amp; Pengumuman Kelurahan Ampel
          </h1>
          <p className="mt-2 text-base sm:text-lg text-slate-700">
            Kabar resmi pelayanan, jadwal bantuan sosial, dan kegiatan masyarakat dari Pemerintah Kelurahan Ampel.
          </p>
        </div>

        <div className="space-y-5">
          {announcements.map((item) => (
            <article
              key={item.ID_PENGUMUMAN}
              className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8"
            >
              <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
                <span className="font-semibold text-[#0B6E4F]">{item.KATEGORI}</span>
                <span aria-hidden="true">·</span>
                <span>{formatTanggalIndo(item.TANGGAL_TERBIT)}</span>
                <span aria-hidden="true">·</span>
                <span>{item.PENULIS}</span>
              </div>
              <h2 className="mt-2 font-display text-2xl font-bold text-slate-900">
                {item.JUDUL}
              </h2>
              <p className="mt-3 text-base text-slate-700 leading-relaxed whitespace-pre-line">
                {item.ISI}
              </p>
            </article>
          ))}
        </div>
      </main>
    );
  }

  // --------------------------------------------------------------------------
  // NEW BERANDA WARGA AMPEL (7 SECTIONS)
  // --------------------------------------------------------------------------
  const heroTitle = beranda?.banner?.JUDUL || 'WARGA AMPEL';
  const heroSambutan =
    beranda?.banner?.KALIMAT_SAMBUTAN ||
    'Ikuti program kegiatan kelurahan, cek kabar terbaru kelurahan, atau sampaikan kebutuhan layanan Anda secara mudah.';
  const heroImgSrc = resolveBerandaImageUrl(beranda?.banner?.GAMBAR_URL, heroFallbackImg);

  const activeLightboxItem = lightboxIndex !== null ? galeriList[lightboxIndex] : null;

  const scrollToProgram = () => {
    const el = document.getElementById('program-kelurahan');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const lightboxModal = (
    <AnimatePresence>
      {activeLightboxItem && lightboxIndex !== null && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={`Foto kegiatan: ${activeLightboxItem.JUDUL}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setLightboxIndex(null)}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            className="relative max-w-4xl w-full bg-white rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
              <div>
                <h3 className="font-display font-bold text-base sm:text-lg text-[#0F2942]">
                  {activeLightboxItem.JUDUL}
                </h3>
                <p className="text-xs text-slate-500 tabular-nums">
                  {formatTanggalIndo(activeLightboxItem.TANGGAL)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxIndex(null)}
                aria-label="Tutup perbesaran foto"
                className="min-w-[44px] min-h-[44px] p-2 rounded-lg text-slate-600 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="relative bg-slate-950 flex items-center justify-center max-h-[70vh] overflow-hidden">
              <BerandaImageFrame
                src={resolveBerandaImageUrl(activeLightboxItem.FOTO_URL, kerjaBaktiFallbackImg)}
                alt={activeLightboxItem.JUDUL}
                fallbackTitle={activeLightboxItem.JUDUL}
                className="w-full h-[55vh]"
                imgClassName="max-h-[70vh] w-auto object-contain"
              />
              {galeriList.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Foto sebelumnya"
                    onClick={() =>
                      setLightboxIndex((lightboxIndex - 1 + galeriList.length) % galeriList.length)
                    }
                    className="absolute left-3 min-w-[44px] min-h-[44px] p-2.5 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="Foto berikutnya"
                    onClick={() => setLightboxIndex((lightboxIndex + 1) % galeriList.length)}
                    className="absolute right-3 min-w-[44px] min-h-[44px] p-2.5 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" aria-hidden="true" />
                  </button>
                </>
              )}
            </div>

            {activeLightboxItem.KETERANGAN && (
              <div className="px-5 py-4 text-sm text-slate-700 bg-slate-50">
                {activeLightboxItem.KETERANGAN}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  // --------------------------------------------------------------------------
  // VERSI ANDROID MOBILE APP FEED
  // --------------------------------------------------------------------------
  if (isAndroid) {
    return (
      <main ref={homeScopeRef} className="max-w-lg mx-auto px-4 pt-3 pb-6 space-y-6">
        {loadError && (
          <div
            role="alert"
            className="p-3.5 bg-rose-50 border border-rose-300 rounded-2xl flex items-center justify-between gap-3"
          >
            <p className="text-xs font-medium text-rose-900">{loadError}</p>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="min-h-[40px] px-3 py-1.5 bg-rose-700 text-white text-xs font-bold rounded-xl shrink-0 cursor-pointer"
              >
                Muat Ulang
              </button>
            )}
          </div>
        )}

        {/* 1. COMPACT APP HERO CARD */}
        <section aria-labelledby="android-hero-heading">
          {isLoadingHome ? (
            <div className="h-[340px] rounded-3xl bg-slate-200 animate-pulse border border-slate-200" />
          ) : (
            <div
              data-gsap="hero-card"
              className="bg-white/92 backdrop-blur-md border border-slate-200/90 rounded-3xl overflow-hidden shadow-[0_12px_30px_-18px_rgba(15,41,66,0.22)]"
            >
              <div className="relative aspect-[16/9] bg-[#0F2942]">
                <BerandaImageFrame
                  src={heroImgSrc}
                  alt="Suasana Balai Kelurahan Ampel dan kegiatan masyarakat"
                  fallbackTitle={heroTitle}
                  className="w-full h-full"
                  imgClassName="w-full h-full object-cover"
                  eager
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#0F2942]/80 via-[#0F2942]/20 to-transparent"
                />
                <div className="absolute inset-x-0 bottom-0 p-4 text-white">
                  <p className="text-[11px] font-semibold text-emerald-200">
                    Portal Resmi Warga · Kelurahan Ampel
                  </p>
                  <h1
                    id="android-hero-heading"
                    className="mt-0.5 font-display text-2xl font-extrabold tracking-tight leading-tight"
                  >
                    {heroTitle}
                  </h1>
                </div>
              </div>

              <div className="p-4 space-y-4">
                <p className="text-sm text-slate-600 leading-relaxed line-clamp-3">
                  {heroSambutan}
                </p>

                <div className="grid grid-cols-1 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (onGoAllServices) {
                        onGoAllServices();
                      } else {
                        const el = document.getElementById('layanan-warga');
                        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }
                    }}
                    className="w-full h-12 px-5 bg-[#0B6E4F] active:bg-[#08553d] text-white text-sm font-semibold rounded-2xl inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <span>Layanan Kelurahan</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={scrollToProgram}
                    className="w-full min-h-[44px] px-4 bg-slate-100 active:bg-slate-200 text-[#0F2942] text-sm font-semibold rounded-2xl inline-flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <span>Lihat Program Kelurahan</span>
                  </button>
                </div>

                <p className="pt-2 border-t border-slate-100 text-xs text-slate-500 leading-snug tabular-nums">
                  {beranda?.footer?.namaKantor || 'Balai Kelurahan Ampel'} ·{' '}
                  {beranda?.footer?.jamLayanan || 'Senin–Jumat, 08.00–14.30 WIB'}
                </p>
              </div>
            </div>
          )}
        </section>

        {/* 2. AKSI CEPAT WARGA (2x2 TOUCH GRID) */}
        <section id="layanan-warga" aria-labelledby="android-layanan-heading" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 id="android-layanan-heading" className="font-display text-lg font-bold text-[#0F2942]">
              Aksi Cepat Warga
            </h2>
            {onGoAllServices && (
              <button
                type="button"
                onClick={() => onGoAllServices('ALL')}
                className="min-h-[44px] px-2 inline-flex items-center gap-1 text-xs font-semibold text-[#0B6E4F] cursor-pointer"
              >
                <span>Semua ({safeServices.length})</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <motion.button
              type="button"
              onClick={() => onStartWizard('pengaduan')}
              whileTap={{ scale: 0.96 }}
              className="min-h-[104px] p-4 bg-white/95 border border-slate-200/90 rounded-2xl text-left flex flex-col justify-between gap-3 cursor-pointer"
            >
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#0B6E4F] border border-emerald-200/70 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-display text-sm font-bold text-[#0F2942]">Pengaduan</h3>
                <p className="mt-0.5 text-xs text-slate-500 line-clamp-2">
                  Lapor jalan, lampu, atau sampah
                </p>
              </div>
            </motion.button>

            <motion.button
              type="button"
              onClick={() => onStartWizard('bantuan')}
              whileTap={{ scale: 0.96 }}
              className="min-h-[104px] p-4 bg-white/95 border border-slate-200/90 rounded-2xl text-left flex flex-col justify-between gap-3 cursor-pointer"
            >
              <div className="w-10 h-10 rounded-xl bg-sky-50 text-[#0F2942] border border-sky-200/70 flex items-center justify-center">
                <HandHeart className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-display text-sm font-bold text-[#0F2942]">Bantuan</h3>
                <p className="mt-0.5 text-xs text-slate-500 line-clamp-2">
                  Ajukan bansos &amp; pendampingan
                </p>
              </div>
            </motion.button>

            <motion.button
              type="button"
              onClick={() =>
                onGoAllServices ? onGoAllServices('C. Administrasi') : onStartWizard('administrasi')
              }
              whileTap={{ scale: 0.96 }}
              className="min-h-[104px] p-4 bg-white/95 border border-slate-200/90 rounded-2xl text-left flex flex-col justify-between gap-3 cursor-pointer"
            >
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#0B6E4F] border border-emerald-200/70 flex items-center justify-center">
                <FileText className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-display text-sm font-bold text-[#0F2942]">Surat</h3>
                <p className="mt-0.5 text-xs text-slate-500 line-clamp-2">
                  Syarat surat &amp; layanan KLAMPID
                </p>
              </div>
            </motion.button>

            <motion.button
              type="button"
              onClick={onGoTrack}
              whileTap={{ scale: 0.96 }}
              className="min-h-[104px] p-4 bg-white/95 border border-slate-200/90 rounded-2xl text-left flex flex-col justify-between gap-3 cursor-pointer"
            >
              <div className="w-10 h-10 rounded-xl bg-sky-50 text-[#0F2942] border border-sky-200/70 flex items-center justify-center">
                <SearchCheck className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-display text-sm font-bold text-[#0F2942]">Lacak Status</h3>
                <p className="mt-0.5 text-xs text-slate-500 line-clamp-2">
                  Cek progres dengan tiket Anda
                </p>
              </div>
            </motion.button>
          </div>
        </section>

        {/* 3. PROGRAM KELURAHAN (HORIZONTAL SWIPEABLE CAROUSEL) */}
        <section id="program-kelurahan" aria-labelledby="android-program-heading" className="space-y-3 scroll-mt-20">
          <div className="space-y-2.5">
            <h2 id="android-program-heading" className="font-display text-lg font-bold text-[#0F2942]">
              Program Kelurahan
            </h2>
            <div
              role="tablist"
              aria-label="Filter status program"
              className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-4 px-4"
            >
              {(['SEMUA', 'Akan Datang', 'Berjalan', 'Selesai'] as const).map((statusTab) => {
                const active = programFilter === statusTab;
                return (
                  <button
                    key={statusTab}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setProgramFilter(statusTab)}
                    className={`relative min-h-[40px] px-3.5 py-1.5 text-xs font-semibold rounded-xl border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      active
                        ? 'text-white border-[#0F2942]'
                        : 'bg-white text-slate-600 border-slate-200'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="android-program-filter-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 bg-[#0F2942] rounded-[11px] -z-0"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10">
                      {statusTab === 'SEMUA' ? 'Semua' : statusTab}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {isLoadingHome ? (
            <div className="flex gap-3.5 overflow-x-auto -mx-4 px-4 pb-2">
              {Array.from({ length: 2 }).map((_, i) => (
                <div
                  key={i}
                  className="w-[78vw] max-w-[300px] shrink-0 h-60 rounded-2xl bg-slate-200 animate-pulse"
                />
              ))}
            </div>
          ) : filteredPrograms.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-5 text-center">
              <p className="font-display font-bold text-sm text-[#0F2942]">
                Belum ada program pada kategori ini
              </p>
            </div>
          ) : (
            <div className="flex gap-3.5 overflow-x-auto snap-x snap-mandatory -mx-4 px-4 pb-2">
              {filteredPrograms.map((prog) => {
                const StatusIcon =
                  prog.STATUS === 'Selesai'
                    ? CheckCircle2
                    : prog.STATUS === 'Berjalan'
                    ? PlayCircle
                    : Clock;
                const statusTone =
                  prog.STATUS === 'Selesai'
                    ? 'text-[#0B6E4F]'
                    : prog.STATUS === 'Berjalan'
                    ? 'text-sky-800'
                    : 'text-amber-800';
                const fallbackImg =
                  prog.STATUS === 'Berjalan'
                    ? kerjaBaktiFallbackImg
                    : prog.STATUS === 'Selesai'
                    ? umkmFallbackImg
                    : posyanduFallbackImg;
                return (
                  <article
                    key={prog.ID_PROGRAM}
                    className="w-[78vw] max-w-[300px] shrink-0 snap-start bg-white border border-slate-200/90 rounded-2xl overflow-hidden flex flex-col"
                  >
                    <div className="aspect-[16/9] bg-slate-100 overflow-hidden">
                      <BerandaImageFrame
                        src={resolveBerandaImageUrl(prog.FOTO_URL, fallbackImg)}
                        alt={prog.JUDUL}
                        fallbackTitle={prog.JUDUL}
                        className="w-full h-full"
                        imgClassName="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-4 flex-1 flex flex-col">
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                        <span className={`inline-flex items-center gap-1 ${statusTone}`}>
                          <StatusIcon className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{prog.STATUS}</span>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{formatTanggalIndo(prog.TANGGAL)}</span>
                      </div>
                      <h3 className="mt-1.5 font-display text-base font-bold text-[#0F2942] leading-snug line-clamp-2">
                        {prog.JUDUL}
                      </h3>
                      <p className="mt-1 text-xs text-slate-600 leading-relaxed line-clamp-2">
                        {prog.RINGKASAN}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* 4. GALERI KEGIATAN (HORIZONTAL SWIPEABLE CAROUSEL) */}
        <section id="galeri-kegiatan" aria-labelledby="android-galeri-heading" className="space-y-3">
          <div>
            <h2 id="android-galeri-heading" className="font-display text-lg font-bold text-[#0F2942]">
              Galeri Kegiatan
            </h2>
            <p className="text-xs text-slate-500">Geser ke samping · ketuk foto untuk memperbesar</p>
          </div>

          {isLoadingHome ? (
            <div className="flex gap-3 overflow-x-auto -mx-4 px-4 pb-2">
              {Array.from({ length: 3 }).map((_, i) => (
                <div
                  key={i}
                  className="w-[70vw] max-w-[260px] shrink-0 aspect-[4/3] bg-slate-200 rounded-2xl animate-pulse"
                />
              ))}
            </div>
          ) : galeriList.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-5 text-center text-xs text-slate-600">
              Galeri kegiatan belum memiliki foto.
            </div>
          ) : (
            <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory -mx-4 px-4 pb-2">
              {galeriList.map((item, idx) => (
                <button
                  key={item.ID_GALERI}
                  type="button"
                  onClick={() => setLightboxIndex(idx)}
                  className="w-[70vw] max-w-[260px] shrink-0 snap-start relative aspect-[4/3] rounded-2xl overflow-hidden border border-slate-200/90 bg-slate-100 text-left cursor-pointer active:scale-[0.98] transition-transform"
                >
                  <BerandaImageFrame
                    src={resolveBerandaImageUrl(item.FOTO_URL, kerjaBaktiFallbackImg)}
                    alt={item.JUDUL}
                    fallbackTitle={item.JUDUL}
                    className="w-full h-full"
                    imgClassName="w-full h-full object-cover"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent"
                  />
                  <div className="absolute inset-x-0 bottom-0 p-3 text-white">
                    <p className="text-xs font-semibold line-clamp-1">{item.JUDUL}</p>
                    <p className="mt-0.5 text-[11px] text-slate-200 tabular-nums">
                      {formatTanggalIndo(item.TANGGAL)}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* 5. PENGUMUMAN TERBARU (COMPACT TAP-LIST ROWS) */}
        <section
          aria-labelledby="android-pengumuman-heading"
          className="bg-white border border-slate-200/90 rounded-3xl p-4 space-y-3"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200/70 text-[#0B6E4F] flex items-center justify-center shrink-0">
              <Megaphone className="w-4 h-4" aria-hidden="true" />
            </div>
            <h2 id="android-pengumuman-heading" className="font-display text-lg font-bold text-[#0F2942]">
              Pengumuman Terbaru
            </h2>
          </div>

          <div className="divide-y divide-slate-100">
            {isLoadingHome ? (
              Array.from({ length: 3 }).map((_, idx) => (
                <div key={idx} className="py-3 space-y-1.5 animate-pulse">
                  <div className="h-3 w-28 bg-slate-200 rounded" />
                  <div className="h-4 w-4/5 bg-slate-200 rounded" />
                </div>
              ))
            ) : topAnnouncements.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">Belum ada pengumuman aktif saat ini.</p>
            ) : (
              topAnnouncements.slice(0, 3).map((item) => (
                <div key={item.ID_PENGUMUMAN} className="py-3 first:pt-1 last:pb-1">
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                    <span className="font-semibold text-[#0B6E4F]">{item.KATEGORI}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatTanggalIndo(item.TANGGAL_TERBIT)}</span>
                  </div>
                  <h3 className="mt-1 font-display text-sm font-bold text-slate-900 leading-snug">
                    {item.JUDUL}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-600 line-clamp-2 leading-relaxed">
                    {item.RINGKASAN}
                  </p>
                </div>
              ))
            )}
          </div>

          <button
            type="button"
            onClick={onGoAllAnnouncements}
            className="w-full min-h-[44px] px-4 rounded-2xl bg-slate-100 active:bg-slate-200 text-[#0F2942] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <span>Lihat Semua Pengumuman</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </section>

        {/* 6. STRUKTUR ORGANISASI & STATISTIK RINGKAS */}
        {onGoStruktur && (
          <button
            type="button"
            onClick={onGoStruktur}
            className="w-full min-h-[68px] p-4 bg-[#0F2942] text-white rounded-2xl flex items-center justify-between gap-3 text-left active:scale-[0.99] transition-transform cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-white/10 text-emerald-300 flex items-center justify-center shrink-0">
                <Users className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="font-display text-sm font-bold truncate">
                  Struktur Organisasi Kelurahan
                </p>
                <p className="text-xs text-slate-300 truncate">
                  Pemerintah Kelurahan, PKK, LPMK, RW/RT &amp; Kader
                </p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-emerald-300 shrink-0" aria-hidden="true" />
          </button>
        )}

        <section aria-labelledby="android-statistik-heading" data-gsap="reveal-block">
          <VantaBackdrop effect="waves" variant="civic-dark" className="text-white rounded-3xl p-4">
            <div className="space-y-3">
              <h2 id="android-statistik-heading" className="font-display text-sm font-bold text-emerald-100">
                Ringkasan Kinerja Kelurahan
              </h2>
              <div className="grid grid-cols-3 divide-x divide-white/15 text-center">
                <div className="px-1">
                  <p
                    data-gsap-count={!isLoadingHome ? beranda?.stats?.programBerjalan ?? 0 : undefined}
                    className="font-display text-2xl font-extrabold tabular-nums"
                  >
                    {isLoadingHome ? '–' : beranda?.stats?.programBerjalan ?? 0}
                  </p>
                  <p className="mt-0.5 text-[11px] text-emerald-100/90 leading-tight">
                    Program Berjalan
                  </p>
                </div>
                <div className="px-1">
                  <p
                    data-gsap-count={!isLoadingHome ? beranda?.stats?.pengaduanSelesaiBulanIni ?? 0 : undefined}
                    className="font-display text-2xl font-extrabold tabular-nums"
                  >
                    {isLoadingHome ? '–' : beranda?.stats?.pengaduanSelesaiBulanIni ?? 0}
                  </p>
                  <p className="mt-0.5 text-[11px] text-emerald-100/90 leading-tight">
                    Aduan Selesai
                  </p>
                </div>
                <div className="px-1">
                  <p
                    data-gsap-count={!isLoadingHome ? beranda?.stats?.totalProgram ?? 0 : undefined}
                    className="font-display text-2xl font-extrabold tabular-nums"
                  >
                    {isLoadingHome ? '–' : beranda?.stats?.totalProgram ?? 0}
                  </p>
                  <p className="mt-0.5 text-[11px] text-emerald-100/90 leading-tight">
                    Total Program
                  </p>
                </div>
              </div>
            </div>
          </VantaBackdrop>
        </section>

        {lightboxModal}
      </main>
    );
  }

  return (
    <main ref={homeScopeRef} className="max-w-7xl mx-auto px-4 sm:px-8 py-6 sm:py-10 space-y-14 sm:space-y-16">
      {loadError && (
        <div
          role="alert"
          className="p-4 bg-rose-50 border border-rose-300 rounded-2xl flex flex-wrap items-center justify-between gap-3"
        >
          <p className="text-sm font-medium text-rose-900">{loadError}</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="px-3.5 py-1.5 bg-rose-700 text-white text-xs font-bold rounded-xl cursor-pointer"
            >
              Coba Muat Ulang
            </button>
          )}
        </div>
      )}

      {/* 1. MODERN EDITORIAL SPLIT HERO */}
      <section aria-labelledby="hero-heading">
        {isLoadingHome ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 h-[360px] sm:h-[430px] rounded-3xl bg-slate-200 animate-pulse border border-slate-200" />
            <div className="lg:col-span-5 h-[280px] lg:h-[430px] rounded-3xl bg-slate-200 animate-pulse border border-slate-200" />
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div
              data-gsap="hero-card"
              className="lg:col-span-7 bg-white/88 backdrop-blur-md border border-slate-200/80 rounded-3xl p-7 sm:p-10 lg:p-12 flex flex-col justify-between shadow-[0_14px_38px_-24px_rgba(15,41,66,0.18)]"
            >
              <div>
                <p className="text-xs sm:text-sm font-semibold text-[#0B6E4F] tracking-wide">
                  Portal Resmi Warga · Kelurahan Ampel
                </p>
                <h1
                  id="hero-heading"
                  className="mt-3 font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-[#0F2942] leading-[1.08] text-balance"
                >
                  {heroTitle}
                </h1>
                <p className="mt-4 text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                  {heroSambutan}
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      if (onGoAllServices) {
                        onGoAllServices();
                      } else {
                        const el = document.getElementById('layanan-warga');
                        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }
                    }}
                    className="px-6 py-3.5 bg-[#0B6E4F] hover:bg-[#08553d] text-white text-sm sm:text-base font-semibold rounded-xl shadow-xs transition-colors duration-150 inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Layanan Kelurahan</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={scrollToProgram}
                    className="px-6 py-3.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[#0F2942] text-sm sm:text-base font-semibold rounded-xl transition-colors duration-150 inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Lihat Program</span>
                  </button>
                </div>
              </div>

              <div className="mt-10 pt-5 border-t border-slate-100 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs sm:text-sm text-slate-500">
                <span className="font-medium text-slate-700">
                  {beranda?.footer?.namaKantor || 'Balai Kelurahan Ampel'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {beranda?.footer?.jamLayanan || 'Senin–Jumat, 08.00–14.30 WIB (Portal online 24 jam)'}
                </span>
              </div>
            </div>

            <div
              data-gsap="hero-card"
              className="lg:col-span-5 relative rounded-3xl overflow-hidden border border-slate-200/80 min-h-[260px] sm:min-h-[340px] lg:min-h-[430px] bg-[#0F2942]"
            >
              <BerandaImageFrame
                src={heroImgSrc}
                alt="Suasana Balai Kelurahan Ampel dan kegiatan masyarakat"
                fallbackTitle={heroTitle}
                className="w-full h-full"
                imgClassName="w-full h-full object-cover"
                eager
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#0F2942]/80 via-[#0F2942]/15 to-transparent"
              />
              <div className="absolute inset-x-0 bottom-0 p-6 sm:p-7 text-white">
                <p className="text-xs font-medium text-emerald-200">
                  Pelayanan Publik Terintegrasi
                </p>
                <p className="mt-1 font-display text-lg font-bold leading-snug">
                  Cepat, Terbuka &amp; Terpantau
                </p>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 2. LAYANAN WARGA (4 KARTU AKSI UTAMA) */}
      <section id="layanan-warga" aria-labelledby="layanan-warga-heading" className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4" data-gsap="reveal-block">
          <div>
            <h2 id="layanan-warga-heading" className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F2942] text-balance">
              Layanan Warga Kelurahan Ampel
            </h2>
            <p className="mt-1.5 text-base text-slate-600 max-w-2xl">
              Sampaikan laporan, ajukan bantuan atau cek persyaratan surat, dan pantau progresnya kapan saja.
            </p>
          </div>
          {onGoAllServices && (
            <button
              type="button"
              onClick={() => onGoAllServices('ALL')}
              className="inline-flex items-center gap-1.5 text-sm sm:text-base font-semibold text-[#0B6E4F] hover:text-[#08553d] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Lihat semua layanan ({safeServices.length})</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <motion.button
            data-gsap="stagger-card"
            whileHover={{ y: -4, transition: { type: 'spring', stiffness: 360, damping: 24 } }}
            whileTap={{ scale: 0.985 }}
            type="button"
            onClick={() => onStartWizard('pengaduan')}
            className="group text-left p-6 bg-white/90 backdrop-blur-sm border border-slate-200/80 hover:border-[#0B6E4F]/60 rounded-2xl transition-colors duration-200 hover:shadow-[0_14px_32px_-16px_rgba(15,41,66,0.14)] flex flex-col justify-between gap-6 cursor-pointer"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="w-11 h-11 rounded-xl bg-emerald-50 text-[#0B6E4F] border border-emerald-200/70 flex items-center justify-center group-hover:bg-[#0B6E4F] group-hover:text-white group-hover:border-[#0B6E4F] transition-colors duration-200">
                <AlertTriangle className="w-5 h-5" aria-hidden="true" />
              </div>
              <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-[#0B6E4F] group-hover:translate-x-0.5 transition-all duration-200" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-display text-lg font-bold text-[#0F2942]">Pengaduan</h3>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                Laporkan jalan rusak, lampu padam, sampah, atau saluran air tersumbat.
              </p>
            </div>
          </motion.button>

          <motion.button
            data-gsap="stagger-card"
            whileHover={{ y: -4, transition: { type: 'spring', stiffness: 360, damping: 24 } }}
            whileTap={{ scale: 0.985 }}
            type="button"
            onClick={() => onStartWizard('bantuan')}
            className="group text-left p-6 bg-white/90 backdrop-blur-sm border border-slate-200/80 hover:border-[#0F2942]/50 rounded-2xl transition-colors duration-200 hover:shadow-[0_14px_32px_-16px_rgba(15,41,66,0.14)] flex flex-col justify-between gap-6 cursor-pointer"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="w-11 h-11 rounded-xl bg-sky-50 text-[#0F2942] border border-sky-200/70 flex items-center justify-center group-hover:bg-[#0F2942] group-hover:text-white group-hover:border-[#0F2942] transition-colors duration-200">
                <HandHeart className="w-5 h-5" aria-hidden="true" />
              </div>
              <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-[#0F2942] group-hover:translate-x-0.5 transition-all duration-200" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-display text-lg font-bold text-[#0F2942]">Bantuan</h3>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                Ajukan bantuan sosial pangan, pendidikan sekolah, atau pendampingan kesehatan.
              </p>
            </div>
          </motion.button>

          <motion.button
            data-gsap="stagger-card"
            whileHover={{ y: -4, transition: { type: 'spring', stiffness: 360, damping: 24 } }}
            whileTap={{ scale: 0.985 }}
            type="button"
            onClick={() =>
              onGoAllServices ? onGoAllServices('C. Administrasi') : onStartWizard('administrasi')
            }
            className="group text-left p-6 bg-white/90 backdrop-blur-sm border border-slate-200/80 hover:border-[#0B6E4F]/60 rounded-2xl transition-colors duration-200 hover:shadow-[0_14px_32px_-16px_rgba(15,41,66,0.14)] flex flex-col justify-between gap-6 cursor-pointer"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="w-11 h-11 rounded-xl bg-emerald-50 text-[#0B6E4F] border border-emerald-200/70 flex items-center justify-center group-hover:bg-[#0B6E4F] group-hover:text-white group-hover:border-[#0B6E4F] transition-colors duration-200">
                <FileText className="w-5 h-5" aria-hidden="true" />
              </div>
              <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-[#0B6E4F] group-hover:translate-x-0.5 transition-all duration-200" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-display text-lg font-bold text-[#0F2942]">Surat</h3>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                Cek persyaratan pengurusan surat di Kantor Kelurahan Ampel, Petugas Balai RW, atau aplikasi KLAMPID.
              </p>
            </div>
          </motion.button>

          <motion.button
            data-gsap="stagger-card"
            whileHover={{ y: -4, transition: { type: 'spring', stiffness: 360, damping: 24 } }}
            whileTap={{ scale: 0.985 }}
            type="button"
            onClick={onGoTrack}
            className="group text-left p-6 bg-white/90 backdrop-blur-sm border border-slate-200/80 hover:border-[#0F2942]/50 rounded-2xl transition-colors duration-200 hover:shadow-[0_14px_32px_-16px_rgba(15,41,66,0.14)] flex flex-col justify-between gap-6 cursor-pointer"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="w-11 h-11 rounded-xl bg-sky-50 text-[#0F2942] border border-sky-200/70 flex items-center justify-center group-hover:bg-[#0F2942] group-hover:text-white group-hover:border-[#0F2942] transition-colors duration-200">
                <SearchCheck className="w-5 h-5" aria-hidden="true" />
              </div>
              <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-[#0F2942] group-hover:translate-x-0.5 transition-all duration-200" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-display text-lg font-bold text-[#0F2942]">Lacak Status</h3>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                Pantau perkembangan tindak lanjut dan bukti penanganan dengan nomor tiket Anda.
              </p>
            </div>
          </motion.button>
        </div>
      </section>

      {/* 3. PROGRAM KELURAHAN */}
      <section id="program-kelurahan" aria-labelledby="program-heading" className="space-y-6 scroll-mt-24">
        <div className="flex flex-wrap items-end justify-between gap-4" data-gsap="reveal-block">
          <div>
            <h2 id="program-heading" className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F2942] text-balance">
              Program Kelurahan Ampel
            </h2>
            <p className="mt-1.5 text-base text-slate-600 max-w-2xl">
              Agenda kegiatan warga, pemberdayaan masyarakat, dan pembangunan kelurahan yang terbuka untuk diikuti bersama.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Filter status program"
            className="flex flex-wrap items-center gap-1 p-1 bg-slate-100/90 backdrop-blur-sm rounded-xl border border-slate-200/70"
          >
            {(['SEMUA', 'Akan Datang', 'Berjalan', 'Selesai'] as const).map((statusTab) => {
              const active = programFilter === statusTab;
              return (
                <button
                  key={statusTab}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setProgramFilter(statusTab)}
                  className={`relative px-3.5 py-1.5 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'text-[#0F2942]' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="program-filter-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-lg bg-white shadow-xs"
                    />
                  )}
                  <span className="relative z-10">{statusTab === 'SEMUA' ? 'Semua' : statusTab}</span>
                </button>
              );
            })}
          </div>
        </div>

        {isLoadingHome ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden h-80 animate-pulse">
                <div className="h-44 bg-slate-200" />
                <div className="p-5 space-y-3">
                  <div className="h-3 w-1/3 bg-slate-200 rounded" />
                  <div className="h-5 w-3/4 bg-slate-200 rounded" />
                  <div className="h-4 w-full bg-slate-100 rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredPrograms.length === 0 ? (
          <div className="bg-white border border-slate-200/80 rounded-2xl p-8 text-center">
            <p className="font-display font-bold text-[#0F2942] text-lg">
              Belum ada program pada kategori ini
            </p>
            <p className="mt-1 text-sm text-slate-600">
              Program kelurahan terbaru akan muncul di sini setelah diterbitkan oleh pengelola kelurahan.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredPrograms.map((prog) => {
              const StatusIcon =
                prog.STATUS === 'Selesai'
                  ? CheckCircle2
                  : prog.STATUS === 'Berjalan'
                  ? PlayCircle
                  : Clock;
              const statusTone =
                prog.STATUS === 'Selesai'
                  ? 'text-[#0B6E4F]'
                  : prog.STATUS === 'Berjalan'
                  ? 'text-sky-800'
                  : 'text-amber-800';
              const fallbackImg =
                prog.STATUS === 'Berjalan'
                  ? kerjaBaktiFallbackImg
                  : prog.STATUS === 'Selesai'
                  ? umkmFallbackImg
                  : posyanduFallbackImg;
              return (
                <motion.article
                  key={prog.ID_PROGRAM}
                  data-gsap="stagger-card"
                  whileHover={{ y: -4, transition: { type: 'spring', stiffness: 360, damping: 24 } }}
                  className="group bg-white/90 backdrop-blur-sm border border-slate-200/80 rounded-2xl overflow-hidden flex flex-col hover:border-[#0B6E4F]/60 hover:shadow-[0_14px_32px_-16px_rgba(15,41,66,0.12)] transition-colors duration-200"
                >
                  <div className="aspect-[16/10] bg-slate-100 overflow-hidden">
                    <BerandaImageFrame
                      src={resolveBerandaImageUrl(prog.FOTO_URL, fallbackImg)}
                      alt={prog.JUDUL}
                      fallbackTitle={prog.JUDUL}
                      className="w-full h-full"
                      imgClassName="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  </div>
                  <div className="p-6 flex-1 flex flex-col">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500">
                      <span className={`inline-flex items-center gap-1 ${statusTone}`}>
                        <StatusIcon className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{prog.STATUS}</span>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Calendar className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                        <span>{formatTanggalIndo(prog.TANGGAL)}</span>
                      </span>
                    </div>
                    <h3 className="mt-2.5 font-display text-lg font-bold text-[#0F2942] leading-snug">
                      {prog.JUDUL}
                    </h3>
                    <p className="mt-1.5 text-sm text-slate-600 leading-relaxed line-clamp-2">
                      {prog.RINGKASAN}
                    </p>
                  </div>
                </motion.article>
              );
            })}
          </div>
        )}
      </section>

      {/* 4. GALERI KEGIATAN */}
      <section id="galeri-kegiatan" aria-labelledby="galeri-heading" className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4" data-gsap="reveal-block">
          <div>
            <h2 id="galeri-heading" className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F2942] text-balance">
              Galeri Kegiatan Warga
            </h2>
            <p className="mt-1.5 text-base text-slate-600">
              Dokumentasi kebersamaan masyarakat dan kegiatan kelurahan. Ketuk foto untuk memperbesar.
            </p>
          </div>
        </div>

        {isLoadingHome ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="aspect-[4/3] bg-slate-200 rounded-2xl animate-pulse" />
            ))}
          </div>
        ) : galeriList.length === 0 ? (
          <div className="bg-white/90 border border-slate-200/80 rounded-2xl p-8 text-center">
            <p className="font-display font-bold text-[#0F2942]">Galeri kegiatan belum memiliki foto</p>
            <p className="mt-1 text-sm text-slate-600">
              Dokumentasi foto kegiatan kelurahan akan ditampilkan di sini.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
            {galeriList.map((item, idx) => (
              <motion.button
                key={item.ID_GALERI}
                data-gsap="stagger-card"
                whileHover={{ y: -3, transition: { type: 'spring', stiffness: 360, damping: 24 } }}
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={() => setLightboxIndex(idx)}
                className="group relative aspect-[4/3] rounded-2xl overflow-hidden border border-slate-200/80 bg-slate-100 text-left cursor-pointer hover:shadow-[0_14px_30px_-14px_rgba(15,41,66,0.22)] transition-shadow duration-200"
              >
                <BerandaImageFrame
                  src={resolveBerandaImageUrl(item.FOTO_URL, kerjaBaktiFallbackImg)}
                  alt={item.JUDUL}
                  fallbackTitle={item.JUDUL}
                  className="w-full h-full"
                  imgClassName="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent"
                />
                <div className="absolute inset-x-0 bottom-0 p-4 text-white">
                  <p className="text-xs sm:text-sm font-semibold line-clamp-1">{item.JUDUL}</p>
                  <p className="mt-0.5 text-[11px] text-slate-200 tabular-nums">{formatTanggalIndo(item.TANGGAL)}</p>
                </div>
              </motion.button>
            ))}
          </div>
        )}
      </section>

      {/* 5. PENGUMUMAN (3 TERBARU) */}
      <section
        data-gsap="reveal-block"
        aria-labelledby="pengumuman-heading"
        className="bg-white/90 backdrop-blur-md border border-slate-200/80 rounded-3xl p-6 sm:p-10 shadow-[0_10px_30px_-20px_rgba(15,41,66,0.12)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200/70 text-[#0B6E4F] flex items-center justify-center shrink-0">
              <Megaphone className="w-5 h-5" aria-hidden="true" />
            </div>
            <h2 id="pengumuman-heading" className="font-display text-2xl font-bold tracking-tight text-[#0F2942]">
              Pengumuman Terbaru Kelurahan
            </h2>
          </div>
          <button
            type="button"
            onClick={onGoAllAnnouncements}
            className="inline-flex items-center gap-1.5 text-sm sm:text-base font-semibold text-[#0B6E4F] hover:text-[#08553d] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Lihat semua pengumuman</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="divide-y divide-slate-100">
          {isLoadingHome ? (
            Array.from({ length: 3 }).map((_, idx) => (
              <div key={idx} className="py-5 space-y-2 animate-pulse">
                <div className="h-3 w-36 bg-slate-200 rounded" />
                <div className="h-5 w-2/3 bg-slate-200 rounded" />
                <div className="h-4 w-full bg-slate-100 rounded" />
              </div>
            ))
          ) : topAnnouncements.length === 0 ? (
            <p className="text-sm text-slate-500 py-4">Belum ada pengumuman aktif saat ini.</p>
          ) : (
            topAnnouncements.slice(0, 3).map((item) => (
              <div key={item.ID_PENGUMUMAN} className="py-5 first:pt-1 last:pb-1">
                <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-slate-500">
                  <span className="font-semibold text-[#0B6E4F]">{item.KATEGORI}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{formatTanggalIndo(item.TANGGAL_TERBIT)}</span>
                </div>
                <h3 className="mt-1.5 font-display text-lg font-bold text-slate-900">
                  {item.JUDUL}
                </h3>
                <p className="mt-1 text-sm sm:text-base text-slate-600 leading-relaxed max-w-4xl">
                  {item.RINGKASAN}
                </p>
              </div>
            ))
          )}
        </div>
      </section>

      {/* STRUKTUR ORGANISASI CALLOUT */}
      {onGoStruktur && (
        <section aria-labelledby="struktur-org-callout" data-gsap="reveal-block">
          <div className="bg-[#0F2942] text-white rounded-3xl border border-slate-800 p-7 sm:p-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/15 text-emerald-300 flex items-center justify-center shrink-0">
                <Users className="w-6 h-6" aria-hidden="true" />
              </div>
              <div>
                <h3 id="struktur-org-callout" className="font-display text-xl sm:text-2xl font-bold tracking-tight">
                  Struktur Organisasi Warga Ampel
                </h3>
                <p className="mt-1.5 text-sm sm:text-base text-slate-200 max-w-2xl">
                  Kenali pengurus Pemerintah Kelurahan, TP PKK, LPMK, Ketua RW/RT, dan Kader di lingkungan Anda.
                </p>
              </div>
            </div>
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              type="button"
              onClick={onGoStruktur}
              className="px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#0F2942] text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Lihat Struktur Organisasi
            </motion.button>
          </div>
        </section>
      )}

      {/* 6. STATISTIK RINGKAS (VANTA WAVES 3D BACKDROP) */}
      <section aria-labelledby="statistik-heading" data-gsap="reveal-block">
        <VantaBackdrop effect="waves" variant="civic-dark" className="text-white rounded-3xl p-7 sm:p-10">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-8">
            <div className="max-w-md">
              <h2 id="statistik-heading" className="font-display text-xl sm:text-2xl font-bold tracking-tight">
                Ringkasan Kinerja &amp; Kegiatan Kelurahan
              </h2>
              <p className="mt-1.5 text-sm text-emerald-100/90 leading-relaxed">
                Dihitung langsung dari catatan program kelurahan dan laporan warga di database kelurahan.
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-white/15 gap-y-4 sm:gap-y-0">
              <div className="sm:pr-8">
                <p className="text-xs font-medium text-emerald-200">Program Berjalan</p>
                <p
                  data-gsap-count={!isLoadingHome ? beranda?.stats?.programBerjalan ?? 0 : undefined}
                  className="mt-1.5 font-display text-3xl sm:text-4xl font-extrabold tabular-nums"
                >
                  {isLoadingHome ? '–' : beranda?.stats?.programBerjalan ?? 0}
                </p>
              </div>
              <div className="pt-4 sm:pt-0 sm:px-8">
                <p className="text-xs font-medium text-emerald-200">Pengaduan Selesai Bulan Ini</p>
                <p
                  data-gsap-count={!isLoadingHome ? beranda?.stats?.pengaduanSelesaiBulanIni ?? 0 : undefined}
                  className="mt-1.5 font-display text-3xl sm:text-4xl font-extrabold tabular-nums"
                >
                  {isLoadingHome ? '–' : beranda?.stats?.pengaduanSelesaiBulanIni ?? 0}
                </p>
              </div>
              <div className="col-span-2 sm:col-span-1 pt-4 sm:pt-0 sm:pl-8">
                <p className="text-xs font-medium text-emerald-200">Total Program Terdaftar</p>
                <p
                  data-gsap-count={!isLoadingHome ? beranda?.stats?.totalProgram ?? 0 : undefined}
                  className="mt-1.5 font-display text-3xl sm:text-4xl font-extrabold tabular-nums"
                >
                  {isLoadingHome ? '–' : beranda?.stats?.totalProgram ?? 0}
                </p>
              </div>
            </div>
          </div>
        </VantaBackdrop>
      </section>

      {lightboxModal}
    </main>
  );
};
