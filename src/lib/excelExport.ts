import * as XLSX from 'xlsx';
import {
  AdminDashboardStats,
  AdminOrgStructureResponse,
  PublicAdminUser,
  ServiceWithForm,
  SheetLaporan,
  SheetPetugas,
  SheetWarga,
} from '../shared/types';
import { OrgEntityType } from '../shared/orgLogic';

export interface ExcelSheetSpec {
  name: string;
  rows: Array<Record<string, unknown>>;
}

export function sanitizeSheetName(name: string): string {
  const cleaned = name.replace(/[:\\/?*[\]]/g, ' ').trim();
  return (cleaned || 'Sheet').slice(0, 31);
}

function formatDateIsoShort(iso?: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function computeColumnWidths(rows: Array<Record<string, unknown>>): XLSX.ColInfo[] {
  if (rows.length === 0) return [{ wch: 28 }];
  const keys = Object.keys(rows[0]);
  return keys.map((key) => {
    let maxLen = key.length;
    for (const row of rows) {
      const val = row[key];
      const str = val === null || val === undefined ? '' : String(val);
      if (str.length > maxLen) maxLen = str.length;
    }
    return { wch: Math.min(Math.max(maxLen + 3, 10), 45) };
  });
}

export function createWorkbook(sheets: ExcelSheetSpec[]): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  const usedNames = new Set<string>();

  for (const sheet of sheets) {
    let sheetName = sanitizeSheetName(sheet.name);
    let suffix = 1;
    while (usedNames.has(sheetName)) {
      const tag = `_${suffix++}`;
      sheetName = `${sheetName.slice(0, Math.max(1, 31 - tag.length))}${tag}`;
    }
    usedNames.add(sheetName);

    const safeRows =
      sheet.rows.length > 0 ? sheet.rows : [{ Keterangan: 'Belum ada data tersedia.' }];
    const ws = XLSX.utils.json_to_sheet(safeRows);
    ws['!cols'] = computeColumnWidths(safeRows);
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
  }

  return wb;
}

export function createWorkbookBuffer(sheets: ExcelSheetSpec[]): Uint8Array {
  const wb = createWorkbook(sheets);
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer | Uint8Array;
  return out instanceof Uint8Array ? out : new Uint8Array(out);
}

