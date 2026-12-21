/**
 * ============================================================================
 * WARGA AMPEL (KELURAHAN AMPEL) - BACKEND GOOGLE APPS SCRIPT (Code.gs)
 * ============================================================================
 * Penghubung tunggal antara Frontend Web App (GitHub Pages / HtmlService),
 * Google Sheets (DATABASE_SIWARGA), dan Google Drive (Arsip Kelurahan).
 */

// --- BLOK KONFIGURASI TUNGGAL (UBAH SESUAI ID MILIK KELURAHAN ANDA) ---
var CONFIG = {
  SPREADSHEET_ID: '1yGeHQ_rWh24fhTrK9NP19hO3L0TwoKXOVboczMAPhkY',
  ROOT_FOLDER_ID: '1gT7JFuHwe2LYhJp2BlZeQ9j5tgLC2IJx',
  BERANDA_DRIVE_FOLDER_ID: '1wR1Kt5shcFFll0OiM3-Jxtv8MauBOkFv',
  DEPLOYMENT_ID: 'AKfycbynL1cGsXjMkFrOuJBRq97Dgd8N3zhNV2iG3jtTD9JOB1xbIugOMcptY-2aJbVbnWajoQ',
  WEB_APP_URL: 'https://script.google.com/macros/s/AKfycbynL1cGsXjMkFrOuJBRq97Dgd8N3zhNV2iG3jtTD9JOB1xbIugOMcptY-2aJbVbnWajoQ/exec',
  NAMA_DESA: 'Kelurahan Ampel',
  SESSION_TTL_HOURS: 12,
  MAX_FILE_SIZE_BYTES: 5 * 1024 * 1024, // 5 MB
  ALLOWED_MIMES: ['image/jpeg', 'image/jpg', 'image/png', 'application/pdf']
};

var DINAS_PROPOSAL_MESSAGE =
  'Usulan telah disampaikan kepada dinas terkait. Saat ini pemerintah kelurahan sedang menunggu tindak lanjut.';

var DEFAULT_KELURAHAN_SECTION_ITEMS_ = [
  {
    nama: 'Seksi Pemerintahan dan Pelayanan Publik',
    keterangan: 'Contoh : Syarat izin nikah, pindah masuk, surat waris, dan lainnya.'
  },
  {
    nama: 'Seksi Kesejahteraan Rakyat dan Perekonomian',
    keterangan: 'Contoh : usulan keluarga miskin, cek bpjs kesehatan, pengajuan bantuan alat kesehatan, bantuan modal usaha, dan lainnya.'
  },
  {
    nama: 'Seksi Ketentraman, Ketertiban dan Pembangunan',
    keterangan: 'Contoh : pengajuan rutilahu, adanya jalan berlubang, dan lainnya.'
  },
  {
    nama: 'Sekretaris Kelurahan',
    keterangan: 'Contoh : pengecekan surat tanah, pengajuan sidang waris, dan lainnya.'
  }
];

var DEFAULT_KELURAHAN_SECTIONS_ = DEFAULT_KELURAHAN_SECTION_ITEMS_.map(function(item) {
  return item.nama;
});

// --- ROUTING ENTRYPOINTS ---
function doGet(e) {
  var params = (e && e.parameter) ? e.parameter : {};
  var action = params.action || '';

  if (action === 'ping') {
    var ssId = '';
    try {
      ssId = getSpreadsheet_().getId();
    } catch (ignore) {}
    return jsonResponse({
      ok: true,
      service: 'WARGA_AMPEL_GAS',
      desa: CONFIG.NAMA_DESA,
      rootFolderId: CONFIG.ROOT_FOLDER_ID,
      spreadsheetId: ssId
    });
  }
  if (action === 'getActiveServices' || action === 'getPublicServices') {
    var pubItems = getReportSectionItemsList_();
    return jsonResponse({
      services: getActiveServices(),
      reportSections: pubItems.map(function(it) { return it.nama; }),
      reportSectionItems: pubItems
    });
  }
  if (action === 'getReportSections') {
    return jsonResponse(getReportSections());
  }
  if (action === 'getPublicAnnouncements') {
    return jsonResponse(getPublicAnnouncements());
  }
  if (action === 'getPublicRoleAccounts') {
    return jsonResponse(getPublicRoleAccounts());
  }
  if (action === 'getPublicOrgStructure') {
    return jsonResponse(getPublicOrgStructure());
  }
  if (action === 'getBerandaContent') {
    return jsonResponse(getBerandaContent());
  }
  if (action === 'getPublicTemplateFiles') {
    return jsonResponse(getPublicTemplateFiles());
  }
  if (action === 'getSikeluargamiskinHtml') {
    return jsonResponse(getSikeluargamiskinHtml());
  }
  if (action === 'getDriveEvidence') {
    return jsonResponse(getDriveEvidence(params.idBukti, params.ticketId, params.token));
  }

  // Default: tampilkan halaman web HtmlService jika Frontend.html ada, atau halaman status API
  try {
    return HtmlService.createHtmlOutputFromFile('Frontend')
      .setTitle('WARGA AMPEL — ' + CONFIG.NAMA_DESA)
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  } catch (err) {
    var infoSsId = '';
    try { infoSsId = getSpreadsheet_().getId(); } catch (ignore) {}
    return HtmlService.createHtmlOutput(
      '<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>API WARGA AMPEL — ' + CONFIG.NAMA_DESA + '</title></head>' +
      '<body style="font-family:sans-serif;max-width:640px;margin:40px auto;padding:24px;line-height:1.6;color:#0f172a">' +
      '<h2 style="color:#065f46;margin-top:0">Backend WARGA AMPEL (' + CONFIG.NAMA_DESA + ') Aktif</h2>' +
      '<p>Endpoint Google Apps Script sudah berjalan normal untuk GitHub Pages / aplikasi web.</p>' +
      '<ul><li><b>Folder Drive:</b> <code>' + CONFIG.ROOT_FOLDER_ID + '</code></li>' +
      '<li><b>Spreadsheet Database:</b> <code>' + (infoSsId || 'Belum terhubung — jalankan inisialisasiDriveSiwarga / setupDatabase') + '</code></li></ul>' +
      '</body></html>'
    ).setTitle('WARGA AMPEL — ' + CONFIG.NAMA_DESA)
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  }
}

function doPost(e) {
  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    var body = JSON.parse(raw);
    var action = body.action || '';
    var payload = body.payload || {};
    var token = body.token || '';

    switch (action) {
      // Publik & Pelaporan Warga
      case 'ping':
        return jsonResponse({ ok: true, service: 'WARGA_AMPEL_GAS', desa: CONFIG.NAMA_DESA });
      case 'getPublicServices':
      case 'getActiveServices':
        var postPubItems = getReportSectionItemsList_();
        return jsonResponse({
          services: getActiveServices(),
          reportSections: postPubItems.map(function(it) { return it.nama; }),
          reportSectionItems: postPubItems
        });
      case 'getReportSections':
        return jsonResponse(getReportSections());
      case 'saveReportSections':
        return jsonResponse(saveReportSections(payload, token));
      case 'getPublicAnnouncements':
        return jsonResponse(getPublicAnnouncements());
      case 'getPublicRoleAccounts':
        return jsonResponse(getPublicRoleAccounts());
      case 'submitReport':
        return jsonResponse(submitReport(payload, token));
      case 'getReportStatus':
        return jsonResponse(getReportStatus(payload.ticketId, payload.last4Hp, token));
      case 'getDriveEvidence':
        return jsonResponse(getDriveEvidence(payload.idBukti, payload.ticketId, token));

      // Autentikasi & Akun Warga
      case 'authenticateUser':
        return jsonResponse(authenticateUser(payload.username, payload.password));
      case 'getAuthMe':
        return jsonResponse(getAuthMe(token));
      case 'registerCitizen':
        return jsonResponse(registerCitizen(payload));
      case 'verifyCitizenAccount':
        return jsonResponse(verifyCitizenAccount(payload));
      case 'resetPassword':
        return jsonResponse(resetPassword(payload));
      case 'getCitizenDashboard':
        return jsonResponse(getCitizenDashboard(token));
      case 'getCitizenReports':
        return jsonResponse(getCitizenReports(token));
      case 'markNotificationRead':
        return jsonResponse(markNotificationRead(payload.idNotifikasi, token));

      // Admin, Operator, Petugas & Kepala Kelurahan
      case 'getAdminDashboard':
        return jsonResponse(getAdminDashboard(token));
      case 'getAllReports':
        return jsonResponse(getAllReports(payload, token));
      case 'getReportDetail':
        return jsonResponse(getReportDetail(payload.idLaporan, token));
      case 'updateReportStatus':
      case 'saveFollowUp':
        return jsonResponse(saveFollowUp(payload, token));
      case 'classifyReport':
        return jsonResponse(classifyReport(payload, token));
      case 'uploadEvidence':
        return jsonResponse(uploadEvidence(payload, token));
      case 'getAdminServices':
        return jsonResponse(getAdminServices(token));
      case 'createService':
        return jsonResponse(createService(payload, token));
      case 'updateService':
        return jsonResponse(updateService(payload, token));
      case 'deleteService':
        return jsonResponse(deleteService(payload.idLayanan, token));
      case 'importServicesBatch':
        return jsonResponse(importServicesBatch(payload, token));
      case 'getUsers':
        return jsonResponse(getUsers(token));
      case 'createUserAccount':
        return jsonResponse(createUserAccount(payload, token));
      case 'updateUserAccount':
        return jsonResponse(updateUserAccount(payload, token));
      case 'deleteUserAccount':
        return jsonResponse(deleteUserAccount(payload.idUser, token));
      case 'importUsersBatch':
        return jsonResponse(importUsersBatch(payload, token));
      case 'getWarga':
        return jsonResponse(getWarga(token));
      case 'verifyWarga':
        return jsonResponse(verifyWarga(payload, token));
      case 'getPetugas':
        return jsonResponse(getPetugas(token));
      case 'createPetugas':
        return jsonResponse(createPetugas(payload, token));
      case 'importPetugasBatch':
        return jsonResponse(importPetugasBatch(payload, token));
      case 'getDriveTree':
        return jsonResponse(getDriveTree(token));
      case 'getAnnouncements':
        return jsonResponse(getAnnouncements(token));
      case 'createAnnouncement':
        return jsonResponse(createAnnouncement(payload, token));
      case 'deleteAnnouncement':
        return jsonResponse(deleteAnnouncement(payload.idPengumuman, token));
      case 'getSettings':
        return jsonResponse(getSettings(token));
      case 'saveSettings':
        return jsonResponse(saveSettings(payload, token));
      case 'getLogs':
        return jsonResponse(getLogs(token));
      case 'exportReport':
      case 'exportReportCsv':
        return jsonResponse(exportReportCsv(token));
      case 'getBackupJson':
        return jsonResponse(getBackupJson(token));
      case 'updateEvidenceDriveLink':
        return jsonResponse(updateEvidenceDriveLink(payload, token));
      case 'getPublicOrgStructure':
        return jsonResponse(getPublicOrgStructure());
      case 'getAdminOrgStructure':
        return jsonResponse(getAdminOrgStructure(token));
      case 'createOrgItem':
        return jsonResponse(createOrgItem(payload, token));
      case 'importOrgBatch':
        return jsonResponse(importOrgBatch(payload, token));
      case 'updateOrgItem':
        return jsonResponse(updateOrgItem(payload, token));
      case 'deleteOrgItem':
        return jsonResponse(deleteOrgItem(payload, token));
      case 'saveOrgSettings':
        return jsonResponse(saveOrgSettings(payload, token));
      case 'getBerandaContent':
        return jsonResponse(getBerandaContent());
      case 'getAdminBeranda':
        return jsonResponse(getAdminBeranda(token));
      case 'uploadBerandaMedia':
        return jsonResponse(uploadBerandaMedia(payload, token));
      case 'updateHeroBanner':
        return jsonResponse(updateHeroBanner(payload, token));
      case 'saveBerandaProgram':
        return jsonResponse(saveBerandaProgram(payload, token));
      case 'deleteBerandaProgram':
        return jsonResponse(deleteBerandaProgram(payload.idProgram, token));
      case 'saveBerandaGaleri':
        return jsonResponse(saveBerandaGaleri(payload, token));
      case 'deleteBerandaGaleri':
        return jsonResponse(deleteBerandaGaleri(payload.idGaleri, token));
      case 'saveBerandaFooter':
        return jsonResponse(saveBerandaFooter(payload, token));
      case 'getPublicTemplateFiles':
        return jsonResponse(getPublicTemplateFiles());
      case 'getAdminTemplateFiles':
        return jsonResponse(getAdminTemplateFiles(token));
      case 'saveTemplateFile':
        return jsonResponse(saveTemplateFile(payload, token));
      case 'deleteTemplateFile':
        return jsonResponse(deleteTemplateFile(payload.idFile, token));
      case 'getSikeluargamiskinHtml':
        return jsonResponse(getSikeluargamiskinHtml());
      case 'cekGakin':
        return jsonResponse(cekGakin(payload));
      default:
        return jsonResponse({ error: 'Aksi tidak dikenali: ' + action }, 400);
    }
  } catch (err) {
    return jsonResponse({ error: err.message || String(err) }, 500);
  }
}

// --- HELPER SPREADSHEET, GOOGLE DRIVE & KEAMANAN ---
function getRootDriveFolder_() {
  if (CONFIG.ROOT_FOLDER_ID && CONFIG.ROOT_FOLDER_ID.indexOf('GANTI_DENGAN') === -1) {
    try {
      return DriveApp.getFolderById(CONFIG.ROOT_FOLDER_ID);
    } catch (err) {
      // Fallback cari/buat folder SIWARGA_DESA jika ROOT_FOLDER_ID tidak dapat diakses akun ini
    }
  }
  var existing = DriveApp.getFoldersByName('SIWARGA_DESA');
  return existing.hasNext() ? existing.next() : DriveApp.createFolder('SIWARGA_DESA');
}

function trySetSharing_(item, access, perm) {
  try {
    if (item && typeof item.setSharing === 'function') {
      item.setSharing(access, perm);
    }
  } catch (ignore) {}
}

function normalizePhoneRead_(val) {
  if (val === null || val === undefined) return '';
  var raw = String(val).trim().replace(/^'+/, '').trim();
  if (!raw) return '';
  var lower = raw.toLowerCase();
  if (
    lower === '-' || lower === '--' || lower === '0' ||
    lower === 'tidak ada' || lower === 'belum ada' || lower === 'kosong' ||
    lower === 'n/a' || lower === 'na' || lower === 'null' || lower === 'none'
  ) {
    return '';
  }
  if (/[\/,;]/.test(raw)) {
    var parts = raw.split(/[\/,;]+/);
    for (var i = 0; i < parts.length; i++) {
      var cand = String(parts[i] || '').trim();
      if (cand && cand !== '-') {
        raw = cand;
        break;
      }
    }
  }
  var cleaned = raw.replace(/[\s\-().\u00A0\u200B]+/g, '');
  if (!cleaned || cleaned === '0' || cleaned === '-') return '';
  if (/^\+?620[1-9][0-9]{6,13}$/.test(cleaned)) {
    return '0' + cleaned.replace(/^\+?620/, '');
  }
  if (/^\+62[2-9][0-9]{6,13}$/.test(cleaned)) {
    return '0' + cleaned.slice(3);
  }
  if (/^62[2-9][0-9]{6,13}$/.test(cleaned)) {
    return '0' + cleaned.slice(2);
  }
  if (/^8[1-9][0-9]{6,12}$/.test(cleaned)) {
    return '0' + cleaned;
  }
  if (/^[2-79][0-9]{7,12}$/.test(cleaned)) {
    return '0' + cleaned;
  }
  return cleaned;
}

function formatPhoneForSheet_(val) {
  var norm = normalizePhoneRead_(val);
  if (!norm) return '';
  return norm.indexOf('0') === 0 ? ("'" + norm) : norm;
}

function inisialisasiDriveSiwarga() {
  var rootFolder = getRootDriveFolder_();
  trySetSharing_(rootFolder, DriveApp.Access.PRIVATE, DriveApp.Permission.VIEW);
  var subfolders = [
    '01_LAPORAN_WARGA',
    '02_SURAT_ADMINISTRASI',
    '03_BUKTI_PENANGANAN',
    '04_SURAT_KE_DINAS',
    '05_DOKUMEN_PENDUKUNG',
    '06_FOTO_ORGANISASI'
  ];
  subfolders.forEach(function(name) {
    var it = rootFolder.getFoldersByName(name);
    var sub = it.hasNext() ? it.next() : rootFolder.createFolder(name);
    trySetSharing_(sub, DriveApp.Access.PRIVATE, DriveApp.Permission.VIEW);
  });
  var ss = getSpreadsheet_();
  Logger.log('Folder Drive siap: ' + rootFolder.getUrl());
  Logger.log('Spreadsheet Database siap: ' + ss.getUrl());
  if (typeof setupDatabase === 'function') {
    setupDatabase();
  }
  return { rootFolderId: rootFolder.getId(), spreadsheetId: ss.getId() };
}

function getSpreadsheet_() {
  if (CONFIG.SPREADSHEET_ID && CONFIG.SPREADSHEET_ID.indexOf('GANTI_DENGAN') === -1) {
    return SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  }

  var props = PropertiesService.getScriptProperties();
  var savedId = props.getProperty('DATABASE_SPREADSHEET_ID');
  if (savedId) {
    try {
      return SpreadsheetApp.openById(savedId);
    } catch (ignore) {}
  }

  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) {
    props.setProperty('DATABASE_SPREADSHEET_ID', active.getId());
    return active;
  }

  // Jika dijalankan sebagai Apps Script mandiri di Google Drive, cari atau buat DATABASE_SIWARGA di folder Drive
  var rootFolder = getRootDriveFolder_();
  var inFolder = rootFolder.getFilesByName('DATABASE_SIWARGA');
  while (inFolder.hasNext()) {
    var f = inFolder.next();
    if (f.getMimeType() === MimeType.GOOGLE_SHEETS && !f.isTrashed()) {
      props.setProperty('DATABASE_SPREADSHEET_ID', f.getId());
      return SpreadsheetApp.openById(f.getId());
    }
  }

  var globalSheets = DriveApp.getFilesByName('DATABASE_SIWARGA');
  while (globalSheets.hasNext()) {
    var gf = globalSheets.next();
    if (gf.getMimeType() === MimeType.GOOGLE_SHEETS && !gf.isTrashed()) {
      props.setProperty('DATABASE_SPREADSHEET_ID', gf.getId());
      return SpreadsheetApp.openById(gf.getId());
    }
  }

  var created = SpreadsheetApp.create('DATABASE_SIWARGA');
  try {
    DriveApp.getFileById(created.getId()).moveTo(rootFolder);
  } catch (ignore) {}
  props.setProperty('DATABASE_SPREADSHEET_ID', created.getId());
  Logger.log('Spreadsheet DATABASE_SIWARGA dibuat otomatis di Drive: ' + created.getUrl());
  return created;
}

function getSheet_(name) {
  var ss = getSpreadsheet_();
  var sh = ss.getSheetByName(name);
  if (!sh) throw new Error('Tab "' + name + '" belum dibuat. Jalankan setupDatabase() terlebih dahulu.');
  return sh;
}

function sheetToObjects_(sheetName) {
  var sh = getSheet_(sheetName);
  var values = sh.getDataRange().getValues();
  if (values.length < 2) return [];
  var headers = values[0];
  var rows = [];
  for (var i = 1; i < values.length; i++) {
    var obj = { _rowIndex: i + 1 };
    for (var c = 0; c < headers.length; c++) {
      obj[headers[c]] = values[i][c];
    }
    rows.push(obj);
  }
  return rows;
}

function parseJsonSafe_(val, fallback) {
  if (val === null || val === undefined || val === '') return fallback;
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(String(val));
  } catch (err) {
    return fallback;
  }
}

function hashSha256_(text, salt) {
  var raw = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, (salt || '') + ':' + text);
  return raw.map(function(b) {
    var v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? '0' + v : v;
  }).join('');
}

function maskNik_(nik) {
  var digits = String(nik || '').replace(/\D/g, '');
  if (digits.length < 10) return '******';
  return digits.slice(0, 6) + '******' + digits.slice(-4);
}

function maskKk_(kk) {
  return maskNik_(kk);
}

function jsonResponse(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

function logActivity_(user, aksi, idTerkait, detail) {
  var sh = getSheet_('LOG_AKTIVITAS');
  sh.appendRow([
    'LOG-' + Date.now(),
    new Date().toISOString(),
    user ? user.ID_USER : 'PUBLIC',
    user ? user.NAMA_LENGKAP : 'Warga',
    user ? user.ROLE : 'WARGA',
    aksi,
    idTerkait,
    detail
  ]);
}

function saveNotification(targetUserId, targetRole, idLaporan, judul, pesan) {
  var sh = getSheet_('NOTIFIKASI');
  sh.appendRow([
    'NTF-' + Date.now(),
    targetUserId,
    targetRole,
    idLaporan || '',
    judul,
    pesan,
    false,
    new Date().toISOString()
  ]);
}

// --- 1. AUTENTIKASI & OTORISASI SESI ---
function ensureDefaultSeedAccounts_() {
  var shUsers = getSheet_('USERS');
  if (shUsers.getLastRow() > 2) return;
  var existingRows = shUsers.getDataRange().getValues();
  var existingUsernames = {};
  for (var i = 1; i < existingRows.length; i++) {
    existingUsernames[String(existingRows[i][1] || '').trim().toLowerCase()] = true;
  }
  var salt = 'siwarga2026';
  var nowIso = new Date().toISOString();
  var defaults = [
    ['USR-ADMIN-01', 'admin', 'Super Admin Kelurahan Ampel', 'admin@ampel.kelurahan.id', "'081100000001", 'AdminAmpel2026!', 'SUPER_ADMIN', ''],
    ['USR-KADES-01', 'kades', 'H. Sutrisno (Kepala Kelurahan)', 'lurah@ampel.kelurahan.id', "'081100000002", 'KadesAmpel2026!', 'KEPALA_DESA', ''],
    ['USR-OP-01', 'operator', 'Rina Kusuma (Operator)', 'operator@ampel.kelurahan.id', "'081100000003", 'OperatorAmpel2026!', 'OPERATOR', ''],
    ['USR-PTG-01', 'petugas', 'Hendra Wijaya (Petugas Lapangan)', 'hendra@ampel.kelurahan.id', "'081100000004", 'PetugasAmpel2026!', 'PETUGAS', ''],
    ['USR-WRG-01', 'sriwahyuni', 'Ibu Sri Wahyuni', 'sri.wahyuni@warga.ampel.id', "'081234567801", 'WargaAmpel2026!', 'WARGA', 'AMP-4821'],
    ['USR-WRG-02', 'pakslamet', 'Bapak Slamet Riyadi', 'slamet@warga.ampel.id', "'081398765402", 'WargaAmpel2026!', 'WARGA', 'AMP-7712']
  ];
  defaults.forEach(function(u) {
    if (!existingUsernames[u[1]]) {
      var passHash = salt + ':' + hashSha256_(u[5], salt);
      shUsers.appendRow([u[0], u[1], u[2], u[3], u[4], passHash, u[6], 'AKTIF', u[7], nowIso]);
    }
  });
  var shWarga = getSheet_('WARGA');
  if (shWarga.getLastRow() <= 1) {
    shWarga.appendRow([
      'WRG-001', 'USR-WRG-01', 'Ibu Sri Wahyuni', '330901******0003',
      hashSha256_('3309015407750003', 'siwarga_nik'), '330901******0011',
      '1975-07-14', 'Dusun Krajan Timur No. 12', 'RT 02 / RW 01', "'081234567801",
      'TERVERIFIKASI', nowIso
    ]);
    shWarga.appendRow([
      'WRG-002', 'USR-WRG-02', 'Bapak Slamet Riyadi', '330901******0008',
      hashSha256_('3309011803640008', 'siwarga_nik'), '330901******0022',
      '1964-03-18', 'Dusun Sumberjo No. 05', 'RT 04 / RW 02', "'081398765402",
      'TERVERIFIKASI', nowIso
    ]);
  }
}

function formatDateIsoGas_(val) {
  if (!val) return '';
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val).trim().slice(0, 10);
}

function normalizeRoleGas_(rawRole) {
  var upper = String(rawRole || '').trim().toUpperCase();
  if (!upper) return 'WARGA';
  if (upper === 'SUPER_ADMIN' || upper === 'SUPER ADMIN' || upper === 'ADMIN') return 'SUPER_ADMIN';
  if (
    upper === 'KEPALA_DESA' ||
    upper === 'KEPALA DESA' ||
    upper === 'KEPALA_KELURAHAN' ||
    upper === 'KEPALA KELURAHAN' ||
    upper === 'LURAH'
  ) {
    return 'KEPALA_DESA';
  }
  if (upper === 'OPERATOR') return 'OPERATOR';
  if (upper === 'PETUGAS') return 'PETUGAS';
  return 'WARGA';
}

