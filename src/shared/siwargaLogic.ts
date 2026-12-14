import {
  AdminDashboardStats,
  CitizenTrackingResponse,
  DEFAULT_KELURAHAN_SECTION_ITEMS,
  EvidenceType,
  KelurahanSectionItem,
  REPORT_STATUSES,
  ReportStatus,
  SheetBuktiDokumen,
  SheetKonfigurasiForm,
  SheetLaporan,
  SheetPetugas,
  SheetTindakLanjut,
  SheetWarga,
  UserRole,
} from './types';

export const DINAS_PROPOSAL_MESSAGE =
  'Usulan telah disampaikan kepada dinas terkait. Saat ini pemerintah kelurahan sedang menunggu tindak lanjut.';

export const ALLOWED_EVIDENCE_MIMES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'application/pdf',
] as const;

export function maskNik(nik: string): string {
  const digits = nik.replace(/\D/g, '');
  if (digits.length < 10) return '******';
  return `${digits.slice(0, 6)}******${digits.slice(-4)}`;
}

export function maskKk(kk: string): string {
  const digits = kk.replace(/\D/g, '');
  if (digits.length < 10) return '******';
  return `${digits.slice(0, 6)}******${digits.slice(-4)}`;
}

export function formatTicketNumber(year: number, sequence: number): string {
  const padded = String(sequence).padStart(6, '0');
  return `SW-${year}-${padded}`;
}

export function isValidReportStatus(status: string): status is ReportStatus {
  return (REPORT_STATUSES as readonly string[]).includes(status);
}

export function validateEvidenceFile(
  fileName: string,
  mimeType: string,
  sizeBytes: number,
  maxSizeMb = 5
): { valid: boolean; error?: string } {
  if (!fileName || fileName.trim().length === 0) {
    return { valid: false, error: 'Nama file wajib diisi.' };
  }
  const normalizedMime = mimeType.toLowerCase().trim();
  const isAllowedMime = (ALLOWED_EVIDENCE_MIMES as readonly string[]).includes(normalizedMime);
  const ext = fileName.toLowerCase().split('.').pop() || '';
  const isAllowedExt = ['jpg', 'jpeg', 'png', 'pdf'].includes(ext);

  if (!isAllowedMime || !isAllowedExt) {
    return {
      valid: false,
      error: 'Format file tidak didukung. Gunakan file JPG, PNG, atau PDF.',
    };
  }
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return { valid: false, error: 'File kosong atau rusak.' };
  }
  const maxBytes = maxSizeMb * 1024 * 1024;
  if (sizeBytes > maxBytes) {
    return {
      valid: false,
      error: `Ukuran file melebihi batas maksimal ${maxSizeMb} MB.`,
    };
  }
  return { valid: true };
}

export function validateFollowUpUpdate(input: {
  status: string;
  keterangan: string;
  dinasTujuan?: string;
  nomorSurat?: string;
  hasCompletedEvidence?: boolean;
}): { valid: boolean; error?: string } {
  if (!isValidReportStatus(input.status)) {
    return { valid: false, error: 'Status penanganan tidak valid.' };
  }
  if (!input.keterangan || input.keterangan.trim().length < 5) {
    return {
      valid: false,
      error: 'Keterangan tindakan wajib diisi minimal 5 karakter.',
    };
  }
  if (
    input.status === 'Tidak dapat ditindaklanjuti' &&
    input.keterangan.trim().length < 15
  ) {
    return {
      valid: false,
      error:
        'Status "Tidak dapat ditindaklanjuti" wajib disertai alasan tertulis yang jelas (minimal 15 karakter).',
    };
  }
  if (
    input.status === 'Sudah diusulkan ke dinas terkait' &&
    (!input.dinasTujuan || input.dinasTujuan.trim().length < 3)
  ) {
    return {
      valid: false,
      error: 'Nama dinas tujuan wajib diisi saat mengusulkan laporan ke dinas.',
    };
  }
  return { valid: true };
}

