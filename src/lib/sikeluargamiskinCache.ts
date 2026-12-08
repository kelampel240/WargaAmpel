import { apiFetch } from './api';

const SKM_SESSION_KEY = 'warga_ampel_skm_html_v3';
const SKM_CLIENT_TTL_MS = 30 * 60 * 1000;

let memoryHtmlCache: { html: string; savedAt: number } | null = null;
let inflightPromise: Promise<string> | null = null;

export function readClientSkmCache(): string {
  if (memoryHtmlCache && Date.now() - memoryHtmlCache.savedAt < SKM_CLIENT_TTL_MS) {
    return memoryHtmlCache.html;
  }
  try {
    const raw = sessionStorage.getItem(SKM_SESSION_KEY);
    if (!raw) return '';
    const parsed = JSON.parse(raw) as { html?: string; savedAt?: number };
    if (
      parsed?.html &&
      typeof parsed.savedAt === 'number' &&
      Date.now() - parsed.savedAt < SKM_CLIENT_TTL_MS
    ) {
      memoryHtmlCache = { html: parsed.html, savedAt: parsed.savedAt };
      return parsed.html;
    }
  } catch {
    // ignore storage errors
  }
  return '';
}

function writeClientSkmCache(html: string): void {
  const now = Date.now();
  memoryHtmlCache = { html, savedAt: now };
  try {
    sessionStorage.setItem(SKM_SESSION_KEY, JSON.stringify({ html, savedAt: now }));
  } catch {
    // ignore quota errors
  }
}

export async function fetchSikeluargamiskinHtmlCached(forceRefresh = false): Promise<string> {
  if (!forceRefresh) {
    const cached = readClientSkmCache();
    if (cached) return cached;
  }
  if (inflightPromise && !forceRefresh) {
    return inflightPromise;
  }
  inflightPromise = apiFetch<{ html?: string }>('/api/public/sikeluargamiskin/html')
    .then((res) => {
      if (!res?.html) {
        throw new Error('Tampilan halaman sikeluargamiskin.surabaya.go.id kosong.');
      }
      writeClientSkmCache(res.html);
      return res.html;
    })
    .finally(() => {
      inflightPromise = null;
    });

  return inflightPromise;
}

export function prefetchSikeluargamiskinHtml(): void {
  if (readClientSkmCache()) return;
  fetchSikeluargamiskinHtmlCached(false).catch(() => {
    // Abaikan error saat prefetch latar belakang
  });
}