function normalizeAccountStatusGas_(rawStatus) {
  var upper = String(rawStatus || '').trim().toUpperCase();
  if (!upper) return 'AKTIF';
  if (upper === 'NONAKTIF') return 'NONAKTIF';
  if (upper === 'DITOLAK') return 'DITOLAK';
  if (upper === 'PENDING_VERIFIKASI' || upper === 'MENUNGGU_VERIFIKASI') return 'MENUNGGU_VERIFIKASI';
  return 'AKTIF';
}

function verifyGasPassword_(rawInputPassword, storedPasswordField) {
  var stored = String(storedPasswordField === null || storedPasswordField === undefined ? '' : storedPasswordField).trim();
  if (!stored) return false;
  var input = String(rawInputPassword === null || rawInputPassword === undefined ? '' : rawInputPassword);
  var hashMatch = stored.match(/^([^:]+):([0-9a-f]{64})$/i);
  if (hashMatch) {
    return hashSha256_(input, hashMatch[1]).toLowerCase() === hashMatch[2].toLowerCase();
  }
  return input === stored;
}

function buildSessionUserFromRowGas_(userRow) {
  var idUser = String(userRow.ID_USER || '').trim() || ('USR-ROW-' + (userRow._rowIndex || '0'));
  var usernameVal = String(userRow.USERNAME || '').trim();
  var namaVal = String(userRow.NAMA_LENGKAP || '').trim() || usernameVal;
  var roleVal = normalizeRoleGas_(userRow.ROLE);
  var statusVal = normalizeAccountStatusGas_(userRow.STATUS_AKUN);
  var wargaProfile = null;
  try {
    var wargaRows = sheetToObjects_('WARGA');
    for (var i = 0; i < wargaRows.length; i++) {
      if (wargaRows[i].ID_USER && wargaRows[i].ID_USER === idUser) {
        wargaProfile = wargaRows[i];
        break;
      }
    }
  } catch (ignore) {}
  return {
    idUser: idUser,
    username: usernameVal,
    namaLengkap: namaVal,
    role: roleVal,
    noHp: normalizePhoneRead_(userRow.NO_HP),
    statusAkun: statusVal,
    idWarga: wargaProfile ? wargaProfile.ID_WARGA : undefined,
    nikMasked: wargaProfile ? wargaProfile.NIK_MASKED : undefined,
    tanggalLahir: wargaProfile ? formatDateIsoGas_(wargaProfile.TANGGAL_LAHIR) : undefined,
    rtRw: wargaProfile ? String(wargaProfile.RT_RW || '') : undefined,
    alamat: wargaProfile ? String(wargaProfile.ALAMAT || '') : undefined
  };
}

function getPublicRoleAccounts() {
  ensureDefaultSeedAccounts_();
  var users = sheetToObjects_('USERS');
  var roles = ['SUPER_ADMIN', 'KEPALA_DESA', 'OPERATOR', 'PETUGAS', 'WARGA'];
  var accounts = [];
  for (var r = 0; r < roles.length; r++) {
    var targetRole = roles[r];
    var best = null;
    for (var i = 0; i < users.length; i++) {
      if (normalizeRoleGas_(users[i].ROLE) === targetRole) {
        if (!best) best = users[i];
        if (normalizeAccountStatusGas_(users[i].STATUS_AKUN) === 'AKTIF') {
          best = users[i];
          break;
        }
      }
    }
    if (best) {
      accounts.push({
        idUser: String(best.ID_USER || '').trim() || ('USR-ROW-' + best._rowIndex),
        username: String(best.USERNAME || '').trim(),
        namaLengkap: String(best.NAMA_LENGKAP || '').trim() || String(best.USERNAME || '').trim(),
        role: normalizeRoleGas_(best.ROLE)
      });
    }
  }
  return { accounts: accounts };
}

function authenticateUser(username, password) {
  if (!username || !password) throw new Error('Username dan kata sandi wajib diisi.');
  ensureDefaultSeedAccounts_();
  var users = sheetToObjects_('USERS');
  var rawUsername = String(username).trim();
  var key = rawUsername.toLowerCase();
  var normInputHp = normalizePhoneRead_(username);
  var found = null;
  for (var i = 0; i < users.length; i++) {
    var u = users[i];
    var uName = String(u.USERNAME || '').trim().toLowerCase();
    var uEmail = String(u.EMAIL || '').trim().toLowerCase();
    var uRawHp = String(u.NO_HP || '').trim();
    var uHp = normalizePhoneRead_(u.NO_HP);
    if (
      (uName && uName === key) ||
      (uEmail && uEmail === key) ||
      (uRawHp && uRawHp === rawUsername) ||
      (normInputHp && uHp && uHp === normInputHp)
    ) {
      found = u;
      break;
    }
  }
  if (!found) throw new Error('Akun tidak ditemukan.');
  if (!verifyGasPassword_(password, found.PASSWORD_HASH)) {
    throw new Error('Kata sandi tidak sesuai.');
  }
  var resolvedStatus = normalizeAccountStatusGas_(found.STATUS_AKUN);
  if (resolvedStatus !== 'AKTIF') {
    throw new Error('Akun belum diverifikasi atau nonaktif.');
  }

  var resolvedId = String(found.ID_USER || '').trim() || ('USR-ROW-' + found._rowIndex);
  var resolvedUsername = String(found.USERNAME || '').trim();
  var resolvedNama = String(found.NAMA_LENGKAP || '').trim() || resolvedUsername;
  var resolvedRole = normalizeRoleGas_(found.ROLE);

  var token = Utilities.base64EncodeWebSafe(JSON.stringify({
    idUser: resolvedId,
    username: resolvedUsername,
    nama: resolvedNama,
    role: resolvedRole,
    exp: Date.now() + CONFIG.SESSION_TTL_HOURS * 3600 * 1000
  }));
  var sig = hashSha256_(token, getSpreadsheet_().getId());
  var fullToken = token + '.' + sig;

  try {
    logActivity_(
      { ID_USER: resolvedId, NAMA_LENGKAP: resolvedNama, ROLE: resolvedRole },
      'LOGIN',
      resolvedId,
      'Berhasil masuk ke portal WARGA AMPEL.'
    );
  } catch (ignore) {}
  return {
    token: fullToken,
    user: buildSessionUserFromRowGas_(found)
  };
}

function verifyTokenAndRole_(token, allowedRoles) {
  if (!token) throw new Error('Sesi login diperlukan.');
  var parts = String(token).split('.');
  if (parts.length !== 2) throw new Error('Token sesi tidak valid.');
  if (hashSha256_(parts[0], getSpreadsheet_().getId()) !== parts[1]) {
    throw new Error('Integritas token tidak valid.');
  }
  var payload = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[0])).getDataAsString());
  if (!payload.exp || Date.now() > payload.exp) {
    throw new Error('Sesi login telah kedaluwarsa.');
  }

  // Utamakan data terbaru langsung dari tabel USERS di Google Sheets
  var liveUser = null;
  try {
    var users = sheetToObjects_('USERS');
    for (var i = 0; i < users.length; i++) {
      var rowId = String(users[i].ID_USER || '').trim() || ('USR-ROW-' + users[i]._rowIndex);
      var rowUsername = String(users[i].USERNAME || '').trim();
      if (rowId === payload.idUser || (payload.username && rowUsername === payload.username)) {
        liveUser = users[i];
        break;
      }
    }
  } catch (ignore) {}

  var liveStatus = liveUser ? normalizeAccountStatusGas_(liveUser.STATUS_AKUN) : 'AKTIF';
  if (liveStatus === 'NONAKTIF') {
    throw new Error('Akun Anda dinonaktifkan. Hubungi pengelola kelurahan.');
  }

  var effectiveRole = liveUser ? normalizeRoleGas_(liveUser.ROLE) : normalizeRoleGas_(payload.role);
  if (allowedRoles && allowedRoles.indexOf(effectiveRole) === -1) {
    throw new Error('Anda tidak memiliki hak akses untuk tindakan ini.');
  }

  if (liveUser) {
    var liveId = String(liveUser.ID_USER || '').trim() || ('USR-ROW-' + liveUser._rowIndex);
    var liveUsername = String(liveUser.USERNAME || '').trim();
    return {
      ID_USER: liveId,
      USERNAME: liveUsername,
      NAMA_LENGKAP: String(liveUser.NAMA_LENGKAP || '').trim() || liveUsername,
      ROLE: effectiveRole,
      NO_HP: normalizePhoneRead_(liveUser.NO_HP),
      STATUS_AKUN: liveStatus
    };
  }
  return {
    ID_USER: payload.idUser,
    USERNAME: payload.username || '',
    NAMA_LENGKAP: payload.nama,
    ROLE: effectiveRole,
    NO_HP: '',
    STATUS_AKUN: 'AKTIF'
  };
}

function getAuthMe(token) {
  var actor = verifyTokenAndRole_(token, null);
  return {
    user: buildSessionUserFromRowGas_(actor)
  };
}

function registerCitizen(payload) {
  var nama = String(payload.namaLengkap || '').trim();
  var username = String(payload.username || '').trim().toLowerCase();
  var email = String(payload.email || '').trim();
  var noHp = String(payload.noHp || '').trim();
  var password = String(payload.password || '');
  var nik = String(payload.nik || '').replace(/\D/g, '');
  var kk = String(payload.kk || '').replace(/\D/g, '');
  var dob = String(payload.tanggalLahir || '').trim();
  var alamat = String(payload.alamat || '').trim();
  var rtRw = String(payload.rtRw || '').trim();

  if (nama.length < 3 || username.length < 4 || password.length < 8 || nik.length !== 16 || noHp.length < 9) {
    throw new Error('Lengkapi data pendaftaran (Nama, Username >=4, Kata Sandi >=8, NIK 16 digit, No. HP).');
  }

  var users = sheetToObjects_('USERS');
  for (var i = 0; i < users.length; i++) {
    if (String(users[i].USERNAME).toLowerCase() === username) {
      throw new Error('Username sudah terdaftar.');
    }
  }

  var idUser = 'USR-' + Date.now();
  var idWarga = 'WRG-' + Date.now();
  var salt = 'warga' + Date.now();
  var passHash = salt + ':' + hashSha256_(password, salt);
  var kodeVerif = String(Math.floor(100000 + Math.random() * 900000));
  var now = new Date().toISOString();

  getSheet_('USERS').appendRow([
    idUser, username, nama, email, noHp, passHash, 'WARGA', 'PENDING_VERIFIKASI', kodeVerif, now
  ]);

  getSheet_('WARGA').appendRow([
    idWarga, idUser, nama, maskNik_(nik), hashSha256_(nik, 'NIK'),
    kk.length === 16 ? maskKk_(kk) : '-', dob, alamat, rtRw || 'Kelurahan Ampel', noHp, 'BELUM_TERVERIFIKASI', now
  ]);

  logActivity_({ ID_USER: idUser, NAMA_LENGKAP: nama, ROLE: 'WARGA' }, 'REGISTER_WARGA', idUser, 'Pendaftaran akun warga baru.');
  return {
    message: 'Akun berhasil dibuat. Gunakan kode verifikasi untuk mengaktifkan akun.',
    username: username,
    kodeVerifikasi: kodeVerif
  };
}

function verifyCitizenAccount(payload) {
  var username = String(payload.username || '').trim().toLowerCase();
  var kode = String(payload.kodeVerifikasi || payload.kode || '').trim();
  var users = sheetToObjects_('USERS');
  var sh = getSheet_('USERS');
  for (var i = 0; i < users.length; i++) {
    if (String(users[i].USERNAME).toLowerCase() === username) {
      if (String(users[i].KODE_VERIFIKASI) !== kode) {
        throw new Error('Kode verifikasi tidak sesuai.');
      }
      sh.getRange(users[i]._rowIndex, 8).setValue('AKTIF');
      sh.getRange(users[i]._rowIndex, 9).setValue('');
      var found = users[i];
      var token = Utilities.base64EncodeWebSafe(JSON.stringify({
        idUser: found.ID_USER,
        username: found.USERNAME,
        nama: found.NAMA_LENGKAP,
        role: found.ROLE,
        exp: Date.now() + CONFIG.SESSION_TTL_HOURS * 3600 * 1000
      }));
      var sig = hashSha256_(token, getSpreadsheet_().getId());
      return {
        token: token + '.' + sig,
        user: {
          idUser: found.ID_USER,
          username: found.USERNAME,
          namaLengkap: found.NAMA_LENGKAP,
          role: found.ROLE
        }
      };
    }
  }
  throw new Error('Username tidak ditemukan.');
}

function resetPassword(payload) {
  var username = String(payload.username || '').trim().toLowerCase();
  var dob = String(payload.tanggalLahir || '').trim();
  var noHp = String(payload.noHp || '').trim();
  var newPassword = String(payload.newPassword || '');
  if (newPassword.length < 8) throw new Error('Kata sandi baru minimal 8 karakter.');

  var users = sheetToObjects_('USERS');
  var warga = sheetToObjects_('WARGA');
  var sh = getSheet_('USERS');
  for (var i = 0; i < users.length; i++) {
    if (String(users[i].USERNAME).toLowerCase() === username) {
      var userWarga = null;
      for (var w = 0; w < warga.length; w++) {
        if (warga[w].ID_USER === users[i].ID_USER) {
          userWarga = warga[w];
          break;
        }
      }
      var dobVal = userWarga && userWarga.TANGGAL_LAHIR instanceof Date
        ? userWarga.TANGGAL_LAHIR.toISOString().slice(0, 10)
        : String(userWarga ? userWarga.TANGGAL_LAHIR : '').slice(0, 10);
      var dobMatch = dob && dobVal === dob;
      var hpMatch = noHp && String(users[i].NO_HP) === noHp;
      if (!dobMatch && !hpMatch) {
        throw new Error('Tanggal lahir atau nomor HP tidak cocok dengan akun terdaftar.');
      }
      var salt = 'rst' + Date.now();
      var passHash = salt + ':' + hashSha256_(newPassword, salt);
      sh.getRange(users[i]._rowIndex, 6).setValue(passHash);
      return { ok: true, message: 'Kata sandi berhasil diperbarui. Silakan masuk kembali.' };
    }
  }
  throw new Error('Username tidak ditemukan.');
}

// --- 2. PENOMORAN TIKET ATOMIK DENGAN LOCKSERVICE ---
function generateTicketNumber() {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var sh = getSheet_('PENGATURAN');
    var data = sh.getDataRange().getValues();
    var counterRow = -1;
    var counterVal = 0;
    var tahun = new Date().getFullYear();

    for (var i = 1; i < data.length; i++) {
      if (data[i][0] === 'TICKET_COUNTER') {
        counterRow = i + 1;
        counterVal = Number(data[i][1]) || 0;
      }
      if (data[i][0] === 'TAHUN_TIKET' && data[i][1]) {
        tahun = Number(data[i][1]);
      }
    }
    var next = counterVal + 1;
    if (counterRow > 0) {
      sh.getRange(counterRow, 2).setValue(next);
    } else {
      sh.appendRow(['TICKET_COUNTER', next, 'Counter nomor tiket']);
    }
    SpreadsheetApp.flush();
    var padded = ('000000' + next).slice(-6);
    return 'SW-' + tahun + '-' + padded;
  } finally {
    lock.releaseLock();
  }
}

// --- 3. PELAPORAN WARGA ---
function submitReport(payload, token) {
  var sessionUser = null;
  if (token) {
    try {
      sessionUser = verifyTokenAndRole_(token, null);
    } catch (e) {
      sessionUser = null;
    }
  }

  var wargaRow = null;
  if (sessionUser) {
    try {
      var wargaList = sheetToObjects_('WARGA');
      for (var w = 0; w < wargaList.length; w++) {
        if (wargaList[w].ID_USER === sessionUser.ID_USER) {
          wargaRow = wargaList[w];
          break;
        }
      }
    } catch (ignore) {}
  }

  var nama = String(payload.namaPelapor || (sessionUser ? sessionUser.NAMA_LENGKAP : '') || '').trim();
  var noHp = normalizePhoneRead_(payload.noHpPelapor || (sessionUser ? sessionUser.NO_HP : '') || '');
  var noHpDigits = noHp.replace(/\D/g, '');
  var dob = String(payload.tanggalLahir || (wargaRow ? formatDateIsoGas_(wargaRow.TANGGAL_LAHIR) : '') || '').trim();
  var uraian = String(payload.uraianMasalah || '').trim();
  var alamat = String(payload.lokasiAlamat || (wargaRow ? wargaRow.ALAMAT : '') || '').trim();

  if (nama.length < 2 || noHpDigits.length < 8 || uraian.length < 10 || alamat.length < 3) {
    throw new Error('Data laporan belum lengkap. Periksa nama, no. HP (min. 8 digit), uraian (min. 10 karakter), dan lokasi.');
  }

  var idWarga = wargaRow ? String(wargaRow.ID_WARGA || '') : '';
  var idUserPelapor = sessionUser ? String(sessionUser.ID_USER || '') : '';
  var nikMasked = wargaRow ? String(wargaRow.NIK_MASKED || '') : '';

  var isGeneral = payload.isGeneralInquiry === true || payload.idLayanan === 'GENERAL_INQUIRY';
  var matchedSvc = null;
  if (!isGeneral && payload.idLayanan) {
    try {
      var svcRows = sheetToObjects_('KATEGORI_LAYANAN');
      for (var sIdx = 0; sIdx < svcRows.length; sIdx++) {
        if (svcRows[sIdx].ID_LAYANAN === payload.idLayanan) {
          matchedSvc = svcRows[sIdx];
          break;
        }
      }
    } catch (ignore) {}
  }

  var petugasId = matchedSvc ? (matchedSvc.ID_PETUGAS_PJ || '') : '';
  var petugasNama = matchedSvc ? (matchedSvc.NAMA_PETUGAS_PJ || '') : '';
  try {
    var ptgRows = sheetToObjects_('PETUGAS');
    if (petugasId) {
      for (var pIdx = 0; pIdx < ptgRows.length; pIdx++) {
        if (ptgRows[pIdx].ID_PETUGAS === petugasId) {
          petugasNama = ptgRows[pIdx].NAMA_PETUGAS || petugasNama;
          break;
        }
      }
    }
    if (!petugasNama) {
      var userRows = sheetToObjects_('USERS');
      for (var uIdx = 0; uIdx < userRows.length; uIdx++) {
        if (userRows[uIdx].ROLE === 'OPERATOR') {
          petugasNama = userRows[uIdx].NAMA_LENGKAP;
          break;
        }
      }
    }
  } catch (ignore) {}
  if (!petugasNama) petugasNama = 'Operator Kelurahan Ampel';

  var ticketId = generateTicketNumber();
  var now = new Date().toISOString();
  var hasAttachment = Boolean(payload.attachment && payload.attachment.base64);
  var folder = null;
  var driveFolderUrl = '01_LAPORAN_WARGA/' + ticketId;

  try {
    folder = getOrCreateTicketFolder_(ticketId);
    if (folder) driveFolderUrl = folder.getUrl();
  } catch (driveErr) {
    if (hasAttachment) {
      throw new Error('Gagal menyiapkan folder Google Drive untuk lampiran: ' + (driveErr.message || String(driveErr)));
    }
  }

  var resolvedKodeGrup = isGeneral ? 'GENERAL_INQUIRY' : (matchedSvc ? matchedSvc.KATEGORI_GRUP : (payload.kodeGrup || 'A. Pengaduan'));
  var resolvedIdLayanan = isGeneral ? 'GENERAL_INQUIRY' : (matchedSvc ? matchedSvc.ID_LAYANAN : (payload.idLayanan || 'GENERAL_INQUIRY'));
  var resolvedNamaLayanan = isGeneral ? 'Saya Tidak Tahu (Perlu Klasifikasi)' : (matchedSvc ? matchedSvc.NAMA_LAYANAN : (payload.namaLayanan || 'Pengaduan Warga'));
  var resolvedRtRw = String(payload.rtRw || (wargaRow ? wargaRow.RT_RW : '') || CONFIG.NAMA_DESA).trim();
  var judul = String(payload.judulLaporan || '').trim() ||
    (isGeneral ? 'Laporan Umum Warga (' + resolvedRtRw + ')' : (payload.masalahUtama || resolvedNamaLayanan) + ' — ' + resolvedRtRw);

  var shLap = getSheet_('LAPORAN');
  shLap.appendRow([
    ticketId,
    idWarga,
    idUserPelapor,
    nama,
    formatPhoneForSheet_(noHp),
    dob,
    nikMasked,
    resolvedKodeGrup,
    resolvedIdLayanan,
    resolvedNamaLayanan,
    judul,
    isGeneral ? 'Belum diklasifikasi' : (payload.masalahUtama || resolvedNamaLayanan),
    uraian,
    alamat,
    resolvedRtRw,
    JSON.stringify(payload.dataFormDinamis || {}),
    'Laporan diterima',
    petugasId,
    petugasNama,
    ticketId,
    driveFolderUrl,
    now,
    now
  ]);

  var updId = 'UPD-' + Date.now();
  getSheet_('TINDAK_LANJUT').appendRow([
    updId, ticketId, now.slice(0, 10), 'Laporan diterima',
    isGeneral ? 'Laporan umum diterima. Menunggu klasifikasi operator kelurahan.' : 'Laporan telah diterima dan dicatat.',
    '', '', 'Sistem WARGA AMPEL', now
  ]);

  if (hasAttachment && folder) {
    saveBlobToDriveAndSheet_(
      folder, ticketId, updId,
      payload.attachment.fileName, payload.attachment.mimeType, payload.attachment.base64,
      'Foto sebelum perbaikan', nama, 'PUBLIK_WARGA'
    );
  }

  try {
    saveNotification('ALL_STAFF', 'OPERATOR', ticketId, 'Laporan Baru ' + ticketId, judul);
  } catch (ignore) {}
  try {
    logActivity_(sessionUser, 'SUBMIT_REPORT', ticketId, 'Laporan warga baru dibuat.');
  } catch (ignore) {}

  return {
    ticketId: ticketId,
    driveFolderUrl: driveFolderUrl,
    status: 'Laporan diterima',
    createdAt: now,
    report: {
      idLaporan: ticketId,
      judulLaporan: judul,
      namaLayanan: resolvedNamaLayanan,
      statusTerbaru: 'Laporan diterima',
      driveFolder: driveFolderUrl,
      createdAt: now,
      hasAttachment: hasAttachment
    }
  };
}

// --- 4. PELACAKAN WARGA (PRIVASI KETAT) ---
function extractRwNumberGas_(rtRw) {
  var m = String(rtRw || '').match(/rw\s*[.:/-]?\s*0*(\d+)/i);
  return m ? String(Number(m[1])) : null;
}

function isDifferentWilayahRwGas_(userRtRw, reportRtRw) {
  var uRw = extractRwNumberGas_(userRtRw);
  var rRw = extractRwNumberGas_(reportRtRw);
  return Boolean(uRw && rRw && uRw !== rRw);
}

function getWargaByUserIdGas_(idUser) {
  if (!idUser) return null;
  try {
    var wargaList = sheetToObjects_('WARGA');
    for (var i = 0; i < wargaList.length; i++) {
      if (String(wargaList[i].ID_USER || '').trim() === String(idUser).trim()) {
        return wargaList[i];
      }
    }
  } catch (ignore) {}
  return null;
}

function canCitizenViewDashboardReportGas_(report, actor, actorWarga) {
  var actorIdUser = String(actor && actor.ID_USER ? actor.ID_USER : '').trim();
  if (!actorIdUser) return false;

  var reportUserId = String(report.ID_USER_PELAPOR || '').trim();
  if (reportUserId) {
    return reportUserId === actorIdUser;
  }

  var actorIdWarga = String(actorWarga && actorWarga.ID_WARGA ? actorWarga.ID_WARGA : '').trim();
  var reportWargaId = String(report.ID_WARGA || '').trim();
  if (!actorIdWarga || !reportWargaId || reportWargaId !== actorIdWarga) {
    return false;
  }
  var actorRtRw = actorWarga ? actorWarga.RT_RW : '';
  return !isDifferentWilayahRwGas_(actorRtRw, report.RT_RW);
}

function canUserTrackReportGas_(report, sessionUser, actorWarga) {
  if (!sessionUser || sessionUser.ROLE !== 'WARGA') {
    return { allowed: true };
  }
  var reportOwnerId = String(report.ID_USER_PELAPOR || '').trim();
  var actorIdUser = String(sessionUser.ID_USER || '').trim();
  if (reportOwnerId && reportOwnerId !== actorIdUser) {
    return {
      allowed: false,
      reason: 'Laporan ini milik akun warga lain dan tidak dapat diakses dari akun warga Anda.'
    };
  }
  var actorRtRw = actorWarga ? actorWarga.RT_RW : '';
  if (!reportOwnerId && isDifferentWilayahRwGas_(actorRtRw, report.RT_RW)) {
    return {
      allowed: false,
      reason: 'Laporan warga di wilayah lain tidak dapat diakses dari akun warga Anda.'
    };
  }
  return { allowed: true };
}

