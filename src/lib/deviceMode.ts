import { useEffect, useState } from 'react';

export type DeviceExperience = 'android' | 'web';

export function detectDeviceExperience(
  userAgent: string,
  viewportWidth: number,
  hasCoarsePointer = false
): DeviceExperience {
  const ua = String(userAgent || '');
  const isAndroidUa = /android/i.test(ua);
  const isNarrowViewport = Number.isFinite(viewportWidth) && viewportWidth > 0 && viewportWidth < 768;
  const isTouchTabletOrPhone =
    hasCoarsePointer && Number.isFinite(viewportWidth) && viewportWidth > 0 && viewportWidth < 1024;

  if (isAndroidUa || isNarrowViewport || isTouchTabletOrPhone) {
    return 'android';
  }
  return 'web';
}

function readCurrentDeviceExperience(): DeviceExperience {
  if (typeof window === 'undefined') return 'web';
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  const width = window.innerWidth || document.documentElement?.clientWidth || 1280;
  const hasCoarsePointer =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches
      : false;
  return detectDeviceExperience(ua, width, hasCoarsePointer);
}

export function useDeviceMode(): { mode: DeviceExperience; isAndroid: boolean } {
  const [mode, setMode] = useState<DeviceExperience>(() => readCurrentDeviceExperience());

  useEffect(() => {
    const sync = () => {
      setMode(readCurrentDeviceExperience());
    };
    sync();
    window.addEventListener('resize', sync, { passive: true });
    window.addEventListener('orientationchange', sync, { passive: true });
    return () => {
      window.removeEventListener('resize', sync);
      window.removeEventListener('orientationchange', sync);
    };
  }, []);

  return {
    mode,
    isAndroid: mode === 'android',
  };
}
