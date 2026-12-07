import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileText,
  Landmark,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { CitizenTrackingResponse } from '../shared/types';
import { apiFetch, formatTanggalIndo, getStatusVisual } from '../lib/api';

interface TrackReportViewProps {
  initialTicketId?: string;
}

export const TrackReportView: React.FC<TrackReportViewProps> = ({ initialTicketId = '' }) => {
  const [ticketId, setTicketId] = useState(initialTicketId);
  const [last4Hp, setLast4Hp] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [tracking, setTracking] = useState<CitizenTrackingResponse | null>(null);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setTracking(null);
    if (!ticketId.trim()) {
      setError('Masukkan nomor tiket laporan Anda (contoh: SW-2026-000001).');
      return;
    }
    if (last4Hp.replace(/\D/g, '').length < 4) {
      setError('Masukkan 4 digit terakhir nomor HP pelapor.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiFetch<{ tracking: CitizenTrackingResponse }>('/api/reports/track', {
        method: 'POST',
        body: JSON.stringify({
          ticketId: ticketId.trim(),
          last4Hp,
        }),
      });
      setTracking(res.tracking);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
        <h1 className="font-display text-3xl font-extrabold text-[#0F2942]">
          Cek Perkembangan Laporan
        </h1>
          <p className="mt-2 text-base text-slate-700">
          Masukkan nomor tiket laporan beserta 4 digit terakhir nomor HP pelapor untuk verifikasi. Demi privasi, data pribadi pelapor tidak ditampilkan secara terbuka.
        </p>

        <form onSubmit={handleSearch} className="mt-6 space-y-5">
          <div>
            <label htmlFor="track-ticket" className="block text-base font-semibold text-slate-900 mb-1.5">
              Nomor Tiket Laporan
            </label>
            <input
              id="track-ticket"
              type="text"
              value={ticketId}
              onChange={(e) => setTicketId(e.target.value)}
              placeholder="Contoh: SW-2026-000001"
              className="w-full px-4 py-3 text-base font-mono border border-slate-300 rounded-xl bg-white"
            />
          </div>

          <div>
            <label htmlFor="track-hp" className="block text-base font-semibold text-slate-900 mb-1.5">
              4 Digit Terakhir Nomor HP Terdaftar
            </label>
            <input
              id="track-hp"
              type="text"
              inputMode="numeric"
              maxLength={4}
              value={last4Hp}
              onChange={(e) => setLast4Hp(e.target.value.replace(/\D/g, ''))}
              placeholder="Contoh: 7801"
              className="w-full px-4 py-3 text-base font-mono border border-slate-300 rounded-xl bg-white"
            />
          </div>

          {error && (
            <div role="alert" className="p-4 bg-rose-50 border border-rose-300 rounded-xl text-rose-900 text-base font-medium flex items-start gap-2.5">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="px-6 py-3.5 bg-[#0B6E4F] text-white text-base font-bold rounded-xl hover:bg-[#08553d] transition-colors flex items-center gap-2 cursor-pointer"
          >
            <Search className="w-5 h-5" aria-hidden="true" />
            <span>{loading ? 'Memeriksa...' : 'Cek Perkembangan Laporan'}</span>
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-slate-200 flex items-center gap-2 text-sm text-slate-600">
          <ShieldCheck className="w-4 h-4 text-[#0B6E4F] shrink-0" aria-hidden="true" />
          <span>
            Contoh tiket untuk uji coba cepat: <span className="font-mono font-semibold text-slate-800">SW-2026-000001</span> (4 Digit Terakhir No. HP: <span className="font-mono">7801</span>) atau <span className="font-mono font-semibold text-slate-800">SW-2026-000002</span> (4 Digit Terakhir No. HP: <span className="font-mono">5402</span>).
          </span>
        </div>
      </div>

      {/* Tracking Result */}
      {tracking && (
        <section aria-label="Hasil Pelacakan Laporan" className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
            <div>
              <p className="font-mono text-sm font-semibold text-slate-600 tabular-nums">
                {tracking.idLaporan} · {formatTanggalIndo(tracking.tanggalLaporan)}
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold text-[#0F2942]">
                {tracking.judulLaporan}
              </h2>
              <p className="mt-1 text-base text-slate-700">
                {tracking.namaLayanan} · {tracking.lokasiRingkas}
              </p>
            </div>
            {(() => {
              const vis = getStatusVisual(tracking.statusTerbaru);
              return (
                <div className={`px-4 py-2 rounded-lg border ${vis.bgClass} ${vis.borderClass} ${vis.textClass} font-bold text-sm flex items-center gap-2`}>
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{tracking.statusTerbaru}</span>
                </div>
              );
            })()}
          </div>

          {tracking.statusTerbaru === 'Sudah diperbaiki atau ditangani' && (
            <div className="p-5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-3">
              <CheckCircle2 className="w-6 h-6 text-[#0B6E4F] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-display font-bold text-emerald-950">Penanganan Laporan Selesai</p>
                <p className="mt-1 text-base text-emerald-900">
                  Laporan Anda telah selesai diperbaiki atau ditangani oleh petugas Kelurahan Ampel. Anda dapat memeriksa catatan tindak lanjut dan foto/dokumen bukti penyelesaian di bawah ini.
                </p>
              </div>
            </div>
          )}

          {tracking.pesanKhususDinas && (
            <div className="p-5 bg-indigo-50 border border-indigo-200 rounded-xl flex items-start gap-3">
              <Landmark className="w-6 h-6 text-indigo-800 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-display font-bold text-indigo-950">Informasi Pengusulan ke Dinas</p>
                <p className="mt-1 text-base text-indigo-900">{tracking.pesanKhususDinas}</p>
              </div>
            </div>
          )}

          {tracking.alasanPenolakan && (
            <div className="p-5 bg-rose-50 border border-rose-200 rounded-xl">
              <p className="font-display font-bold text-rose-950">Keterangan Penolakan / Kendala</p>
              <p className="mt-1 text-base text-rose-900">{tracking.alasanPenolakan}</p>
            </div>
          )}

          <div>
            <h3 className="font-display text-lg font-bold text-[#0F2942] mb-4 flex items-center gap-2">
              <Clock className="w-5 h-5 text-[#0B6E4F]" aria-hidden="true" />
              <span>Riwayat Tindak Lanjut Petugas</span>
            </h3>
            <ol className="space-y-4">
              {(Array.isArray(tracking.riwayatTindakLanjut) ? tracking.riwayatTindakLanjut : []).map((item) => (
                <li
                  key={item.idUpdate}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
                    <span className="font-bold text-[#0F2942]">{item.status}</span>
                    <span className="font-mono tabular-nums">{item.tanggalUpdate} · {item.petugas}</span>
                  </div>
                  <p className="mt-2 text-base text-slate-800">{item.keterangan}</p>
                  {(item.dinasTujuan || item.nomorSurat) && (
                    <p className="mt-2 text-sm text-indigo-900 font-medium">
                      {item.dinasTujuan && <span>Dinas tujuan: {item.dinasTujuan}</span>}
                      {item.dinasTujuan && item.nomorSurat && ' · '}
                      {item.nomorSurat && <span className="font-mono">No. Surat: {item.nomorSurat}</span>}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          </div>

          <div>
            <h3 className="font-display text-lg font-bold text-[#0F2942] mb-4 flex items-center gap-2">
              <FileText className="w-5 h-5 text-[#0B6E4F]" aria-hidden="true" />
              <span>
                Bukti Penanganan untuk Warga ({(Array.isArray(tracking.buktiPublik) ? tracking.buktiPublik : []).length})
              </span>
            </h3>
            {(Array.isArray(tracking.buktiPublik) ? tracking.buktiPublik : []).length === 0 ? (
              <p className="text-base text-slate-600">
                Belum ada foto atau dokumen bukti publik yang dilampirkan.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {(Array.isArray(tracking.buktiPublik) ? tracking.buktiPublik : []).map((doc) => (
                  <div key={doc.idBukti} className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                    {doc.mimeType.startsWith('image/') ? (
                      <img
                        src={doc.previewUrl}
                        alt={`${doc.jenisBukti} - ${doc.namaFile}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-48 object-cover bg-slate-100"
                      />
                    ) : (
                      <div className="h-36 bg-slate-100 flex flex-col items-center justify-center p-4">
                        <FileText className="w-10 h-10 text-[#0F2942]" aria-hidden="true" />
                        <span className="mt-2 text-sm font-medium text-slate-700">{doc.namaFile}</span>
                      </div>
                    )}
                    <div className="p-4 flex items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-slate-900 text-sm">{doc.jenisBukti}</p>
                        <p className="text-xs text-slate-600">{formatTanggalIndo(doc.tanggalUpload)}</p>
                      </div>
                      <a
                        href={doc.fileUrl || doc.previewUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-1.5 text-sm font-semibold text-[#0B6E4F] border border-emerald-300 rounded-lg hover:bg-emerald-50 whitespace-nowrap shrink-0"
                      >
                        Lihat File
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}
    </main>
  );
};