function getReportStatus(ticketId, last4Hp, token) {
  if (!ticketId) throw new Error('Nomor tiket wajib diisi.');
  var reports = sheetToObjects_('LAPORAN');
  var found = null;
  for (var i = 0; i < reports.length; i++) {
    if (String(reports[i].ID_LAPORAN).toUpperCase() === String(ticketId).trim().toUpperCase()) {
      found = reports[i];
      break;
    }
  }
  if (!found) throw new Error('Nomor tiket tidak ditemukan.');

  var sessionUser = null;
  var actorWarga = null;
  if (token) {
    try {
      sessionUser = verifyTokenAndRole_(token, null);
      if (sessionUser && sessionUser.ROLE === 'WARGA') {
        actorWarga = getWargaByUserIdGas_(sessionUser.ID_USER);
      }
    } catch (ignore) {
      sessionUser = null;
    }
  }

  var trackAccess = canUserTrackReportGas_(found, sessionUser, actorWarga);
  if (!trackAccess.allowed) {
    throw new Error(trackAccess.reason);
  }

  var staffRoles = ['PETUGAS', 'OPERATOR', 'KEPALA_DESA', 'SUPER_ADMIN'];
  var isStaff = Boolean(sessionUser && staffRoles.indexOf(sessionUser.ROLE) !== -1);
  var hpDigits = String(found.NO_HP_PELAPOR || '').replace(/\D/g, '').slice(-4);
  var inputLast4 = String(last4Hp || '').replace(/\D/g, '').slice(-4);
  var hpMatch = inputLast4.length === 4 && hpDigits === inputLast4;
  if (!isStaff && !hpMatch) {
    throw new Error('Verifikasi identitas gagal. Pastikan 4 digit terakhir no. HP sesuai.');
  }

  var followUpsRaw = sheetToObjects_('TINDAK_LANJUT').filter(function(f) {
    return f.ID_LAPORAN === found.ID_LAPORAN;
  });
  var followUps = followUpsRaw.map(function(f) {
    return {
      idUpdate: f.ID_UPDATE,
      tanggalUpdate: f.TANGGAL_UPDATE instanceof Date ? f.TANGGAL_UPDATE.toISOString().slice(0, 10) : String(f.TANGGAL_UPDATE),
      status: f.STATUS,
      keterangan: f.KETERANGAN,
      dinasTujuan: f.DINAS_TUJUAN || undefined,
      nomorSurat: f.NOMOR_SURAT || undefined,
      petugas: f.PETUGAS
    };
  });

  var buktiPublikRaw = sheetToObjects_('BUKTI_DOKUMEN').filter(function(b) {
    return b.ID_LAPORAN === found.ID_LAPORAN && b.VISIBILITAS === 'PUBLIK_WARGA';
  });
  var buktiPublik = buktiPublikRaw.map(function(b) {
    var mime = inferMimeFromNameGas_(b.NAMA_FILE, b.MIME_TYPE);
    return {
      idBukti: b.ID_BUKTI,
      idUpdate: b.ID_UPDATE || '',
      namaFile: b.NAMA_FILE,
      jenisBukti: b.JENIS_BUKTI,
      mimeType: mime,
      tanggalUpload: String(b.TANGGAL_UPLOAD),
      previewUrl: buildPublicEvidencePreviewUrlGas_(b, mime),
      fileUrl: b.DRIVE_URL
    };
  });

  var showDinas = found.STATUS_TERBARU === 'Sudah diusulkan ke dinas terkait' ||
    found.STATUS_TERBARU === 'Menunggu tindak lanjut dinas';

  var rejection = null;
  if (found.STATUS_TERBARU === 'Tidak dapat ditindaklanjuti' && followUps.length > 0) {
    rejection = followUps[followUps.length - 1].keterangan;
  }

  return {
    tracking: {
      idLaporan: found.ID_LAPORAN,
      judulLaporan: found.JUDUL_LAPORAN,
      namaLayanan: found.NAMA_LAYANAN,
      statusTerbaru: found.STATUS_TERBARU,
      pesanKhususDinas: showDinas ? DINAS_PROPOSAL_MESSAGE : undefined,
      alasanPenolakan: rejection || undefined,
      tanggalLaporan: String(found.CREATED_AT),
      lokasiRingkas: (found.RT_RW || 'Kelurahan') + ', ' + CONFIG.NAMA_DESA,
      riwayatTindakLanjut: followUps,
      buktiPublik: buktiPublik
    }
  };
}

function inferMimeFromNameGas_(fileName, explicitMime) {
  if (explicitMime && String(explicitMime).trim()) return String(explicitMime).trim();
  var lower = String(fileName || '').toLowerCase();
  if (lower.indexOf('.pdf') > -1) return 'application/pdf';
  if (lower.indexOf('.png') > -1) return 'image/png';
  return 'image/jpeg';
}

function buildPublicEvidencePreviewUrlGas_(doc, mimeOpt) {
  var mime = mimeOpt || inferMimeFromNameGas_(doc.NAMA_FILE, doc.MIME_TYPE);
  var fileId = String(doc.DRIVE_FILE_ID || '').trim();
  if (mime.indexOf('image/') === 0 && fileId) {
    return 'https://drive.google.com/thumbnail?id=' + fileId + '&sz=w1200';
  }
  return String(doc.DRIVE_URL || '');
}

function buildCitizenTrackingItem_(found, allFollowUps, allDocs) {
  var followUps = allFollowUps
    .filter(function(u) { return u.ID_LAPORAN === found.ID_LAPORAN; })
    .map(function(u) {
      return {
        idUpdate: u.ID_UPDATE,
        tanggalUpdate: u.TANGGAL_UPDATE instanceof Date ? u.TANGGAL_UPDATE.toISOString().slice(0, 10) : String(u.TANGGAL_UPDATE),
        status: u.STATUS,
        keterangan: u.KETERANGAN,
        dinasTujuan: u.DINAS_TUJUAN || '',
        nomorSurat: u.NOMOR_SURAT || '',
        petugas: u.PETUGAS || ''
      };
    });
  var buktiPublik = allDocs
    .filter(function(b) { return b.ID_LAPORAN === found.ID_LAPORAN && b.VISIBILITAS === 'PUBLIK_WARGA'; })
    .map(function(b) {
      var mime = inferMimeFromNameGas_(b.NAMA_FILE, b.MIME_TYPE);
      return {
        idBukti: b.ID_BUKTI,
        idUpdate: b.ID_UPDATE,
        namaFile: b.NAMA_FILE,
        mimeType: mime,
        jenisBukti: b.JENIS_BUKTI,
        tanggalUpload: String(b.TANGGAL_UPLOAD),
        previewUrl: buildPublicEvidencePreviewUrlGas_(b, mime),
        fileUrl: b.DRIVE_URL
      };
    });
  var showDinas =
    found.STATUS_TERBARU === 'Sudah diusulkan ke dinas terkait' ||
    found.STATUS_TERBARU === 'Menunggu tindak lanjut dinas';
  return {
    idLaporan: found.ID_LAPORAN,
    judulLaporan: found.JUDUL_LAPORAN,
    namaLayanan: found.NAMA_LAYANAN,
    kodeGrup: found.KODE_GRUP,
    statusTerbaru: found.STATUS_TERBARU,
    pesanKhususDinas: showDinas ? DINAS_PROPOSAL_MESSAGE : null,
    alasanPenolakan: found.STATUS_TERBARU === 'Tidak dapat ditindaklanjuti' ? (found.ALASAN_TIDAK_DITINDAKLANJUTI || null) : null,
    tanggalLaporan: String(found.CREATED_AT),
    lokasiRingkas: (found.RT_RW || 'Kelurahan') + ', ' + CONFIG.NAMA_DESA,
    petugasPenanggungJawab: found.NAMA_PETUGAS_TUGAS || 'Petugas Kelurahan Ampel',
    riwayatTindakLanjut: followUps,
    buktiPublik: buktiPublik
  };
}

function getCitizenDashboard(token) {
  var actor = verifyTokenAndRole_(token, null);
  var actorWarga = getWargaByUserIdGas_(actor.ID_USER);
  var allFollowUps = sheetToObjects_('TINDAK_LANJUT');
  var allDocs = sheetToObjects_('BUKTI_DOKUMEN');
  var myReports = sheetToObjects_('LAPORAN')
    .filter(function(r) {
      return canCitizenViewDashboardReportGas_(r, actor, actorWarga);
    })
    .map(function(r) { return buildCitizenTrackingItem_(r, allFollowUps, allDocs); })
    .sort(function(a, b) {
      var tA = a.tanggalLaporan ? new Date(a.tanggalLaporan).getTime() : NaN;
      var tB = b.tanggalLaporan ? new Date(b.tanggalLaporan).getTime() : NaN;
      if (!isNaN(tA) && !isNaN(tB) && tB !== tA) return tB - tA;
      if (!isNaN(tB) && isNaN(tA)) return 1;
      if (!isNaN(tA) && isNaN(tB)) return -1;
      return String(b.idLaporan || '').localeCompare(String(a.idLaporan || ''));
    });
  var notifications = sheetToObjects_('NOTIFIKASI').filter(function(n) {
    return n.TARGET_USER_ID === actor.ID_USER || n.TARGET_ROLE === 'ALL';
  });
  var announcements = getPublicAnnouncements().announcements || [];
  return {
    myReports: myReports,
    notifications: notifications,
    announcements: announcements
  };
}

function getCitizenReports(token) {
  var dash = getCitizenDashboard(token);
  return {
    reports: dash.myReports,
    myReports: dash.myReports,
    notifications: dash.notifications,
    announcements: dash.announcements
  };
}

function markNotificationRead(idNotifikasi, token) {
  var actor = verifyTokenAndRole_(token, null);
  var list = sheetToObjects_('NOTIFIKASI');
  var sh = getSheet_('NOTIFIKASI');
  for (var i = 0; i < list.length; i++) {
    if (list[i].ID_NOTIFIKASI === idNotifikasi && list[i].TARGET_USER_ID === actor.ID_USER) {
      sh.getRange(list[i]._rowIndex, 7).setValue(true);
      break;
    }
  }
  return { ok: true };
}

// --- 5. ADMIN & PETUGAS: DASHBOARD, DAFTAR, TINDAK LANJUT, BUKTI ---
function getAdminDashboard(token) {
  verifyTokenAndRole_(token, ['PETUGAS', 'OPERATOR', 'KEPALA_DESA', 'SUPER_ADMIN']);
  var reports = sheetToObjects_('LAPORAN');
  var warga = sheetToObjects_('WARGA');
  var petugas = sheetToObjects_('PETUGAS');

  var statusLabels = [
    'Laporan diterima',
    'Sedang ditindaklanjuti',
    'Sedang dalam proses perbaikan',
    'Sudah diusulkan ke dinas terkait',
    'Menunggu tindak lanjut dinas',
    'Sudah diperbaiki atau ditangani',
    'Tidak dapat ditindaklanjuti'
  ];
  var statusDistribution = statusLabels.map(function(label) {
    return {
      label: label,
      count: reports.filter(function(r) { return r.STATUS_TERBARU === label; }).length
    };
  });

  var groupCounts = {};
  reports.forEach(function(r) {
    var g = String(r.KODE_GRUP || 'Lainnya');
    groupCounts[g] = (groupCounts[g] || 0) + 1;
  });
  var categoryDistribution = Object.keys(groupCounts).map(function(k) {
    return { label: k, count: groupCounts[k] };
  });

  var monthCounts = {};
  reports.forEach(function(r) {
    var m = String(r.CREATED_AT || '').slice(0, 7) || new Date().toISOString().slice(0, 7);
    monthCounts[m] = (monthCounts[m] || 0) + 1;
  });
  var monthlyIncoming = Object.keys(monthCounts).sort().map(function(m) {
    return { label: m, month: m, count: monthCounts[m] };
  });

  var officerCounts = {};
  reports.forEach(function(r) {
    var name = String(r.NAMA_PETUGAS_TUGAS || 'Belum Ditugaskan');
    if (!officerCounts[name]) officerCounts[name] = { total: 0, selesai: 0 };
    officerCounts[name].total += 1;
    if (r.STATUS_TERBARU === 'Sudah diperbaiki atau ditangani') {
      officerCounts[name].selesai += 1;
    }
  });
  var officerPerformance = Object.keys(officerCounts).map(function(n) {
    return { name: n, total: officerCounts[n].total, selesai: officerCounts[n].selesai };
  });

  var selesaiTotal = reports.filter(function(r) {
    return r.STATUS_TERBARU === 'Sudah diperbaiki atau ditangani';
  }).length;
  var ditolakTotal = reports.filter(function(r) {
    return r.STATUS_TERBARU === 'Tidak dapat ditindaklanjuti';
  }).length;

  return {
    stats: {
      totalLaporan: reports.length,
      laporanBaru: reports.filter(function(r) { return r.STATUS_TERBARU === 'Laporan diterima'; }).length,
      menungguPenanganan: reports.filter(function(r) { return r.STATUS_TERBARU === 'Laporan diterima' || r.STATUS_TERBARU === 'Sedang ditindaklanjuti'; }).length,
      sedangDiproses: reports.filter(function(r) { return r.STATUS_TERBARU === 'Sedang dalam proses perbaikan'; }).length,
      diusulkanKeDinas: reports.filter(function(r) { return r.STATUS_TERBARU === 'Sudah diusulkan ke dinas terkait' || r.STATUS_TERBARU === 'Menunggu tindak lanjut dinas'; }).length,
      selesai: selesaiTotal,
      tidakDapatDitindaklanjuti: ditolakTotal,
      totalWarga: warga.length,
      totalPetugas: petugas.length,
      monthlyIncoming: monthlyIncoming,
      topCategories: categoryDistribution,
      statusDistribution: statusDistribution,
      completedVsUnfinished: {
        selesai: selesaiTotal,
        belumSelesai: Math.max(0, reports.length - selesaiTotal - ditolakTotal)
      },
      categoryDistribution: categoryDistribution,
      monthlyTrend: monthlyIncoming,
      officerPerformance: officerPerformance
    }
  };
}

function getAllReports(filters, token) {
  verifyTokenAndRole_(token, ['PETUGAS', 'OPERATOR', 'KEPALA_DESA', 'SUPER_ADMIN']);
  var reports = sheetToObjects_('LAPORAN');
  if (filters) {
    if (filters.group) {
      reports = reports.filter(function(r) {
        return String(r.KODE_GRUP) === String(filters.group);
      });
    }
    if (filters.status) {
      reports = reports.filter(function(r) {
        return r.STATUS_TERBARU === filters.status;
      });
    }
    if (filters.search) {
      var q = String(filters.search).toLowerCase();
      reports = reports.filter(function(r) {
        return String(r.ID_LAPORAN).toLowerCase().indexOf(q) > -1 ||
          String(r.JUDUL_LAPORAN).toLowerCase().indexOf(q) > -1 ||
          String(r.NAMA_PELAPOR).toLowerCase().indexOf(q) > -1;
      });
    }
  }
  reports.sort(function(a, b) {
    return String(b.CREATED_AT).localeCompare(String(a.CREATED_AT));
  });
  return { reports: reports };
}

function getReportDetail(idLaporan, token) {
  verifyTokenAndRole_(token, ['PETUGAS', 'OPERATOR', 'KEPALA_DESA', 'SUPER_ADMIN']);
  var reports = sheetToObjects_('LAPORAN');
  var found = null;
  for (var i = 0; i < reports.length; i++) {
    if (reports[i].ID_LAPORAN === idLaporan) {
      found = reports[i];
      break;
    }
  }
  if (!found) throw new Error('Laporan tidak ditemukan.');
  var followUps = sheetToObjects_('TINDAK_LANJUT').filter(function(f) { return f.ID_LAPORAN === idLaporan; });
  var evidence = sheetToObjects_('BUKTI_DOKUMEN').filter(function(b) { return b.ID_LAPORAN === idLaporan; });
  return { report: found, followUps: followUps, evidence: evidence };
}

function saveFollowUp(payload, token) {
  var actor = verifyTokenAndRole_(token, ['PETUGAS', 'OPERATOR', 'KEPALA_DESA', 'SUPER_ADMIN']);
  if (!payload.idLaporan || !payload.status || !payload.keterangan || String(payload.keterangan).trim().length < 5) {
    throw new Error('ID Laporan, status, dan keterangan minimal 5 karakter wajib diisi.');
  }
  if (payload.status === 'Tidak dapat ditindaklanjuti' && String(payload.keterangan).trim().length < 15) {
    throw new Error('Alasan tertulis wajib diisi (minimal 15 karakter) saat memilih Tidak dapat ditindaklanjuti.');
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var shLap = getSheet_('LAPORAN');
    var lapRows = sheetToObjects_('LAPORAN');
    var target = null;
    for (var i = 0; i < lapRows.length; i++) {
      if (lapRows[i].ID_LAPORAN === payload.idLaporan) {
        target = lapRows[i];
        break;
      }
    }
    if (!target) throw new Error('Laporan tidak ditemukan.');

    var now = new Date().toISOString();
    var updId = 'UPD-' + Date.now();
    getSheet_('TINDAK_LANJUT').appendRow([
      updId,
      target.ID_LAPORAN,
      payload.tanggalTindakan || now.slice(0, 10),
      payload.status,
      String(payload.keterangan).trim(),
      payload.dinasTujuan || '',
      payload.nomorSurat || '',
      actor.NAMA_LENGKAP,
      now
    ]);

    var headers = shLap.getRange(1, 1, 1, shLap.getLastColumn()).getValues()[0];
    var statusCol = headers.indexOf('STATUS_TERBARU') + 1;
    var updatedCol = headers.indexOf('UPDATED_AT') + 1;
    shLap.getRange(target._rowIndex, statusCol).setValue(payload.status);
    shLap.getRange(target._rowIndex, updatedCol).setValue(now);

    if (payload.idPetugasTugas) {
      var pjCol = headers.indexOf('ID_PETUGAS_TUGAS') + 1;
      var pjNameCol = headers.indexOf('NAMA_PETUGAS_TUGAS') + 1;
      shLap.getRange(target._rowIndex, pjCol).setValue(payload.idPetugasTugas);
      shLap.getRange(target._rowIndex, pjNameCol).setValue(payload.namaPetugasTugas || actor.NAMA_LENGKAP);
    }

    var createdEvidence = null;
    if (payload.evidenceUpload && payload.evidenceUpload.base64) {
      var ev = payload.evidenceUpload;
      var folder = getOrCreateTicketFolder_(target.ID_LAPORAN);
      createdEvidence = saveBlobToDriveAndSheet_(
        folder,
        target.ID_LAPORAN,
        updId,
        ev.fileName || ('bukti_' + target.ID_LAPORAN + '.jpg'),
        ev.mimeType || 'image/jpeg',
        ev.base64,
        ev.jenisBukti || (payload.status === 'Sudah diperbaiki atau ditangani' ? 'Foto sesudah perbaikan' : 'Dokumen pendukung lainnya'),
        actor.NAMA_LENGKAP,
        ev.visibilitas === 'INTERNAL_DESA' ? 'INTERNAL_DESA' : 'PUBLIK_WARGA'
      );
    }

    if (target.ID_USER_PELAPOR) {
      try {
        getSheet_('NOTIFIKASI').appendRow([
          'NTF-UPD-' + Date.now(),
          target.ID_USER_PELAPOR,
          'WARGA',
          target.ID_LAPORAN,
          'Status ' + target.ID_LAPORAN + ': ' + payload.status,
          String(payload.keterangan).trim(),
          false,
          now
        ]);
      } catch (ignore) {}
    }

    logActivity_(
      actor,
      'SAVE_FOLLOWUP',
      target.ID_LAPORAN,
      'Status diubah ke ' + payload.status + (createdEvidence ? ' + bukti ' + createdEvidence.NAMA_FILE : '')
    );
    var detail = getReportDetail(target.ID_LAPORAN, token);
    return {
      ok: true,
      idUpdate: updId,
      report: detail.report,
      followUps: detail.followUps,
      evidence: createdEvidence,
      evidenceList: detail.evidence
    };
  } finally {
    lock.releaseLock();
  }
}

function classifyReport(payload, token) {
  var actor = verifyTokenAndRole_(token, ['OPERATOR', 'SUPER_ADMIN', 'KEPALA_DESA']);
  var idLaporan = payload.idLaporan;
  var idLayanan = payload.idLayanan;
  if (!idLaporan || !idLayanan) throw new Error('Laporan dan layanan tujuan wajib dipilih.');

  var services = sheetToObjects_('KATEGORI_LAYANAN');
  var svc = null;
  for (var s = 0; s < services.length; s++) {
    if (services[s].ID_LAYANAN === idLayanan) {
      svc = services[s];
      break;
    }
  }
  if (!svc) throw new Error('Layanan tujuan tidak ditemukan.');

  var shLap = getSheet_('LAPORAN');
  var lapRows = sheetToObjects_('LAPORAN');
  var target = null;
  for (var i = 0; i < lapRows.length; i++) {
    if (lapRows[i].ID_LAPORAN === idLaporan) {
      target = lapRows[i];
      break;
    }
  }
  if (!target) throw new Error('Laporan tidak ditemukan.');

  var petugasRows = sheetToObjects_('PETUGAS');
  var petugasMap = {};
  petugasRows.forEach(function(p) {
    if (p.ID_PETUGAS) petugasMap[String(p.ID_PETUGAS)] = String(p.NAMA_PETUGAS || '');
  });
  var assignedPetugasId = svc.ID_PETUGAS_PJ || 'PTG-001';
  var assignedPetugasName = petugasMap[String(assignedPetugasId)] || svc.NAMA_PETUGAS_PJ || 'Petugas Kelurahan';

  var headers = shLap.getRange(1, 1, 1, shLap.getLastColumn()).getValues()[0];
  var now = new Date().toISOString();
  shLap.getRange(target._rowIndex, headers.indexOf('KODE_GRUP') + 1).setValue(svc.KATEGORI_GRUP);
  shLap.getRange(target._rowIndex, headers.indexOf('ID_LAYANAN') + 1).setValue(svc.ID_LAYANAN);
  shLap.getRange(target._rowIndex, headers.indexOf('NAMA_LAYANAN') + 1).setValue(svc.NAMA_LAYANAN);
  shLap.getRange(target._rowIndex, headers.indexOf('STATUS_TERBARU') + 1).setValue('Sedang ditindaklanjuti');
  shLap.getRange(target._rowIndex, headers.indexOf('ID_PETUGAS_TUGAS') + 1).setValue(assignedPetugasId);
  shLap.getRange(target._rowIndex, headers.indexOf('NAMA_PETUGAS_TUGAS') + 1).setValue(assignedPetugasName);
  shLap.getRange(target._rowIndex, headers.indexOf('UPDATED_AT') + 1).setValue(now);

  getSheet_('TINDAK_LANJUT').appendRow([
    'UPD-' + Date.now(), idLaporan, now.slice(0, 10), 'Sedang ditindaklanjuti',
    'Laporan diklasifikasikan ke layanan "' + svc.NAMA_LAYANAN + '" (' + svc.KATEGORI_GRUP + '). ' + (payload.catatan || ''),
    '', '', actor.NAMA_LENGKAP, now
  ]);

  logActivity_(actor, 'CLASSIFY_REPORT', idLaporan, 'Diklasifikasi ke ' + svc.NAMA_LAYANAN);
  return getReportDetail(idLaporan, token);
}

function uploadEvidence(payload, token) {
  var actor = verifyTokenAndRole_(token, ['PETUGAS', 'OPERATOR', 'KEPALA_DESA', 'SUPER_ADMIN']);
  var folder = getOrCreateTicketFolder_(payload.idLaporan);
  var bukti = saveBlobToDriveAndSheet_(
    folder,
    payload.idLaporan,
    payload.idUpdate || ('UPD-' + Date.now()),
    payload.fileName,
    payload.mimeType,
    payload.base64,
    payload.jenisBukti || 'Dokumen pendukung lainnya',
    actor.NAMA_LENGKAP,
    payload.visibilitas === 'INTERNAL_DESA' ? 'INTERNAL_DESA' : 'PUBLIK_WARGA'
  );
  logActivity_(actor, 'UPLOAD_EVIDENCE', payload.idLaporan, 'Unggah ' + bukti.NAMA_FILE);
  return { bukti: bukti };
}

