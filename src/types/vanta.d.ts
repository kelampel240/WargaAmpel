declare module 'vanta/dist/vanta.fog.min' {
  export interface VantaFogOptions {
    el: HTMLElement | string;
    THREE?: unknown;
    mouseControls?: boolean;
    touchControls?: boolean;
    gyroControls?: boolean;
    minHeight?: number;
    minWidth?: number;
    scale?: number;
    scaleMobile?: number;
    highlightColor?: number;
    midtoneColor?: number;
    lowlightColor?: number;
    baseColor?: number;
    blurFactor?: number;
    speed?: number;
    zoom?: number;
  }

  export interface VantaEffectInstance {
    destroy?: () => void;
    resize?: () => void;
    setOptions?: (opts: Record<string, unknown>) => void;
  }

  const VantaFog: (options: VantaFogOptions) => VantaEffectInstance;
  export default VantaFog;
}

declare module 'vanta/dist/vanta.waves.min' {
  import type { VantaEffectInstance } from 'vanta/dist/vanta.fog.min';

  export interface VantaWavesOptions {
    el: HTMLElement | string;
    THREE?: unknown;
    mouseControls?: boolean;
    touchControls?: boolean;
    gyroControls?: boolean;
    minHeight?: number;
    minWidth?: number;
    scale?: number;
    scaleMobile?: number;
    color?: number;
    shininess?: number;
    waveHeight?: number;
    waveSpeed?: number;
    zoom?: number;
  }

  const VantaWaves: (options: VantaWavesOptions) => VantaEffectInstance;
  export default VantaWaves;
}