export function validateDynamicFormFields(
  fields: SheetKonfigurasiForm[],
  values: Record<string, string | string[]>
): { valid: boolean; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  for (const field of fields) {
    if (!field.WAJIB) continue;
    if (field.TIPE_ISIAN === 'photo' || field.TIPE_ISIAN === 'pdf') {
      // File attachments may be submitted separately or via base64 indicator
      const val = values[field.ID_FIELD];
      if (!val || (Array.isArray(val) && val.length === 0) || (typeof val === 'string' && val.trim() === '')) {
        errors[field.ID_FIELD] = `${field.LABEL_PERTANYAAN} wajib dilengkapi.`;
      }
      continue;
    }
    const raw = values[field.ID_FIELD];
    if (Array.isArray(raw)) {
      if (raw.length === 0) {
        errors[field.ID_FIELD] = `${field.LABEL_PERTANYAAN} wajib dipilih minimal satu.`;
      }
    } else if (!raw || String(raw).trim() === '') {
      errors[field.ID_FIELD] = `${field.LABEL_PERTANYAAN} wajib diisi.`;
    }
  }
  return { valid: Object.keys(errors).length === 0, errors };
}

export function verifyCitizenTrackingAccess(
  report: SheetLaporan,
  verificationInput: {
    last4Hp?: string;
    kodeVerifikasi?: string;
  }
): boolean {
  const last4 = (verificationInput.last4Hp || '').replace(/\D/g, '').slice(-4);
  const reportPhoneDigits = report.NO_HP_PELAPOR.replace(/\D/g, '');
  const reportLast4 = reportPhoneDigits.slice(-4);

  if (last4.length === 4 && reportLast4.length === 4 && last4 === reportLast4) {
    return true;
  }
  return false;
}

export function sanitizeReportForCitizenTracking(
  report: SheetLaporan,
  followUps: SheetTindakLanjut[],
  evidenceList: SheetBuktiDokumen[]
): CitizenTrackingResponse {
  const reportFollowUps = followUps
    .filter((f) => f.ID_LAPORAN === report.ID_LAPORAN)
    .sort((a, b) => a.CREATED_AT.localeCompare(b.CREATED_AT));

  const publicEvidence = evidenceList
    .filter(
      (b) =>
        b.ID_LAPORAN === report.ID_LAPORAN &&
        b.VISIBILITAS === 'PUBLIK_WARGA'
    )
    .sort((a, b) => a.TANGGAL_UPLOAD.localeCompare(b.TANGGAL_UPLOAD));

  const showDinasMessage =
    report.STATUS_TERBARU === 'Sudah diusulkan ke dinas terkait' ||
    report.STATUS_TERBARU === 'Menunggu tindak lanjut dinas';

  // Enforce: Never expose reporter's full name, phone, NIK, or exact home address in public tracking
  return {
    idLaporan: report.ID_LAPORAN,
    judulLaporan: report.JUDUL_LAPORAN,
    namaLayanan:
      report.KODE_GRUP === 'GENERAL_INQUIRY'
        ? 'Laporan Umum (Menunggu Klasifikasi Petugas)'
        : report.NAMA_LAYANAN,
    kodeGrup: report.KODE_GRUP,
    statusTerbaru: report.STATUS_TERBARU,
    pesanKhususDinas: showDinasMessage ? DINAS_PROPOSAL_MESSAGE : null,
    alasanPenolakan:
      report.STATUS_TERBARU === 'Tidak dapat ditindaklanjuti'
        ? report.ALASAN_TIDAK_DITINDAKLANJUTI ||
          reportFollowUps[reportFollowUps.length - 1]?.KETERANGAN ||
          null
        : null,
    tanggalLaporan: report.CREATED_AT,
    lokasiRingkas: report.RT_RW ? `Wilayah ${report.RT_RW}, Kelurahan Ampel` : 'Kelurahan Ampel',
    petugasPenanggungJawab: report.NAMA_PETUGAS_TUGAS || 'Tim Pelayanan Kelurahan Ampel',
    riwayatTindakLanjut: reportFollowUps.map((f) => ({
      idUpdate: f.ID_UPDATE,
      tanggalUpdate: f.TANGGAL_UPDATE,
      status: f.STATUS,
      keterangan: f.KETERANGAN,
      dinasTujuan: f.DINAS_TUJUAN,
      nomorSurat: f.NOMOR_SURAT,
      petugas: f.PETUGAS,
    })),
    buktiPublik: publicEvidence.map((b) => ({
      idBukti: b.ID_BUKTI,
      idUpdate: b.ID_UPDATE,
      namaFile: b.NAMA_FILE,
      mimeType: b.MIME_TYPE,
      jenisBukti: b.JENIS_BUKTI as EvidenceType,
      tanggalUpload: b.TANGGAL_UPLOAD,
      previewUrl: `/api/evidence/${encodeURIComponent(b.ID_BUKTI)}?ticket=${encodeURIComponent(report.ID_LAPORAN)}`,
    })),
  };
}