function getOrCreateTicketFolder_(ticketId) {
  var root = getRootDriveFolder_();
  var lapFolderIt = root.getFoldersByName('01_LAPORAN_WARGA');
  var lapFolder = lapFolderIt.hasNext() ? lapFolderIt.next() : root.createFolder('01_LAPORAN_WARGA');
  trySetSharing_(lapFolder, DriveApp.Access.PRIVATE, DriveApp.Permission.VIEW);
  var ticketIt = lapFolder.getFoldersByName(ticketId);
  var ticketFolder = ticketIt.hasNext() ? ticketIt.next() : lapFolder.createFolder(ticketId);
  trySetSharing_(ticketFolder, DriveApp.Access.PRIVATE, DriveApp.Permission.VIEW);
  return ticketFolder;
}

function saveBlobToDriveAndSheet_(folder, idLaporan, idUpdate, fileName, mimeType, base64, jenisBukti, uploader, visibilitas) {
  if (CONFIG.ALLOWED_MIMES.indexOf(String(mimeType).toLowerCase()) === -1) {
    throw new Error('Format file harus JPG, PNG, atau PDF.');
  }
  var cleanBase64 = String(base64).indexOf(',') >= 0 ? String(base64).split(',')[1] : String(base64);
  var bytes = Utilities.base64Decode(cleanBase64);
  if (bytes.length > CONFIG.MAX_FILE_SIZE_BYTES) {
    throw new Error('Ukuran file melebihi batas 5 MB.');
  }
  var blob = Utilities.newBlob(bytes, mimeType, fileName);
  var file = folder.createFile(blob);
  if (visibilitas === 'PUBLIK_WARGA') {
    trySetSharing_(file, DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } else {
    trySetSharing_(file, DriveApp.Access.PRIVATE, DriveApp.Permission.VIEW);
  }

  var idBukti = 'BKT-' + Date.now();
  var now = new Date().toISOString();
  getSheet_('BUKTI_DOKUMEN').appendRow([
    idBukti, idLaporan, idUpdate, file.getName(), jenisBukti,
    file.getId(), file.getUrl(), now, uploader, visibilitas
  ]);
  return {
    ID_BUKTI: idBukti,
    ID_LAPORAN: idLaporan,
    ID_UPDATE: idUpdate,
    NAMA_FILE: file.getName(),
    JENIS_BUKTI: jenisBukti,
    MIME_TYPE: mimeType,
    UKURAN_BYTES: bytes.length,
    DRIVE_FOLDER_SUB: '01_LAPORAN_WARGA/' + idLaporan,
    DRIVE_FILE_ID: file.getId(),
    DRIVE_URL: file.getUrl(),
    PREVIEW_URL: String(mimeType).toLowerCase().indexOf('image/') === 0
      ? ('https://drive.google.com/thumbnail?id=' + file.getId() + '&sz=w1200')
      : file.getUrl(),
    TANGGAL_UPLOAD: now,
    DIUNGGAH_OLEH: uploader,
    VISIBILITAS: visibilitas
  };
}

function getDriveEvidence(idBukti, ticketId, token) {
  var docs = sheetToObjects_('BUKTI_DOKUMEN');
  var found = null;
  for (var i = 0; i < docs.length; i++) {
    if (docs[i].ID_BUKTI === idBukti) {
      found = docs[i];
      break;
    }
  }
  if (!found) throw new Error('Bukti tidak ditemukan.');
  var sessionUser = null;
  if (token) {
    try {
      sessionUser = verifyTokenAndRole_(token, null);
    } catch (ignore) {
      sessionUser = null;
    }
  }
  var staffRoles = ['PETUGAS', 'OPERATOR', 'KEPALA_DESA', 'SUPER_ADMIN'];
  var isStaff = Boolean(sessionUser && staffRoles.indexOf(sessionUser.ROLE) !== -1);
  if (found.VISIBILITAS !== 'PUBLIK_WARGA') {
    if (!isStaff) {
      verifyTokenAndRole_(token, staffRoles);
    }
  } else {
    var reports = sheetToObjects_('LAPORAN');
    var rep = null;
    for (var r = 0; r < reports.length; r++) {
      if (reports[r].ID_LAPORAN === found.ID_LAPORAN) {
        rep = reports[r];
        break;
      }
    }
    var actorWarga = sessionUser && sessionUser.ROLE === 'WARGA' ? getWargaByUserIdGas_(sessionUser.ID_USER) : null;
    if (sessionUser && sessionUser.ROLE === 'WARGA' && rep) {
      var accessCheck = canUserTrackReportGas_(rep, sessionUser, actorWarga);
      if (!accessCheck.allowed) {
        throw new Error(accessCheck.reason);
      }
    }
    var isOwner = Boolean(sessionUser && rep && String(rep.ID_USER_PELAPOR || '').trim() === sessionUser.ID_USER);
    if (!isStaff && !isOwner && String(found.ID_LAPORAN).toUpperCase() !== String(ticketId || '').trim().toUpperCase()) {
      throw new Error('Akses bukti memerlukan verifikasi tiket atau sesi login.');
    }
  }
  var file = DriveApp.getFileById(found.DRIVE_FILE_ID);
  return {
    namaFile: found.NAMA_FILE,
    mimeType: file.getMimeType(),
    base64: Utilities.base64Encode(file.getBlob().getBytes()),
    driveUrl: found.DRIVE_URL
  };
}

// --- 6. SERVICE BUILDER (DYNAMIC SERVICES) ---
function mapServicesWithFields_(services, forms) {
  var officerMap = {};
  try {
    var ptg = sheetToObjects_('PETUGAS');
    ptg.forEach(function(p) {
      if (p.ID_PETUGAS && p.NAMA_PETUGAS) {
        officerMap[p.ID_PETUGAS] = p.NAMA_PETUGAS;
      }
    });
  } catch (ignore) {}
  return services.map(function(s) {
    var svcFields = forms
      .filter(function(f) { return f.ID_LAYANAN === s.ID_LAYANAN; })
      .map(function(f) {
        return {
          ID_FIELD: f.ID_FIELD,
          ID_LAYANAN: f.ID_LAYANAN,
          LABEL_PERTANYAAN: f.LABEL_PERTANYAAN,
          TIPE_ISIAN: f.TIPE_ISIAN,
          OPSI_PILIHAN: parseJsonSafe_(f.OPSI_PILIHAN, []),
          WAJIB: f.WAJIB === true || String(f.WAJIB).toUpperCase() === 'TRUE',
          PLACEHOLDER: f.PLACEHOLDER || '',
          URUTAN: Number(f.URUTAN) || 1
        };
      });
    var pjId = s.ID_PETUGAS_PJ || 'PTG-001';
    return {
      ID_LAYANAN: s.ID_LAYANAN,
      KODE_LAYANAN: s.KODE_LAYANAN,
      NAMA_LAYANAN: s.NAMA_LAYANAN,
      KATEGORI_GRUP: s.KATEGORI_GRUP,
      DESKRIPSI: s.DESKRIPSI,
      IKON: s.IKON || 'file-text',
      PERSYARATAN_DOKUMEN: s.PERSYARATAN_DOKUMEN || '',
      ID_PETUGAS_PJ: pjId,
      NAMA_PETUGAS_PJ: officerMap[pjId] || s.NAMA_PETUGAS_PJ || 'Petugas Kelurahan',
      ALUR_STATUS: parseJsonSafe_(s.ALUR_STATUS, []),
      STATUS_AKTIF: s.STATUS_AKTIF === true || String(s.STATUS_AKTIF).toUpperCase() === 'TRUE',
      URUTAN: Number(s.URUTAN) || 1,
      CREATED_AT: String(s.CREATED_AT || ''),
      fields: svcFields
    };
  });
}

function isAllowedServiceGroupGas_(grup) {
  return grup === 'A. Pengaduan' || grup === 'B. Bantuan' || grup === 'C. Administrasi';
}

function getActiveServices() {
  var services = sheetToObjects_('KATEGORI_LAYANAN').filter(function(s) {
    var active = s.STATUS_AKTIF === true || String(s.STATUS_AKTIF).toUpperCase() === 'TRUE';
    return active && isAllowedServiceGroupGas_(String(s.KATEGORI_GRUP || '').trim());
  });
  var forms = sheetToObjects_('KONFIGURASI_FORM');
  return mapServicesWithFields_(services, forms);
}

function getAdminServices(token) {
  verifyTokenAndRole_(token, ['SUPER_ADMIN', 'OPERATOR']);
  var services = sheetToObjects_('KATEGORI_LAYANAN').filter(function(s) {
    return isAllowedServiceGroupGas_(String(s.KATEGORI_GRUP || '').trim());
  });
  return {
    services: mapServicesWithFields_(services, sheetToObjects_('KONFIGURASI_FORM'))
  };
}

function createService(payload, token) {
  var actor = verifyTokenAndRole_(token, ['SUPER_ADMIN', 'OPERATOR']);
  var grup = String(payload.kategoriGrup || '').trim();
  if (!isAllowedServiceGroupGas_(grup)) {
    throw new Error('Kategori grup layanan tidak valid. Gunakan A. Pengaduan, B. Bantuan, atau C. Administrasi.');
  }
  var idLayanan = 'LAY-' + Date.now();
  var now = new Date().toISOString();
  getSheet_('KATEGORI_LAYANAN').appendRow([
    idLayanan, 'SRV-' + Math.floor(100 + Math.random() * 900),
    payload.namaLayanan, grup, payload.deskripsi || '',
    payload.ikon || 'file-text', payload.persyaratanDokumen || 'Opsional',
    payload.idPetugasPj || 'PTG-001', payload.namaPetugasPj || 'Petugas Kelurahan',
    JSON.stringify(payload.alurStatus || []), true, 99, now
  ]);
  if (Array.isArray(payload.fields)) {
    var shForm = getSheet_('KONFIGURASI_FORM');
    payload.fields.forEach(function(f, idx) {
      shForm.appendRow([
        'FLD-' + Date.now() + '-' + idx, idLayanan,
        f.LABEL_PERTANYAAN, f.TIPE_ISIAN, JSON.stringify(f.OPSI_PILIHAN || []),
        Boolean(f.WAJIB), f.PLACEHOLDER || '', idx + 1
      ]);
    });
  }
  logActivity_(actor, 'CREATE_SERVICE', idLayanan, 'Menambahkan layanan ' + payload.namaLayanan);
  return { ok: true, idLayanan: idLayanan };
}

function updateService(payload, token) {
  var actor = verifyTokenAndRole_(token, ['SUPER_ADMIN', 'OPERATOR']);
  var rows = sheetToObjects_('KATEGORI_LAYANAN');
  var sh = getSheet_('KATEGORI_LAYANAN');
  if (payload.kategoriGrup !== undefined && !isAllowedServiceGroupGas_(String(payload.kategoriGrup || '').trim())) {
    throw new Error('Kategori grup layanan tidak valid.');
  }
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].ID_LAYANAN === payload.idLayanan) {
      if (payload.namaLayanan !== undefined) sh.getRange(rows[i]._rowIndex, 3).setValue(payload.namaLayanan);
      if (payload.kategoriGrup !== undefined) sh.getRange(rows[i]._rowIndex, 4).setValue(payload.kategoriGrup);
      if (payload.deskripsi !== undefined) sh.getRange(rows[i]._rowIndex, 5).setValue(payload.deskripsi);
      if (payload.statusAktif !== undefined) sh.getRange(rows[i]._rowIndex, 11).setValue(Boolean(payload.statusAktif));
      logActivity_(actor, 'UPDATE_SERVICE', payload.idLayanan, 'Memperbarui layanan ' + payload.idLayanan);
      return { ok: true };
    }
  }
  throw new Error('Layanan tidak ditemukan.');
}

function deleteService(idLayanan, token) {
  var actor = verifyTokenAndRole_(token, ['SUPER_ADMIN', 'OPERATOR']);
  var rows = sheetToObjects_('KATEGORI_LAYANAN');
  var sh = getSheet_('KATEGORI_LAYANAN');
  var deleted = false;
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].ID_LAYANAN === idLayanan) {
      sh.deleteRow(rows[i]._rowIndex);
      deleted = true;
      break;
    }
  }
  if (!deleted) {
    throw new Error('Layanan tidak ditemukan.');
  }
  // Bersihkan pertanyaan dinamis terkait pada KONFIGURASI_FORM (hapus dari bawah agar rowIndex tidak bergeser)
  var formRows = sheetToObjects_('KONFIGURASI_FORM');
  var shForm = getSheet_('KONFIGURASI_FORM');
  for (var f = formRows.length - 1; f >= 0; f--) {
    if (formRows[f].ID_LAYANAN === idLayanan) {
      shForm.deleteRow(formRows[f]._rowIndex);
    }
  }
  logActivity_(actor, 'DELETE_SERVICE', idLayanan, 'Menghapus layanan ' + idLayanan);
  return { ok: true, deletedId: idLayanan };
}

function importServicesBatch(payload, token) {
  var actor = verifyTokenAndRole_(token, ['SUPER_ADMIN', 'OPERATOR']);
  var items = payload.items || [];
  if (!items.length) throw new Error('Daftar layanan untuk diimpor kosong.');
  var shSvc = getSheet_('KATEGORI_LAYANAN');
  var shForm = getSheet_('KONFIGURASI_FORM');
  var baseTs = Date.now();
  var now = new Date().toISOString();
  var svcRowsToAppend = [];
  var formRowsToAppend = [];
  var count = 0;

  for (var i = 0; i < items.length; i++) {
    var item = items[i] || {};
    var nama = String(item.namaLayanan || '').trim();
    var grup = String(item.kategoriGrup || '').trim();
    if (nama.length < 3 || !isAllowedServiceGroupGas_(grup)) continue;
    var idLayanan = 'LAY-' + baseTs + '-' + i;
    var statusAktif = item.statusAktif !== false;
    svcRowsToAppend.push([
      idLayanan,
      'SRV-' + Math.floor(100 + Math.random() * 900),
      nama,
      grup,
      String(item.deskripsi || '').trim(),
      String(item.ikon || 'file-text').trim(),
      String(item.persyaratanDokumen || 'Opsional').trim(),
      String(item.idPetugasPj || 'PTG-001').trim(),
      String(item.namaPetugasPj || 'Petugas Layanan Kelurahan Ampel').trim(),
      JSON.stringify(item.alurStatus || []),
      statusAktif,
      100 + i,
      now
    ]);
    if (Array.isArray(item.fields)) {
      for (var f = 0; f < item.fields.length; f++) {
        var fld = item.fields[f];
        if (!fld || !fld.LABEL_PERTANYAAN) continue;
        formRowsToAppend.push([
          'FLD-' + baseTs + '-' + i + '-' + f,
          idLayanan,
          String(fld.LABEL_PERTANYAAN).trim(),
          String(fld.TIPE_ISIAN || 'text'),
          JSON.stringify(fld.OPSI_PILIHAN || []),
          Boolean(fld.WAJIB),
          String(fld.PLACEHOLDER || ''),
          f + 1
        ]);
      }
    }
    count++;
  }

  if (count === 0) {
    throw new Error('Tidak ada baris layanan valid yang dapat diimpor.');
  }
  if (svcRowsToAppend.length > 0) {
    shSvc.getRange(shSvc.getLastRow() + 1, 1, svcRowsToAppend.length, svcRowsToAppend[0].length).setValues(svcRowsToAppend);
  }
  if (formRowsToAppend.length > 0) {
    shForm.getRange(shForm.getLastRow() + 1, 1, formRowsToAppend.length, formRowsToAppend[0].length).setValues(formRowsToAppend);
  }
  logActivity_(actor, 'IMPORT_SERVICES', 'KATEGORI_LAYANAN', 'Mengimpor ' + count + ' jenis layanan dari Excel.');
  return { ok: true, count: count };
}

// --- 7. KELOLA USERS LOGIN, WARGA, PETUGAS, DRIVE EXPLORER, PENGUMUMAN, PENGATURAN, LOG ---
function sanitizeAdminUserRowGas_(row) {
  return {
    ID_USER: String(row.ID_USER || '').trim() || ('USR-ROW-' + row._rowIndex),
    USERNAME: String(row.USERNAME || '').trim(),
    NAMA_LENGKAP: String(row.NAMA_LENGKAP || '').trim() || String(row.USERNAME || '').trim(),
    EMAIL: String(row.EMAIL || '').trim(),
    NO_HP: normalizePhoneRead_(row.NO_HP),
    ROLE: normalizeRoleGas_(row.ROLE),
    STATUS_AKUN: normalizeAccountStatusGas_(row.STATUS_AKUN),
    CREATED_AT: String(row.CREATED_AT || '')
  };
}

function getUsers(token) {
  var actor = verifyTokenAndRole_(token, ['SUPER_ADMIN', 'OPERATOR']);
  var isSuperAdmin = actor.ROLE === 'SUPER_ADMIN';
  var rows = sheetToObjects_('USERS')
    .filter(function(r) {
      return String(r.USERNAME || '').trim() !== '';
    })
    .map(sanitizeAdminUserRowGas_)
    .filter(function(u) {
      return isSuperAdmin || u.ROLE === 'WARGA';
    });
  return { users: rows };
}

function createUserAccount(payload, token) {
  var actor = verifyTokenAndRole_(token, ['SUPER_ADMIN', 'OPERATOR']);
  var isSuperAdmin = actor.ROLE === 'SUPER_ADMIN';
  var username = String(payload.username || '').trim();
  var namaLengkap = String(payload.namaLengkap || '').trim();
  var password = String(payload.password || '');
  var role = normalizeRoleGas_(payload.role);
  var statusAkun = normalizeAccountStatusGas_(payload.statusAkun) === 'NONAKTIF' ? 'NONAKTIF' : 'AKTIF';

  if (username.length < 3 || /\s/.test(username)) {
    throw new Error('Username wajib diisi minimal 3 karakter dan tanpa spasi.');
  }
  if (namaLengkap.length < 2) {
    throw new Error('Nama lengkap wajib diisi minimal 2 karakter.');
  }
  if (password.length < 6) {
    throw new Error('Kata sandi wajib diisi minimal 6 karakter.');
  }
  if (!isSuperAdmin && role !== 'WARGA') {
    throw new Error('Operator hanya dapat membuat akun dengan role WARGA.');
  }

  var existing = sheetToObjects_('USERS');
  for (var i = 0; i < existing.length; i++) {
    if (String(existing[i].USERNAME || '').trim().toLowerCase() === username.toLowerCase()) {
      throw new Error('Username "' + username + '" sudah digunakan.');
    }
  }

  var idUser = String(payload.idUser || '').trim() || ('USR-' + (role === 'WARGA' ? 'WRG' : role.slice(0, 3)) + '-' + Date.now());
  var email = String(payload.email || '').trim();
  var noHp = payload.noHp ? formatPhoneForSheet_(payload.noHp) : '';
  var salt = 'siwarga' + Date.now();
  var passHash = salt + ':' + hashSha256_(password, salt);
  var now = new Date().toISOString();

  getSheet_('USERS').appendRow([
    idUser, username, namaLengkap, email, noHp, passHash, role, statusAkun, '', now
  ]);

  logActivity_(actor, 'CREATE_USER_ACCOUNT', idUser, 'Menambah akun login ' + username + ' (' + role + ')');
  return {
    user: {
      ID_USER: idUser,
      USERNAME: username,
      NAMA_LENGKAP: namaLengkap,
      EMAIL: email,
      NO_HP: normalizePhoneRead_(noHp),
      ROLE: role,
      STATUS_AKUN: statusAkun,
      CREATED_AT: now
    }
  };
}

function updateUserAccount(payload, token) {
  var actor = verifyTokenAndRole_(token, ['SUPER_ADMIN', 'OPERATOR']);
  var isSuperAdmin = actor.ROLE === 'SUPER_ADMIN';
  var targetId = String(payload.idUser || '').trim();
  var rows = sheetToObjects_('USERS');
  var sh = getSheet_('USERS');
  var target = null;
  for (var i = 0; i < rows.length; i++) {
    var rowId = String(rows[i].ID_USER || '').trim() || ('USR-ROW-' + rows[i]._rowIndex);
    if (rowId === targetId) {
      target = rows[i];
      break;
    }
  }
  if (!target) throw new Error('Akun user tidak ditemukan.');
  var currentRole = normalizeRoleGas_(target.ROLE);
  if (!isSuperAdmin && currentRole !== 'WARGA') {
    throw new Error('Operator hanya dapat mengubah akun Warga.');
  }

  var nextUsername = typeof payload.username === 'string' && payload.username.trim()
    ? payload.username.trim()
    : String(target.USERNAME || '').trim();
  if (nextUsername.length < 3 || /\s/.test(nextUsername)) {
    throw new Error('Username minimal 3 karakter dan tanpa spasi.');
  }
  for (var j = 0; j < rows.length; j++) {
    var jId = String(rows[j].ID_USER || '').trim() || ('USR-ROW-' + rows[j]._rowIndex);
    if (jId !== targetId && String(rows[j].USERNAME || '').trim().toLowerCase() === nextUsername.toLowerCase()) {
      throw new Error('Username "' + nextUsername + '" sudah digunakan akun lain.');
    }
  }

  var nextNama = typeof payload.namaLengkap === 'string' && payload.namaLengkap.trim()
    ? payload.namaLengkap.trim()
    : String(target.NAMA_LENGKAP || '').trim();
  var nextEmail = typeof payload.email === 'string' ? payload.email.trim() : String(target.EMAIL || '');
  var nextNoHp = payload.noHp !== undefined ? formatPhoneForSheet_(payload.noHp) : target.NO_HP;
  var nextRole = payload.role ? normalizeRoleGas_(payload.role) : currentRole;
  if (!isSuperAdmin && nextRole !== 'WARGA') {
    throw new Error('Operator tidak dapat mengubah role menjadi non-Warga.');
  }
  if (targetId === actor.ID_USER && nextRole !== currentRole) {
    throw new Error('Tidak dapat mengubah role akun yang sedang Anda gunakan.');
  }
  var nextStatus = payload.statusAkun
    ? (String(payload.statusAkun).toUpperCase() === 'NONAKTIF' ? 'NONAKTIF' : 'AKTIF')
    : normalizeAccountStatusGas_(target.STATUS_AKUN);
  if (targetId === actor.ID_USER && nextStatus === 'NONAKTIF') {
    throw new Error('Tidak dapat menonaktifkan akun yang sedang Anda gunakan.');
  }

  var rowIdx = target._rowIndex;
  if (!String(target.ID_USER || '').trim()) {
    sh.getRange(rowIdx, 1).setValue(targetId);
  }
  sh.getRange(rowIdx, 2).setValue(nextUsername);
  sh.getRange(rowIdx, 3).setValue(nextNama);
  sh.getRange(rowIdx, 4).setValue(nextEmail);
  sh.getRange(rowIdx, 5).setValue(nextNoHp);
  if (typeof payload.password === 'string' && payload.password.length > 0) {
    if (payload.password.length < 6) {
      throw new Error('Kata sandi baru minimal 6 karakter.');
    }
    var salt = 'siwarga' + Date.now();
    sh.getRange(rowIdx, 6).setValue(salt + ':' + hashSha256_(payload.password, salt));
  }
  sh.getRange(rowIdx, 7).setValue(nextRole);
  sh.getRange(rowIdx, 8).setValue(nextStatus);

  logActivity_(actor, 'UPDATE_USER_ACCOUNT', targetId, 'Memperbarui akun ' + nextUsername);
  return {
    user: {
      ID_USER: targetId,
      USERNAME: nextUsername,
      NAMA_LENGKAP: nextNama,
      EMAIL: nextEmail,
      NO_HP: normalizePhoneRead_(nextNoHp),
      ROLE: nextRole,
      STATUS_AKUN: nextStatus,
      CREATED_AT: String(target.CREATED_AT || '')
    }
  };
}

function deleteUserAccount(idUser, token) {
  var actor = verifyTokenAndRole_(token, ['SUPER_ADMIN', 'OPERATOR']);
  var isSuperAdmin = actor.ROLE === 'SUPER_ADMIN';
  var targetId = String(idUser || '').trim();
  if (targetId === actor.ID_USER) {
    throw new Error('Tidak dapat menghapus akun yang sedang Anda gunakan.');
  }
  var rows = sheetToObjects_('USERS');
  var sh = getSheet_('USERS');
  for (var i = 0; i < rows.length; i++) {
    var rowId = String(rows[i].ID_USER || '').trim() || ('USR-ROW-' + rows[i]._rowIndex);
    if (rowId === targetId) {
      if (!isSuperAdmin && normalizeRoleGas_(rows[i].ROLE) !== 'WARGA') {
        throw new Error('Operator hanya dapat menghapus akun Warga.');
      }
      sh.deleteRow(rows[i]._rowIndex);
      logActivity_(actor, 'DELETE_USER_ACCOUNT', targetId, 'Menghapus akun ' + rows[i].USERNAME);
      return { ok: true };
    }
  }
  throw new Error('Akun user tidak ditemukan.');
}

