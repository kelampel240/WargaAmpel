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
    if (!el || typeof window === 'undefined') return;

    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    let cancelled = false;
    let instance: VantaEffectInstance | null = null;

    const initVanta = async () => {
      try {
        const THREE = await import('three');
        if (cancelled || !containerRef.current) return;

        (window as unknown as { THREE?: typeof THREE }).THREE = THREE;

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
              mouseControls: true,
              touchControls: true,
              gyroControls: false,
              minHeight: 180,
              minWidth: 200,
              scale: 1,
              scaleMobile: 1.5,
              color: variant === 'civic-dark' ? 0x0b4f4a : 0xd1fae5,
              shininess: variant === 'civic-dark' ? 24 : 18,
              waveHeight: variant === 'civic-dark' ? 12 : 8,
              waveSpeed: 0.65,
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
                    speed: 0.9,
                    zoom: 0.95,
                  }
                : {
                    baseColor: 0xf8fafc,
                    lowlightColor: 0xe2e8f0,
                    midtoneColor: 0xe0f2fe,
                    highlightColor: 0xd1fae5,
                    blurFactor: 0.76,
                    speed: 0.7,
                    zoom: 0.9,
                  };

            instance = createFog({
              el: containerRef.current,
              THREE,
              mouseControls: true,
              touchControls: true,
              gyroControls: false,
              minHeight: 200,
              minWidth: 200,
              scale: 1,
              scaleMobile: 1.5,
              ...palette,
            });
            setWebglReady(true);
          }
        }
      } catch {
        setWebglReady(false);
      }
    };

    initVanta();

    return () => {
      cancelled = true;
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
