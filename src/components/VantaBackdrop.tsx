import React, { useEffect, useRef, useState } from 'react';
import type { VantaEffectInstance } from 'vanta/dist/vanta.fog.min';

export type VantaEffectKind = 'fog' | 'waves';
export type VantaVariant = 'ambient-light' | 'civic-dark';

interface VantaBackdropProps {
  effect?: VantaEffectKind;
  variant?: VantaVariant;
  className?: string;
  children?: React.ReactNode;
}

type ThreeModule = typeof import('three');
let cachedThreePromise: Promise<ThreeModule> | null = null;

function loadThreeOnce(): Promise<ThreeModule> {
  if (!cachedThreePromise) {
    cachedThreePromise = import('three').then((mod) => {
      (window as unknown as { THREE?: ThreeModule }).THREE = mod;
      return mod;
    });
  }
  return cachedThreePromise;
}

function shouldEnableWebglBackdrop(): boolean {
  if (typeof window === 'undefined') return false;
  if (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return false;
  }
  // Hindari beban unduh Three.js (~726 KB) & shader WebGL di ponsel/layar kecil
  if (window.innerWidth < 768) return false;
  const nav = navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string };
  };
  if (nav.connection?.saveData) return false;
  if (nav.connection?.effectiveType === '2g' || nav.connection?.effectiveType === 'slow-2g') {
    return false;
  }
  if (typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 2) {
    return false;
  }
  return true;
}

export const VantaBackdrop: React.FC<VantaBackdropProps> = ({
  effect = 'fog',
  variant = 'ambient-light',
  className = '',
  children,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglReady, setWebglReady] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !shouldEnableWebglBackdrop()) return;

    let cancelled = false;
    let started = false;
    let instance: VantaEffectInstance | null = null;
    let idleHandle: number | null = null;
    let timeoutHandle: number | null = null;
    let observer: IntersectionObserver | null = null;

    const initVanta = async () => {
      if (cancelled || started || !containerRef.current) return;
      started = true;
      try {
        const THREE = await loadThreeOnce();
        if (cancelled || !containerRef.current) return;

        if (effect === 'waves') {
          const mod = await import('vanta/dist/vanta.waves.min');
          if (cancelled || !containerRef.current) return;
          const createWaves =
            typeof mod.default === 'function'
              ? mod.default
              : (mod as unknown as { default?: { default?: typeof mod.default } }).default?.default ||
                (window as unknown as { VANTA?: { WAVES?: typeof mod.default } }).VANTA?.WAVES;

          if (typeof createWaves === 'function') {
            instance = createWaves({
              el: containerRef.current,
              THREE,
              mouseControls: false,
              touchControls: false,
              gyroControls: false,
              minHeight: 180,
              minWidth: 200,
              scale: 1.5,
              scaleMobile: 2,
              color: variant === 'civic-dark' ? 0x0b4f4a : 0xd1fae5,
              shininess: variant === 'civic-dark' ? 22 : 16,
              waveHeight: variant === 'civic-dark' ? 11 : 7,
              waveSpeed: 0.6,
              zoom: 0.85,
            });
            setWebglReady(true);
          }
        } else {
          const mod = await import('vanta/dist/vanta.fog.min');
          if (cancelled || !containerRef.current) return;
          const createFog =
            typeof mod.default === 'function'
              ? mod.default
              : (mod as unknown as { default?: { default?: typeof mod.default } }).default?.default ||
                (window as unknown as { VANTA?: { FOG?: typeof mod.default } }).VANTA?.FOG;

          if (typeof createFog === 'function') {
            const palette =
              variant === 'civic-dark'
                ? {
                    baseColor: 0x0f2942,
                    lowlightColor: 0x091c30,
                    midtoneColor: 0x0b6e4f,
                    highlightColor: 0x34d399,
                    blurFactor: 0.65,
                    speed: 0.85,
                    zoom: 0.95,
                  }
                : {
                    baseColor: 0xf8fafc,
                    lowlightColor: 0xe2e8f0,
                    midtoneColor: 0xe0f2fe,
                    highlightColor: 0xd1fae5,
                    blurFactor: 0.78,
                    speed: 0.65,
                    zoom: 0.9,
                  };

            instance = createFog({
              el: containerRef.current,
              THREE,
              mouseControls: false,
              touchControls: false,
              gyroControls: false,
              minHeight: 200,
              minWidth: 200,
              scale: 1.5,
              scaleMobile: 2,
              ...palette,
            });
            setWebglReady(true);
          }
        }
      } catch {
        setWebglReady(false);
      }
    };

    const scheduleIdleInit = () => {
      if (cancelled || started) return;
      const win = window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
        cancelIdleCallback?: (id: number) => void;
      };
      if (typeof win.requestIdleCallback === 'function') {
        idleHandle = win.requestIdleCallback(() => {
          void initVanta();
        }, { timeout: 2200 });
      } else {
        timeoutHandle = window.setTimeout(() => {
          void initVanta();
        }, 900);
      }
    };

    // Untuk efek kartu bawah (waves), muat hanya saat kartu mendekati layar
    if (effect === 'waves' && typeof IntersectionObserver === 'function') {
      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            observer?.disconnect();
            scheduleIdleInit();
          }
        },
        { rootMargin: '200px' }
      );
      observer.observe(el);
    } else {
      scheduleIdleInit();
    }

    return () => {
      cancelled = true;
      observer?.disconnect();
      const win = window as Window & {
        cancelIdleCallback?: (id: number) => void;
      };
      if (idleHandle !== null && typeof win.cancelIdleCallback === 'function') {
        win.cancelIdleCallback(idleHandle);
      }
      if (timeoutHandle !== null) {
        window.clearTimeout(timeoutHandle);
      }
      try {
        instance?.destroy?.();
      } catch {
        // Ignore cleanup errors on rapid route switches
      }
    };
  }, [effect, variant]);

  const fallbackClass =
    variant === 'civic-dark'
      ? 'bg-gradient-to-br from-[#0F2942] via-[#10384E] to-[#0B6E4F]'
      : 'bg-[radial-gradient(ellipse_at_top_left,_rgba(209,250,229,0.55),_transparent_55%),radial-gradient(ellipse_at_bottom_right,_rgba(224,242,254,0.6),_transparent_55%)] bg-slate-50';

  return (
    <div
      ref={containerRef}
      data-vanta-ready={webglReady ? 'true' : 'false'}
      className={`relative overflow-hidden ${fallbackClass} ${className}`}
    >
      {variant === 'civic-dark' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-br from-[#0F2942]/75 via-[#0F2942]/50 to-[#0B6E4F]/55"
        />
      )}
      {children ? <div className="relative z-10">{children}</div> : null}
    </div>
  );
};