function importUsersBatch(payload, token) {
  var actor = verifyTokenAndRole_(token, ['SUPER_ADMIN', 'OPERATOR']);
  var isSuperAdmin = actor.ROLE === 'SUPER_ADMIN';
  var items = payload.items || [];
  if (!items.length) throw new Error('Daftar akun user kosong.');

  var sh = getSheet_('USERS');
  var existing = sheetToObjects_('USERS');
  var existingUsernames = {};
  for (var e = 0; e < existing.length; e++) {
    existingUsernames[String(existing[e].USERNAME || '').trim().toLowerCase()] = true;
  }

  var rowsToAppend = [];
  var skipped = [];
  var now = new Date().toISOString();
  var baseTs = Date.now();

  for (var i = 0; i < items.length; i++) {
    var item = items[i] || {};
    var uname = String(item.username || '').trim();
    var nama = String(item.namaLengkap || '').trim();
    var pass = String(item.password || '');
    var role = normalizeRoleGas_(item.role);
    if (uname.length < 3 || /\s/.test(uname) || nama.length < 2 || pass.length < 6) continue;
    if (!isSuperAdmin && role !== 'WARGA') {
      skipped.push(uname);
      continue;
    }
    if (existingUsernames[uname.toLowerCase()]) {
      skipped.push(uname);
      continue;
    }
    existingUsernames[uname.toLowerCase()] = true;
    var idUser = String(item.idUser || '').trim() || ('USR-IMP-' + baseTs + '-' + i);
    var email = String(item.email || '').trim();
    var noHp = item.noHp ? formatPhoneForSheet_(item.noHp) : '';
    var salt = 'siwarga' + baseTs + '_' + i;
    var passHash = salt + ':' + hashSha256_(pass, salt);
    var statusAkun = String(item.statusAkun || '').toUpperCase() === 'NONAKTIF' ? 'NONAKTIF' : 'AKTIF';
    rowsToAppend.push([idUser, uname, nama, email, noHp, passHash, role, statusAkun, '', now]);
  }

  if (rowsToAppend.length === 0) {
    throw new Error(
      skipped.length > 0
        ? 'Semua username (' + skipped.join(', ') + ') sudah terdaftar atau tidak valid.'
        : 'Tidak ada baris akun user valid yang dapat diimpor.'
    );
  }
  sh.getRange(sh.getLastRow() + 1, 1, rowsToAppend.length, rowsToAppend[0].length).setValues(rowsToAppend);
  logActivity_(actor, 'IMPORT_USERS', 'USERS', 'Mengimpor ' + rowsToAppend.length + ' akun login dari Excel.');
  return { ok: true, count: rowsToAppend.length, skipped: skipped };
}

function getWarga(token) {
  verifyTokenAndRole_(token, ['PETUGAS', 'OPERATOR', 'KEPALA_DESA', 'SUPER_ADMIN']);
  return { warga: sheetToObjects_('WARGA') };
}

function verifyWarga(payload, token) {
  var actor = verifyTokenAndRole_(token, ['OPERATOR', 'SUPER_ADMIN', 'KEPALA_DESA']);
  var rows = sheetToObjects_('WARGA');
  var sh = getSheet_('WARGA');
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].ID_WARGA === payload.idWarga) {
      sh.getRange(rows[i]._rowIndex, 11).setValue(payload.statusVerifikasi);
      logActivity_(actor, 'VERIFIKASI_WARGA', payload.idWarga, 'Status: ' + payload.statusVerifikasi);
      return { ok: true };
    }
  }
  throw new Error('Data warga tidak ditemukan.');
}

function getPetugas(token) {
  verifyTokenAndRole_(token, ['PETUGAS', 'OPERATOR', 'KEPALA_DESA', 'SUPER_ADMIN']);
  return { petugas: sheetToObjects_('PETUGAS') };
}

function createPetugas(payload, token) {
  var actor = verifyTokenAndRole_(token, ['SUPER_ADMIN']);
  var idPetugas = 'PTG-' + Date.now();
  var now = new Date().toISOString();
  getSheet_('PETUGAS').appendRow([
    idPetugas, '', payload.namaPetugas, payload.jabatan || 'Petugas Kelurahan',
    payload.bidangTugas || 'Pelayanan Umum', formatPhoneForSheet_(payload.noHp), 'AKTIF', now
  ]);
  logActivity_(actor, 'CREATE_PETUGAS', idPetugas, 'Menambah petugas ' + payload.namaPetugas);
  return { ok: true, idPetugas: idPetugas };
}

function getDriveTree(token) {
  verifyTokenAndRole_(token, ['PETUGAS', 'OPERATOR', 'KEPALA_DESA', 'SUPER_ADMIN']);
  var docs = sheetToObjects_('BUKTI_DOKUMEN').map(function(b) {
    return {
      ID_BUKTI: b.ID_BUKTI,
      ID_LAPORAN: b.ID_LAPORAN,
      ID_UPDATE: b.ID_UPDATE,
      NAMA_FILE: b.NAMA_FILE,
      JENIS_BUKTI: b.JENIS_BUKTI,
      DRIVE_FOLDER_SUB: '01_LAPORAN_WARGA/' + b.ID_LAPORAN,
      DRIVE_URL: b.DRIVE_URL,
      TANGGAL_UPLOAD: String(b.TANGGAL_UPLOAD),
      DIUNGGAH_OLEH: b.DIUNGGAH_OLEH,
      VISIBILITAS: b.VISIBILITAS
    };
  });
  var ticketSet = {};
  docs.forEach(function(d) {
    if (d.ID_LAPORAN) ticketSet[d.ID_LAPORAN] = true;
  });
  return {
    rootFolder: 'SIWARGA_DESA',
    subfolders: [
      '01_LAPORAN_WARGA',
      '02_SURAT_ADMINISTRASI',
      '03_BUKTI_PENANGANAN',
      '04_SURAT_KE_DINAS',
      '05_DOKUMEN_PENDUKUNG'
    ],
    ticketFolders: Object.keys(ticketSet),
    evidence: docs
  };
}

function getPublicAnnouncements() {
  var list = sheetToObjects_('PENGUMUMAN').filter(function(p) {
    return p.AKTIF === true || String(p.AKTIF).toUpperCase() === 'TRUE';
  });
  return { announcements: list };
}

function getAnnouncements(token) {
  verifyTokenAndRole_(token, ['PETUGAS', 'OPERATOR', 'KEPALA_DESA', 'SUPER_ADMIN']);
  return { announcements: sheetToObjects_('PENGUMUMAN') };
}

function createAnnouncement(payload, token) {
  var actor = verifyTokenAndRole_(token, ['SUPER_ADMIN', 'OPERATOR']);
  var id = 'PGM-' + Date.now();
  var now = new Date().toISOString().slice(0, 10);
  getSheet_('PENGUMUMAN').appendRow([
    id, payload.judul, String(payload.isi || '').slice(0, 140),
    payload.isi, payload.kategori || 'Pelayanan', now, actor.NAMA_LENGKAP, true
  ]);
  logActivity_(actor, 'CREATE_ANNOUNCEMENT', id, payload.judul);
  return { ok: true, idPengumuman: id };
}

function deleteAnnouncement(idPengumuman, token) {
  var actor = verifyTokenAndRole_(token, ['SUPER_ADMIN', 'OPERATOR']);
  var rows = sheetToObjects_('PENGUMUMAN');
  var sh = getSheet_('PENGUMUMAN');
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].ID_PENGUMUMAN === idPengumuman) {
      sh.deleteRow(rows[i]._rowIndex);
      return { ok: true };
    }
  }
  return { ok: true };
}

function getSettings(token) {
  verifyTokenAndRole_(token, ['PETUGAS', 'OPERATOR', 'KEPALA_DESA', 'SUPER_ADMIN']);
  return { settings: sheetToObjects_('PENGATURAN') };
}

function saveSettings(payload, token) {
  var actor = verifyTokenAndRole_(token, ['SUPER_ADMIN']);
  var updates = payload.settings || [];
  var sh = getSheet_('PENGATURAN');
  var existing = sheetToObjects_('PENGATURAN');
  updates.forEach(function(item) {
    if (!item || !item.KUNCI || item.KUNCI === 'TICKET_COUNTER') return;
    var matched = null;
    for (var i = 0; i < existing.length; i++) {
      if (existing[i].KUNCI === item.KUNCI) {
        matched = existing[i];
        break;
      }
    }
    if (matched) {
      sh.getRange(matched._rowIndex, 2).setValue(String(item.NILAI || ''));
    } else {
      sh.appendRow([item.KUNCI, String(item.NILAI || ''), '']);
    }
  });
  logActivity_(actor, 'UPDATE_SETTINGS', 'PENGATURAN', 'Memperbarui konfigurasi sistem WARGA AMPEL.');
  return { settings: sheetToObjects_('PENGATURAN') };
}

function normalizeSectionKey_(name) {
  return String(name || '').trim().toLowerCase().replace(/ketenteraman/g, 'ketentraman');
}

function getDefaultSectionDescription_(nama) {
  var target = normalizeSectionKey_(nama);
  for (var i = 0; i < DEFAULT_KELURAHAN_SECTION_ITEMS_.length; i++) {
    if (normalizeSectionKey_(DEFAULT_KELURAHAN_SECTION_ITEMS_[i].nama) === target) {
      return DEFAULT_KELURAHAN_SECTION_ITEMS_[i].keterangan;
    }
  }
  return '';
}

function cloneDefaultSectionItems_() {
  return DEFAULT_KELURAHAN_SECTION_ITEMS_.map(function(item) {
    return { nama: item.nama, keterangan: item.keterangan };
  });
}

function normalizeReportSectionItems_(rawList, rawDetails) {
  var detailMap = {};
  var hasDetailKey = {};
  if (Array.isArray(rawDetails)) {
    for (var d = 0; d < rawDetails.length; d++) {
      var entry = rawDetails[d];
      if (entry && typeof entry === 'object' && entry.nama) {
        var dk = normalizeSectionKey_(entry.nama);
        if (dk) {
          detailMap[dk] = String(entry.keterangan || '').trim();
          hasDetailKey[dk] = true;
        }
      }
    }
  } else if (rawDetails && typeof rawDetails === 'object') {
    Object.keys(rawDetails).forEach(function(k) {
      var dk = normalizeSectionKey_(k);
      if (dk) {
        detailMap[dk] = String(rawDetails[k] || '').trim();
        hasDetailKey[dk] = true;
      }
    });
  }

  if (!Array.isArray(rawList)) return cloneDefaultSectionItems_();
  var seen = {};
  var cleaned = [];
  for (var i = 0; i < rawList.length; i++) {
    var item = rawList[i];
    var nama = '';
    var hasExplicitDesc = false;
    var explicitDesc = '';
    if (typeof item === 'string') {
      nama = item.trim();
    } else if (item && typeof item === 'object') {
      nama = String(item.nama || item.title || item.label || '').trim();
      if ('keterangan' in item || 'description' in item) {
        hasExplicitDesc = true;
        explicitDesc = String(item.keterangan !== undefined ? item.keterangan : (item.description || '')).trim();
      }
    }
    if (!nama) continue;
    var dedupeKey = nama.toLowerCase();
    if (seen[dedupeKey]) continue;
    seen[dedupeKey] = true;

    var lookupKey = normalizeSectionKey_(nama);
    var keterangan = '';
    if (hasExplicitDesc) {
      keterangan = explicitDesc;
    } else if (hasDetailKey[lookupKey]) {
      keterangan = detailMap[lookupKey];
    } else {
      keterangan = getDefaultSectionDescription_(nama);
    }
    cleaned.push({ nama: nama, keterangan: keterangan });
  }
  return cleaned.length > 0 ? cleaned : cloneDefaultSectionItems_();
}

function getReportSectionItemsList_() {
  try {
    var rows = sheetToObjects_('PENGATURAN');
    var parsedSections = null;
    var parsedDetails = null;
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].KUNCI === 'BIDANG_PELAPORAN' && rows[i].NILAI) {
        parsedSections = parseJsonSafe_(rows[i].NILAI, null);
      } else if (rows[i].KUNCI === 'BIDANG_PELAPORAN_DETAIL' && rows[i].NILAI) {
        parsedDetails = parseJsonSafe_(rows[i].NILAI, null);
      }
    }
    if (Array.isArray(parsedDetails) && parsedDetails.length > 0 && !parsedSections) {
      return normalizeReportSectionItems_(parsedDetails);
    }
    if (Array.isArray(parsedSections) && parsedSections.length > 0) {
      return normalizeReportSectionItems_(parsedSections, parsedDetails);
    }
  } catch (ignore) {}
  return cloneDefaultSectionItems_();
}

function getReportSectionsList_() {
  return getReportSectionItemsList_().map(function(item) {
    return item.nama;
  });
}

function getReportSections() {
  var items = getReportSectionItemsList_();
  return {
    sections: items.map(function(item) { return item.nama; }),
    sectionItems: items
  };
}

function upsertSettingRow_(sh, existingRows, kunci, nilai, keterangan) {
  var matched = null;
  for (var j = 0; j < existingRows.length; j++) {
    if (existingRows[j].KUNCI === kunci) {
      matched = existingRows[j];
      break;
    }
  }
  if (matched) {
    sh.getRange(matched._rowIndex, 2).setValue(nilai);
  } else {
    sh.appendRow([kunci, nilai, keterangan || '']);
  }
}

function saveReportSections(payload, token) {
  var actor = verifyTokenAndRole_(token, ['SUPER_ADMIN']);
  var raw = payload && Array.isArray(payload.sectionItems)
    ? payload.sectionItems
    : (payload && Array.isArray(payload.sections) ? payload.sections : []);
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new Error('Minimal harus ada 1 pilihan seksi / bidang pelaporan.');
  }
  var existingItems = getReportSectionItemsList_();
  var cleanedItems = normalizeReportSectionItems_(raw, existingItems);
  if (cleanedItems.length === 0) {
    throw new Error('Minimal harus ada 1 pilihan seksi / bidang pelaporan.');
  }
  var names = cleanedItems.map(function(item) { return item.nama; });
  var sh = getSheet_('PENGATURAN');
  var existing = sheetToObjects_('PENGATURAN');
  upsertSettingRow_(
    sh,
    existing,
    'BIDANG_PELAPORAN',
    JSON.stringify(names),
    'Daftar pilihan seksi / bidang pelaporan warga (Super Admin)'
  );
  upsertSettingRow_(
    sh,
    sheetToObjects_('PENGATURAN'),
    'BIDANG_PELAPORAN_DETAIL',
    JSON.stringify(cleanedItems),
    'Daftar seksi / bidang pelaporan beserta kalimat penjelas (Super Admin)'
  );
  logActivity_(actor, 'UPDATE_REPORT_SECTIONS', 'BIDANG_PELAPORAN', 'Memperbarui ' + cleanedItems.length + ' pilihan seksi / bidang pelaporan.');
  return { ok: true, sections: names, sectionItems: cleanedItems };
}

function getLogs(token) {
  verifyTokenAndRole_(token, ['SUPER_ADMIN', 'KEPALA_DESA', 'OPERATOR']);
  var logs = sheetToObjects_('LOG_AKTIVITAS');
  logs.reverse();
  return { logs: logs.slice(0, 200) };
}

function exportReportCsv(token) {
  var actor = verifyTokenAndRole_(token, ['PETUGAS', 'OPERATOR', 'KEPALA_DESA', 'SUPER_ADMIN']);
  var reports = sheetToObjects_('LAPORAN');
  var headers = ['ID_LAPORAN', 'TANGGAL', 'KODE_GRUP', 'NAMA_LAYANAN', 'JUDUL_LAPORAN', 'NAMA_PELAPOR', 'RT_RW', 'STATUS_TERBARU', 'PETUGAS'];
  var lines = [headers.join(',')];
  reports.forEach(function(r) {
    var row = [
      r.ID_LAPORAN, r.CREATED_AT, r.KODE_GRUP, r.NAMA_LAYANAN,
      r.JUDUL_LAPORAN, r.NAMA_PELAPOR, r.RT_RW, r.STATUS_TERBARU, r.NAMA_PETUGAS_TUGAS
    ].map(function(val) {
      return '"' + String(val || '').replace(/"/g, '""') + '"';
    });
    lines.push(row.join(','));
  });
  logActivity_(actor, 'EXPORT_CSV', 'LAPORAN', 'Ekspor ' + reports.length + ' baris laporan.');
  return { csv: lines.join('\n'), filename: 'LAPORAN_WARGA_AMPEL.csv', total: reports.length };
}

// --- 8. PORTAL STRUKTUR ORGANISASI WARGA AMPEL ---
function isTrueFlag_(val) {
  return val === true || String(val).toUpperCase() === 'TRUE';
}

function buildWaUrlGas_(phone, allowHp) {
  if (!allowHp || !phone) return null;
  var normalized = normalizePhoneRead_(phone);
  var digits = normalized.replace(/\D/g, '');
  if (digits.length < 9) return null;
  if (digits.indexOf('62') === 0) return 'https://wa.me/' + digits;
  if (digits.indexOf('0') === 0) return 'https://wa.me/62' + digits.slice(1);
  return 'https://wa.me/62' + digits;
}

function getOrgDisplaySettingsGas_() {
  var settings = sheetToObjects_('PENGATURAN');
  var map = {};
  settings.forEach(function(s) { map[s.KUNCI] = s.NILAI; });
  var defaultOrder = ['KELURAHAN', 'TP_PKK', 'LPMK_RW_RT', 'KADER', 'SEKOLAH_GURU', 'BALAI_RW'];
  var parsedOrder = parseJsonSafe_(map.ORG_URUTAN_BAGIAN, defaultOrder);
  if (!Array.isArray(parsedOrder) || !parsedOrder.length) parsedOrder = defaultOrder.slice();
  if (parsedOrder.indexOf('TP_PKK') === -1) {
    var kelIdx = parsedOrder.indexOf('KELURAHAN');
    if (kelIdx >= 0) {
      parsedOrder.splice(kelIdx + 1, 0, 'TP_PKK');
    } else {
      parsedOrder.unshift('TP_PKK');
    }
  }
  defaultOrder.forEach(function(k) {
    if (parsedOrder.indexOf(k) === -1) parsedOrder.push(k);
  });
  var parsedVis = parseJsonSafe_(map.ORG_TAMPILKAN_BAGIAN, {});
  return {
    pengumumanBeranda: map.ORG_PENGUMUMAN || 'Kenali jajaran pemerintahan, TP PKK Kelurahan Ampel, LPMK, pengurus RW/RT, kader pelayanan, sekolah, guru, serta alamat Balai RW di Warga Ampel.',
    urutanBagian: parsedOrder,
    tampilkanBagian: {
      kelurahan: parsedVis.kelurahan !== false,
      tpPkk: parsedVis.tpPkk !== false,
      lpmk: parsedVis.lpmk !== false,
      rwRt: parsedVis.rwRt !== false,
      kader: parsedVis.kader !== false,
      sekolahGuru: parsedVis.sekolahGuru !== false,
      balaiRw: parsedVis.balaiRw !== false
    }
  };
}

function getOrgSheetIfExists_(name) {
  try {
    return sheetToObjects_(name);
  } catch (e) {
    return [];
  }
}

function ensureOrgSheetExists_(name, headers) {
  var ss = getSpreadsheet_();
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(headers);
    sh.getRange(1, 1, 1, headers.length)
      .setFontWeight('bold')
      .setBackground('#0F2942')
      .setFontColor('#FFFFFF');
    sh.setFrozenRows(1);
  }
  return sh;
}

function inferTpPkkPokjaGas_(jabatan, explicitPokja) {
  var exp = String(explicitPokja || '').trim();
  if (exp) return exp;
  var lower = String(jabatan || '').trim().toLowerCase();
  if (lower.indexOf('pembina') !== -1) return 'Pembina';
  if (/\bpokja[\s-]*(iv|4)\b/i.test(lower)) return 'POKJA IV';
  if (/\bpokja[\s-]*(iii|3)\b/i.test(lower)) return 'POKJA III';
  if (/\bpokja[\s-]*(ii|2)\b/i.test(lower)) return 'POKJA II';
  if (/\bpokja[\s-]*(i|1)\b/i.test(lower)) return 'POKJA I';
  return 'Pengurus Inti';
}

function getOrgIdColGas_(entity) {
  if (entity === 'kelurahan') return 'ID_KELURAHAN';
  if (entity === 'tp_pkk') return 'ID_PKK';
  if (entity === 'lpmk') return 'ID_LPMK';
  if (entity === 'rw') return 'ID_RW';
  if (entity === 'rt') return 'ID_RT';
  if (entity === 'kader') return 'ID_KADER';
  if (entity === 'sekolah') return 'ID_SEKOLAH';
  if (entity === 'guru') return 'ID_GURU';
  if (entity === 'balai_rw') return 'ID_BALAI';
  return 'ID';
}

function buildMapsUrlGas_(customUrl, fallbackQuery) {
  var trimmed = String(customUrl || '').trim();
  if (trimmed && /^https?:\/\//i.test(trimmed)) return trimmed;
  var q = String(fallbackQuery || '').trim();
  if (!q) return undefined;
  return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q);
}

