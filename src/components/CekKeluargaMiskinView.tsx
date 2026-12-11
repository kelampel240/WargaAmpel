import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Search,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  fetchSikeluargamiskinHtmlCached,
  readClientSkmCache,
} from '../lib/sikeluargamiskinCache';
import {
  parseSafeGakinMessageSegments,
  SIKELUARGAMISKIN_URL,
} from '../shared/sikeluargamiskin';

export const CekKeluargaMiskinView: React.FC<{ isAndroid?: boolean }> = ({
  isAndroid = false,
}) => {
  const initialCached = readClientSkmCache();
  const [proxyHtml, setProxyHtml] = useState<string>(initialCached);
  const [loading, setLoading] = useState<boolean>(!initialCached);
  const [loadError, setLoadError] = useState<string>('');
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  // Fallback native lookup state (jika proxy HTML tidak dapat dimuat)
  const [fallbackNik, setFallbackNik] = useState<string>('');
  const [checkingNik, setCheckingNik] = useState<boolean>(false);
  const [fallbackResult, setFallbackResult] = useState<{
    status: number | boolean;
    message: string;
  } | null>(null);
  const [fallbackError, setFallbackError] = useState<string>('');

  const loadWebsiteBox = useCallback(async (forceRefresh = false) => {
    const cached = forceRefresh ? '' : readClientSkmCache();
    if (cached) {
      setProxyHtml(cached);
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError('');
    try {
      const html = await fetchSikeluargamiskinHtmlCached(forceRefresh);
      setProxyHtml(html);
    } catch (err) {
      setProxyHtml('');
      setLoadError(
        (err as Error).message ||
          'Gagal memuat tampilan langsung dari sikeluargamiskin.surabaya.go.id.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWebsiteBox(false);
  }, [loadWebsiteBox]);

  useEffect(() => {
    const handleBridgeMessage = async (event: MessageEvent) => {
      const targetWindow = iframeRef.current?.contentWindow;
      if (!targetWindow || event.source !== targetWindow) return;
      const data = event.data as { type?: string; nik?: string } | null;
      if (!data || data.type !== 'SIKELUARGAMISKIN_CEK_NIK') return;

      const nik = String(data.nik || '').trim();
      try {
        const res = await apiFetch<{ status?: number | boolean; message?: string }>(
          '/api/public/sikeluargamiskin/cek',
          {
            method: 'POST',
            body: JSON.stringify({ nik }),
          }
        );
        targetWindow.postMessage(
          {
            type: 'SIKELUARGAMISKIN_CEK_RESULT',
            status: res.status ?? 0,
            message: res.message || '',
          },
          '*'
        );
      } catch (err) {
        targetWindow.postMessage(
          {
            type: 'SIKELUARGAMISKIN_CEK_RESULT',
            status: 0,
            error:
              (err as Error).message ||
              'Gagal memeriksa NIK ke sikeluargamiskin.surabaya.go.id.',
          },
          '*'
        );
      }
    };

    window.addEventListener('message', handleBridgeMessage);
    return () => window.removeEventListener('message', handleBridgeMessage);
  }, []);

  const handleFallbackCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    setFallbackError('');
    setFallbackResult(null);
    const cleanedNik = fallbackNik.trim();
    if (!/^\d{8,20}$/.test(cleanedNik)) {
      setFallbackError('Masukkan NIK yang valid (8 sampai 20 digit angka).');
      return;
    }
    setCheckingNik(true);
    try {
      const res = await apiFetch<{ status?: number | boolean; message?: string }>(
        '/api/public/sikeluargamiskin/cek',
        {
          method: 'POST',
          body: JSON.stringify({ nik: cleanedNik }),
        }
      );
      setFallbackResult({
        status: res.status ?? 0,
        message: res.message || '',
      });
    } catch (err) {
      setFallbackError((err as Error).message || 'Gagal memeriksa NIK.');
    } finally {
      setCheckingNik(false);
    }
  };

  return (
    <main className="w-full">
      {loading ? (
        <div
          className={`w-full flex flex-col items-center justify-center gap-3 p-6 text-slate-600 bg-slate-50 ${
            isAndroid ? 'h-[calc(100vh-7.5rem)] min-h-[520px]' : 'h-[calc(100vh-4rem)] min-h-[640px]'
          }`}
        >
          <Loader2 className="w-8 h-8 text-[#0B6E4F] animate-spin" aria-hidden="true" />
          <p className="text-sm sm:text-base font-medium">
            Memuat sikeluargamiskin.surabaya.go.id...
          </p>
        </div>
      ) : proxyHtml ? (
        <iframe
          ref={iframeRef}
          srcDoc={proxyHtml}
          title="Sistem Informasi Keluarga Miskin (sikeluargamiskin.surabaya.go.id)"
          sandbox="allow-scripts allow-forms allow-popups"
          referrerPolicy="no-referrer"
          className={`w-full border-0 bg-white block ${
            isAndroid ? 'h-[calc(100vh-7.5rem)] min-h-[520px]' : 'h-[calc(100vh-4rem)] min-h-[680px]'
          }`}
        />
      ) : (
        <div
          className={`p-5 sm:p-10 space-y-6 bg-slate-50 ${
            isAndroid ? 'min-h-[calc(100vh-7.5rem)] pb-24' : 'min-h-[calc(100vh-4rem)]'
          }`}
        >
            <div className="max-w-xl mx-auto bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
              <div>
                <h2 className="font-display text-xl font-bold text-[#0F2942]">
                  Cek Keluarga Miskin / Keluarga Pra Miskin
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Masukkan NIK warga untuk memeriksa status langsung ke {SIKELUARGAMISKIN_URL}.
                </p>
              </div>

              {loadError && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
                  Catatan: Tampilan penuh sedang dialihkan ke mode cek NIK langsung ({loadError}).
                </div>
              )}

              <form onSubmit={handleFallbackCheck} className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  inputMode="numeric"
                  value={fallbackNik}
                  onChange={(e) => setFallbackNik(e.target.value)}
                  placeholder="Ketik NIK (16 digit)..."
                  className="flex-1 px-4 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:border-[#0B6E4F]"
                />
                <button
                  type="submit"
                  disabled={checkingNik}
                  className="px-5 py-2.5 bg-[#0B6E4F] hover:bg-[#08553d] text-white text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <Search className="w-4 h-4" aria-hidden="true" />
                  <span>{checkingNik ? 'Mencari...' : 'Cari'}</span>
                </button>
              </form>

              {fallbackError && (
                <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-sm text-rose-900 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{fallbackError}</span>
                </div>
              )}

              {fallbackResult && (
                <div
                  className={`p-4 rounded-xl border text-sm leading-relaxed flex items-start gap-2.5 ${
                    fallbackResult.status
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                      : 'bg-rose-50 border-rose-200 text-rose-950'
                  }`}
                >
                  {fallbackResult.status ? (
                    <CheckCircle2 className="w-5 h-5 text-[#0B6E4F] shrink-0 mt-0.5" aria-hidden="true" />
                  ) : (
                    <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                  )}
                  <p>
                    {parseSafeGakinMessageSegments(fallbackResult.message).map((seg, i) =>
                      seg.bold ? (
                        <strong key={i}>{seg.text}</strong>
                      ) : (
                        <React.Fragment key={i}>{seg.text}</React.Fragment>
                      )
                    )}
                  </p>
                </div>
              )}
            </div>
          </div>
      )}
    </main>
  );
};