export function sortCitizenReportsNewestFirst<
  T extends { tanggalLaporan?: string; idLaporan?: string }
>(reports: T[]): T[] {
  return [...reports].sort((a, b) => {
    const tA = a.tanggalLaporan ? Date.parse(String(a.tanggalLaporan)) : NaN;
    const tB = b.tanggalLaporan ? Date.parse(String(b.tanggalLaporan)) : NaN;
    const validA = Number.isFinite(tA);
    const validB = Number.isFinite(tB);

    if (validA && validB && tB !== tA) {
      return tB - tA;
    }
    if (validB && !validA) return 1;
    if (validA && !validB) return -1;

    const strCompare = String(b.tanggalLaporan || '').localeCompare(String(a.tanggalLaporan || ''));
    if (strCompare !== 0) return strCompare;
    return String(b.idLaporan || '').localeCompare(String(a.idLaporan || ''));
  });
}

export function extractRwNumber(rtRw?: string): string | null {
  const match = String(rtRw || '').match(/rw\s*[.:/-]?\s*0*(\d+)/i);
  return match ? String(Number(match[1])) : null;
}

export function isDifferentWilayahRw(userRtRw?: string, reportRtRw?: string): boolean {
  const userRw = extractRwNumber(userRtRw);
  const reportRw = extractRwNumber(reportRtRw);
  return Boolean(userRw && reportRw && userRw !== reportRw);
}

export function canCitizenViewDashboardReport(
  report: Pick<SheetLaporan, 'ID_USER_PELAPOR' | 'ID_WARGA' | 'RT_RW'>,
  actor: { idUser?: string; idWarga?: string; rtRw?: string }
): boolean {
  const actorIdUser = String(actor.idUser || '').trim();
  if (!actorIdUser) return false;

  const reportUserId = String(report.ID_USER_PELAPOR || '').trim();
  if (reportUserId) {
    return reportUserId === actorIdUser;
  }

  // Laporan lama/tanpa ID_USER_PELAPOR hanya dicocokkan jika ID_WARGA sama dan bukan dari RW lain (tanpa fallback nomor HP lintas akun).
  const actorIdWarga = String(actor.idWarga || '').trim();
  const reportWargaId = String(report.ID_WARGA || '').trim();
  if (!actorIdWarga || !reportWargaId || reportWargaId !== actorIdWarga) {
    return false;
  }
  return !isDifferentWilayahRw(actor.rtRw, report.RT_RW);
}

export function filterReportsForCitizenDashboard(
  reports: SheetLaporan[],
  actor: { idUser?: string; idWarga?: string; rtRw?: string }
): SheetLaporan[] {
  return reports.filter((r) => canCitizenViewDashboardReport(r, actor));
}