function getPublicOrgStructure() {
  var kelRaw = sheetToObjects_('ORG_KELURAHAN').filter(function(k) { return isTrueFlag_(k.AKTIF) && isTrueFlag_(k.TAMPILKAN_PUBLIK); });
  var tpPkkRaw = getOrgSheetIfExists_('ORG_TP_PKK').filter(function(p) { return isTrueFlag_(p.AKTIF) && isTrueFlag_(p.TAMPILKAN_PUBLIK); });
  var lpmkRaw = sheetToObjects_('ORG_LPMK').filter(function(l) { return isTrueFlag_(l.AKTIF) && isTrueFlag_(l.TAMPILKAN_PUBLIK); });
  var rwRaw = sheetToObjects_('ORG_RW').filter(function(r) { return isTrueFlag_(r.AKTIF) && isTrueFlag_(r.TAMPILKAN_PUBLIK); });
  var rtRaw = sheetToObjects_('ORG_RT').filter(function(t) { return isTrueFlag_(t.AKTIF) && isTrueFlag_(t.TAMPILKAN_PUBLIK); });
  var kaderRaw = sheetToObjects_('ORG_KADER').filter(function(k) { return isTrueFlag_(k.AKTIF) && isTrueFlag_(k.TAMPILKAN_PUBLIK); });
  var sekolahRaw = getOrgSheetIfExists_('ORG_SEKOLAH').filter(function(s) { return isTrueFlag_(s.AKTIF) && isTrueFlag_(s.TAMPILKAN_PUBLIK); });
  var guruRaw = getOrgSheetIfExists_('ORG_GURU').filter(function(g) { return isTrueFlag_(g.AKTIF) && isTrueFlag_(g.TAMPILKAN_PUBLIK); });
  var balaiRaw = getOrgSheetIfExists_('ORG_BALAI_RW').filter(function(b) { return isTrueFlag_(b.AKTIF) && isTrueFlag_(b.TAMPILKAN_PUBLIK); });

  var rwMap = {};
  rwRaw.forEach(function(r) { rwMap[r.ID_RW] = r; });
  var rtMap = {};
  rtRaw.forEach(function(t) { rtMap[t.ID_RT] = t; });
  var sekolahMap = {};
  sekolahRaw.forEach(function(s) { sekolahMap[s.ID_SEKOLAH] = s; });

  var sortUrutan = function(a, b) { return (Number(a.URUTAN) || 99) - (Number(b.URUTAN) || 99); };

  return {
    kelurahan: kelRaw.sort(sortUrutan).map(function(k) {
      var allowHp = isTrueFlag_(k.TAMPILKAN_HP);
      var cleanHp = normalizePhoneRead_(k.NO_HP);
      return {
        id: k.ID_KELURAHAN, kategori: 'KELURAHAN', nama: k.NAMA, jabatan: k.JABATAN,
        tingkat: k.TINGKAT, wilayahTugas: k.WILAYAH_TUGAS || '', fotoUrl: k.FOTO_URL || undefined,
        noHp: allowHp && cleanHp ? cleanHp : undefined,
        waUrl: buildWaUrlGas_(cleanHp, allowHp), tampilkanHp: allowHp, urutan: Number(k.URUTAN) || 1
      };
    }),
    tpPkk: tpPkkRaw.sort(sortUrutan).map(function(p) {
      var allowHp = isTrueFlag_(p.TAMPILKAN_HP);
      var cleanHp = normalizePhoneRead_(p.NO_HP);
      return {
        id: p.ID_PKK, kategori: 'TP_PKK', nama: p.NAMA, jabatan: p.JABATAN,
        pokja: inferTpPkkPokjaGas_(p.JABATAN, p.POKJA), bidang: p.BIDANG || '',
        fotoUrl: p.FOTO_URL || undefined,
        noHp: allowHp && cleanHp ? cleanHp : undefined,
        waUrl: buildWaUrlGas_(cleanHp, allowHp), tampilkanHp: allowHp, urutan: Number(p.URUTAN) || 1
      };
    }),
    lpmk: lpmkRaw.sort(sortUrutan).map(function(l) {
      var allowHp = isTrueFlag_(l.TAMPILKAN_HP);
      var cleanHp = normalizePhoneRead_(l.NO_HP);
      return {
        id: l.ID_LPMK, kategori: 'LPMK', nama: l.NAMA, jabatan: l.JABATAN,
        bidang: l.BIDANG || '', fotoUrl: l.FOTO_URL || undefined,
        noHp: allowHp && cleanHp ? cleanHp : undefined,
        waUrl: buildWaUrlGas_(cleanHp, allowHp), tampilkanHp: allowHp, urutan: Number(l.URUTAN) || 1
      };
    }),
    rw: rwRaw.sort(sortUrutan).map(function(r) {
      var allowHp = isTrueFlag_(r.TAMPILKAN_HP);
      var cleanHp = normalizePhoneRead_(r.NO_HP);
      return {
        id: r.ID_RW, kategori: 'RW', nama: r.NAMA_KETUA, jabatan: r.JABATAN,
        idRw: r.ID_RW, nomorRw: r.NOMOR_RW, wilayahTugas: r.WILAYAH_TUGAS || '', fotoUrl: r.FOTO_URL || undefined,
        noHp: allowHp && cleanHp ? cleanHp : undefined,
        waUrl: buildWaUrlGas_(cleanHp, allowHp), tampilkanHp: allowHp, urutan: Number(r.URUTAN) || 1
      };
    }),
    rt: rtRaw.filter(function(t) { return Boolean(rwMap[t.ID_RW]); }).sort(sortUrutan).map(function(t) {
      var allowHp = isTrueFlag_(t.TAMPILKAN_HP);
      var cleanHp = normalizePhoneRead_(t.NO_HP);
      return {
        id: t.ID_RT, kategori: 'RT', nama: t.NAMA_KETUA, jabatan: t.JABATAN,
        idRw: t.ID_RW, idRt: t.ID_RT, nomorRw: rwMap[t.ID_RW].NOMOR_RW, nomorRt: t.NOMOR_RT,
        wilayahTugas: t.WILAYAH_TUGAS || '', fotoUrl: t.FOTO_URL || undefined,
        noHp: allowHp && cleanHp ? cleanHp : undefined,
        waUrl: buildWaUrlGas_(cleanHp, allowHp), tampilkanHp: allowHp, urutan: Number(t.URUTAN) || 1
      };
    }),
    kader: kaderRaw.filter(function(k) { return Boolean(rtMap[k.ID_RT] && rwMap[rtMap[k.ID_RT].ID_RW]); }).sort(sortUrutan).map(function(k) {
      var pRt = rtMap[k.ID_RT];
      var pRw = rwMap[pRt.ID_RW];
      var allowHp = isTrueFlag_(k.TAMPILKAN_HP);
      var cleanHp = normalizePhoneRead_(k.NO_HP);
      return {
        id: k.ID_KADER, kategori: 'KADER', nama: k.NAMA, jabatan: k.JABATAN,
        idRt: k.ID_RT, idRw: pRt.ID_RW, nomorRt: pRt.NOMOR_RT, nomorRw: pRw.NOMOR_RW,
        wilayahTugas: pRw.NOMOR_RW + ' · ' + pRt.NOMOR_RT, fotoUrl: k.FOTO_URL || undefined,
        noHp: allowHp && cleanHp ? cleanHp : undefined,
        waUrl: buildWaUrlGas_(cleanHp, allowHp), tampilkanHp: allowHp, urutan: Number(k.URUTAN) || 1
      };
    }),
    sekolah: sekolahRaw.sort(sortUrutan).map(function(s) {
      var allowHp = isTrueFlag_(s.TAMPILKAN_HP);
      var cleanHp = normalizePhoneRead_(s.NO_HP);
      return {
        id: s.ID_SEKOLAH, kategori: 'SEKOLAH', nama: s.NAMA_SEKOLAH,
        jabatan: s.KEPALA_SEKOLAH ? (s.JENJANG + ' · Kepala Sekolah: ' + s.KEPALA_SEKOLAH) : s.JENJANG,
        jenjang: s.JENJANG, kepalaSekolah: s.KEPALA_SEKOLAH || undefined,
        idSekolah: s.ID_SEKOLAH, namaSekolah: s.NAMA_SEKOLAH,
        alamat: s.ALAMAT, wilayahTugas: s.ALAMAT,
        mapsUrl: buildMapsUrlGas_(s.MAPS_URL, s.NAMA_SEKOLAH + ', ' + s.ALAMAT),
        fotoUrl: s.FOTO_URL || undefined,
        noHp: allowHp && cleanHp ? cleanHp : undefined,
        waUrl: buildWaUrlGas_(cleanHp, allowHp), tampilkanHp: allowHp, urutan: Number(s.URUTAN) || 1
      };
    }),
    guru: guruRaw.filter(function(g) { return Boolean(sekolahMap[g.ID_SEKOLAH]); }).sort(sortUrutan).map(function(g) {
      var pSchool = sekolahMap[g.ID_SEKOLAH];
      var allowHp = isTrueFlag_(g.TAMPILKAN_HP);
      var cleanHp = normalizePhoneRead_(g.NO_HP);
      return {
        id: g.ID_GURU, kategori: 'GURU', nama: g.NAMA, jabatan: g.JABATAN,
        idSekolah: g.ID_SEKOLAH, namaSekolah: pSchool.NAMA_SEKOLAH, jenjang: pSchool.JENJANG,
        alamat: pSchool.ALAMAT, wilayahTugas: pSchool.NAMA_SEKOLAH,
        fotoUrl: g.FOTO_URL || undefined,
        noHp: allowHp && cleanHp ? cleanHp : undefined,
        waUrl: buildWaUrlGas_(cleanHp, allowHp), tampilkanHp: allowHp, urutan: Number(g.URUTAN) || 1
      };
    }),
    balaiRw: balaiRaw.filter(function(b) { return Boolean(rwMap[b.ID_RW]); }).sort(sortUrutan).map(function(b) {
      var pRw = rwMap[b.ID_RW];
      var allowHp = isTrueFlag_(b.TAMPILKAN_HP);
      var cleanHp = normalizePhoneRead_(b.NO_HP);
      return {
        id: b.ID_BALAI, kategori: 'BALAI_RW', nama: b.NAMA_BALAI,
        jabatan: 'Balai Pertemuan ' + pRw.NOMOR_RW,
        idRw: b.ID_RW, nomorRw: pRw.NOMOR_RW,
        alamat: b.ALAMAT, wilayahTugas: b.ALAMAT,
        jamLayanan: b.JAM_LAYANAN || undefined,
        mapsUrl: buildMapsUrlGas_(b.MAPS_URL, b.NAMA_BALAI + ', ' + b.ALAMAT),
        fotoUrl: b.FOTO_URL || undefined,
        noHp: allowHp && cleanHp ? cleanHp : undefined,
        waUrl: buildWaUrlGas_(cleanHp, allowHp), tampilkanHp: allowHp, urutan: Number(b.URUTAN) || 1
      };
    }),
    displaySettings: getOrgDisplaySettingsGas_()
  };
}

function getAdminOrgStructure(token) {
  verifyTokenAndRole_(token, ['PETUGAS', 'OPERATOR', 'KEPALA_DESA', 'SUPER_ADMIN']);
  var kel = sheetToObjects_('ORG_KELURAHAN');
  var tpPkk = getOrgSheetIfExists_('ORG_TP_PKK');
  var lpmk = sheetToObjects_('ORG_LPMK');
  var rw = sheetToObjects_('ORG_RW');
  var rt = sheetToObjects_('ORG_RT');
  var kader = sheetToObjects_('ORG_KADER');
  var sekolah = getOrgSheetIfExists_('ORG_SEKOLAH');
  var guru = getOrgSheetIfExists_('ORG_GURU');
  var balaiRw = getOrgSheetIfExists_('ORG_BALAI_RW');
  return {
    kelurahan: kel, tpPkk: tpPkk, lpmk: lpmk, rw: rw, rt: rt, kader: kader,
    sekolah: sekolah, guru: guru, balaiRw: balaiRw,
    displaySettings: getOrgDisplaySettingsGas_(),
    summary: {
      totalLurah: kel.filter(function(k) { return k.TINGKAT === 'LURAH'; }).length,
      totalKasi: kel.filter(function(k) { return k.TINGKAT === 'KASI'; }).length,
      totalStaf: kel.filter(function(k) { return k.TINGKAT === 'STAF'; }).length,
      totalTpPkk: tpPkk.length,
      totalLpmk: lpmk.length, totalRw: rw.length, totalRt: rt.length, totalKader: kader.length,
      totalSekolah: sekolah.length, totalGuru: guru.length, totalBalaiRw: balaiRw.length
    }
  };
}

function saveOrgPhotoToDrive_(fotoInput, prefixName) {
  var raw = String(fotoInput || '').trim();
  if (!raw || raw.indexOf('data:image/') !== 0) return raw;
  var match = raw.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) return raw;
  var mimeType = match[1];
  var base64Data = match[2];
  var ext = mimeType.indexOf('png') !== -1 ? 'png' : 'jpg';
  var bytes = Utilities.base64Decode(base64Data);
  var safeName = String(prefixName || 'foto').replace(/[^A-Za-z0-9_-]/g, '_');
  var blob = Utilities.newBlob(bytes, mimeType, safeName + '_' + Date.now() + '.' + ext);
  var root = getRootDriveFolder_();
  var fotoIt = root.getFoldersByName('06_FOTO_ORGANISASI');
  var folder = fotoIt.hasNext() ? fotoIt.next() : root.createFolder('06_FOTO_ORGANISASI');
  var file = folder.createFile(blob);
  trySetSharing_(file, DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return 'https://drive.google.com/thumbnail?id=' + file.getId() + '&sz=w400';
}

function createOrgItem(payload, token) {
  var actor = verifyTokenAndRole_(token, ['SUPER_ADMIN', 'OPERATOR']);
  var entity = String(payload.entity || '').trim().toLowerCase();
  var now = new Date().toISOString();
  var idPrefix = entity === 'tp_pkk' ? 'PKK' : entity.toUpperCase();
  var id = idPrefix + '-' + Date.now();
  var allowHp = payload.tampilkanHp === true;
  var showPub = payload.tampilkanPublik !== false;
  var active = payload.aktif !== false;
  var order = Number(payload.urutan) || 99;
  var resolvedFotoUrl = saveOrgPhotoToDrive_(payload.fotoUrl, id);
  var sheetHp = formatPhoneForSheet_(payload.noHp);

  if (entity === 'kelurahan') {
    getSheet_('ORG_KELURAHAN').appendRow([id, payload.nama, payload.jabatan, payload.tingkat || 'STAF', payload.wilayahTugas || '', resolvedFotoUrl || '', sheetHp, allowHp, showPub, active, order, now, now]);
  } else if (entity === 'tp_pkk') {
    var shPkk = ensureOrgSheetExists_('ORG_TP_PKK', ['ID_PKK', 'NAMA', 'JABATAN', 'POKJA', 'BIDANG', 'FOTO_URL', 'NO_HP', 'TAMPILKAN_HP', 'TAMPILKAN_PUBLIK', 'AKTIF', 'URUTAN', 'CREATED_AT', 'UPDATED_AT']);
    shPkk.appendRow([id, payload.nama, payload.jabatan, inferTpPkkPokjaGas_(payload.jabatan, payload.pokja), payload.bidang || '', resolvedFotoUrl || '', sheetHp, allowHp, showPub, active, order, now, now]);
  } else if (entity === 'lpmk') {
    getSheet_('ORG_LPMK').appendRow([id, payload.nama, payload.jabatan, payload.bidang || '', resolvedFotoUrl || '', sheetHp, allowHp, showPub, active, order, now, now]);
  } else if (entity === 'rw') {
    getSheet_('ORG_RW').appendRow([id, payload.nomorRw, payload.namaKetua || payload.nama, payload.jabatan, payload.wilayahTugas || '', resolvedFotoUrl || '', sheetHp, allowHp, showPub, active, order, now, now]);
  } else if (entity === 'rt') {
    getSheet_('ORG_RT').appendRow([id, payload.idRw, payload.nomorRt, payload.namaKetua || payload.nama, payload.jabatan, payload.wilayahTugas || '', resolvedFotoUrl || '', sheetHp, allowHp, showPub, active, order, now, now]);
  } else if (entity === 'kader') {
    getSheet_('ORG_KADER').appendRow([id, payload.idRt, payload.nama, payload.jabatan, resolvedFotoUrl || '', sheetHp, allowHp, showPub, active, order, now, now]);
  } else if (entity === 'sekolah') {
    getSheet_('ORG_SEKOLAH').appendRow([id, payload.namaSekolah || payload.nama, payload.jenjang || 'SD / MI', payload.kepalaSekolah || '', payload.alamat || '', payload.mapsUrl || '', resolvedFotoUrl || '', sheetHp, allowHp, showPub, active, order, now, now]);
  } else if (entity === 'guru') {
    getSheet_('ORG_GURU').appendRow([id, payload.idSekolah, payload.nama, payload.jabatan, resolvedFotoUrl || '', sheetHp, allowHp, showPub, active, order, now, now]);
  } else if (entity === 'balai_rw') {
    getSheet_('ORG_BALAI_RW').appendRow([id, payload.idRw, payload.namaBalai || payload.nama, payload.alamat || '', payload.jamLayanan || '', payload.mapsUrl || '', resolvedFotoUrl || '', sheetHp, allowHp, showPub, active, order, now, now]);
  } else {
    throw new Error('Entitas organisasi tidak valid.');
  }
  logActivity_(actor, 'ORG_CREATE_' + entity.toUpperCase(), id, 'Menambah data organisasi.');
  return { ok: true, id: id };
}

function updateOrgItem(payload, token) {
  var actor = verifyTokenAndRole_(token, ['SUPER_ADMIN', 'OPERATOR']);
  var entity = String(payload.entity || '').trim().toLowerCase();
  var id = payload.id;
  var sheetName = 'ORG_' + String(entity).toUpperCase();
  var idCol = getOrgIdColGas_(entity);
  var rows = sheetToObjects_(sheetName);
  var sh = getSheet_(sheetName);
  var target = null;
  for (var i = 0; i < rows.length; i++) {
    if (rows[i][idCol] === id) { target = rows[i]; break; }
  }
  if (!target) throw new Error('Data tidak ditemukan.');
  var now = new Date().toISOString();
  var allowHp = payload.tampilkanHp === true;
  var showPub = payload.tampilkanPublik !== false;
  var active = payload.aktif !== false;
  var order = Number(payload.urutan) || 1;
  var resolvedFotoUrl = saveOrgPhotoToDrive_(payload.fotoUrl, id);
  var sheetHp = formatPhoneForSheet_(payload.noHp);
  var rowVals = [];
  if (entity === 'kelurahan') {
    rowVals = [id, payload.nama, payload.jabatan, payload.tingkat || 'STAF', payload.wilayahTugas || '', resolvedFotoUrl || '', sheetHp, allowHp, showPub, active, order, target.CREATED_AT, now];
  } else if (entity === 'tp_pkk') {
    rowVals = [id, payload.nama, payload.jabatan, inferTpPkkPokjaGas_(payload.jabatan, payload.pokja), payload.bidang || '', resolvedFotoUrl || '', sheetHp, allowHp, showPub, active, order, target.CREATED_AT, now];
  } else if (entity === 'lpmk') {
    rowVals = [id, payload.nama, payload.jabatan, payload.bidang || '', resolvedFotoUrl || '', sheetHp, allowHp, showPub, active, order, target.CREATED_AT, now];
  } else if (entity === 'rw') {
    rowVals = [id, payload.nomorRw, payload.namaKetua || payload.nama, payload.jabatan, payload.wilayahTugas || '', resolvedFotoUrl || '', sheetHp, allowHp, showPub, active, order, target.CREATED_AT, now];
  } else if (entity === 'rt') {
    rowVals = [id, payload.idRw, payload.nomorRt, payload.namaKetua || payload.nama, payload.jabatan, payload.wilayahTugas || '', resolvedFotoUrl || '', sheetHp, allowHp, showPub, active, order, target.CREATED_AT, now];
  } else if (entity === 'kader') {
    rowVals = [id, payload.idRt, payload.nama, payload.jabatan, resolvedFotoUrl || '', sheetHp, allowHp, showPub, active, order, target.CREATED_AT, now];
  } else if (entity === 'sekolah') {
    rowVals = [id, payload.namaSekolah || payload.nama, payload.jenjang || 'SD / MI', payload.kepalaSekolah || '', payload.alamat || '', payload.mapsUrl || '', resolvedFotoUrl || '', sheetHp, allowHp, showPub, active, order, target.CREATED_AT, now];
  } else if (entity === 'guru') {
    rowVals = [id, payload.idSekolah, payload.nama, payload.jabatan, resolvedFotoUrl || '', sheetHp, allowHp, showPub, active, order, target.CREATED_AT, now];
  } else if (entity === 'balai_rw') {
    rowVals = [id, payload.idRw, payload.namaBalai || payload.nama, payload.alamat || '', payload.jamLayanan || '', payload.mapsUrl || '', resolvedFotoUrl || '', sheetHp, allowHp, showPub, active, order, target.CREATED_AT, now];
  }
  sh.getRange(target._rowIndex, 1, 1, rowVals.length).setValues([rowVals]);
  logActivity_(actor, 'ORG_UPDATE_' + entity.toUpperCase(), id, 'Memperbarui data organisasi.');
  return { ok: true, id: id };
}

function deleteOrgItem(payload, token) {
  var actor = verifyTokenAndRole_(token, ['SUPER_ADMIN', 'OPERATOR']);
  var entity = String(payload.entity || '').trim().toLowerCase();
  var id = payload.id;
  var sheetName = 'ORG_' + String(entity).toUpperCase();
  var idCol = getOrgIdColGas_(entity);
  var rows = sheetToObjects_(sheetName);
  var sh = getSheet_(sheetName);
  for (var i = 0; i < rows.length; i++) {
    if (rows[i][idCol] === id) {
      sh.deleteRow(rows[i]._rowIndex);
      logActivity_(actor, 'ORG_DELETE_' + entity.toUpperCase(), id, 'Menghapus data organisasi.');
      return { ok: true };
    }
  }
  throw new Error('Data tidak ditemukan.');
}

function saveOrgSettings(payload, token) {
  return saveSettings({
    settings: [
      { KUNCI: 'ORG_PENGUMUMAN', NILAI: payload.pengumumanBeranda || '' },
      { KUNCI: 'ORG_URUTAN_BAGIAN', NILAI: JSON.stringify(payload.urutanBagian || ['KELURAHAN', 'TP_PKK', 'LPMK_RW_RT', 'KADER', 'SEKOLAH_GURU', 'BALAI_RW']) },
      { KUNCI: 'ORG_TAMPILKAN_BAGIAN', NILAI: JSON.stringify(payload.tampilkanBagian || { kelurahan: true, tpPkk: true, lpmk: true, rwRt: true, kader: true, sekolahGuru: true, balaiRw: true }) }
    ]
  }, token);
}

function importOrgBatch(payload, token) {
  var actor = verifyTokenAndRole_(token, ['SUPER_ADMIN', 'OPERATOR']);
  var entity = String(payload.entity || '').trim().toLowerCase();
  var items = payload.items || [];
  if (!items.length) throw new Error('Daftar data Excel untuk diimpor kosong.');
  var sheetName = 'ORG_' + String(entity).toUpperCase();
  var sh = entity === 'tp_pkk'
    ? ensureOrgSheetExists_('ORG_TP_PKK', ['ID_PKK', 'NAMA', 'JABATAN', 'POKJA', 'BIDANG', 'FOTO_URL', 'NO_HP', 'TAMPILKAN_HP', 'TAMPILKAN_PUBLIK', 'AKTIF', 'URUTAN', 'CREATED_AT', 'UPDATED_AT'])
    : getSheet_(sheetName);
  var now = new Date().toISOString();
  var baseTs = Date.now();
  var rowsToAppend = [];
  for (var i = 0; i < items.length; i++) {
    var item = items[i] || {};
    var idPrefix = entity === 'tp_pkk' ? 'PKK' : entity.toUpperCase();
    var id = idPrefix + '-' + baseTs + '-' + i;
    var allowHp = item.tampilkanHp === true;
    var showPub = item.tampilkanPublik !== false;
    var active = item.aktif !== false;
    var order = Number(item.urutan) || (i + 1);
    var foto = String(item.fotoUrl || '');
    var hp = formatPhoneForSheet_(item.noHp);
    if (entity === 'kelurahan') {
      rowsToAppend.push([id, item.nama, item.jabatan, item.tingkat || 'STAF', item.wilayahTugas || '', foto, hp, allowHp, showPub, active, order, now, now]);
    } else if (entity === 'tp_pkk') {
      rowsToAppend.push([id, item.nama, item.jabatan, inferTpPkkPokjaGas_(item.jabatan, item.pokja), item.bidang || '', foto, hp, allowHp, showPub, active, order, now, now]);
    } else if (entity === 'lpmk') {
      rowsToAppend.push([id, item.nama, item.jabatan, item.bidang || '', foto, hp, allowHp, showPub, active, order, now, now]);
    } else if (entity === 'rw') {
      rowsToAppend.push([id, item.nomorRw, item.namaKetua || item.nama, item.jabatan, item.wilayahTugas || '', foto, hp, allowHp, showPub, active, order, now, now]);
    } else if (entity === 'rt') {
      rowsToAppend.push([id, item.idRw, item.nomorRt, item.namaKetua || item.nama, item.jabatan, item.wilayahTugas || '', foto, hp, allowHp, showPub, active, order, now, now]);
    } else if (entity === 'kader') {
      rowsToAppend.push([id, item.idRt, item.nama, item.jabatan, foto, hp, allowHp, showPub, active, order, now, now]);
    } else if (entity === 'sekolah') {
      rowsToAppend.push([id, item.namaSekolah || item.nama, item.jenjang || 'SD / MI', item.kepalaSekolah || '', item.alamat || '', item.mapsUrl || '', foto, hp, allowHp, showPub, active, order, now, now]);
    } else if (entity === 'guru') {
      rowsToAppend.push([id, item.idSekolah, item.nama, item.jabatan, foto, hp, allowHp, showPub, active, order, now, now]);
    } else if (entity === 'balai_rw') {
      rowsToAppend.push([id, item.idRw, item.namaBalai || item.nama, item.alamat || '', item.jamLayanan || '', item.mapsUrl || '', foto, hp, allowHp, showPub, active, order, now, now]);
    } else {
      throw new Error('Entitas organisasi tidak valid.');
    }
  }
  if (rowsToAppend.length > 0) {
    sh.getRange(sh.getLastRow() + 1, 1, rowsToAppend.length, rowsToAppend[0].length).setValues(rowsToAppend);
  }
  logActivity_(actor, 'ORG_IMPORT_' + String(entity).toUpperCase(), String(entity).toUpperCase(), 'Mengimpor ' + rowsToAppend.length + ' data organisasi.');
  return { ok: true, count: rowsToAppend.length };
}

function importPetugasBatch(payload, token) {
  var actor = verifyTokenAndRole_(token, ['SUPER_ADMIN']);
  var items = payload.items || [];
  if (!items.length) throw new Error('Daftar data petugas kosong.');
  var count = 0;
  for (var i = 0; i < items.length; i++) {
    var item = items[i] || {};
    if (item.namaPetugas && item.jabatan) {
      createPetugas(item, token);
      count++;
    }
  }
  logActivity_(actor, 'IMPORT_PETUGAS', 'PETUGAS', 'Mengimpor ' + count + ' data petugas.');
  return { ok: true, count: count };
}

function getBackupJson(token) {
  verifyTokenAndRole_(token, ['PETUGAS', 'OPERATOR', 'KEPALA_DESA', 'SUPER_ADMIN']);
  return {
    exportedAt: new Date().toISOString(),
    desa: CONFIG.NAMA_DESA,
    warga: sheetToObjects_('WARGA'),
    petugas: sheetToObjects_('PETUGAS'),
    kategoriLayanan: sheetToObjects_('KATEGORI_LAYANAN'),
    laporan: sheetToObjects_('LAPORAN'),
    tindakLanjut: sheetToObjects_('TINDAK_LANJUT'),
    buktiDokumen: sheetToObjects_('BUKTI_DOKUMEN'),
    pengumuman: sheetToObjects_('PENGUMUMAN'),
    pengaturan: sheetToObjects_('PENGATURAN'),
    logAktivitas: sheetToObjects_('LOG_AKTIVITAS')
  };
}