export function downloadExcelFile(sheets: ExcelSheetSpec[], filename: string): void {
  const bytes = createWorkbookBuffer(sheets);
  const safeName = filename.toLowerCase().endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function todayFileStamp(): string {
  return new Date().toISOString().slice(0, 10);
}

export function buildReportRows(reports: SheetLaporan[]): Array<Record<string, unknown>> {
  return reports.map((r, index) => ({
    No: index + 1,
    'Nomor Tiket': r.ID_LAPORAN,
    'Tanggal Masuk': formatDateIsoShort(r.CREATED_AT),
    'Kategori Grup': r.KODE_GRUP,
    Layanan: r.NAMA_LAYANAN,
    'Judul Laporan': r.JUDUL_LAPORAN,
    'Masalah Utama': r.MASALAH_UTAMA || '-',
    Pelapor: r.NAMA_PELAPOR,
    'No. HP': r.NO_HP_PELAPOR || '-',
    Lokasi: r.LOKASI_ALAMAT || '-',
    'RT/RW': r.RT_RW || '-',
    'Status Terbaru': r.STATUS_TERBARU,
    'Petugas PJ': r.NAMA_PETUGAS_TUGAS || '-',
    'Alasan Penolakan': r.ALASAN_TIDAK_DITINDAKLANJUTI || '-',
    'Folder Drive': r.DRIVE_FOLDER_NAME || '-',
    'Tautan Folder Drive': r.DRIVE_FOLDER_URL || '-',
    'Terakhir Diperbarui': formatDateIsoShort(r.UPDATED_AT),
  }));
}

export function exportReportsToExcel(
  reports: SheetLaporan[],
  filename = `LAPORAN_WARGA_AMPEL_${todayFileStamp()}.xlsx`
): void {
  downloadExcelFile(
    [
      {
        name: 'Data Laporan',
        rows: buildReportRows(reports),
      },
    ],
    filename
  );
}

export function exportReportStatsWorkbookToExcel(
  reports: SheetLaporan[],
  stats: AdminDashboardStats | null,
  filename = `STATISTIK_LAPORAN_WARGA_AMPEL_${todayFileStamp()}.xlsx`
): void {
  const summaryRows: Array<Record<string, unknown>> = stats
    ? [
        { Indikator: 'Total Laporan', Jumlah: stats.totalLaporan },
        { Indikator: 'Laporan Baru', Jumlah: stats.laporanBaru },
        { Indikator: 'Menunggu Penanganan', Jumlah: stats.menungguPenanganan },
        { Indikator: 'Sedang Diproses', Jumlah: stats.sedangDiproses },
        { Indikator: 'Diusulkan ke Dinas', Jumlah: stats.diusulkanKeDinas },
        { Indikator: 'Selesai', Jumlah: stats.selesai },
        { Indikator: 'Tidak Dapat Ditindaklanjuti', Jumlah: stats.tidakDapatDitindaklanjuti },
        { Indikator: 'Total Warga Terdaftar', Jumlah: stats.totalWarga },
        { Indikator: 'Total Petugas', Jumlah: stats.totalPetugas },
      ]
    : [];

  const statusRows =
    stats?.statusDistribution.map((s, idx) => ({
      No: idx + 1,
      'Status Penanganan': s.label,
      'Jumlah Laporan': s.count,
    })) || [];

  const categoryRows =
    stats?.topCategories.map((c, idx) => ({
      No: idx + 1,
      'Jenis Layanan / Kategori': c.label,
      'Jumlah Laporan': c.count,
    })) || [];

  downloadExcelFile(
    [
      { name: 'Ringkasan Statistik', rows: summaryRows },
      { name: 'Distribusi Status', rows: statusRows },
      { name: 'Kategori Teratas', rows: categoryRows },
      { name: 'Data Laporan', rows: buildReportRows(reports) },
    ],
    filename
  );
}

export function buildOrgStructureSheets(data: AdminOrgStructureResponse): ExcelSheetSpec[] {
  const rwMap = new Map(data.rw.map((r) => [r.ID_RW, r]));
  const rtMap = new Map(data.rt.map((t) => [t.ID_RT, t]));

  const kelurahanRows = data.kelurahan.map((k, idx) => ({
    No: idx + 1,
    Urutan: k.URUTAN,
    Tingkat: k.TINGKAT,
    Nama: k.NAMA,
    Jabatan: k.JABATAN,
    'Wilayah Tugas': k.WILAYAH_TUGAS || '-',
    'No. HP': k.NO_HP || '-',
    'Tampilkan HP Publik': k.TAMPILKAN_HP ? 'Ya' : 'Tidak',
    'Tampil Publik': k.TAMPILKAN_PUBLIK ? 'Ya' : 'Tidak',
    Status: k.AKTIF ? 'Aktif' : 'Nonaktif',
  }));

  const tpPkkRows = (data.tpPkk || []).map((p, idx) => ({
    No: idx + 1,
    Urutan: p.URUTAN,
    Nama: p.NAMA,
    Jabatan: p.JABATAN,
    'Unsur / Pokja': p.POKJA || '-',
    Bidang: p.BIDANG || '-',
    'No. HP': p.NO_HP || '-',
    'Tampilkan HP Publik': p.TAMPILKAN_HP ? 'Ya' : 'Tidak',
    'Tampil Publik': p.TAMPILKAN_PUBLIK ? 'Ya' : 'Tidak',
    Status: p.AKTIF ? 'Aktif' : 'Nonaktif',
  }));

  const lpmkRows = data.lpmk.map((l, idx) => ({
    No: idx + 1,
    Urutan: l.URUTAN,
    Nama: l.NAMA,
    Jabatan: l.JABATAN,
    Bidang: l.BIDANG || '-',
    'No. HP': l.NO_HP || '-',
    'Tampilkan HP Publik': l.TAMPILKAN_HP ? 'Ya' : 'Tidak',
    'Tampil Publik': l.TAMPILKAN_PUBLIK ? 'Ya' : 'Tidak',
    Status: l.AKTIF ? 'Aktif' : 'Nonaktif',
  }));

  const rwRows = data.rw.map((r, idx) => ({
    No: idx + 1,
    Urutan: r.URUTAN,
    'Nomor RW': r.NOMOR_RW,
    'Nama Ketua': r.NAMA_KETUA,
    Jabatan: r.JABATAN,
    'Wilayah Tugas': r.WILAYAH_TUGAS || '-',
    'No. HP': r.NO_HP || '-',
    'Tampilkan HP Publik': r.TAMPILKAN_HP ? 'Ya' : 'Tidak',
    'Tampil Publik': r.TAMPILKAN_PUBLIK ? 'Ya' : 'Tidak',
    Status: r.AKTIF ? 'Aktif' : 'Nonaktif',
  }));

  const rtRows = data.rt.map((t, idx) => ({
    No: idx + 1,
    Urutan: t.URUTAN,
    'Nomor RW': rwMap.get(t.ID_RW)?.NOMOR_RW || t.ID_RW,
    'Nomor RT': t.NOMOR_RT,
    'Nama Ketua': t.NAMA_KETUA,
    Jabatan: t.JABATAN,
    'Wilayah Tugas': t.WILAYAH_TUGAS || '-',
    'No. HP': t.NO_HP || '-',
    'Tampilkan HP Publik': t.TAMPILKAN_HP ? 'Ya' : 'Tidak',
    'Tampil Publik': t.TAMPILKAN_PUBLIK ? 'Ya' : 'Tidak',
    Status: t.AKTIF ? 'Aktif' : 'Nonaktif',
  }));

  const sekolahMap = new Map((data.sekolah || []).map((s) => [s.ID_SEKOLAH, s]));

  const kaderRows = data.kader.map((k, idx) => {
    const rt = rtMap.get(k.ID_RT);
    const rw = rt ? rwMap.get(rt.ID_RW) : undefined;
    return {
      No: idx + 1,
      Urutan: k.URUTAN,
      RW: rw?.NOMOR_RW || '-',
      RT: rt?.NOMOR_RT || k.ID_RT,
      'Nama Kader': k.NAMA,
      'Jabatan / Peran': k.JABATAN,
      'No. HP': k.NO_HP || '-',
      'Tampilkan HP Publik': k.TAMPILKAN_HP ? 'Ya' : 'Tidak',
      'Tampil Publik': k.TAMPILKAN_PUBLIK ? 'Ya' : 'Tidak',
      Status: k.AKTIF ? 'Aktif' : 'Nonaktif',
    };
  });

  const sekolahRows = (data.sekolah || []).map((s, idx) => ({
    No: idx + 1,
    Urutan: s.URUTAN,
    'Nama Sekolah': s.NAMA_SEKOLAH,
    Jenjang: s.JENJANG,
    'Kepala Sekolah': s.KEPALA_SEKOLAH || '-',
    'Alamat Lokasi': s.ALAMAT,
    'Tautan Google Maps': s.MAPS_URL || '-',
    'No. HP': s.NO_HP || '-',
    'Tampilkan HP Publik': s.TAMPILKAN_HP ? 'Ya' : 'Tidak',
    'Tampil Publik': s.TAMPILKAN_PUBLIK ? 'Ya' : 'Tidak',
    Status: s.AKTIF ? 'Aktif' : 'Nonaktif',
  }));

  const guruRows = (data.guru || []).map((g, idx) => {
    const school = sekolahMap.get(g.ID_SEKOLAH);
    return {
      No: idx + 1,
      Urutan: g.URUTAN,
      'Nama Sekolah': school?.NAMA_SEKOLAH || g.ID_SEKOLAH,
      'Nama Guru': g.NAMA,
      'Mata Pelajaran / Jabatan': g.JABATAN,
      'No. HP': g.NO_HP || '-',
      'Tampilkan HP Publik': g.TAMPILKAN_HP ? 'Ya' : 'Tidak',
      'Tampil Publik': g.TAMPILKAN_PUBLIK ? 'Ya' : 'Tidak',
      Status: g.AKTIF ? 'Aktif' : 'Nonaktif',
    };
  });

  const balaiRwRows = (data.balaiRw || []).map((b, idx) => {
    const rw = rwMap.get(b.ID_RW);
    return {
      No: idx + 1,
      Urutan: b.URUTAN,
      RW: rw?.NOMOR_RW || b.ID_RW,
      'Nama Balai RW': b.NAMA_BALAI,
      'Alamat Balai RW': b.ALAMAT,
      'Jam Layanan / Fasilitas': b.JAM_LAYANAN || '-',
      'Tautan Google Maps': b.MAPS_URL || '-',
      'No. HP': b.NO_HP || '-',
      'Tampilkan HP Publik': b.TAMPILKAN_HP ? 'Ya' : 'Tidak',
      'Tampil Publik': b.TAMPILKAN_PUBLIK ? 'Ya' : 'Tidak',
      Status: b.AKTIF ? 'Aktif' : 'Nonaktif',
    };
  });

  return [
    { name: 'Kelurahan', rows: kelurahanRows },
    { name: 'TP PKK', rows: tpPkkRows },
    { name: 'LPMK', rows: lpmkRows },
    { name: 'Daftar RW', rows: rwRows },
    { name: 'Daftar RT', rows: rtRows },
    { name: 'Data Kader', rows: kaderRows },
    { name: 'Sekolah', rows: sekolahRows },
    { name: 'Data Guru', rows: guruRows },
    { name: 'Balai RW', rows: balaiRwRows },
  ];
}

export function exportOrgStructureToExcel(
  data: AdminOrgStructureResponse,
  filename = `STRUKTUR_ORGANISASI_WARGA_AMPEL_${todayFileStamp()}.xlsx`
): void {
  downloadExcelFile(buildOrgStructureSheets(data), filename);
}

const ENTITY_SHEET_INDEX: Record<OrgEntityType, number> = {
  kelurahan: 0,
  tp_pkk: 1,
  lpmk: 2,
  rw: 3,
  rt: 4,
  kader: 5,
  sekolah: 6,
  guru: 7,
  balai_rw: 8,
};

export function exportOrgEntityToExcel(
  entity: OrgEntityType,
  data: AdminOrgStructureResponse
): void {
  const sheets = buildOrgStructureSheets(data);
  const target = sheets[ENTITY_SHEET_INDEX[entity]];
  downloadExcelFile(
    [target],
    `DATA_${entity.toUpperCase()}_WARGA_AMPEL_${todayFileStamp()}.xlsx`
  );
}

export function downloadOrgEntityTemplate(entity: OrgEntityType): void {
  const templates: Record<OrgEntityType, { name: string; rows: Array<Record<string, unknown>> }> = {
    kelurahan: {
      name: 'Kelurahan',
      rows: [
        {
          Urutan: 1,
          Tingkat: 'STAF',
          Nama: 'Contoh Nama Staf',
          Jabatan: 'Staf Pelayanan Umum',
          'Wilayah Tugas': 'Kelurahan Ampel',
          'No. HP': '081234567890',
          'Tampilkan HP Publik': 'Tidak',
          'Tampil Publik': 'Ya',
          Status: 'Aktif',
        },
      ],
    },
    tp_pkk: {
      name: 'TP PKK',
      rows: [
        {
          Urutan: 1,
          Nama: 'Contoh Pembina PKK',
          Jabatan: 'Pembina PKK',
          'Unsur / Pokja': 'Pembina',
          Bidang: 'Pembinaan TP PKK Kelurahan Ampel',
          'No. HP': '081234567890',
          'Tampilkan HP Publik': 'Tidak',
          'Tampil Publik': 'Ya',
          Status: 'Aktif',
        },
        {
          Urutan: 2,
          Nama: 'Contoh Ketua PKK',
          Jabatan: 'Ketua PKK',
          'Unsur / Pokja': 'Pengurus Inti',
          Bidang: 'Koordinator Umum TP PKK',
          'No. HP': '081234567891',
          'Tampilkan HP Publik': 'Tidak',
          'Tampil Publik': 'Ya',
          Status: 'Aktif',
        },
        {
          Urutan: 3,
          Nama: 'Contoh Ketua POKJA I',
          Jabatan: 'Ketua POKJA I',
          'Unsur / Pokja': 'POKJA I',
          Bidang: 'Penghayatan Pancasila & Gotong Royong',
          'No. HP': '081234567892',
          'Tampilkan HP Publik': 'Tidak',
          'Tampil Publik': 'Ya',
          Status: 'Aktif',
        },
      ],
    },
    lpmk: {
      name: 'LPMK',
      rows: [
        {
          Urutan: 1,
          Nama: 'Contoh Pengurus LPMK',
          Jabatan: 'Sekretaris LPMK',
          Bidang: 'Pemberdayaan Masyarakat',
          'No. HP': '081234567890',
          'Tampilkan HP Publik': 'Tidak',
          'Tampil Publik': 'Ya',
          Status: 'Aktif',
        },
      ],
    },
    rw: {
      name: 'Daftar RW',
      rows: [
        {
          Urutan: 1,
          'Nomor RW': 'RW 03',
          'Nama Ketua': 'Contoh Ketua RW',
          Jabatan: 'Ketua RW 03',
          'Wilayah Tugas': 'Dusun Selatan',
          'No. HP': '081234567890',
          'Tampilkan HP Publik': 'Tidak',
          'Tampil Publik': 'Ya',
          Status: 'Aktif',
        },
      ],
    },
    rt: {
      name: 'Daftar RT',
      rows: [
        {
          Urutan: 1,
          'Nomor RW': 'RW 01',
          'Nomor RT': 'RT 05',
          'Nama Ketua': 'Contoh Ketua RT',
          Jabatan: 'Ketua RT 05',
          'Wilayah Tugas': 'Blok Melati',
          'No. HP': '081234567890',
          'Tampilkan HP Publik': 'Tidak',
          'Tampil Publik': 'Ya',
          Status: 'Aktif',
        },
      ],
    },
    kader: {
      name: 'Data Kader',
      rows: [
        {
          Urutan: 1,
          RW: 'RW 01',
          RT: 'RT 01',
          'Nama Kader': 'Contoh Nama Kader',
          'Jabatan / Peran': 'Kader Posyandu',
          'No. HP': '081234567890',
          'Tampilkan HP Publik': 'Tidak',
          'Tampil Publik': 'Ya',
          Status: 'Aktif',
        },
      ],
    },
    sekolah: {
      name: 'Sekolah',
      rows: [
        {
          Urutan: 1,
          'Nama Sekolah': 'SD Negeri Ampel 03',
          Jenjang: 'SD / MI',
          'Kepala Sekolah': 'Contoh Nama Kepala Sekolah',
          'Alamat Lokasi': 'Jl. Pendidikan No. 12, RW 01, Kelurahan Ampel',
          'Tautan Google Maps': '',
          'No. HP': '081234567890',
          'Tampilkan HP Publik': 'Tidak',
          'Tampil Publik': 'Ya',
          Status: 'Aktif',
        },
      ],
    },
    guru: {
      name: 'Data Guru',
      rows: [
        {
          Urutan: 1,
          'Nama Sekolah': 'SD Negeri Ampel 01',
          'Nama Guru': 'Contoh Nama Guru, S.Pd.',
          'Mata Pelajaran / Jabatan': 'Guru Kelas V',
          'No. HP': '081234567890',
          'Tampilkan HP Publik': 'Tidak',
          'Tampil Publik': 'Ya',
          Status: 'Aktif',
        },
      ],
    },
    balai_rw: {
      name: 'Balai RW',
      rows: [
        {
          Urutan: 1,
          RW: 'RW 01',
          'Nama Balai RW': 'Balai RW 01 Krajan Utara',
          'Alamat Balai RW': 'Jl. Melati No. 14, RT 01 / RW 01, Kelurahan Ampel',
          'Jam Layanan / Fasilitas': 'Senin–Sabtu, 08.00–16.00 WIB',
          'Tautan Google Maps': '',
          'No. HP': '081234567890',
          'Tampilkan HP Publik': 'Tidak',
          'Tampil Publik': 'Ya',
          Status: 'Aktif',
        },
      ],
    },
  };
  downloadExcelFile([templates[entity]], `TEMPLATE_${entity.toUpperCase()}_WARGA_AMPEL.xlsx`);
}

export function buildWargaRows(warga: SheetWarga[]): Array<Record<string, unknown>> {
  return warga.map((w, idx) => ({
    No: idx + 1,
    'ID Warga': w.ID_WARGA,
    'Nama Lengkap': w.NAMA_LENGKAP,
    'NIK (Ter-mask)': w.NIK_MASKED,
    'KK (Ter-mask)': w.KK_MASKED,
    'Tanggal Lahir': w.TANGGAL_LAHIR || '-',
    Alamat: w.ALAMAT || '-',
    'RT/RW': w.RT_RW || '-',
    'No. HP': w.NO_HP || '-',
    'Status Verifikasi': w.STATUS_VERIFIKASI,
    Terdaftar: formatDateIsoShort(w.CREATED_AT),
  }));
}

export function exportWargaToExcel(
  warga: SheetWarga[],
  filename = `DATA_WARGA_AMPEL_${todayFileStamp()}.xlsx`
): void {
  downloadExcelFile([{ name: 'Data Warga', rows: buildWargaRows(warga) }], filename);
}

export function buildPetugasRows(petugas: SheetPetugas[]): Array<Record<string, unknown>> {
  return petugas.map((p, idx) => ({
    No: idx + 1,
    'ID Petugas': p.ID_PETUGAS,
    'Nama Petugas': p.NAMA_PETUGAS,
    Jabatan: p.JABATAN,
    'Bidang Tugas': p.BIDANG_TUGAS || '-',
    'No. HP': p.NO_HP || '-',
    Status: p.STATUS,
    Terdaftar: formatDateIsoShort(p.CREATED_AT),
  }));
}

export function exportPetugasToExcel(
  petugas: SheetPetugas[],
  filename = `DATA_PETUGAS_WARGA_AMPEL_${todayFileStamp()}.xlsx`
): void {
  downloadExcelFile([{ name: 'Data Petugas', rows: buildPetugasRows(petugas) }], filename);
}

export function downloadPetugasTemplate(): void {
  downloadExcelFile(
    [
      {
        name: 'Data Petugas',
        rows: [
          {
            'Nama Petugas': 'Contoh Nama Petugas',
            Jabatan: 'Kasi Pelayanan',
            'Bidang Tugas': 'Administrasi & Pengaduan',
            'No. HP': '081234567890',
          },
        ],
      },
    ],
    'TEMPLATE_PETUGAS_WARGA_AMPEL.xlsx'
  );
}

export function buildServicesRows(services: ServiceWithForm[]): Array<Record<string, unknown>> {
  return services.map((svc, idx) => ({
    No: idx + 1,
    'Nama Layanan': svc.NAMA_LAYANAN,
    'Kategori Grup': svc.KATEGORI_GRUP,
    Deskripsi: svc.DESKRIPSI || '-',
    'Persyaratan Dokumen': svc.PERSYARATAN_DOKUMEN || 'Opsional',
    'Nama Petugas PJ': svc.NAMA_PETUGAS_PJ || '-',
    Ikon: svc.IKON || 'file-text',
    'Status Aktif': svc.STATUS_AKTIF ? 'Ya' : 'Tidak',
    'Pertanyaan Dinamis':
      Array.isArray(svc.fields) && svc.fields.length > 0
        ? svc.fields
            .map(
              (f) =>
                `${f.LABEL_PERTANYAAN}|${f.TIPE_ISIAN}|${f.WAJIB ? 'Wajib' : 'Opsional'}`
            )
            .join('; ')
        : '',
  }));
}

export function exportServicesToExcel(
  services: ServiceWithForm[],
  filename = `DAFTAR_LAYANAN_WARGA_AMPEL_${todayFileStamp()}.xlsx`
): void {
  downloadExcelFile([{ name: 'Daftar Layanan', rows: buildServicesRows(services) }], filename);
}

export function getServicesTemplateSheets(): ExcelSheetSpec[] {
  return [
    {
      name: 'Daftar Layanan',
      rows: [
        {
          'Nama Layanan': 'Surat Keterangan Domisili',
          'Kategori Grup': 'C. Administrasi',
          Deskripsi: 'Pengajuan surat keterangan tempat tinggal untuk warga Kelurahan Ampel',
          'Persyaratan Dokumen': 'Fotokopi KTP-el, Fotokopi KK, Pengantar RT/RW',
          'Nama Petugas PJ': 'Petugas Layanan Kelurahan Ampel',
          Ikon: 'file-text',
          'Status Aktif': 'Ya',
          'Pertanyaan Dinamis': 'Alamat Domisili Saat Ini|textarea|Wajib; Keperluan Surat|text|Wajib',
        },
        {
          'Nama Layanan': 'Pengaduan Saluran Air Tersumbat',
          'Kategori Grup': 'A. Pengaduan',
          Deskripsi: 'Laporan penyumbatan selokan atau drainase lingkungan warga',
          'Persyaratan Dokumen': 'Foto kondisi lokasi (opsional)',
          'Nama Petugas PJ': 'Petugas Layanan Kelurahan Ampel',
          Ikon: 'road',
          'Status Aktif': 'Ya',
          'Pertanyaan Dinamis': 'Lokasi / Patokan Jalan|text|Wajib; Kondisi Genangan|dropdown|Wajib',
        },
        {
          'Nama Layanan': 'Permohonan Bantuan Pendidikan Siswa',
          'Kategori Grup': 'B. Bantuan',
          Deskripsi: 'Usulan bantuan perlengkapan sekolah bagi keluarga kurang mampu',
          'Persyaratan Dokumen': 'Fotokopi KK, KTP Orang Tua, Surat Keterangan Sekolah',
          'Nama Petugas PJ': 'Petugas Layanan Kelurahan Ampel',
          Ikon: 'heart',
          'Status Aktif': 'Ya',
          'Pertanyaan Dinamis': 'Nama Sekolah|text|Wajib; Kelas / Jenjang|text|Wajib',
        },
      ],
    },
    {
      name: 'Panduan Pengisian',
      rows: [
        {
          Kolom: 'Nama Layanan',
          Wajib: 'Ya',
          Contoh: 'Surat Keterangan Domisili',
          Keterangan: 'Minimal 3 karakter.',
        },
        {
          Kolom: 'Kategori Grup',
          Wajib: 'Ya',
          Contoh: 'C. Administrasi',
          Keterangan: 'Isi salah satu: A. Pengaduan, B. Bantuan, atau C. Administrasi.',
        },
        {
          Kolom: 'Deskripsi',
          Wajib: 'Opsional',
          Contoh: 'Pengajuan surat domisili warga',
          Keterangan: 'Penjelasan singkat layanan dan formulir/berkas.',
        },
        {
          Kolom: 'Persyaratan Dokumen',
          Wajib: 'Opsional',
          Contoh: 'KTP-el, KK, Pengantar RT/RW',
          Keterangan: 'Daftar syarat yang harus disiapkan pemohon.',
        },
        {
          Kolom: 'Nama Petugas PJ',
          Wajib: 'Opsional',
          Contoh: 'Petugas Layanan Kelurahan Ampel',
          Keterangan: 'Nama petugas penanggung jawab (kosongkan untuk petugas default).',
        },
        {
          Kolom: 'Ikon',
          Wajib: 'Opsional',
          Contoh: 'file-text',
          Keterangan: 'Pilihan: file-text, heart, road, building.',
        },
        {
          Kolom: 'Status Aktif',
          Wajib: 'Opsional',
          Contoh: 'Ya',
          Keterangan: 'Isi Ya (tampil) atau Tidak (nonaktif). Default Ya.',
        },
        {
          Kolom: 'Pertanyaan Dinamis',
          Wajib: 'Opsional',
          Contoh: 'Keperluan Surat|text|Wajib; Catatan|textarea|Opsional',
          Keterangan: 'Pisahkan antar pertanyaan dengan tanda titik koma (;). Format: Label|tipe|Wajib/Opsional.',
        },
      ],
    },
  ];
}

export function downloadServicesTemplate(): void {
  downloadExcelFile(getServicesTemplateSheets(), 'CONTOH_IMPORT_LAYANAN_WARGA_AMPEL.xlsx');
}

export function exportUsersToExcel(
  users: PublicAdminUser[],
  filename = `DAFTAR_USER_WARGA_AMPEL_${todayFileStamp()}.xlsx`
): void {
  const rows = users.map((u, idx) => ({
    No: idx + 1,
    ID_USER: u.ID_USER,
    USERNAME: u.USERNAME,
    NAMA_LENGKAP: u.NAMA_LENGKAP,
    EMAIL: u.EMAIL || '',
    NO_HP: u.NO_HP || '',
    ROLE: u.ROLE,
    STATUS_AKUN: u.STATUS_AKUN,
    CREATED_AT: u.CREATED_AT || '',
  }));
  downloadExcelFile([{ name: 'USERS', rows }], filename);
}

export function getUsersTemplateSheets(): ExcelSheetSpec[] {
  return [
    {
      name: 'USERS',
      rows: [
        {
          ID_USER: 'USR-WRG-03',
          USERNAME: 'rw1ampel',
          NAMA_LENGKAP: 'Warga Ampel RW 1',
          EMAIL: '',
          NO_HP: '',
          PASSWORD: '123456789',
          ROLE: 'WARGA',
          STATUS_AKUN: 'AKTIF',
        },
        {
          ID_USER: 'USR-WRG-04',
          USERNAME: 'rw2ampel',
          NAMA_LENGKAP: 'Warga Ampel RW 2',
          EMAIL: '',
          NO_HP: '',
          PASSWORD: '123456789',
          ROLE: 'WARGA',
          STATUS_AKUN: 'AKTIF',
        },
      ],
    },
    {
      name: 'Panduan Pengisian',
      rows: [
        { Kolom: 'ID_USER', Wajib: 'Opsional', Contoh: 'USR-WRG-03', Keterangan: 'Kosongkan untuk dibuat otomatis.' },
        { Kolom: 'USERNAME', Wajib: 'Ya', Contoh: 'rw1ampel', Keterangan: 'Minimal 3 karakter, tidak boleh sama.' },
        { Kolom: 'NAMA_LENGKAP', Wajib: 'Ya', Contoh: 'Warga Ampel RW 1', Keterangan: 'Nama yang tampil saat login.' },
        { Kolom: 'EMAIL', Wajib: 'Opsional', Contoh: 'rw1@ampel.kelurahan.id', Keterangan: 'Boleh dikosongkan.' },
        { Kolom: 'NO_HP', Wajib: 'Opsional', Contoh: '081234567890', Keterangan: 'Boleh dikosongkan.' },
        {
          Kolom: 'PASSWORD',
          Wajib: 'Ya',
          Contoh: '123456789',
          Keterangan: 'Kata sandi untuk login (minimal 6 karakter). Bisa juga pakai header PASSWORD_HASH.',
        },
        {
          Kolom: 'ROLE',
          Wajib: 'Opsional',
          Contoh: 'WARGA',
          Keterangan: 'WARGA, PETUGAS, OPERATOR, KEPALA_DESA, atau SUPER_ADMIN. Kosong = WARGA.',
        },
        {
          Kolom: 'STATUS_AKUN',
          Wajib: 'Opsional',
          Contoh: 'AKTIF',
          Keterangan: 'AKTIF atau NONAKTIF. Kosong = AKTIF.',
        },
      ],
    },
  ];
}

export function downloadUsersTemplate(): void {
  downloadExcelFile(getUsersTemplateSheets(), 'CONTOH_IMPORT_USER_LOGIN_WARGA_AMPEL.xlsx');
}