export function canUserTrackReport(
  report: Pick<SheetLaporan, 'ID_USER_PELAPOR' | 'RT_RW'>,
  sessionUser?: { idUser?: string; role?: UserRole; rtRw?: string } | null
): { allowed: boolean; reason?: string } {
  if (!sessionUser || sessionUser.role !== 'WARGA') {
    return { allowed: true };
  }

  const reportOwnerId = String(report.ID_USER_PELAPOR || '').trim();
  const actorIdUser = String(sessionUser.idUser || '').trim();
  if (reportOwnerId && reportOwnerId !== actorIdUser) {
    return {
      allowed: false,
      reason: 'Laporan ini milik akun warga lain dan tidak dapat diakses dari akun warga Anda.',
    };
  }

  if (!reportOwnerId && isDifferentWilayahRw(sessionUser.rtRw, report.RT_RW)) {
    return {
      allowed: false,
      reason: 'Laporan warga di wilayah lain tidak dapat diakses dari akun warga Anda.',
    };
  }

  return { allowed: true };
}

function normalizeSectionLookupKey(name: string): string {
  return name.trim().toLowerCase().replace(/ketenteraman/g, 'ketentraman');
}

export function getDefaultKelurahanSectionDescription(nama: string): string {
  const targetKey = normalizeSectionLookupKey(nama);
  const found = DEFAULT_KELURAHAN_SECTION_ITEMS.find(
    (item) => normalizeSectionLookupKey(item.nama) === targetKey
  );
  return found ? found.keterangan : '';
}

export function normalizeKelurahanSectionItems(
  rawList: unknown,
  rawDetails?: unknown
): KelurahanSectionItem[] {
  const detailMap = new Map<string, string>();
  if (Array.isArray(rawDetails)) {
    for (const entry of rawDetails) {
      if (entry && typeof entry === 'object' && 'nama' in entry) {
        const nama = String((entry as { nama?: unknown }).nama ?? '').trim();
        if (!nama) continue;
        const keterangan = String((entry as { keterangan?: unknown }).keterangan ?? '').trim();
        detailMap.set(normalizeSectionLookupKey(nama), keterangan);
      }
    }
  } else if (rawDetails && typeof rawDetails === 'object') {
    for (const [key, val] of Object.entries(rawDetails as Record<string, unknown>)) {
      const cleanedKey = normalizeSectionLookupKey(key);
      if (cleanedKey) {
        detailMap.set(cleanedKey, String(val ?? '').trim());
      }
    }
  }

  if (!Array.isArray(rawList)) {
    return DEFAULT_KELURAHAN_SECTION_ITEMS.map((item) => ({ ...item }));
  }

  const seen = new Set<string>();
  const cleaned: KelurahanSectionItem[] = [];

  for (const item of rawList) {
    let nama = '';
    let hasExplicitDesc = false;
    let explicitDesc = '';

    if (typeof item === 'string') {
      nama = item.trim();
    } else if (item && typeof item === 'object') {
      const obj = item as Record<string, unknown>;
      nama = String(obj.nama ?? obj.title ?? obj.label ?? '').trim();
      if ('keterangan' in obj || 'description' in obj) {
        hasExplicitDesc = true;
        explicitDesc = String(obj.keterangan ?? obj.description ?? '').trim();
      }
    }

    if (!nama) continue;
    const dedupeKey = nama.toLowerCase();
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const detailKey = normalizeSectionLookupKey(nama);
    let keterangan = '';
    if (hasExplicitDesc) {
      keterangan = explicitDesc;
    } else if (detailMap.has(detailKey)) {
      keterangan = detailMap.get(detailKey) || '';
    } else {
      keterangan = getDefaultKelurahanSectionDescription(nama);
    }

    cleaned.push({ nama, keterangan });
  }

  return cleaned.length > 0
    ? cleaned
    : DEFAULT_KELURAHAN_SECTION_ITEMS.map((item) => ({ ...item }));
}