function updateEvidenceDriveLink(payload, token) {
  var actor = verifyTokenAndRole_(token, ['PETUGAS', 'OPERATOR', 'KEPALA_DESA', 'SUPER_ADMIN']);
  var idBukti = payload.idBukti || '';
  var rows = sheetToObjects_('BUKTI_DOKUMEN');
  var sh = getSheet_('BUKTI_DOKUMEN');
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].ID_BUKTI === idBukti) {
      if (payload.driveFileId) sh.getRange(rows[i]._rowIndex, 6).setValue(String(payload.driveFileId));
      if (payload.driveUrl) sh.getRange(rows[i]._rowIndex, 7).setValue(String(payload.driveUrl));
      logActivity_(actor, 'LINK_DRIVE_EVIDENCE', idBukti, 'Tautkan bukti ke Google Drive');
      return { ok: true };
    }
  }
  throw new Error('Data bukti tidak ditemukan.');
}

// --- 8. BERANDA WARGA AMPEL & KELOLA KONTEN SUPER ADMIN ---
function ensureBerandaSheetGas_(tabName, headers) {
  var ss = getSpreadsheet_();
  var sh = ss.getSheetByName(tabName);
  if (!sh) {
    sh = ss.insertSheet(tabName);
    sh.appendRow(headers);
    sh.getRange(1, 1, 1, headers.length)
      .setFontWeight('bold')
      .setBackground('#0F2942')
      .setFontColor('#FFFFFF');
    sh.setFrozenRows(1);
  }
  return sh;
}

function getBerandaDriveFolder_() {
  var folderId = CONFIG.BERANDA_DRIVE_FOLDER_ID || '1wR1Kt5shcFFll0OiM3-Jxtv8MauBOkFv';
  try {
    var settings = sheetToObjects_('PENGATURAN');
    for (var i = 0; i < settings.length; i++) {
      if (settings[i].KUNCI === 'BERANDA_DRIVE_FOLDER_ID' && settings[i].NILAI) {
        folderId = String(settings[i].NILAI).trim();
        break;
      }
    }
  } catch (ignore) {}
  if (folderId) {
    try {
      return DriveApp.getFolderById(folderId);
    } catch (ignore) {}
  }
  var root = getRootDriveFolder_();
  var subIt = root.getFoldersByName('07_MEDIA_BERANDA');
  return subIt.hasNext() ? subIt.next() : root.createFolder('07_MEDIA_BERANDA');
}

function saveBerandaImageToDriveGas_(rawInput, prefixName, maxSizeW) {
  var raw = String(rawInput || '').trim();
  if (!raw) return { url: '', fileId: '' };
  if (raw.indexOf('data:image/') !== 0) {
    return { url: raw, fileId: '' };
  }
  var match = raw.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) return { url: raw, fileId: '' };
  var mimeType = match[1];
  var base64Data = match[2];
  var ext = mimeType.indexOf('png') !== -1 ? 'png' : 'jpg';
  var bytes = Utilities.base64Decode(base64Data);
  var safeName = String(prefixName || 'beranda').replace(/[^A-Za-z0-9_-]/g, '_');
  var blob = Utilities.newBlob(bytes, mimeType, safeName + '_' + Date.now() + '.' + ext);
  var folder = getBerandaDriveFolder_();
  var file = folder.createFile(blob);
  trySetSharing_(file, DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  var sizeParam = maxSizeW || 1600;
  return {
    url: 'https://drive.google.com/thumbnail?id=' + file.getId() + '&sz=w' + sizeParam,
    fileId: file.getId()
  };
}

function buildBerandaFooterGas_() {
  var map = {};
  try {
    sheetToObjects_('PENGATURAN').forEach(function(p) {
      map[p.KUNCI] = String(p.NILAI || '');
    });
  } catch (ignore) {}
  return {
    namaKantor: map.FOOTER_NAMA_KANTOR || 'Balai Kelurahan Ampel',
    alamat: map.FOOTER_ALAMAT || 'Jl. Raya Kelurahan Ampel No. 01, Kecamatan Wuluhan, Kabupaten Jember',
    telepon: map.FOOTER_TELEPON || '(0336) 621-104 / 0811-0000-0003',
    email: map.FOOTER_EMAIL || 'pelayanan@ampel.kelurahan.id',
    jamLayanan: map.FOOTER_JAM_LAYANAN || 'Senin–Jumat, 08.00–14.30 WIB (Portal online aktif 24 jam)'
  };
}

function readBerandaRowsGas_(tabName, headers) {
  ensureBerandaSheetGas_(tabName, headers);
  return sheetToObjects_(tabName);
}

function getBerandaContent() {
  var bannerRows = readBerandaRowsGas_('BANNER', [
    'ID_BANNER', 'JUDUL', 'KALIMAT_SAMBUTAN', 'GAMBAR_URL', 'DRIVE_FILE_ID', 'AKTIF', 'UPDATED_AT', 'UPDATED_BY'
  ]);
  var activeBanner = null;
  for (var i = 0; i < bannerRows.length; i++) {
    if (isTrueFlag_(bannerRows[i].AKTIF) || String(bannerRows[i].AKTIF) === '') {
      activeBanner = bannerRows[i];
      break;
    }
  }
  if (!activeBanner && bannerRows.length > 0) activeBanner = bannerRows[0];

  var progRows = readBerandaRowsGas_('PROGRAM', [
    'ID_PROGRAM', 'JUDUL', 'TANGGAL', 'RINGKASAN', 'STATUS', 'FOTO_URL', 'DRIVE_FILE_ID', 'URUTAN', 'AKTIF', 'CREATED_AT', 'UPDATED_AT'
  ]).filter(function(p) {
    return String(p.AKTIF) === '' || isTrueFlag_(p.AKTIF);
  }).sort(function(a, b) {
    return (Number(a.URUTAN) || 99) - (Number(b.URUTAN) || 99);
  });

  var galRows = readBerandaRowsGas_('GALERI', [
    'ID_GALERI', 'JUDUL', 'KETERANGAN', 'TANGGAL', 'FOTO_URL', 'DRIVE_FILE_ID', 'URUTAN', 'AKTIF', 'CREATED_AT'
  ]).filter(function(g) {
    return String(g.AKTIF) === '' || isTrueFlag_(g.AKTIF);
  }).sort(function(a, b) {
    return (Number(a.URUTAN) || 99) - (Number(b.URUTAN) || 99);
  });

  var pengumuman = (getPublicAnnouncements().announcements || []).slice(0, 3);

  var programBerjalan = progRows.filter(function(p) {
    return String(p.STATUS || '').trim() === 'Berjalan';
  }).length;

  var nowYm = new Date().toISOString().slice(0, 7);
  var selesaiBulanIni = 0;
  try {
    var lapRows = sheetToObjects_('LAPORAN');
    for (var j = 0; j < lapRows.length; j++) {
      if (lapRows[j].STATUS_TERBARU === 'Sudah diperbaiki atau ditangani') {
        var refYm = String(lapRows[j].UPDATED_AT || lapRows[j].CREATED_AT || '').slice(0, 7);
        if (refYm === nowYm) selesaiBulanIni++;
      }
    }
  } catch (ignore) {}

  return {
    banner: activeBanner,
    program: progRows,
    galeri: galRows,
    pengumuman: pengumuman,
    stats: {
      programBerjalan: programBerjalan,
      pengaduanSelesaiBulanIni: selesaiBulanIni,
      totalProgram: progRows.length
    },
    footer: buildBerandaFooterGas_(),
    updatedAt: new Date().toISOString()
  };
}

function getAdminBeranda(token) {
  verifyTokenAndRole_(token, ['SUPER_ADMIN']);
  var content = getBerandaContent();
  return {
    banner: content.banner,
    program: readBerandaRowsGas_('PROGRAM', [
      'ID_PROGRAM', 'JUDUL', 'TANGGAL', 'RINGKASAN', 'STATUS', 'FOTO_URL', 'DRIVE_FILE_ID', 'URUTAN', 'AKTIF', 'CREATED_AT', 'UPDATED_AT'
    ]),
    galeri: readBerandaRowsGas_('GALERI', [
      'ID_GALERI', 'JUDUL', 'KETERANGAN', 'TANGGAL', 'FOTO_URL', 'DRIVE_FILE_ID', 'URUTAN', 'AKTIF', 'CREATED_AT'
    ]),
    footer: content.footer,
    driveFolderId: CONFIG.BERANDA_DRIVE_FOLDER_ID || '1wR1Kt5shcFFll0OiM3-Jxtv8MauBOkFv'
  };
}

function uploadBerandaMedia(payload, token) {
  var actor = verifyTokenAndRole_(token, ['SUPER_ADMIN']);
  var saved = saveBerandaImageToDriveGas_(
    payload.base64,
    payload.category || 'beranda',
    payload.category === 'hero' ? 1600 : 1200
  );
  if (!saved.url) {
    throw new Error('Berkas gambar tidak valid atau kosong.');
  }
  logActivity_(actor, 'BERANDA_UPLOAD_MEDIA', saved.fileId || 'DRIVE', 'Mengunggah media beranda ke Google Drive.');
  return {
    ok: true,
    fotoUrl: saved.url,
    driveFileId: saved.fileId,
    fileName: payload.fileName || 'beranda.jpg'
  };
}

function updateHeroBanner(payload, token) {
  var actor = verifyTokenAndRole_(token, ['SUPER_ADMIN']);
  var sh = ensureBerandaSheetGas_('BANNER', [
    'ID_BANNER', 'JUDUL', 'KALIMAT_SAMBUTAN', 'GAMBAR_URL', 'DRIVE_FILE_ID', 'AKTIF', 'UPDATED_AT', 'UPDATED_BY'
  ]);
  var rows = sheetToObjects_('BANNER');
  var existing = rows.length > 0 ? rows[0] : null;
  var now = new Date().toISOString();
  var media = { url: String(payload.gambarUrl || (existing ? existing.GAMBAR_URL : '') || ''), fileId: String(payload.driveFileId || (existing ? existing.DRIVE_FILE_ID : '') || '') };
  if (payload.imageBase64 && String(payload.imageBase64).indexOf('data:image/') === 0) {
    media = saveBerandaImageToDriveGas_(payload.imageBase64, 'hero_banner', 1600);
  }
  var idBanner = (existing && existing.ID_BANNER) ? existing.ID_BANNER : 'BNR-001';
  var rowVals = [
    idBanner,
    String(payload.judul || (existing ? existing.JUDUL : 'WARGA AMPEL') || 'WARGA AMPEL').trim(),
    String(payload.kalimatSambutan || (existing ? existing.KALIMAT_SAMBUTAN : '') || '').trim(),
    media.url,
    media.fileId,
    true,
    now,
    actor.NAMA_LENGKAP
  ];
  if (existing) {
    sh.getRange(existing._rowIndex, 1, 1, rowVals.length).setValues([rowVals]);
  } else {
    sh.appendRow(rowVals);
  }
  logActivity_(actor, 'BERANDA_UPDATE_BANNER', idBanner, 'Memperbarui Hero Banner Beranda.');
  return {
    ok: true,
    banner: {
      ID_BANNER: rowVals[0], JUDUL: rowVals[1], KALIMAT_SAMBUTAN: rowVals[2],
      GAMBAR_URL: rowVals[3], DRIVE_FILE_ID: rowVals[4], AKTIF: true,
      UPDATED_AT: rowVals[6], UPDATED_BY: rowVals[7]
    }
  };
}

function saveBerandaProgram(payload, token) {
  var actor = verifyTokenAndRole_(token, ['SUPER_ADMIN']);
  var sh = ensureBerandaSheetGas_('PROGRAM', [
    'ID_PROGRAM', 'JUDUL', 'TANGGAL', 'RINGKASAN', 'STATUS', 'FOTO_URL', 'DRIVE_FILE_ID', 'URUTAN', 'AKTIF', 'CREATED_AT', 'UPDATED_AT'
  ]);
  var rows = sheetToObjects_('PROGRAM');
  var id = payload.idProgram ? String(payload.idProgram).trim() : '';
  var target = null;
  if (id) {
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].ID_PROGRAM === id) { target = rows[i]; break; }
    }
  }
  var now = new Date().toISOString();
  var finalId = target ? target.ID_PROGRAM : ('PRG-' + Date.now());
  var media = {
    url: String(payload.fotoUrl !== undefined ? payload.fotoUrl : (target ? target.FOTO_URL : '')),
    fileId: String(payload.driveFileId !== undefined ? payload.driveFileId : (target ? target.DRIVE_FILE_ID : ''))
  };
  if (payload.imageBase64 && String(payload.imageBase64).indexOf('data:image/') === 0) {
    media = saveBerandaImageToDriveGas_(payload.imageBase64, 'program_' + finalId, 1200);
  }
  var rowVals = [
    finalId,
    String(payload.judul || (target ? target.JUDUL : '')).trim(),
    String(payload.tanggal || (target ? target.TANGGAL : now.slice(0, 10))).trim(),
    String(payload.ringkasan || (target ? target.RINGKASAN : '')).trim(),
    String(payload.status || (target ? target.STATUS : 'Akan Datang')).trim(),
    media.url,
    media.fileId,
    Number(payload.urutan) || (target ? Number(target.URUTAN) : (rows.length + 1)),
    payload.aktif !== false,
    target ? target.CREATED_AT : now,
    now
  ];
  if (target) {
    sh.getRange(target._rowIndex, 1, 1, rowVals.length).setValues([rowVals]);
    logActivity_(actor, 'BERANDA_UPDATE_PROGRAM', finalId, 'Memperbarui program: ' + rowVals[1]);
  } else {
    sh.appendRow(rowVals);
    logActivity_(actor, 'BERANDA_CREATE_PROGRAM', finalId, 'Menambah program: ' + rowVals[1]);
  }
  return { ok: true, idProgram: finalId };
}

function deleteBerandaProgram(idProgram, token) {
  var actor = verifyTokenAndRole_(token, ['SUPER_ADMIN']);
  var sh = ensureBerandaSheetGas_('PROGRAM', [
    'ID_PROGRAM', 'JUDUL', 'TANGGAL', 'RINGKASAN', 'STATUS', 'FOTO_URL', 'DRIVE_FILE_ID', 'URUTAN', 'AKTIF', 'CREATED_AT', 'UPDATED_AT'
  ]);
  var rows = sheetToObjects_('PROGRAM');
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].ID_PROGRAM === idProgram) {
      sh.deleteRow(rows[i]._rowIndex);
      logActivity_(actor, 'BERANDA_DELETE_PROGRAM', idProgram, 'Menghapus program: ' + rows[i].JUDUL);
      return { ok: true };
    }
  }
  throw new Error('Program kelurahan tidak ditemukan.');
}

function saveBerandaGaleri(payload, token) {
  var actor = verifyTokenAndRole_(token, ['SUPER_ADMIN']);
  var sh = ensureBerandaSheetGas_('GALERI', [
    'ID_GALERI', 'JUDUL', 'KETERANGAN', 'TANGGAL', 'FOTO_URL', 'DRIVE_FILE_ID', 'URUTAN', 'AKTIF', 'CREATED_AT'
  ]);
  var rows = sheetToObjects_('GALERI');
  var id = payload.idGaleri ? String(payload.idGaleri).trim() : '';
  var target = null;
  if (id) {
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].ID_GALERI === id) { target = rows[i]; break; }
    }
  }
  var now = new Date().toISOString();
  var finalId = target ? target.ID_GALERI : ('GLR-' + Date.now());
  var media = {
    url: String(payload.fotoUrl !== undefined ? payload.fotoUrl : (target ? target.FOTO_URL : '')),
    fileId: String(payload.driveFileId !== undefined ? payload.driveFileId : (target ? target.DRIVE_FILE_ID : ''))
  };
  if (payload.imageBase64 && String(payload.imageBase64).indexOf('data:image/') === 0) {
    media = saveBerandaImageToDriveGas_(payload.imageBase64, 'galeri_' + finalId, 1200);
  }
  var rowVals = [
    finalId,
    String(payload.judul || (target ? target.JUDUL : '')).trim(),
    String(payload.keterangan !== undefined ? payload.keterangan : (target ? target.KETERANGAN : '')).trim(),
    String(payload.tanggal || (target ? target.TANGGAL : now.slice(0, 10))).trim(),
    media.url,
    media.fileId,
    Number(payload.urutan) || (target ? Number(target.URUTAN) : (rows.length + 1)),
    payload.aktif !== false,
    target ? target.CREATED_AT : now
  ];
  if (target) {
    sh.getRange(target._rowIndex, 1, 1, rowVals.length).setValues([rowVals]);
    logActivity_(actor, 'BERANDA_UPDATE_GALERI', finalId, 'Memperbarui galeri: ' + rowVals[1]);
  } else {
    sh.appendRow(rowVals);
    logActivity_(actor, 'BERANDA_CREATE_GALERI', finalId, 'Menambah foto galeri: ' + rowVals[1]);
  }
  return { ok: true, idGaleri: finalId };
}

function deleteBerandaGaleri(idGaleri, token) {
  var actor = verifyTokenAndRole_(token, ['SUPER_ADMIN']);
  var sh = ensureBerandaSheetGas_('GALERI', [
    'ID_GALERI', 'JUDUL', 'KETERANGAN', 'TANGGAL', 'FOTO_URL', 'DRIVE_FILE_ID', 'URUTAN', 'AKTIF', 'CREATED_AT'
  ]);
  var rows = sheetToObjects_('GALERI');
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].ID_GALERI === idGaleri) {
      sh.deleteRow(rows[i]._rowIndex);
      logActivity_(actor, 'BERANDA_DELETE_GALERI', idGaleri, 'Menghapus foto galeri: ' + rows[i].JUDUL);
      return { ok: true };
    }
  }
  throw new Error('Item galeri tidak ditemukan.');
}

function saveBerandaFooter(payload, token) {
  verifyTokenAndRole_(token, ['SUPER_ADMIN']);
  saveSettings({
    settings: [
      { KUNCI: 'FOOTER_NAMA_KANTOR', NILAI: String(payload.namaKantor || 'Balai Kelurahan Ampel').trim() },
      { KUNCI: 'FOOTER_ALAMAT', NILAI: String(payload.alamat || '').trim() },
      { KUNCI: 'FOOTER_TELEPON', NILAI: String(payload.telepon || '').trim() },
      { KUNCI: 'FOOTER_EMAIL', NILAI: String(payload.email || '').trim() },
      { KUNCI: 'FOOTER_JAM_LAYANAN', NILAI: String(payload.jamLayanan || '').trim() }
    ]
  }, token);
  return { ok: true, footer: buildBerandaFooterGas_() };
}

// --- 10. CONTOH FILE & BLANGKO LAYANAN (UPLOAD SUPER ADMIN -> UNDUH WARGA/PUBLIK) ---
var CONTOH_FILE_HEADERS_ = [
  'ID_FILE', 'ID_LAYANAN', 'NAMA_LAYANAN', 'JUDUL_FILE', 'KETERANGAN',
  'NAMA_FILE_ASLI', 'MIME_TYPE', 'UKURAN_BYTES', 'FILE_URL', 'PREVIEW_URL',
  'DRIVE_FILE_ID', 'URUTAN', 'AKTIF', 'CREATED_AT', 'UPDATED_AT', 'UPLOADED_BY'
];

function getTemplateFilesDriveFolder_() {
  var root = getRootDriveFolder_();
  var subIt = root.getFoldersByName('08_CONTOH_FILE_LAYANAN');
  var folder = subIt.hasNext() ? subIt.next() : root.createFolder('08_CONTOH_FILE_LAYANAN');
  try {
    folder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (ignore) {}
  return folder;
}

function saveTemplateFileToDriveGas_(rawInput, fileName, mimeType) {
  var raw = String(rawInput || '').trim();
  if (!raw) throw new Error('Berkas contoh atau tautan file belum dipilih.');
  if (raw.indexOf('data:') !== 0 && /^https?:\/\//i.test(raw)) {
    return {
      fileUrl: raw,
      previewUrl: raw,
      driveFileId: '',
      fileName: fileName || 'Tautan Eksternal',
      mimeType: mimeType || 'application/octet-stream',
      sizeBytes: 0
    };
  }
  var match = raw.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) throw new Error('Format file base64 tidak valid.');
  var resolvedMime = match[1] || mimeType || 'application/octet-stream';
  var bytes = Utilities.base64Decode(match[2]);
  var safeName = String(fileName || ('contoh_file_' + Date.now())).replace(/[^A-Za-z0-9._-]/g, '_');
  var blob = Utilities.newBlob(bytes, resolvedMime, safeName);
  var folder = getTemplateFilesDriveFolder_();
  var file = folder.createFile(blob);
  trySetSharing_(file, DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  var fileId = file.getId();
  return {
    fileUrl: 'https://drive.google.com/uc?export=download&id=' + fileId,
    previewUrl: 'https://drive.google.com/file/d/' + fileId + '/view',
    driveFileId: fileId,
    fileName: fileName || safeName,
    mimeType: resolvedMime,
    sizeBytes: bytes.length
  };
}

function getPublicTemplateFiles() {
  var rows = readBerandaRowsGas_('CONTOH_FILE', CONTOH_FILE_HEADERS_)
    .filter(function(f) {
      return String(f.AKTIF) === '' || isTrueFlag_(f.AKTIF);
    })
    .sort(function(a, b) {
      return (Number(a.URUTAN) || 99) - (Number(b.URUTAN) || 99);
    });
  return { files: rows };
}

function getAdminTemplateFiles(token) {
  verifyTokenAndRole_(token, ['SUPER_ADMIN']);
  var rows = readBerandaRowsGas_('CONTOH_FILE', CONTOH_FILE_HEADERS_)
    .sort(function(a, b) {
      return (Number(a.URUTAN) || 99) - (Number(b.URUTAN) || 99);
    });
  return { files: rows };
}

function saveTemplateFile(payload, token) {
  var actor = verifyTokenAndRole_(token, ['SUPER_ADMIN']);
  var sh = ensureBerandaSheetGas_('CONTOH_FILE', CONTOH_FILE_HEADERS_);
  var rows = sheetToObjects_('CONTOH_FILE');
  var id = payload.idFile ? String(payload.idFile).trim() : '';
  var target = null;
  if (id) {
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].ID_FILE === id) { target = rows[i]; break; }
    }
  }
  var judulFile = String(payload.judulFile !== undefined ? payload.judulFile : (target ? target.JUDUL_FILE : '')).trim();
  if (judulFile.length < 2) {
    throw new Error('Judul contoh file wajib diisi.');
  }
  var idLayanan = String(payload.idLayanan !== undefined ? payload.idLayanan : (target ? target.ID_LAYANAN : 'UMUM')).trim() || 'UMUM';
  var namaLayanan = idLayanan === 'UMUM'
    ? 'Semua Layanan / Umum'
    : String(payload.namaLayanan !== undefined ? payload.namaLayanan : (target ? target.NAMA_LAYANAN : idLayanan)).trim();

  var fileUrl = String(payload.fileUrl !== undefined ? payload.fileUrl : (target ? target.FILE_URL : '')).trim();
  var previewUrl = String(payload.previewUrl !== undefined ? payload.previewUrl : (target ? target.PREVIEW_URL : fileUrl)).trim();
  var driveFileId = String(payload.driveFileId !== undefined ? payload.driveFileId : (target ? target.DRIVE_FILE_ID : '')).trim();
  var namaFileAsli = String(payload.fileName !== undefined ? payload.fileName : (target ? target.NAMA_FILE_ASLI : judulFile)).trim();
  var mimeType = String(payload.mimeType !== undefined ? payload.mimeType : (target ? target.MIME_TYPE : 'application/octet-stream')).trim();
  var ukuranBytes = Number(payload.sizeBytes !== undefined ? payload.sizeBytes : (target ? target.UKURAN_BYTES : 0)) || 0;

  if (payload.fileBase64 && String(payload.fileBase64).trim()) {
    var saved = saveTemplateFileToDriveGas_(payload.fileBase64, String(payload.fileName || judulFile), String(payload.mimeType || ''));
    fileUrl = saved.fileUrl;
    previewUrl = saved.previewUrl;
    driveFileId = saved.driveFileId;
    namaFileAsli = saved.fileName;
    mimeType = saved.mimeType;
    ukuranBytes = saved.sizeBytes;
  }
  if (!fileUrl) {
    throw new Error('Pilih file untuk diunggah atau isi tautan file.');
  }

  var now = new Date().toISOString();
  var finalId = target ? target.ID_FILE : ('FILE-' + Date.now());
  var rowVals = [
    finalId,
    idLayanan,
    namaLayanan,
    judulFile,
    String(payload.keterangan !== undefined ? payload.keterangan : (target ? target.KETERANGAN : '')).trim(),
    namaFileAsli,
    mimeType,
    ukuranBytes,
    fileUrl,
    previewUrl || fileUrl,
    driveFileId,
    Number(payload.urutan) || (target ? Number(target.URUTAN) : (rows.length + 1)),
    payload.aktif !== false,
    target ? target.CREATED_AT : now,
    now,
    actor.NAMA_LENGKAP
  ];

  if (target) {
    sh.getRange(target._rowIndex, 1, 1, rowVals.length).setValues([rowVals]);
    logActivity_(actor, 'TEMPLATE_FILE_UPDATE', finalId, 'Memperbarui contoh file: ' + judulFile);
  } else {
    sh.appendRow(rowVals);
    logActivity_(actor, 'TEMPLATE_FILE_CREATE', finalId, 'Mengunggah contoh file: ' + judulFile);
  }
  return {
    ok: true,
    file: {
      ID_FILE: rowVals[0], ID_LAYANAN: rowVals[1], NAMA_LAYANAN: rowVals[2],
      JUDUL_FILE: rowVals[3], KETERANGAN: rowVals[4], NAMA_FILE_ASLI: rowVals[5],
      MIME_TYPE: rowVals[6], UKURAN_BYTES: rowVals[7], FILE_URL: rowVals[8],
      PREVIEW_URL: rowVals[9], DRIVE_FILE_ID: rowVals[10], URUTAN: rowVals[11],
      AKTIF: rowVals[12], CREATED_AT: rowVals[13], UPDATED_AT: rowVals[14], UPLOADED_BY: rowVals[15]
    }
  };
}

