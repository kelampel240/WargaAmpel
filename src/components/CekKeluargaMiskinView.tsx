import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Globe,
  Loader2,
  RefreshCw,
  Search,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  parseSafeGakinMessageSegments,
  SIKELUARGAMISKIN_URL,
} from '../shared/sikeluargamiskin';

export const CekKeluargaMiskinView: React.FC = () => {
  const [proxyHtml, setProxyHtml] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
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

  const loadWebsiteBox = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await apiFetch<{ html?: string }>('/api/public/sikeluargamiskin/html');
      if (!res?.html) {
        throw new Error('Tampilan halaman sikeluargamiskin.surabaya.go.id kosong.');
      }
      setProxyHtml(res.html);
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
    loadWebsiteBox();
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
    <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs sm:text-sm font-semibold text-[#0B6E4F] tracking-wide">
            Layanan Eksternal Pemerintah Kota Surabaya
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#0F2942] text-balance">
            Cek Keluarga Miskin
          </h1>
          <p className="mt-1.5 text-sm sm:text-base text-slate-600 max-w-2xl">
            Tampilan layanan Sistem Informasi Keluarga Miskin Kota Surabaya ({SIKELUARGAMISKIN_URL}) langsung di dalam halaman ini.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={loadWebsiteBox}
            disabled={loading}
            className="px-4 py-2.5 bg-white hover:bg-slate-50 border border-slate-300 text-[#0F2942] text-sm font-semibold rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Muat Ulang</span>
          </button>

          <a
            href={SIKELUARGAMISKIN_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2.5 bg-[#0B6E4F] hover:bg-[#08553d] text-white text-sm font-semibold rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap"
          >
            <span>Buka Website Asli</span>
            <ExternalLink className="w-4 h-4" aria-hidden="true" />
          </a>
        </div>
      </div>

      {/* Kotak tampilan website sikeluargamiskin.surabaya.go.id melalui server proxy */}
      <section
        aria-label="Kotak Tampilan Website Cek Keluarga Miskin Surabaya"
        className="bg-white border-2 border-slate-200 rounded-2xl overflow-hidden shadow-sm"
      >
        <div className="px-4 sm:px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Globe className="w-4 h-4 text-[#0B6E4F] shrink-0" aria-hidden="true" />
            <span className="font-mono text-xs sm:text-sm text-slate-700 truncate">
              {SIKELUARGAMISKIN_URL}
            </span>
          </div>
          <span className="text-xs font-semibold text-[#0B6E4F]">
            Sistem Informasi Keluarga Miskin (Terhubung Proxy)
          </span>
        </div>

        {loading ? (
          <div className="h-[520px] flex flex-col items-center justify-center gap-3 p-6 text-slate-600 bg-slate-50">
            <Loader2 className="w-8 h-8 text-[#0B6E4F] animate-spin" aria-hidden="true" />
            <p className="text-sm sm:text-base font-medium">
              Memuat tampilan sikeluargamiskin.surabaya.go.id...
            </p>
          </div>
        ) : proxyHtml ? (
          <div className="relative w-full bg-slate-100">
            <iframe
              ref={iframeRef}
              srcDoc={proxyHtml}
              title="Sistem Informasi Keluarga Miskin (sikeluargamiskin.surabaya.go.id)"
              sandbox="allow-scripts allow-forms allow-popups"
              referrerPolicy="no-referrer"
              className="w-full h-[76vh] min-h-[620px] border-0 bg-white block"
            />
          </div>
        ) : (
          <div className="p-6 sm:p-10 space-y-6 bg-slate-50">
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
      </section>
    </main>
  );
};
