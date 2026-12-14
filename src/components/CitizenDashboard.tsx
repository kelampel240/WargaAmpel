import React, { useEffect, useState } from 'react';
import { Bell, CheckCircle2, Download, ExternalLink, FileDown, FilePlus2, FileText, Landmark, Megaphone } from 'lucide-react';
import {
  CitizenTrackingResponse,
  PublicUserSession,
  SheetContohFile,
  SheetNotifikasi,
  SheetPengumuman,
} from '../shared/types';
import { apiFetch, formatTanggalIndo, getStatusVisual } from '../lib/api';
import { sortCitizenReportsNewestFirst } from '../shared/siwargaLogic';

interface CitizenDashboardProps {
  user: PublicUserSession;
  templateFiles?: SheetContohFile[];
  onNewReport: () => void;
  onGoServices?: () => void;
}

export const CitizenDashboard: React.FC<CitizenDashboardProps> = ({
  user,
  templateFiles = [],
  onNewReport,
  onGoServices,
}) => {
  const [myReports, setMyReports] = useState<CitizenTrackingResponse[]>([]);
  const [notifications, setNotifications] = useState<SheetNotifikasi[]>([]);
  const [announcements, setAnnouncements] = useState<SheetPengumuman[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const loadData = async () => {
    setMyReports([]);
    setNotifications([]);
    setLoading(true);
    try {
      const res = await apiFetch<{
        myReports?: CitizenTrackingResponse[];
        reports?: CitizenTrackingResponse[];
        notifications?: SheetNotifikasi[];
        announcements?: SheetPengumuman[];
      }>('/api/citizen/dashboard');
      const reports = Array.isArray(res?.myReports)
        ? res.myReports
        : Array.isArray(res?.reports)
        ? res.reports
        : [];
      setMyReports(sortCitizenReportsNewestFirst(reports));
      setNotifications(Array.isArray(res?.notifications) ? res.notifications : []);
      setAnnouncements(Array.isArray(res?.announcements) ? res.announcements : []);
    } catch {
      try {
        const [repRes, annRes] = await Promise.all([
          apiFetch<{
            myReports?: CitizenTrackingResponse[];
            reports?: CitizenTrackingResponse[];
            notifications?: SheetNotifikasi[];
          }>('/api/citizen/reports'),
          apiFetch<{ announcements?: SheetPengumuman[] }>('/api/public/announcements').catch(() => ({
            announcements: [],
          })),
        ]);
        const reports = Array.isArray(repRes?.myReports)
          ? repRes.myReports
          : Array.isArray(repRes?.reports)
          ? repRes.reports
          : [];
        setMyReports(sortCitizenReportsNewestFirst(reports));
        setNotifications(Array.isArray(repRes?.notifications) ? repRes.notifications : []);
        setAnnouncements(Array.isArray(annRes?.announcements) ? annRes.announcements : []);
      } catch (fallbackErr) {
        console.error(fallbackErr);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [user.idUser]);

  const markRead = async (id: string) => {
    await apiFetch(`/api/citizen/notifications/${id}/read`, { method: 'POST' });
    setNotifications((prev) => prev.map((n) => (n.ID_NOTIFIKASI === id ? { ...n, DIBACA: true } : n)));
  };

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-slate-600">
            Dashboard Warga · NIK {user.nikMasked || 'Terverifikasi'}
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-extrabold text-[#0F2942]">
            Selamat datang, {user.namaLengkap}
          </h1>
          <p className="mt-1 text-base text-slate-700">
            {user.alamat || 'Kelurahan Ampel'} · {user.rtRw || 'Wilayah Kelurahan Ampel'}
          </p>
        </div>
        <button
          type="button"
          onClick={onNewReport}
          className="px-5 py-3.5 bg-[#0B6E4F] text-white text-base font-bold rounded-xl hover:bg-[#08553d] transition-colors flex items-center gap-2 cursor-pointer"
        >
          <FilePlus2 className="w-5 h-5" aria-hidden="true" />
          <span>Buat Laporan atau Permohonan Baru</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: My Reports */}
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-6">
          <h2 className="font-display text-xl font-bold text-[#0F2942] mb-4">
            Riwayat Laporan &amp; Permohonan Saya ({myReports.length})
          </h2>

          {loading ? (
            <p className="text-base text-slate-600 py-6">Memuat laporan Anda...</p>
          ) : myReports.length === 0 ? (
            <div className="p-8 text-center border border-dashed border-slate-300 rounded-xl bg-slate-50">
              <p className="text-base text-slate-700">Anda belum memiliki riwayat laporan.</p>
              <button
                type="button"
                onClick={onNewReport}
                className="mt-4 px-5 py-2.5 bg-[#0B6E4F] text-white text-sm font-bold rounded-lg cursor-pointer"
              >
                Kirim Laporan Pertama
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {myReports.map((rep) => {
                const vis = getStatusVisual(rep.statusTerbaru);
                const isOpen = expandedId === rep.idLaporan;
                return (
                  <div key={rep.idLaporan} className="border border-slate-200 rounded-xl p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-mono text-xs font-semibold text-slate-500 tabular-nums">
                          {rep.idLaporan} · {formatTanggalIndo(rep.tanggalLaporan)} · {rep.namaLayanan}
                        </p>
                        <h3 className="mt-1 font-display text-lg font-bold text-slate-900">
                          {rep.judulLaporan}
                        </h3>
                      </div>
                      <span className={`px-3 py-1 rounded-lg border text-xs font-bold ${vis.bgClass} ${vis.borderClass} ${vis.textClass}`}>
                        {rep.statusTerbaru}
                      </span>
                    </div>

                    {rep.statusTerbaru === 'Sudah diperbaiki atau ditangani' && (
                      <div className="mt-3 p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-emerald-950 flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#0B6E4F] shrink-0 mt-0.5" aria-hidden="true" />
                        <span>
                          <strong>Penanganan Selesai:</strong> Laporan Anda sudah ditangani oleh petugas Kelurahan Ampel. Buka rincian untuk melihat catatan &amp; bukti penyelesaian.
                        </span>
                      </div>
                    )}

                    {rep.pesanKhususDinas && (
                      <div className="mt-3 p-3 bg-indigo-50 border border-indigo-200 rounded-lg text-sm text-indigo-900 flex items-start gap-2">
                        <Landmark className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{rep.pesanKhususDinas}</span>
                      </div>
                    )}

                    <div className="mt-4 flex items-center justify-between">
                      <span className="text-sm text-slate-600">
                        {(rep.riwayatTindakLanjut || []).length} catatan tindak lanjut · {(rep.buktiPublik || []).length} bukti publik
                      </span>
                      <button
                        type="button"
                        onClick={() => setExpandedId(isOpen ? null : rep.idLaporan)}
                        className="text-sm font-bold text-[#0B6E4F] hover:underline cursor-pointer"
                      >
                        {isOpen ? 'Tutup Rincian' : 'Lihat Riwayat & Bukti'}
                      </button>
                    </div>

                    {isOpen && (
                      <div className="mt-4 pt-4 border-t border-slate-200 space-y-3">
                        {(rep.riwayatTindakLanjut || []).map((upd) => (
                          <div key={upd.idUpdate} className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-sm">
                            <div className="flex justify-between font-semibold text-slate-900">
                              <span>{upd.status}</span>
                              <span className="font-mono text-xs text-slate-500">{upd.tanggalUpdate}</span>
                            </div>
                            <p className="mt-1 text-slate-700">{upd.keterangan}</p>
                          </div>
                        ))}
                        {(rep.buktiPublik || []).length > 0 && (
                          <div className="space-y-2 pt-2">
                            <p className="text-xs font-bold text-[#0F2942]">
                              Bukti Penanganan dari Petugas ({(rep.buktiPublik || []).length})
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              {(rep.buktiPublik || []).map((doc) => {
                                const isImg = String(doc.mimeType || '').startsWith('image/');
                                const linkHref = doc.fileUrl || doc.previewUrl;
                                return (
                                  <div
                                    key={doc.idBukti}
                                    className="border border-slate-200 rounded-xl overflow-hidden bg-white"
                                  >
                                    {isImg ? (
                                      <img
                                        src={doc.previewUrl}
                                        alt={`${doc.jenisBukti} - ${doc.namaFile}`}
                                        referrerPolicy="no-referrer"
                                        className="w-full h-40 object-cover bg-slate-100"
                                      />
                                    ) : (
                                      <div className="h-28 bg-slate-100 flex flex-col items-center justify-center p-3">
                                        <FileText className="w-8 h-8 text-[#0F2942]" aria-hidden="true" />
                                        <span className="mt-1 text-xs font-medium text-slate-700 truncate max-w-full">
                                          {doc.namaFile}
                                        </span>
                                      </div>
                                    )}
                                    <div className="p-3 flex items-center justify-between gap-2">
                                      <div className="min-w-0">
                                        <p className="text-sm font-semibold text-slate-900 truncate">{doc.jenisBukti}</p>
                                        <p className="text-xs text-slate-500 truncate">{formatTanggalIndo(doc.tanggalUpload)}</p>
                                      </div>
                                      <a
                                        href={linkHref}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="px-2.5 py-1.5 text-xs font-semibold text-[#0B6E4F] border border-emerald-300 rounded-lg hover:bg-emerald-50 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                                      >
                                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                                        <span>Lihat</span>
                                      </a>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right: Notifications + Announcements */}
        <aside className="lg:col-span-4 space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-6">
            <h2 className="font-display text-lg font-bold text-[#0F2942] flex items-center gap-2 mb-4">
              <Bell className="w-5 h-5 text-[#0B6E4F]" aria-hidden="true" />
              <span>Notifikasi untuk Anda</span>
            </h2>
            {notifications.length === 0 ? (
              <p className="text-sm text-slate-600">Belum ada notifikasi baru.</p>
            ) : (
              <div className="space-y-3">
                {notifications.map((n) => (
                  <div
                    key={n.ID_NOTIFIKASI}
                    className={`p-3.5 rounded-xl border ${
                      n.DIBACA ? 'bg-white border-slate-200' : 'bg-emerald-50/70 border-emerald-200'
                    }`}
                  >
                    <p className="font-semibold text-sm text-slate-900">{n.JUDUL}</p>
                    <p className="mt-1 text-sm text-slate-700">{n.PESAN}</p>
                    {!n.DIBACA && (
                      <button
                        type="button"
                        onClick={() => markRead(n.ID_NOTIFIKASI)}
                        className="mt-2 text-xs font-bold text-[#0B6E4F] hover:underline cursor-pointer"
                      >
                        Tandai sudah dibaca
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-6">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="font-display text-lg font-bold text-[#0F2942] flex items-center gap-2">
                <FileDown className="w-5 h-5 text-[#0B6E4F]" aria-hidden="true" />
                <span>Contoh File &amp; Blangko</span>
              </h2>
              {onGoServices && (
                <button
                  type="button"
                  onClick={onGoServices}
                  className="text-xs font-bold text-[#0B6E4F] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Semua Layanan
                </button>
              )}
            </div>
            {templateFiles.filter((f) => f.AKTIF !== false).length === 0 ? (
              <p className="text-sm text-slate-600">
                Belum ada contoh file terunggah. Anda tetap bisa mengunduh formulir layanan dari halaman Layanan Kelurahan.
              </p>
            ) : (
              <div className="space-y-3">
                {templateFiles
                  .filter((f) => f.AKTIF !== false)
                  .slice(0, 6)
                  .map((file) => (
                    <div
                      key={file.ID_FILE}
                      className="p-3 border border-slate-200 rounded-xl flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#0B6E4F]">
                          {file.NAMA_LAYANAN || 'Semua Layanan'}
                        </p>
                        <p className="font-semibold text-sm text-slate-900 truncate">
                          {file.JUDUL_FILE}
                        </p>
                        {file.KETERANGAN && (
                          <p className="mt-0.5 text-xs text-slate-600 line-clamp-2">{file.KETERANGAN}</p>
                        )}
                      </div>
                      <a
                        href={file.FILE_URL}
                        download={file.NAMA_FILE_ASLI || undefined}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-1.5 bg-[#0B6E4F] hover:bg-[#08553d] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Unduh</span>
                      </a>
                    </div>
                  ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-6">
            <h2 className="font-display text-lg font-bold text-[#0F2942] flex items-center gap-2 mb-4">
              <Megaphone className="w-5 h-5 text-[#0F2942]" aria-hidden="true" />
              <span>Pengumuman Kelurahan</span>
            </h2>
            <div className="space-y-3">
              {announcements.slice(0, 3).map((a) => (
                <div key={a.ID_PENGUMUMAN} className="pb-3 border-b border-slate-100 last:border-b-0 last:pb-0">
                  <p className="text-xs font-semibold text-[#0B6E4F]">{a.KATEGORI} · {formatTanggalIndo(a.TANGGAL_TERBIT)}</p>
                  <p className="mt-0.5 font-semibold text-sm text-slate-900">{a.JUDUL}</p>
                  <p className="mt-1 text-xs text-slate-600">{a.RINGKASAN}</p>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
};