function deleteTemplateFile(idFile, token) {
  var actor = verifyTokenAndRole_(token, ['SUPER_ADMIN']);
  var sh = ensureBerandaSheetGas_('CONTOH_FILE', CONTOH_FILE_HEADERS_);
  var rows = sheetToObjects_('CONTOH_FILE');
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].ID_FILE === idFile) {
      sh.deleteRow(rows[i]._rowIndex);
      logActivity_(actor, 'TEMPLATE_FILE_DELETE', idFile, 'Menghapus contoh file: ' + rows[i].JUDUL_FILE);
      return { ok: true };
    }
  }
  throw new Error('Contoh file tidak ditemukan.');
}

function transformSikeluargamiskinHtmlGas_(rawHtml) {
  var html = String(rawHtml || '');
  if (!html) return '';
  if (/<head[^>]*>/i.test(html) && !/<base\s/i.test(html)) {
    html = html.replace(
      /<head([^>]*)>/i,
      '<head$1>\n  <base href="https://sikeluargamiskin.surabaya.go.id/">'
    );
  }
  html = html.replace(
    /var\s+html5QrcodeScanner\s*=\s*new\s+Html5QrcodeScanner\([\s\S]*?html5QrcodeScanner\.render\(onScanSuccess\);/i,
    'try { var html5QrcodeScanner = new Html5QrcodeScanner("qr-reader", { fps: 10, qrbox: 250 }); html5QrcodeScanner.render(onScanSuccess); } catch (e) {}'
  );
  html = html.replace(
    /<script\b[^>]*google\.com\/recaptcha\/api\.js[^>]*>\s*<\/script>/gi,
    ''
  );
  html = html.replace(
    /<div\b[^>]*class=["'][^"']*g-recaptcha[^"']*["'][^>]*>\s*<\/div>/gi,
    '<div style="width:100%;max-width:304px;padding:12px 14px;border-radius:4px;background:#f9f9f9;border:1px solid #d3d3d3;color:#334155;font-size:12px;line-height:1.45;text-align:left;box-sizing:border-box;display:flex;align-items:flex-start;gap:10px;box-shadow:0 1px 2px rgba(0,0,0,0.05);"><span aria-hidden="true" style="width:20px;height:20px;border-radius:50%;background:#e0f2fe;color:#0369a1;display:inline-flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;flex-shrink:0;margin-top:1px;">i</span><div style="flex:1;min-width:0;"><div style="font-weight:700;color:#0f172a;margin-bottom:2px;">Verifikasi reCAPTCHA</div><div style="color:#475569;">reCAPTCHA Pemkot Surabaya hanya aktif di situs resmi. Klik <b>Cari</b> untuk cek atau menyalin NIK lalu lanjut verifikasi di situs resmi.</div><a href="https://sikeluargamiskin.surabaya.go.id/" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin-top:6px;font-weight:700;color:#4f46e5;text-decoration:underline;">Buka sikeluargamiskin.surabaya.go.id ↗</a></div></div>'
  );
  var bridgeScript = [
    '<script>',
    '(function(){',
    '  function activateGakinTab(){',
    '    try{',
    '      if(window.jQuery && window.jQuery("#tabs-icons-text-2-tab").length){ window.jQuery("#tabs-icons-text-2-tab").tab("show"); }',
    '      else { var t1=document.getElementById("tabs-icons-text-1-tab"),t2=document.getElementById("tabs-icons-text-2-tab"),p1=document.getElementById("tabs-icons-text-1"),p2=document.getElementById("tabs-icons-text-2"); if(t1)t1.classList.remove("active"); if(t2)t2.classList.add("active"); if(p1)p1.classList.remove("active","show"); if(p2)p2.classList.add("active","show"); }',
    '    }catch(e){}',
    '  }',
    '  if(document.readyState==="loading"){ document.addEventListener("DOMContentLoaded", activateGakinTab); } else { activateGakinTab(); }',
    '  function setLoadingState(loading){',
    '    var preloadEls=document.getElementsByClassName("preload1");',
    '    for(var i=0;i<preloadEls.length;i++){ preloadEls[i].style.display=loading?"block":"none"; }',
    '    var form=document.getElementById("form-cek-gakin");',
    '    if(form){ var btn=form.querySelector("button[type=submit]"); if(btn) btn.disabled=!!loading; }',
    '  }',
    '  function renderSafeMessage(container, rawMsg){',
    '    while(container.firstChild){ container.removeChild(container.firstChild); }',
    '    var text=String(rawMsg||"").replace(/\\\\\\//g,"/");',
    '    var regex=/<b>([\\s\\S]*?)<\\/b>|<[^>]+>/gi, lastIdx=0, m;',
    '    while((m=regex.exec(text))!==null){',
    '      if(m.index>lastIdx){ container.appendChild(document.createTextNode(text.slice(lastIdx,m.index))); }',
    '      if(typeof m[1]==="string"){ var b=document.createElement("b"); b.textContent=m[1].replace(/<[^>]+>/g,""); container.appendChild(b); }',
    '      lastIdx=regex.lastIndex;',
    '    }',
    '    if(lastIdx<text.length){ container.appendChild(document.createTextNode(text.slice(lastIdx))); }',
    '  }',
    '  function renderCaptchaFallback(container, message, copied){',
    '    while(container.firstChild){ container.removeChild(container.firstChild); }',
    '    var t=document.createElement("div"); t.style.fontWeight="700"; t.style.marginBottom="4px";',
    '    t.textContent=copied?"NIK tersalin - lanjut verifikasi di situs resmi":"Verifikasi reCAPTCHA diperlukan di situs resmi";',
    '    container.appendChild(t);',
    '    var b=document.createElement("div"); b.style.fontSize="13px"; b.style.lineHeight="1.45";',
    '    b.textContent=String(message||"Selesaikan verifikasi CAPTCHA terlebih dahulu di situs resmi sikeluargamiskin.surabaya.go.id.")+(copied?" NIK 16 digit Anda sudah disalin otomatis ke papan klip.":"");',
    '    container.appendChild(b);',
    '    var a=document.createElement("a"); a.href="https://sikeluargamiskin.surabaya.go.id/"; a.target="_blank"; a.rel="noopener noreferrer";',
    '    a.textContent="Buka sikeluargamiskin.surabaya.go.id";',
    '    a.style.cssText="display:inline-block;margin-top:10px;padding:8px 14px;border-radius:6px;background:#0B6E4F;color:#fff;font-weight:700;font-size:13px;text-decoration:none;";',
    '    container.appendChild(a);',
    '  }',
    '  window.cekGAKIN=function(){',
    '    var nikInput=document.getElementById("nik");',
    '    var nik=nikInput?String(nikInput.value||"").replace(/[^0-9]/g,"").slice(0,16):"";',
    '    if(nikInput&&nikInput.value!==nik)nikInput.value=nik;',
    '    var viewEl=document.getElementById("viewdata1");',
    '    if(viewEl)viewEl.style.display="none";',
    '    if(nik.length!==16){',
    '      if(viewEl){ viewEl.className="alert alert-danger mt-3 mb-0"; viewEl.textContent="NIK harus terdiri dari tepat 16 digit angka."; viewEl.style.display="block"; }',
    '      else if(window.Toast && typeof window.Toast.fire==="function"){ window.Toast.fire({icon:"error",title:"NIK harus terdiri dari 16 digit angka."}); }',
    '      return;',
    '    }',
    '    setLoadingState(true);',
    '    window.parent.postMessage({type:"SIKELUARGAMISKIN_CEK_NIK",nik:nik},"*");',
    '  };',
    '  function bindFormInterceptor(){',
    '    var form=document.getElementById("form-cek-gakin");',
    '    if(form&&!form.__siwargaBound){ form.__siwargaBound=true; form.addEventListener("submit",function(ev){ ev.preventDefault(); ev.stopImmediatePropagation(); window.cekGAKIN(); },true); }',
    '  }',
    '  if(document.readyState==="loading"){ document.addEventListener("DOMContentLoaded",bindFormInterceptor); } else { bindFormInterceptor(); }',
    '  var nikField=document.getElementById("nik");',
    '  if(nikField){ nikField.addEventListener("keydown",function(ev){ if(ev.key==="Enter"){ ev.preventDefault(); ev.stopImmediatePropagation(); window.cekGAKIN(); } },true); }',
    '  window.addEventListener("message",function(ev){',
    '    var payload=ev&&ev.data?ev.data:null;',
    '    if(!payload||payload.type!=="SIKELUARGAMISKIN_CEK_RESULT")return;',
    '    setLoadingState(false);',
    '    var viewEl=document.getElementById("viewdata1");',
    '    if(!viewEl)return;',
    '    if(payload.requiresCaptcha){',
    '      viewEl.className="alert alert-warning mt-3 mb-0"; viewEl.style.color="#7c2d12"; viewEl.style.backgroundColor="#fff7ed"; viewEl.style.borderColor="#fed7aa";',
    '      renderCaptchaFallback(viewEl, payload.message||payload.error, !!payload.copiedNik);',
    '      viewEl.style.display="block"; return;',
    '    }',
    '    viewEl.style.color=""; viewEl.style.backgroundColor=""; viewEl.style.borderColor="";',
    '    viewEl.className=(payload.status?"alert alert-success":"alert alert-danger")+" mt-3 mb-0";',
    '    renderSafeMessage(viewEl, payload.message||payload.error||"Tidak ada respons dari server.");',
    '    viewEl.style.display="block";',
    '  });',
    '})();',
    '</script>'
  ].join('\n');
  if (/<\/body>/i.test(html)) {
    return html.replace(/<\/body>/i, bridgeScript + '\n</body>');
  }
  return html + bridgeScript;
}

var SKM_BASE_ = 'https://sikeluargamiskin.surabaya.go.id/';
var SKM_HOST_ = 'sikeluargamiskin.surabaya.go.id';
var SKM_MAX_ASSET_BYTES_ = 2500000;
var SKM_CACHE_KEY_ = 'SKM_HTML_V3';

/** Resolusi URL sederhana (GAS tidak punya kelas URL). */
function skmResolveUrl_(ref, baseUrl) {
  var val = String(ref || '').trim().replace(/^['"]|['"]$/g, '');
  if (!val || /^(data:|blob:|javascript:|#|about:)/i.test(val)) return val;
  if (/^\/\//.test(val)) val = 'https:' + val;
  if (/^https?:\/\//i.test(val)) {
    return val.replace(/^http:\/\/sikeluargamiskin\.surabaya\.go\.id/i, 'https://' + SKM_HOST_);
  }
  var base = String(baseUrl || SKM_BASE_);
  var originMatch = base.match(/^(https?:\/\/[^\/]+)/i);
  var origin = originMatch ? originMatch[1] : 'https://' + SKM_HOST_;
  var path;
  if (val.charAt(0) === '/') {
    path = val;
  } else {
    var basePath = base.replace(/^https?:\/\/[^\/]+/i, '').split('?')[0].split('#')[0];
    basePath = basePath.substring(0, basePath.lastIndexOf('/') + 1) || '/';
    path = basePath + val;
  }
  var qIdx = path.search(/[?#]/);
  var tail = qIdx >= 0 ? path.substring(qIdx) : '';
  var parts = (qIdx >= 0 ? path.substring(0, qIdx) : path).split('/');
  var out = [];
  for (var i = 0; i < parts.length; i++) {
    if (parts[i] === '..') { if (out.length > 1) out.pop(); }
    else if (parts[i] !== '.') out.push(parts[i]);
  }
  return origin + out.join('/') + tail;
}

function skmIsHost_(url) {
  return /^https:\/\/sikeluargamiskin\.surabaya\.go\.id\//i.test(String(url || ''));
}

function skmIsLegacyFont_(url) {
  return /(\.eot|\.ttf|webfont\.svg|nucleo-icons\.svg)(\?|#|$)/i.test(String(url || ''));
}

function skmGuessMime_(url) {
  var ext = (String(url).split('?')[0].split('#')[0].split('.').pop() || '').toLowerCase();
  var map = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', svg: 'image/svg+xml',
    webp: 'image/webp', ico: 'image/x-icon', woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf',
    otf: 'font/otf', eot: 'application/vnd.ms-fontobject' };
  return map[ext] || 'application/octet-stream';
}

/** Ambil banyak aset sekaligus (paralel). store[url] = {text, dataUri}. */
function skmFetchAll_(urls, store) {
  var todo = [];
  for (var i = 0; i < urls.length; i++) {
    if (urls[i] && !store.hasOwnProperty(urls[i]) && todo.indexOf(urls[i]) < 0) todo.push(urls[i]);
  }
  if (!todo.length) return;
  var reqs = todo.map(function (u) {
    return { url: u, muteHttpExceptions: true, followRedirects: true,
      headers: { 'Referer': SKM_BASE_, 'User-Agent': 'Mozilla/5.0 (WARGA-AMPEL-Proxy)' } };
  });
  var resps = [];
  try { resps = UrlFetchApp.fetchAll(reqs); } catch (e) { resps = []; }
  for (var j = 0; j < todo.length; j++) {
    var r = resps[j];
    store[todo[j]] = null;
    if (!r || r.getResponseCode() < 200 || r.getResponseCode() >= 300) continue;
    var blob = r.getBlob();
    var bytes = blob.getBytes();
    if (bytes.length > SKM_MAX_ASSET_BYTES_) continue;
    var hdrs = r.getHeaders();
    var type = String(hdrs['Content-Type'] || hdrs['content-type'] || skmGuessMime_(todo[j])).split(';')[0].trim();
    store[todo[j]] = {
      text: r.getContentText('UTF-8'),
      dataUri: 'data:' + type + ';base64,' + Utilities.base64Encode(bytes)
    };
  }
}

/**
 * Sisipkan CSS/JS/gambar/font dari sikeluargamiskin.surabaya.go.id ke dalam
 * HTML, karena server asal menolak memuat aset untuk iframe srcDoc
 * (origin null / Referer domain lain) sehingga tampilan jadi polos.
 */
function skmInlineAssets_(rawHtml) {
  var html = String(rawHtml || '');
  if (!html) return '';
  html = html.replace(/http:\/\/sikeluargamiskin\.surabaya\.go\.id/gi, 'https://' + SKM_HOST_);
  if (/<head[^>]*>/i.test(html) && !/name=["']referrer["']/i.test(html)) {
    html = html.replace(/<head([^>]*)>/i, '<head$1>\n  <meta name="referrer" content="no-referrer">');
  }

  var linkRe = /<link\b[^>]*>/gi;
  var scriptRe = /<script\b([^>]*)\bsrc\s*=\s*["']([^"']+)["']([^>]*)>\s*<\/script>/gi;
  var imgRe = /(<img\b[^>]*\bsrc\s*=\s*)(["'])([^"']+)\2/gi;
  var urlRe = /url\(\s*(&quot;|['"]?)([^'")&]+)\1\s*\)/gi;
  var m, round1 = [], cssUrls = [];

  while ((m = linkRe.exec(html)) !== null) {
    if (!/rel\s*=\s*["']?stylesheet/i.test(m[0])) continue;
    var h = m[0].match(/href\s*=\s*["']([^"']+)["']/i);
    if (h) { var cu = skmResolveUrl_(h[1]); if (skmIsHost_(cu)) { round1.push(cu); cssUrls.push(cu); } }
  }
  while ((m = scriptRe.exec(html)) !== null) {
    var su = skmResolveUrl_(m[2]); if (skmIsHost_(su) && !/html5-qrcode/i.test(su)) round1.push(su);
  }
  while ((m = imgRe.exec(html)) !== null) {
    var iu = skmResolveUrl_(m[3]); if (skmIsHost_(iu)) round1.push(iu);
  }
  while ((m = urlRe.exec(html)) !== null) {
    var uu = skmResolveUrl_(m[2]); if (skmIsHost_(uu) && !skmIsLegacyFont_(uu)) round1.push(uu);
  }

  var store = {};
  skmFetchAll_(round1, store);

  // Putaran 2: font woff2/woff & gambar yang dirujuk dari dalam CSS
  var round2 = [];
  var cssUrlRe = /url\(\s*(['"]?)([^'")]+)\1\s*\)/gi;
  for (var c = 0; c < cssUrls.length; c++) {
    var cssAsset = store[cssUrls[c]];
    if (!cssAsset) continue;
    var mm;
    cssUrlRe.lastIndex = 0;
    while ((mm = cssUrlRe.exec(cssAsset.text)) !== null) {
      var ru = skmResolveUrl_(mm[2], cssUrls[c]);
      if (skmIsHost_(ru) && !skmIsLegacyFont_(ru)) round2.push(ru);
    }
  }
  skmFetchAll_(round2, store);

  var seenStyles = {};
  html = html.replace(linkRe, function (tag) {
    if (!/rel\s*=\s*["']?stylesheet/i.test(tag)) return tag;
    var hm = tag.match(/href\s*=\s*["']([^"']+)["']/i);
    if (!hm) return tag;
    var abs = skmResolveUrl_(hm[1]);
    if (seenStyles[abs]) return '';
    seenStyles[abs] = true;
    if (!skmIsHost_(abs)) return tag.replace(/\s(integrity|crossorigin)(=["'][^"']*["'])?/gi, '');
    var asset = store[abs];
    if (!asset) return tag;
    var css = asset.text.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, function (_m, _q, ref) {
      var a = skmResolveUrl_(ref, abs);
      if (/^data:/i.test(a)) return 'url("' + a + '")';
      if (skmIsHost_(a) && !skmIsLegacyFont_(a) && store[a]) return 'url("' + store[a].dataUri + '")';
      return 'url("' + a + '")';
    });
    return '<style data-src="' + abs + '">\n' + css.replace(/<\/style/gi, '<\\/style') + '\n</style>';
  });

  html = html.replace(scriptRe, function (tag, pre, src, post) {
    var abs = skmResolveUrl_(src);
    if (/html5-qrcode/i.test(abs)) return '';
    if (!skmIsHost_(abs)) return tag.replace(/\s(integrity|crossorigin)(=["'][^"']*["'])?/gi, '');
    var asset = store[abs];
    if (!asset) return tag;
    var attrs = (pre + ' ' + post).replace(/\s(defer|async|integrity|crossorigin)(=["'][^"']*["'])?/gi, '').trim();
    return '<script' + (attrs ? ' ' + attrs : '') + ' data-src="' + abs + '">\n' +
      asset.text.replace(/<\/script/gi, '<\\/script') + '\n</script>';
  });

  html = html.replace(imgRe, function (_m, pre, q, src) {
    var abs = skmResolveUrl_(src);
    if (skmIsHost_(abs) && store[abs]) return pre + q + store[abs].dataUri + q;
    return pre + q + abs + q;
  });

  html = html.replace(urlRe, function (whole, _q, ref) {
    if (/^data:/i.test(ref)) return whole;
    var abs = skmResolveUrl_(ref);
    if (skmIsHost_(abs) && !skmIsLegacyFont_(abs) && store[abs]) return "url('" + store[abs].dataUri + "')";
    return "url('" + abs + "')";
  });

  return html;
}

/** Cache HTML hasil olahan (dipecah per 90KB karena batas CacheService 100KB). */
function skmCacheGet_() {
  try {
    var cache = CacheService.getScriptCache();
    var meta = cache.get(SKM_CACHE_KEY_ + '_n');
    if (!meta) return '';
    var n = parseInt(meta, 10), keys = [];
    for (var i = 0; i < n; i++) keys.push(SKM_CACHE_KEY_ + '_' + i);
    var got = cache.getAll(keys), out = '';
    for (var k = 0; k < n; k++) {
      if (got[keys[k]] == null) return '';
      out += got[keys[k]];
    }
    return out;
  } catch (e) { return ''; }
}

function skmCachePut_(html) {
  try {
    var size = 90000, obj = {}, n = Math.ceil(html.length / size);
    if (n > 200) return;
    for (var i = 0; i < n; i++) obj[SKM_CACHE_KEY_ + '_' + i] = html.substring(i * size, (i + 1) * size);
    obj[SKM_CACHE_KEY_ + '_n'] = String(n);
    CacheService.getScriptCache().putAll(obj, 21600); // 6 jam
  } catch (e) {}
}

function getSikeluargamiskinHtml() {
  var cached = skmCacheGet_();
  if (cached) return { html: cached };
  var resp = UrlFetchApp.fetch(SKM_BASE_, {
    muteHttpExceptions: true,
    followRedirects: true
  });
  var code = resp.getResponseCode();
  if (code < 200 || code >= 300) {
    throw new Error('Gagal mengambil halaman sikeluargamiskin.surabaya.go.id (HTTP ' + code + ').');
  }
  var inlined;
  try {
    inlined = skmInlineAssets_(resp.getContentText());
  } catch (e) {
    inlined = resp.getContentText();
  }
  var finalHtml = transformSikeluargamiskinHtmlGas_(inlined);
  skmCachePut_(finalHtml);
  return { html: finalHtml };
}

function cekGakin(payload) {
  var nik = String((payload && payload.nik) || '').trim();
  if (!/^\d{8,20}$/.test(nik)) {
    throw new Error('Masukkan NIK yang valid (8 sampai 20 digit angka).');
  }
  var initResp = UrlFetchApp.fetch('https://sikeluargamiskin.surabaya.go.id/', {
    muteHttpExceptions: true,
    followRedirects: true
  });
  if (initResp.getResponseCode() < 200 || initResp.getResponseCode() >= 300) {
    throw new Error('Gagal menghubungi server sikeluargamiskin.surabaya.go.id.');
  }
  var initHtml = initResp.getContentText();
  var inputTokenMatch = initHtml.match(/name=["']_token["'][^>]*value=["']([^"']+)["']/i);
  var jsTokenMatch = initHtml.match(/_token\s*:\s*['"]([^'"]+)['"]/);
  var csrfToken = (inputTokenMatch && inputTokenMatch[1]) || (jsTokenMatch && jsTokenMatch[1]) || '';
  var allHeaders = initResp.getAllHeaders();
  var rawCookies = allHeaders['Set-Cookie'] || allHeaders['set-cookie'] || [];
  if (!Array.isArray(rawCookies)) rawCookies = [String(rawCookies)];
  var cookiePairs = [];
  for (var i = 0; i < rawCookies.length; i++) {
    var part = String(rawCookies[i] || '').split(';')[0].trim();
    if (part) cookiePairs.push(part);
  }
  var postHeaders = {
    'X-Requested-With': 'XMLHttpRequest',
    'Accept': 'application/json',
    'Referer': 'https://sikeluargamiskin.surabaya.go.id/'
  };
  if (cookiePairs.length > 0) {
    postHeaders['Cookie'] = cookiePairs.join('; ');
  }
  var checkResp = UrlFetchApp.fetch('https://sikeluargamiskin.surabaya.go.id/get-gakin', {
    method: 'post',
    headers: postHeaders,
    payload: {
      nik: nik,
      _token: csrfToken
    },
    muteHttpExceptions: true
  });
  var parsed = JSON.parse(checkResp.getContentText() || '{}');
  var errors = parsed && parsed.errors ? parsed.errors : {};
  var captchaErr = errors['g-recaptcha-response'] && errors['g-recaptcha-response'][0];
  if (checkResp.getResponseCode() === 422 || captchaErr) {
    var msg = captchaErr || (errors.nik && errors.nik[0]) || parsed.message || 'Selesaikan verifikasi CAPTCHA terlebih dahulu di situs resmi.';
    return {
      status: 0,
      message: String(msg),
      requiresCaptcha: Boolean(captchaErr) || /captcha/i.test(String(msg)),
      officialUrl: SKM_BASE_
    };
  }
  return {
    status: parsed.status || 0,
    message: String(parsed.message || '')
  };
}