export function computeDashboardStats(
  reports: SheetLaporan[],
  wargaList: SheetWarga[],
  petugasList: SheetPetugas[]
): AdminDashboardStats {
  const totalLaporan = reports.length;
  const laporanBaru = reports.filter((r) => r.STATUS_TERBARU === 'Laporan diterima').length;
  const menungguPenanganan = reports.filter(
    (r) =>
      r.STATUS_TERBARU === 'Laporan diterima' ||
      r.STATUS_TERBARU === 'Menunggu tindak lanjut dinas'
  ).length;
  const sedangDiproses = reports.filter(
    (r) =>
      r.STATUS_TERBARU === 'Sedang ditindaklanjuti' ||
      r.STATUS_TERBARU === 'Sedang dalam proses perbaikan'
  ).length;
  const diusulkanKeDinas = reports.filter(
    (r) =>
      r.STATUS_TERBARU === 'Sudah diusulkan ke dinas terkait' ||
      r.STATUS_TERBARU === 'Menunggu tindak lanjut dinas'
  ).length;
  const selesai = reports.filter(
    (r) => r.STATUS_TERBARU === 'Sudah diperbaiki atau ditangani'
  ).length;
  const tidakDapatDitindaklanjuti = reports.filter(
    (r) => r.STATUS_TERBARU === 'Tidak dapat ditindaklanjuti'
  ).length;

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const monthBuckets = new Map<string, number>();
  for (const r of reports) {
    const dt = new Date(r.CREATED_AT);
    if (!Number.isNaN(dt.getTime())) {
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      monthBuckets.set(key, (monthBuckets.get(key) || 0) + 1);
    }
  }
  const sortedMonths = Array.from(monthBuckets.entries()).sort(([a], [b]) => a.localeCompare(b));
  const monthlyIncoming = sortedMonths.map(([ym, count]) => {
    const [yr, mo] = ym.split('-');
    const idx = Math.max(0, Math.min(11, Number(mo) - 1));
    return { label: `${monthNames[idx]} ${yr}`, count };
  });

  const catMap = new Map<string, number>();
  for (const r of reports) {
    const label = r.MASALAH_UTAMA || r.NAMA_LAYANAN || 'Lainnya';
    catMap.set(label, (catMap.get(label) || 0) + 1);
  }
  const topCategories = Array.from(catMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([label, count]) => ({ label, count }));

  const statusDistribution = REPORT_STATUSES.map((status) => ({
    label: status,
    count: reports.filter((r) => r.STATUS_TERBARU === status).length,
  }));

  const belumSelesai = Math.max(0, totalLaporan - selesai - tidakDapatDitindaklanjuti);

  return {
    totalLaporan,
    laporanBaru,
    menungguPenanganan,
    sedangDiproses,
    diusulkanKeDinas,
    selesai,
    tidakDapatDitindaklanjuti,
    totalWarga: wargaList.length,
    totalPetugas: petugasList.filter((p) => p.STATUS === 'AKTIF').length,
    monthlyIncoming,
    topCategories,
    statusDistribution,
    completedVsUnfinished: {
      selesai,
      belumSelesai,
    },
  };
}

export function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsvExport(
  reports: SheetLaporan[],
  followUps: SheetTindakLanjut[]
): string {
  const headers = [
    'ID_LAPORAN',
    'TANGGAL_MASUK',
    'KATEGORI_GRUP',
    'LAYANAN',
    'JUDUL_LAPORAN',
    'RT_RW',
    'STATUS_TERBARU',
    'PETUGAS_TUGAS',
    'JUMLAH_TINDAK_LANJUT',
    'CATATAN_TERAKHIR',
  ];
  const rows = reports.map((r) => {
    const history = followUps.filter((f) => f.ID_LAPORAN === r.ID_LAPORAN);
    const latest = history[history.length - 1];
    return [
      r.ID_LAPORAN,
      r.CREATED_AT,
      r.KODE_GRUP,
      r.NAMA_LAYANAN,
      r.JUDUL_LAPORAN,
      r.RT_RW,
      r.STATUS_TERBARU,
      r.NAMA_PETUGAS_TUGAS || '-',
      history.length,
      latest ? latest.KETERANGAN : '-',
    ]
      .map(escapeCsvCell)
      .join(',');
  });
  return [headers.join(','), ...rows].join('\n');
}
