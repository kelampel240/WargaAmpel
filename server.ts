import express, { NextFunction, Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  buildCsvExport,
  canUserTrackReport,
  computeDashboardStats,
  filterReportsForCitizenDashboard,
  maskKk,
  maskNik,
  sanitizeReportForCitizenTracking,
  sortCitizenReportsNewestFirst,
  validateDynamicFormFields,
  validateEvidenceFile,
  validateFollowUpUpdate,
  verifyCitizenTrackingAccess,
} from './src/shared/siwargaLogic';
import {
  computeAdminOrgSummary,
  extractOrgDisplaySettings,
  inferTpPkkPokja,
  normalizeIndonesianPhone,
  OrgEntityType,
  sanitizePublicOrgData,
  validateOrgInput,
} from './src/shared/orgLogic';
import {
  SIKELUARGAMISKIN_URL,
  transformSikeluargamiskinHtml,
  inlineSikeluargamiskinAssets,
  createNodeAssetFetcher,
} from './src/shared/sikeluargamiskin';
import {
  BerandaFooterInfo,
  EvidenceType,
  EvidenceVisibility,
  FORM_FIELD_TYPES,
  PROGRAM_STATUS_OPTIONS,
  ProgramStatus,
  PublicAdminUser,
  PublicUserSession,
  REPORT_STATUSES,
  ReportStatus,
  SERVICE_GROUPS,
  SheetBanner,
  SheetBuktiDokumen,
  SheetContohFile,
  SheetGaleri,
  SheetKategoriLayanan,
  SheetKonfigurasiForm,
  SheetLaporan,
  SheetProgram,
  SheetUser,
  SiwargaDatabase,
  UserRole,
} from './src/shared/types';
import {
  generateAtomicTicket,
  hashPassword,
  hashSensitiveId,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from './src/server/cryptoUtils';
import {
  appendActivityLog,
  DRIVE_ROOT_DIR,
  DRIVE_SUBFOLDERS,
  ensureDriveStructure,
  ensureTicketFolder,
  extractReportSectionItems,
  getSettingValue,
  loadDatabase,
  sanitizeReportSectionItemsList,
  saveDatabase,
  setSettingValue,
  ticketLock,
} from './src/server/store';

interface AuthedRequest extends Request {
  sessionUser?: PublicUserSession;
}

const PORT = Number(process.env.PORT || 3000);
const STAFF_ROLES: UserRole[] = ['PETUGAS', 'OPERATOR', 'KEPALA_DESA', 'SUPER_ADMIN'];

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  const qToken = typeof req.query.token === 'string' ? req.query.token : null;
  return qToken;
}

function buildPublicSessionUser(db: SiwargaDatabase, user: SheetUser): PublicUserSession {
  const wargaProfile = db.WARGA.find((w) => w.ID_USER === user.ID_USER);
  return {
    idUser: user.ID_USER,
    username: user.USERNAME,
    namaLengkap: user.NAMA_LENGKAP,
    role: user.ROLE,
    noHp: normalizeIndonesianPhone(user.NO_HP) || user.NO_HP,
    statusAkun: user.STATUS_AKUN,
    idWarga: wargaProfile?.ID_WARGA,
    nikMasked: wargaProfile?.NIK_MASKED,
    tanggalLahir: wargaProfile?.TANGGAL_LAHIR,
    rtRw: wargaProfile?.RT_RW,
    alamat: wargaProfile?.ALAMAT,
  };
}

function resolveLiveUserFromToken(token: string): PublicUserSession | null {
  const tokenUser = verifySessionToken(token);
  if (!tokenUser) return null;
  const db = loadDatabase();
  const dbUser = db.USERS.find((u) => u.ID_USER === tokenUser.idUser);
  if (!dbUser) return tokenUser;
  if (dbUser.STATUS_AKUN === 'NONAKTIF') return null;
  return buildPublicSessionUser(db, dbUser);
}

function optionalAuth(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (token) {
    const user = resolveLiveUserFromToken(token);
    if (user) req.sessionUser = user;
  }
  next();
}

function requireAuth(allowedRoles?: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    const token = extractBearerToken(req);
    if (!token) {
      return res.status(401).json({ error: 'Sesi login diperlukan. Silakan masuk terlebih dahulu.' });
    }
    const user = resolveLiveUserFromToken(token);
    if (!user) {
      return res.status(401).json({ error: 'Sesi login tidak valid, dinonaktifkan, atau telah kedaluwarsa.' });
    }
    if (allowedRoles && !allowedRoles.includes(user.role)) {
      return res.status(403).json({ error: 'Anda tidak memiliki hak akses untuk fitur ini.' });
    }
    req.sessionUser = user;
    next();
  };
}

function parseBase64Upload(dataUrlOrBase64: string): Buffer {
  const commaIdx = dataUrlOrBase64.indexOf(',');
  const clean = commaIdx >= 0 ? dataUrlOrBase64.slice(commaIdx + 1) : dataUrlOrBase64;
  return Buffer.from(clean, 'base64');
}

async function forwardToGasIfEnabled(action: string, payload: unknown): Promise<void> {
  const db = loadDatabase();
  const enabled = getSettingValue(db, 'GAS_SYNC_ENABLED', 'false') === 'true';
  const gasUrl = getSettingValue(db, 'GAS_WEB_APP_URL', '').trim();
  if (!enabled || !gasUrl) return;
  try {
    await fetch(gasUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, payload }),
    });
  } catch (err) {
    console.warn('GAS sync skipped/failed:', err);
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  // Healthcheck
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'SIWARGA Kelurahan Ampel' });
  });

  // ===========================================================================
  // 1. AUTHENTICATION & CITIZEN REGISTRATION / VERIFICATION / RECOVERY
  // ===========================================================================
  app.post('/api/auth/login', (req, res) => {
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || typeof password !== 'string' || !username.trim() || !password) {
      return res.status(400).json({ error: 'Username/No. HP dan kata sandi wajib diisi.' });
    }
    const db = loadDatabase();
    const key = username.trim().toLowerCase();
    const normInputHp = normalizeIndonesianPhone(username);
    const user = db.USERS.find((u) => {
      const uname = String(u.USERNAME || '').trim().toLowerCase();
      const email = String(u.EMAIL || '').trim().toLowerCase();
      const hp = String(u.NO_HP || '').trim();
      const normUserHp = hp ? normalizeIndonesianPhone(hp) : '';
      return (
        (uname && uname === key) ||
        (email && email === key) ||
        (hp && hp === username.trim()) ||
        (normInputHp && normUserHp && normUserHp === normInputHp)
      );
    });
    if (!user || !verifyPassword(password, user.PASSWORD_HASH)) {
      return res.status(401).json({ error: 'Username/No. HP atau kata sandi salah.' });
    }
    if (user.STATUS_AKUN === 'NONAKTIF') {
      return res.status(403).json({ error: 'Akun ini dinonaktifkan. Hubungi Operator Kelurahan.' });
    }
    if (user.STATUS_AKUN === 'MENUNGGU_VERIFIKASI') {
      return res.status(403).json({ error: 'Akun menunggu verifikasi oleh Operator Kelurahan.' });
    }
    const sessionUser = buildPublicSessionUser(db, user);
    const token = signSessionToken(sessionUser);
    appendActivityLog(
      db,
      { idUser: user.ID_USER, nama: user.NAMA_LENGKAP, role: user.ROLE },
      'LOGIN',
      user.ID_USER,
      `${user.NAMA_LENGKAP} berhasil masuk ke WARGA AMPEL.`
    );
    saveDatabase(db);
    return res.json({ token, user: sessionUser });
  });

  app.post('/api/auth/register', (req, res) => {
    const { namaLengkap, nik, kk, tanggalLahir, alamat, rtRw, noHp, username, password } = req.body || {};
    if (
      typeof namaLengkap !== 'string' ||
      namaLengkap.trim().length < 3 ||
      typeof nik !== 'string' ||
      nik.replace(/\D/g, '').length !== 16 ||
      typeof noHp !== 'string' ||
      noHp.replace(/\D/g, '').length < 9 ||
      typeof tanggalLahir !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(tanggalLahir) ||
      typeof password !== 'string' ||
      password.length < 6
    ) {
      return res.status(400).json({
        error: 'Pastikan Nama lengkap, NIK (16 digit), Tanggal lahir, No. HP, dan kata sandi (min. 6 karakter) diisi dengan benar.',
      });
    }

    const db = loadDatabase();
    const cleanUsername = (typeof username === 'string' && username.trim()) || noHp.trim();
    const existsUser = db.USERS.find(
      (u) => u.USERNAME.toLowerCase() === cleanUsername.toLowerCase() || u.NO_HP === noHp.trim()
    );
    if (existsUser) {
      return res.status(409).json({ error: 'Username atau nomor HP sudah terdaftar.' });
    }

    const nikDigits = nik.replace(/\D/g, '');
    const kkDigits = typeof kk === 'string' ? kk.replace(/\D/g, '') : '';
    const nikHash = hashSensitiveId(nikDigits);
    const idUser = `USR-WRG-${Date.now()}`;
    const idWarga = `WRG-${Date.now()}`;
    const verificationCode = `AMP-${Math.floor(1000 + Math.random() * 9000)}`;
    const now = new Date().toISOString();

    db.USERS.push({
      ID_USER: idUser,
      USERNAME: cleanUsername,
      NAMA_LENGKAP: namaLengkap.trim(),
      EMAIL: `${cleanUsername}@warga.ampel.id`,
      NO_HP: noHp.trim(),
      PASSWORD_HASH: hashPassword(password),
      ROLE: 'WARGA',
      STATUS_AKUN: 'MENUNGGU_VERIFIKASI',
      KODE_VERIFIKASI: verificationCode,
      CREATED_AT: now,
    });

    db.WARGA.push({
      ID_WARGA: idWarga,
      ID_USER: idUser,
      NAMA_LENGKAP: namaLengkap.trim(),
      NIK_MASKED: maskNik(nikDigits),
      NIK_HASH: nikHash,
      KK_MASKED: kkDigits.length >= 10 ? maskKk(kkDigits) : '******',
      TANGGAL_LAHIR: tanggalLahir,
      ALAMAT: typeof alamat === 'string' ? alamat.trim() : 'Kelurahan Ampel',
      RT_RW: typeof rtRw === 'string' && rtRw.trim() ? rtRw.trim() : 'RT 01 / RW 01',
      NO_HP: noHp.trim(),
      STATUS_VERIFIKASI: 'MENUNGGU_VERIFIKASI',
      CREATED_AT: now,
    });

    appendActivityLog(
      db,
      { idUser, nama: namaLengkap.trim(), role: 'WARGA' },
      'REGISTER_WARGA',
      idWarga,
      `Pendaftaran warga baru (${maskNik(nikDigits)}) menunggu verifikasi.`
    );
    saveDatabase(db);

    return res.status(201).json({
      message: 'Pendaftaran berhasil. Gunakan kode verifikasi berikut untuk mengaktifkan akun Anda.',
      username: cleanUsername,
      kodeVerifikasi: verificationCode,
    });
  });

  app.post('/api/auth/verify', (req, res) => {
    const { username, kodeVerifikasi } = req.body || {};
    if (typeof username !== 'string' || typeof kodeVerifikasi !== 'string') {
      return res.status(400).json({ error: 'Username dan kode verifikasi wajib diisi.' });
    }
    const db = loadDatabase();
    const normInputHp = normalizeIndonesianPhone(username);
    const user = db.USERS.find(
      (u) =>
        u.USERNAME.toLowerCase() === username.trim().toLowerCase() ||
        u.NO_HP === username.trim() ||
        (normInputHp && normalizeIndonesianPhone(u.NO_HP) === normInputHp)
    );
    if (!user || user.KODE_VERIFIKASI !== kodeVerifikasi.trim().toUpperCase()) {
      return res.status(400).json({ error: 'Kode verifikasi tidak cocok.' });
    }
    user.STATUS_AKUN = 'AKTIF';
    const warga = db.WARGA.find((w) => w.ID_USER === user.ID_USER);
    if (warga) {
      warga.STATUS_VERIFIKASI = 'TERVERIFIKASI';
    }
    appendActivityLog(
      db,
      { idUser: user.ID_USER, nama: user.NAMA_LENGKAP, role: user.ROLE },
      'VERIFIKASI_WARGA',
      user.ID_USER,
      'Akun warga berhasil diverifikasi dengan kode verifikasi.'
    );
    saveDatabase(db);

    const sessionUser = buildPublicSessionUser(db, user);
    const token = signSessionToken(sessionUser);
    return res.json({ message: 'Akun berhasil diverifikasi.', token, user: sessionUser });
  });

  app.post('/api/auth/reset-password', (req, res) => {
    const { username, tanggalLahir, newPassword } = req.body || {};
    if (typeof username !== 'string' || typeof tanggalLahir !== 'string' || typeof newPassword !== 'string' || newPassword.length < 6) {
      return res.status(400).json({ error: 'Username/No. HP, tanggal lahir terdaftar, dan kata sandi baru (min. 6 karakter) wajib diisi.' });
    }
    const db = loadDatabase();
    const normResetHp = normalizeIndonesianPhone(username);
    const user = db.USERS.find(
      (u) =>
        u.USERNAME.toLowerCase() === username.trim().toLowerCase() ||
        u.NO_HP === username.trim() ||
        (normResetHp && normalizeIndonesianPhone(u.NO_HP) === normResetHp)
    );
    if (!user) {
      return res.status(404).json({ error: 'Akun tidak ditemukan.' });
    }
    const warga = db.WARGA.find((w) => w.ID_USER === user.ID_USER);
    if (user.ROLE === 'WARGA' && warga && warga.TANGGAL_LAHIR !== tanggalLahir.trim()) {
      return res.status(403).json({ error: 'Tanggal lahir tidak sesuai dengan data warga terdaftar.' });
    }
    user.PASSWORD_HASH = hashPassword(newPassword);
    appendActivityLog(
      db,
      { idUser: user.ID_USER, nama: user.NAMA_LENGKAP, role: user.ROLE },
      'RESET_PASSWORD',
      user.ID_USER,
      'Pengaturan ulang kata sandi berhasil dilakukan.'
    );
    saveDatabase(db);
    return res.json({ message: 'Kata sandi berhasil diperbarui. Silakan masuk kembali.' });
  });

  app.get('/api/auth/me', requireAuth(), (req: AuthedRequest, res) => {
    return res.json({ user: req.sessionUser });
  });

  // ===========================================================================
  // 2. PUBLIC CITIZEN PORTAL ENDPOINTS (SERVICES, ANNOUNCEMENTS, SUBMIT, TRACK)
  // ===========================================================================
  app.get('/api/public/role-accounts', (_req, res) => {
    const db = loadDatabase();
    const roleOrder: UserRole[] = ['SUPER_ADMIN', 'KEPALA_DESA', 'OPERATOR', 'PETUGAS', 'WARGA'];
    const accounts = roleOrder
      .map((role) => {
        const match =
          db.USERS.find((u) => u.ROLE === role && u.STATUS_AKUN === 'AKTIF') ||
          db.USERS.find((u) => u.ROLE === role);
        if (!match) return null;
        return {
          idUser: match.ID_USER,
          username: match.USERNAME,
          namaLengkap: match.NAMA_LENGKAP,
          role: match.ROLE,
        };
      })
      .filter(Boolean);
    return res.json({ accounts });
  });

  app.get('/api/public/services', (_req, res) => {
    const db = loadDatabase();
    const active = db.KATEGORI_LAYANAN.filter((s) => s.STATUS_AKTIF)
      .sort((a, b) => a.URUTAN - b.URUTAN)
      .map((s) => {
        const officer = db.PETUGAS.find((p) => p.ID_PETUGAS === s.ID_PETUGAS_PJ);
        return {
          ...s,
          NAMA_PETUGAS_PJ: officer?.NAMA_PETUGAS || s.NAMA_PETUGAS_PJ,
          fields: db.KONFIGURASI_FORM.filter((f) => f.ID_LAYANAN === s.ID_LAYANAN).sort(
            (a, b) => a.URUTAN - b.URUTAN
          ),
        };
      });
    const reportSectionItems = extractReportSectionItems(db.PENGATURAN);
    return res.json({
      services: active,
      groups: SERVICE_GROUPS,
      reportSections: reportSectionItems.map((item) => item.nama),
      reportSectionItems,
    });
  });

  app.get('/api/public/report-sections', (_req, res) => {
    const db = loadDatabase();
    const sectionItems = extractReportSectionItems(db.PENGATURAN);
    return res.json({
      sections: sectionItems.map((item) => item.nama),
      sectionItems,
    });
  });

  app.get('/api/public/announcements', (_req, res) => {
    const db = loadDatabase();
    const list = db.PENGUMUMAN.filter((p) => p.AKTIF).sort((a, b) =>
      b.TANGGAL_TERBIT.localeCompare(a.TANGGAL_TERBIT)
    );
    return res.json({ announcements: list });
  });

  const skmAssetFetcher = createNodeAssetFetcher();
  let skmHtmlCache: { html: string; expiresAt: number } | null = null;
  let skmInflight: Promise<string> | null = null;

  const getCachedOrFetchSkmHtml = async (): Promise<string> => {
    if (skmHtmlCache && Date.now() < skmHtmlCache.expiresAt) {
      return skmHtmlCache.html;
    }
    if (!skmInflight) {
      skmInflight = (async () => {
        const upstream = await fetch(SIKELUARGAMISKIN_URL, {
          headers: { 'User-Agent': 'Mozilla/5.0 (WARGA-AMPEL-Proxy)' },
          signal: AbortSignal.timeout(12000),
        });
        if (!upstream.ok) {
          throw new Error(`Situs sikeluargamiskin.surabaya.go.id merespons status ${upstream.status}.`);
        }
        const rawHtml = await upstream.text();
        const inlined = await inlineSikeluargamiskinAssets(rawHtml, skmAssetFetcher);
        const transformed = transformSikeluargamiskinHtml(inlined);
        skmHtmlCache = {
          html: transformed,
          expiresAt: Date.now() + 6 * 60 * 60 * 1000,
        };
        return transformed;
      })().finally(() => {
        skmInflight = null;
      });
    }
    return skmInflight;
  };

  app.get('/api/public/sikeluargamiskin/html', async (_req, res) => {
    try {
      const html = await getCachedOrFetchSkmHtml();
      return res.json({ html });
    } catch (err) {
      return res.status(502).json({
        error: (err as Error).message || 'Gagal mengambil tampilan sikeluargamiskin.surabaya.go.id.',
      });
    }
  });

  app.post('/api/public/sikeluargamiskin/cek', async (req, res) => {
    const nik = String(req.body?.nik || '').trim();
    if (!/^\d{8,20}$/.test(nik)) {
      return res.status(400).json({ error: 'Masukkan NIK yang valid (8 sampai 20 digit angka).' });
    }
    try {
      const initRes = await fetch(SIKELUARGAMISKIN_URL, {
        headers: { 'User-Agent': 'Mozilla/5.0 (WARGA-AMPEL-Proxy)' },
        signal: AbortSignal.timeout(12000),
      });
      if (!initRes.ok) {
        return res.status(502).json({ error: 'Gagal menghubungi server sikeluargamiskin.surabaya.go.id.' });
      }
      const initHtml = await initRes.text();
      const inputTokenMatch = initHtml.match(/name=["']_token["'][^>]*value=["']([^"']+)["']/i);
      const jsTokenMatch = initHtml.match(/_token\s*:\s*['"]([^'"]+)['"]/);
      const csrfToken = (inputTokenMatch && inputTokenMatch[1]) || (jsTokenMatch && jsTokenMatch[1]) || '';
      const rawSetCookies =
        typeof initRes.headers.getSetCookie === 'function'
          ? initRes.headers.getSetCookie()
          : (initRes.headers.get('set-cookie') ? [initRes.headers.get('set-cookie') as string] : []);
      const cookieHeader = rawSetCookies
        .map((c) => c.split(';')[0].trim())
        .filter(Boolean)
        .join('; ');

      const checkRes = await fetch('https://sikeluargamiskin.surabaya.go.id/get-gakin', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          'X-Requested-With': 'XMLHttpRequest',
          Accept: 'application/json',
          'User-Agent': 'Mozilla/5.0 (WARGA-AMPEL-Proxy)',
          Referer: SIKELUARGAMISKIN_URL,
          ...(cookieHeader ? { Cookie: cookieHeader } : {}),
        },
        body: new URLSearchParams({ nik, _token: csrfToken }).toString(),
        signal: AbortSignal.timeout(12000),
      });
      const text = await checkRes.text();
      let parsed: {
        status?: number | boolean;
        message?: string;
        errors?: Record<string, string[]>;
      } = {};
      try {
        parsed = JSON.parse(text) as {
          status?: number | boolean;
          message?: string;
          errors?: Record<string, string[]>;
        };
      } catch {
        return res.status(502).json({ error: 'Respons tidak valid dari sikeluargamiskin.surabaya.go.id.' });
      }
      const captchaError = parsed.errors?.['g-recaptcha-response']?.[0];
      if (checkRes.status === 422 || captchaError) {
        const errorMsg =
          captchaError ||
          parsed.errors?.nik?.[0] ||
          parsed.message ||
          'Selesaikan verifikasi CAPTCHA terlebih dahulu di situs resmi.';
        return res.status(422).json({
          status: 0,
          message: errorMsg,
          error: errorMsg,
          requiresCaptcha: Boolean(captchaError) || /captcha/i.test(errorMsg),
          officialUrl: SIKELUARGAMISKIN_URL,
        });
      }
      return res.json({
        status: parsed.status ?? 0,
        message: String(parsed.message || ''),
      });
    } catch (err) {
      return res.status(502).json({
        error: (err as Error).message || 'Gagal melakukan pengecekan NIK ke sikeluargamiskin.surabaya.go.id.',
      });
    }
  });

  app.post('/api/reports', optionalAuth, async (req: AuthedRequest, res) => {
    const body = req.body || {};
    const db = loadDatabase();

    const isGeneralInquiry = body.isGeneralInquiry === true || body.idLayanan === 'GENERAL_INQUIRY';
    const isBidangReport =
      !isGeneralInquiry &&
      (body.idLayanan === 'BIDANG_KELURAHAN' ||
        (body.kodeGrup === 'A. Pengaduan' && typeof body.masalahUtama === 'string' && body.masalahUtama.trim().length > 0 && !db.KATEGORI_LAYANAN.some((s) => s.ID_LAYANAN === body.idLayanan)));
    const service =
      isGeneralInquiry || isBidangReport
        ? null
        : db.KATEGORI_LAYANAN.find((s) => s.ID_LAYANAN === body.idLayanan && s.STATUS_AKTIF);

    if (!isGeneralInquiry && !isBidangReport && !service) {
      return res.status(400).json({ error: 'Jenis layanan yang dipilih tidak ditemukan atau tidak aktif.' });
    }

    const namaPelapor = (String(body.namaPelapor || '') || req.sessionUser?.namaLengkap || '').trim();
    const noHpRaw = String(body.noHpPelapor || '') || req.sessionUser?.noHp || '';
    const noHpPelapor = normalizeIndonesianPhone(noHpRaw) || noHpRaw.trim();
    const tanggalLahir = (String(body.tanggalLahir || '') || req.sessionUser?.tanggalLahir || '').trim();
    const uraianMasalah = String(body.uraianMasalah || '').trim();
    const lokasiAlamat = String(body.lokasiAlamat || '').trim();
    const rtRw = String(body.rtRw || req.sessionUser?.rtRw || '').trim();
    const masalahUtama = isGeneralInquiry
      ? 'Belum diklasifikasi'
      : String(body.masalahUtama || service?.NAMA_LAYANAN || '').trim();

    if (namaPelapor.length < 2) {
      return res.status(400).json({ error: 'Nama pelapor wajib diisi.' });
    }
    if (noHpPelapor.replace(/\D/g, '').length < 8) {
      return res.status(400).json({ error: 'Nomor HP / WhatsApp yang valid wajib diisi.' });
    }
    if (uraianMasalah.length < 10) {
      return res.status(400).json({ error: 'Ceritakan masalah atau kebutuhan Anda minimal 10 karakter.' });
    }
    if (lokasiAlamat.length < 3) {
      return res.status(400).json({ error: 'Alamat atau titik lokasi wajib diisi.' });
    }

    const dynamicValues: Record<string, string | string[]> =
      body.dataFormDinamis && typeof body.dataFormDinamis === 'object' ? body.dataFormDinamis : {};

    if (service) {
      const fields = db.KONFIGURASI_FORM.filter((f) => f.ID_LAYANAN === service.ID_LAYANAN);
      const dynCheck = validateDynamicFormFields(fields, dynamicValues);
      if (!dynCheck.valid) {
        return res.status(400).json({
          error: Object.values(dynCheck.errors)[0] || 'Isian tambahan layanan belum lengkap.',
          fieldErrors: dynCheck.errors,
        });
      }
    }

    // Validate optional file attachment before acquiring ticket lock
    const maxFileMb = Number(getSettingValue(db, 'MAX_FILE_MB', '5')) || 5;
    let attachmentBuffer: Buffer | null = null;
    let attachmentMeta: { fileName: string; mimeType: string; sizeBytes: number } | null = null;
    if (body.attachment && typeof body.attachment.base64 === 'string' && body.attachment.base64.length > 0) {
      attachmentBuffer = parseBase64Upload(body.attachment.base64);
      const fileName = String(body.attachment.fileName || 'lampiran.jpg');
      const mimeType = String(body.attachment.mimeType || 'image/jpeg');
      const fileCheck = validateEvidenceFile(fileName, mimeType, attachmentBuffer.length, maxFileMb);
      if (!fileCheck.valid) {
        return res.status(400).json({ error: fileCheck.error });
      }
      attachmentMeta = { fileName, mimeType, sizeBytes: attachmentBuffer.length };
    }

    // Atomic ticket number inside LockService-equivalent lock
    const tahunTiket = Number(getSettingValue(db, 'TAHUN_TIKET', String(new Date().getFullYear())));
    const ticketId = await generateAtomicTicket(
      ticketLock,
      () => Number(getSettingValue(db, 'TICKET_COUNTER', '0')),
      (next) => {
        setSettingValue(db, 'TICKET_COUNTER', String(next));
      },
      tahunTiket
    );

    const now = new Date().toISOString();
    const { folderName, folderPath, subPath } = ensureTicketFolder(ticketId);
    const judulLaporan =
      String(body.judulLaporan || '').trim() ||
      (isGeneralInquiry
        ? `Laporan Umum Warga (${rtRw || 'Kelurahan Ampel'})`
        : `${masalahUtama} — ${rtRw || lokasiAlamat.slice(0, 28)}`);

    const newReport: SheetLaporan = {
      ID_LAPORAN: ticketId,
      ID_WARGA: req.sessionUser?.idWarga,
      ID_USER_PELAPOR: req.sessionUser?.idUser,
      NAMA_PELAPOR: namaPelapor,
      NO_HP_PELAPOR: noHpPelapor,
      TANGGAL_LAHIR_VERIFIKASI: tanggalLahir,
      NIK_MASKED_PELAPOR: req.sessionUser?.nikMasked,
      KODE_GRUP: isGeneralInquiry
        ? 'GENERAL_INQUIRY'
        : isBidangReport
        ? 'A. Pengaduan'
        : service!.KATEGORI_GRUP,
      ID_LAYANAN: isGeneralInquiry
        ? 'GENERAL_INQUIRY'
        : isBidangReport
        ? 'BIDANG_KELURAHAN'
        : service!.ID_LAYANAN,
      NAMA_LAYANAN: isGeneralInquiry
        ? 'Saya Tidak Tahu (Perlu Klasifikasi)'
        : isBidangReport
        ? String(body.namaLayanan || masalahUtama || 'Pelaporan Bidang Kelurahan').trim()
        : service!.NAMA_LAYANAN,
      JUDUL_LAPORAN: judulLaporan,
      MASALAH_UTAMA: masalahUtama,
      URAIAN_MASALAH: uraianMasalah,
      LOKASI_ALAMAT: lokasiAlamat,
      RT_RW: rtRw || 'Kelurahan Ampel',
      DATA_FORM_DINAMIS: dynamicValues,
      STATUS_TERBARU: 'Laporan diterima',
      ID_PETUGAS_TUGAS: service?.ID_PETUGAS_PJ,
      NAMA_PETUGAS_TUGAS:
        db.PETUGAS.find((p) => p.ID_PETUGAS === service?.ID_PETUGAS_PJ)?.NAMA_PETUGAS ||
        service?.NAMA_PETUGAS_PJ ||
        db.USERS.find((u) => u.ROLE === 'OPERATOR')?.NAMA_LENGKAP ||
        'Operator Kelurahan',
      DRIVE_FOLDER_NAME: folderName,
      DRIVE_FOLDER_URL: `${subPath}`,
      CREATED_AT: now,
      UPDATED_AT: now,
    };

    const initialUpdateId = `UPD-${Date.now()}`;
    db.LAPORAN.unshift(newReport);
    db.TINDAK_LANJUT.push({
      ID_UPDATE: initialUpdateId,
      ID_LAPORAN: ticketId,
      TANGGAL_UPDATE: now.slice(0, 10),
      STATUS: 'Laporan diterima',
      KETERANGAN: isGeneralInquiry
        ? 'Laporan umum diterima. Operator kelurahan akan mengarahkan laporan ke layanan yang sesuai.'
        : 'Laporan telah diterima dan dicatat ke sistem pelayanan kelurahan.',
      DINAS_TUJUAN: '',
      NOMOR_SURAT: '',
      PETUGAS: 'Sistem WARGA AMPEL',
      CREATED_AT: now,
    });

    if (attachmentBuffer && attachmentMeta) {
      const safeName = attachmentMeta.fileName.replace(/[^A-Za-z0-9._-]/g, '_');
      const storedFileName = `Foto_awal_${Date.now()}_${safeName}`;
      fs.writeFileSync(path.join(folderPath, storedFileName), attachmentBuffer);
      const idBukti = `BKT-${Date.now()}`;
      db.BUKTI_DOKUMEN.push({
        ID_BUKTI: idBukti,
        ID_LAPORAN: ticketId,
        ID_UPDATE: initialUpdateId,
        NAMA_FILE: storedFileName,
        MIME_TYPE: attachmentMeta.mimeType,
        UKURAN_BYTES: attachmentMeta.sizeBytes,
        JENIS_BUKTI: 'Foto sebelum perbaikan',
        DRIVE_FOLDER_SUB: subPath,
        DRIVE_FILE_ID: `DRV-${Date.now()}`,
        DRIVE_URL: `/api/evidence/${idBukti}`,
        TANGGAL_UPLOAD: now,
        DIUNGGAH_OLEH: namaPelapor,
        VISIBILITAS: 'PUBLIK_WARGA',
      });
    }

    db.NOTIFIKASI.unshift({
      ID_NOTIFIKASI: `NTF-${Date.now()}`,
      TARGET_USER_ID: 'ALL_STAFF',
      TARGET_ROLE: 'OPERATOR',
      ID_LAPORAN: ticketId,
      JUDUL: isGeneralInquiry ? 'Laporan Umum Baru (Perlu Klasifikasi)' : `Laporan Baru ${ticketId}`,
      PESAN: `${judulLaporan} (${newReport.RT_RW}) menunggu penanganan.`,
      DIBACA: false,
      CREATED_AT: now,
    });

    if (req.sessionUser?.idUser) {
      db.NOTIFIKASI.unshift({
        ID_NOTIFIKASI: `NTF-WRG-${Date.now()}`,
        TARGET_USER_ID: req.sessionUser.idUser,
        TARGET_ROLE: 'WARGA',
        ID_LAPORAN: ticketId,
        JUDUL: `Laporan ${ticketId} Terkirim`,
        PESAN: `Terima kasih. Laporan Anda telah tercatat dengan nomor tiket ${ticketId}.`,
        DIBACA: false,
        CREATED_AT: now,
      });
    }

    appendActivityLog(
      db,
      {
        idUser: req.sessionUser?.idUser || 'PUBLIC_WARGA',
        nama: namaPelapor,
        role: req.sessionUser?.role || 'WARGA',
      },
      'SUBMIT_REPORT',
      ticketId,
      `Laporan baru ${ticketId} (${newReport.KODE_GRUP}) disimpan beserta folder Drive ${subPath}.`
    );
    saveDatabase(db);
    void forwardToGasIfEnabled('submitReport', newReport);

    return res.status(201).json({
      ticketId,
      report: {
        idLaporan: ticketId,
        judulLaporan: newReport.JUDUL_LAPORAN,
        namaLayanan: newReport.NAMA_LAYANAN,
        statusTerbaru: newReport.STATUS_TERBARU,
        driveFolder: newReport.DRIVE_FOLDER_URL,
        createdAt: newReport.CREATED_AT,
        hasAttachment: Boolean(attachmentMeta),
      },
    });
  });

  app.post('/api/reports/track', optionalAuth, (req: AuthedRequest, res) => {
    const { ticketId, last4Hp } = req.body || {};
    if (typeof ticketId !== 'string' || !ticketId.trim()) {
      return res.status(400).json({ error: 'Nomor tiket laporan wajib diisi.' });
    }
    const db = loadDatabase();
    const report = db.LAPORAN.find(
      (r) => r.ID_LAPORAN.toUpperCase() === ticketId.trim().toUpperCase()
    );
    if (!report) {
      return res.status(404).json({ error: 'Nomor tiket tidak ditemukan.' });
    }
    const trackPermission = canUserTrackReport(report, req.sessionUser);
    if (!trackPermission.allowed) {
      return res.status(403).json({
        error:
          trackPermission.reason ||
          'Laporan ini milik akun warga atau wilayah lain dan tidak dapat diakses dari akun Anda.',
      });
    }
    const isStaff = Boolean(req.sessionUser && STAFF_ROLES.includes(req.sessionUser.role));
    const verified = isStaff || verifyCitizenTrackingAccess(report, { last4Hp });
    if (!verified) {
      return res.status(403).json({
        error: 'Verifikasi identitas gagal. Pastikan 4 digit terakhir nomor HP sesuai dengan data pelapor.',
      });
    }
    const tracking = sanitizeReportForCitizenTracking(report, db.TINDAK_LANJUT, db.BUKTI_DOKUMEN);
    return res.json({ tracking });
  });

  // ===========================================================================
  // 3. SECURE EVIDENCE SERVING (ENFORCES PUBLIK_WARGA VS INTERNAL_DESA)
  // ===========================================================================
  app.get('/api/evidence/:id', optionalAuth, (req: AuthedRequest, res) => {
    const db = loadDatabase();
    const doc = db.BUKTI_DOKUMEN.find((b) => b.ID_BUKTI === req.params.id);
    if (!doc) {
      return res.status(404).json({ error: 'Dokumen bukti tidak ditemukan.' });
    }
    const isStaff = req.sessionUser && STAFF_ROLES.includes(req.sessionUser.role);
    const ticketParam = typeof req.query.ticket === 'string' ? req.query.ticket.toUpperCase() : '';
    const report = db.LAPORAN.find((r) => r.ID_LAPORAN === doc.ID_LAPORAN);
    const isOwner = Boolean(req.sessionUser && report?.ID_USER_PELAPOR === req.sessionUser.idUser);

    if (doc.VISIBILITAS !== 'PUBLIK_WARGA' && !isStaff) {
      return res.status(403).json({ error: 'Bukti ini bersifat internal kelurahan dan tidak dapat diakses publik.' });
    }
    if (req.sessionUser?.role === 'WARGA' && report) {
      const accessCheck = canUserTrackReport(report, req.sessionUser);
      if (!accessCheck.allowed) {
        return res.status(403).json({
          error:
            accessCheck.reason ||
            'Anda tidak memiliki akses ke bukti laporan warga lain.',
        });
      }
    }
    if (!isStaff && !isOwner && ticketParam !== doc.ID_LAPORAN.toUpperCase()) {
      return res.status(403).json({ error: 'Akses bukti memerlukan verifikasi tiket atau sesi login.' });
    }

    const filePath = path.join(DRIVE_ROOT_DIR, doc.DRIVE_FOLDER_SUB, doc.NAMA_FILE);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'File fisik belum tersedia di penyimpanan Drive.' });
    }
    res.setHeader('Content-Type', doc.MIME_TYPE);
    res.setHeader('Content-Disposition', `inline; filename="${doc.NAMA_FILE}"`);
    return fs.createReadStream(filePath).pipe(res);
  });

  // ===========================================================================
  // 4. CITIZEN PERSONAL DASHBOARD (WARGA ONLY)
  // ===========================================================================
  const buildCitizenDashboardPayload = (sessionUser: PublicUserSession) => {
    const db = loadDatabase();
    const uid = sessionUser.idUser;
    const ownedReports = filterReportsForCitizenDashboard(db.LAPORAN, sessionUser);
    const myReports = sortCitizenReportsNewestFirst(
      ownedReports.map((r) => sanitizeReportForCitizenTracking(r, db.TINDAK_LANJUT, db.BUKTI_DOKUMEN))
    );

    const notifications = db.NOTIFIKASI.filter(
      (n) => n.TARGET_USER_ID === uid || n.TARGET_ROLE === 'ALL'
    ).slice(0, 20);

    const announcements = db.PENGUMUMAN.filter((p) => p.AKTIF);
    return { myReports, notifications, announcements };
  };

  app.get('/api/citizen/dashboard', requireAuth(['WARGA', 'SUPER_ADMIN', 'OPERATOR', 'PETUGAS', 'KEPALA_DESA']), (req: AuthedRequest, res) => {
    return res.json(buildCitizenDashboardPayload(req.sessionUser!));
  });

  app.get('/api/citizen/reports', requireAuth(['WARGA', 'SUPER_ADMIN', 'OPERATOR', 'PETUGAS', 'KEPALA_DESA']), (req: AuthedRequest, res) => {
    const payload = buildCitizenDashboardPayload(req.sessionUser!);
    return res.json({ reports: payload.myReports, ...payload });
  });

  app.post('/api/citizen/notifications/:id/read', requireAuth(), (req: AuthedRequest, res) => {
    const db = loadDatabase();
    const notif = db.NOTIFIKASI.find((n) => n.ID_NOTIFIKASI === req.params.id);
    if (!notif) {
      return res.status(404).json({ error: 'Notifikasi tidak ditemukan.' });
    }
    const isStaff = STAFF_ROLES.includes(req.sessionUser!.role);
    const isAllowedNotif =
      notif.TARGET_USER_ID === req.sessionUser!.idUser ||
      notif.TARGET_ROLE === 'ALL' ||
      (isStaff && notif.TARGET_USER_ID === 'ALL_STAFF');
    if (!isAllowedNotif) {
      return res.status(403).json({ error: 'Anda tidak memiliki akses untuk mengubah notifikasi ini.' });
    }
    notif.DIBACA = true;
    saveDatabase(db);
    return res.json({ ok: true });
  });

  // ===========================================================================
  // 5. ADMIN / STAFF DASHBOARD, REPORTS, FOLLOW-UPS, EVIDENCE & CLASSIFICATION
  // ===========================================================================
  app.get('/api/admin/dashboard', requireAuth(STAFF_ROLES), (_req: AuthedRequest, res) => {
    const db = loadDatabase();
    const stats = computeDashboardStats(db.LAPORAN, db.WARGA, db.PETUGAS);
    const staffNotifications = db.NOTIFIKASI.filter((n) => n.TARGET_USER_ID === 'ALL_STAFF').slice(0, 10);
    return res.json({ stats, notifications: staffNotifications });
  });

  app.get('/api/admin/reports', requireAuth(STAFF_ROLES), (req: AuthedRequest, res) => {
    const db = loadDatabase();
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    const group = typeof req.query.group === 'string' ? req.query.group : '';
    const serviceId = typeof req.query.serviceId === 'string' ? req.query.serviceId : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const dateFrom = typeof req.query.dateFrom === 'string' ? req.query.dateFrom : '';
    const dateTo = typeof req.query.dateTo === 'string' ? req.query.dateTo : '';

    let reports = [...db.LAPORAN];
    if (status) reports = reports.filter((r) => r.STATUS_TERBARU === status);
    if (group) reports = reports.filter((r) => r.KODE_GRUP === group);
    if (serviceId) reports = reports.filter((r) => r.ID_LAYANAN === serviceId);
    if (dateFrom) reports = reports.filter((r) => r.CREATED_AT.slice(0, 10) >= dateFrom);
    if (dateTo) reports = reports.filter((r) => r.CREATED_AT.slice(0, 10) <= dateTo);
    if (search) {
      reports = reports.filter(
        (r) =>
          r.ID_LAPORAN.toLowerCase().includes(search) ||
          r.JUDUL_LAPORAN.toLowerCase().includes(search) ||
          r.NAMA_PELAPOR.toLowerCase().includes(search) ||
          r.NAMA_LAYANAN.toLowerCase().includes(search)
      );
    }

    return res.json({ reports });
  });

  app.get('/api/admin/reports/:id', requireAuth(STAFF_ROLES), (req: AuthedRequest, res) => {
    const db = loadDatabase();
    const report = db.LAPORAN.find((r) => r.ID_LAPORAN === req.params.id);
    if (!report) {
      return res.status(404).json({ error: 'Laporan tidak ditemukan.' });
    }
    const followUps = db.TINDAK_LANJUT.filter((f) => f.ID_LAPORAN === report.ID_LAPORAN).sort((a, b) =>
      a.CREATED_AT.localeCompare(b.CREATED_AT)
    );
    const evidence = db.BUKTI_DOKUMEN.filter((b) => b.ID_LAPORAN === report.ID_LAPORAN).sort((a, b) =>
      a.TANGGAL_UPLOAD.localeCompare(b.TANGGAL_UPLOAD)
    );
    return res.json({ report, followUps, evidence });
  });

  app.post('/api/admin/reports/:id/followup', requireAuth(STAFF_ROLES), (req: AuthedRequest, res) => {
    const db = loadDatabase();
    const report = db.LAPORAN.find((r) => r.ID_LAPORAN === req.params.id);
    if (!report) {
      return res.status(404).json({ error: 'Laporan tidak ditemukan.' });
    }

    const { status, keterangan, tanggalTindakan, dinasTujuan, nomorSurat, evidenceUpload } = req.body || {};
    const validation = validateFollowUpUpdate({
      status: String(status || ''),
      keterangan: String(keterangan || ''),
      dinasTujuan: String(dinasTujuan || ''),
      nomorSurat: String(nomorSurat || ''),
    });
    if (!validation.valid) {
      return res.status(400).json({ error: validation.error });
    }

    // Optional attached evidence within same follow-up transaction
    const maxFileMb = Number(getSettingValue(db, 'MAX_FILE_MB', '5')) || 5;
    let fileBuf: Buffer | null = null;
    if (evidenceUpload && typeof evidenceUpload.base64 === 'string' && evidenceUpload.base64.length > 0) {
      fileBuf = parseBase64Upload(evidenceUpload.base64);
      const check = validateEvidenceFile(
        String(evidenceUpload.fileName || ''),
        String(evidenceUpload.mimeType || ''),
        fileBuf.length,
        maxFileMb
      );
      if (!check.valid) {
        return res.status(400).json({ error: check.error });
      }
    }

    const now = new Date().toISOString();
    const updateId = `UPD-${Date.now()}`;
    const nextStatus = status as ReportStatus;

    // Append-only: NEVER overwrite previous TINDAK_LANJUT rows
    db.TINDAK_LANJUT.push({
      ID_UPDATE: updateId,
      ID_LAPORAN: report.ID_LAPORAN,
      TANGGAL_UPDATE: typeof tanggalTindakan === 'string' && tanggalTindakan ? tanggalTindakan : now.slice(0, 10),
      STATUS: nextStatus,
      KETERANGAN: String(keterangan).trim(),
      DINAS_TUJUAN: String(dinasTujuan || '').trim(),
      NOMOR_SURAT: String(nomorSurat || '').trim(),
      PETUGAS: req.sessionUser!.namaLengkap,
      CREATED_AT: now,
    });

    report.STATUS_TERBARU = nextStatus;
    report.UPDATED_AT = now;
    if (nextStatus === 'Tidak dapat ditindaklanjuti') {
      report.ALASAN_TIDAK_DITINDAKLANJUTI = String(keterangan).trim();
    }

    let createdEvidence: SheetBuktiDokumen | null = null;
    if (fileBuf && evidenceUpload) {
      const jenisBukti = (evidenceUpload.jenisBukti || 'Dokumen pendukung lainnya') as EvidenceType;
      const visibilitas: EvidenceVisibility =
        evidenceUpload.visibilitas === 'INTERNAL_DESA' ? 'INTERNAL_DESA' : 'PUBLIK_WARGA';

      let subFolder = ensureTicketFolder(report.ID_LAPORAN).subPath;
      if (jenisBukti === 'Surat usulan ke dinas' || jenisBukti === 'Surat balasan dinas') {
        subFolder = '04_SURAT_KE_DINAS';
      } else if (jenisBukti === 'Foto proses' || jenisBukti === 'Foto sesudah perbaikan') {
        subFolder = ensureTicketFolder(report.ID_LAPORAN).subPath;
      }

      const targetDir = path.join(DRIVE_ROOT_DIR, subFolder);
      if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });

      const cleanName = String(evidenceUpload.fileName).replace(/[^A-Za-z0-9._-]/g, '_');
      const storedName = `${report.ID_LAPORAN}_${Date.now()}_${cleanName}`;
      fs.writeFileSync(path.join(targetDir, storedName), fileBuf);

      const idBukti = `BKT-${Date.now()}`;
      createdEvidence = {
        ID_BUKTI: idBukti,
        ID_LAPORAN: report.ID_LAPORAN,
        ID_UPDATE: updateId,
        NAMA_FILE: storedName,
        MIME_TYPE: String(evidenceUpload.mimeType),
        UKURAN_BYTES: fileBuf.length,
        JENIS_BUKTI: jenisBukti,
        DRIVE_FOLDER_SUB: subFolder,
        DRIVE_FILE_ID: `DRV-${Date.now()}`,
        DRIVE_URL: `/api/evidence/${idBukti}`,
        TANGGAL_UPLOAD: now,
        DIUNGGAH_OLEH: req.sessionUser!.namaLengkap,
        VISIBILITAS: visibilitas,
      };
      db.BUKTI_DOKUMEN.push(createdEvidence);
    }

    if (report.ID_USER_PELAPOR) {
      db.NOTIFIKASI.unshift({
        ID_NOTIFIKASI: `NTF-UPD-${Date.now()}`,
        TARGET_USER_ID: report.ID_USER_PELAPOR,
        TARGET_ROLE: 'WARGA',
        ID_LAPORAN: report.ID_LAPORAN,
        JUDUL: `Status ${report.ID_LAPORAN}: ${nextStatus}`,
        PESAN: String(keterangan).trim(),
        DIBACA: false,
        CREATED_AT: now,
      });
    }

    appendActivityLog(
      db,
      { idUser: req.sessionUser!.idUser, nama: req.sessionUser!.namaLengkap, role: req.sessionUser!.role },
      'SAVE_FOLLOWUP',
      report.ID_LAPORAN,
      `Memperbarui status menjadi "${nextStatus}"${createdEvidence ? ` + unggah bukti ${createdEvidence.NAMA_FILE}` : ''}.`
    );
    saveDatabase(db);
    return res.json({ report, followUpId: updateId, evidence: createdEvidence });
  });

  app.post('/api/admin/reports/:id/evidence', requireAuth(STAFF_ROLES), (req: AuthedRequest, res) => {
    const db = loadDatabase();
    const report = db.LAPORAN.find((r) => r.ID_LAPORAN === req.params.id);
    if (!report) {
      return res.status(404).json({ error: 'Laporan tidak ditemukan.' });
    }
    const { fileName, mimeType, base64, jenisBukti, visibilitas, idUpdate, keterangan } = req.body || {};
    if (typeof base64 !== 'string' || !base64) {
      return res.status(400).json({ error: 'File bukti wajib dipilih.' });
    }
    const buf = parseBase64Upload(base64);
    const maxFileMb = Number(getSettingValue(db, 'MAX_FILE_MB', '5')) || 5;
    const check = validateEvidenceFile(String(fileName || ''), String(mimeType || ''), buf.length, maxFileMb);
    if (!check.valid) {
      return res.status(400).json({ error: check.error });
    }

    const now = new Date().toISOString();
    const jenis = (jenisBukti || 'Dokumen pendukung lainnya') as EvidenceType;
    const vis: EvidenceVisibility = visibilitas === 'INTERNAL_DESA' ? 'INTERNAL_DESA' : 'PUBLIK_WARGA';

    let subFolder = ensureTicketFolder(report.ID_LAPORAN).subPath;
    if (jenis === 'Surat usulan ke dinas' || jenis === 'Surat balasan dinas') {
      subFolder = '04_SURAT_KE_DINAS';
    } else if (jenis === 'Tanda terima' || jenis === 'Bukti pengiriman surat') {
      subFolder = '05_DOKUMEN_PENDUKUNG';
    }
    const targetDir = path.join(DRIVE_ROOT_DIR, subFolder);
    if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });

    const cleanName = String(fileName).replace(/[^A-Za-z0-9._-]/g, '_');
    const storedName = `${report.ID_LAPORAN}_${Date.now()}_${cleanName}`;
    fs.writeFileSync(path.join(targetDir, storedName), buf);

    const linkedUpdateId =
      typeof idUpdate === 'string' && idUpdate
        ? idUpdate
        : db.TINDAK_LANJUT.filter((f) => f.ID_LAPORAN === report.ID_LAPORAN).slice(-1)[0]?.ID_UPDATE || 'UPD-DIRECT';

    const idBukti = `BKT-${Date.now()}`;
    const doc: SheetBuktiDokumen = {
      ID_BUKTI: idBukti,
      ID_LAPORAN: report.ID_LAPORAN,
      ID_UPDATE: linkedUpdateId,
      NAMA_FILE: storedName,
      MIME_TYPE: String(mimeType),
      UKURAN_BYTES: buf.length,
      JENIS_BUKTI: jenis,
      DRIVE_FOLDER_SUB: subFolder,
      DRIVE_FILE_ID: `DRV-${Date.now()}`,
      DRIVE_URL: `/api/evidence/${idBukti}`,
      TANGGAL_UPLOAD: now,
      DIUNGGAH_OLEH: req.sessionUser!.namaLengkap,
      VISIBILITAS: vis,
    };
    db.BUKTI_DOKUMEN.push(doc);

    if (typeof keterangan === 'string' && keterangan.trim().length >= 5) {
      db.TINDAK_LANJUT.push({
        ID_UPDATE: `UPD-${Date.now()}`,
        ID_LAPORAN: report.ID_LAPORAN,
        TANGGAL_UPDATE: now.slice(0, 10),
        STATUS: report.STATUS_TERBARU,
        KETERANGAN: `${keterangan.trim()} (Lampiran: ${jenis})`,
        DINAS_TUJUAN: '',
        NOMOR_SURAT: '',
        PETUGAS: req.sessionUser!.namaLengkap,
        CREATED_AT: now,
      });
    }

    appendActivityLog(
      db,
      { idUser: req.sessionUser!.idUser, nama: req.sessionUser!.namaLengkap, role: req.sessionUser!.role },
      'UPLOAD_EVIDENCE',
      report.ID_LAPORAN,
      `Mengunggah bukti ${storedName} (${jenis}, ${vis}) ke ${subFolder}.`
    );
    saveDatabase(db);
    return res.status(201).json({ evidence: doc });
  });

  app.post('/api/admin/reports/:id/classify', requireAuth(['OPERATOR', 'SUPER_ADMIN', 'KEPALA_DESA']), (req: AuthedRequest, res) => {
    const db = loadDatabase();
    const report = db.LAPORAN.find((r) => r.ID_LAPORAN === req.params.id);
    if (!report) {
      return res.status(404).json({ error: 'Laporan tidak ditemukan.' });
    }
    const { idLayanan, idPetugas } = req.body || {};
    const service = db.KATEGORI_LAYANAN.find((s) => s.ID_LAYANAN === idLayanan);
    if (!service) {
      return res.status(400).json({ error: 'Jenis layanan tujuan tidak valid.' });
    }
    const officer = idPetugas ? db.PETUGAS.find((p) => p.ID_PETUGAS === idPetugas) : undefined;
    const now = new Date().toISOString();

    report.KODE_GRUP = service.KATEGORI_GRUP;
    report.ID_LAYANAN = service.ID_LAYANAN;
    report.NAMA_LAYANAN = service.NAMA_LAYANAN;
    report.MASALAH_UTAMA = service.NAMA_LAYANAN;
    report.ID_PETUGAS_TUGAS = officer?.ID_PETUGAS || service.ID_PETUGAS_PJ;
    report.NAMA_PETUGAS_TUGAS = officer?.NAMA_PETUGAS || service.NAMA_PETUGAS_PJ;
    report.UPDATED_AT = now;
    if (report.STATUS_TERBARU === 'Laporan diterima') {
      report.STATUS_TERBARU = 'Sedang ditindaklanjuti';
    }

    db.TINDAK_LANJUT.push({
      ID_UPDATE: `UPD-${Date.now()}`,
      ID_LAPORAN: report.ID_LAPORAN,
      TANGGAL_UPDATE: now.slice(0, 10),
      STATUS: report.STATUS_TERBARU,
      KETERANGAN: `Laporan diklasifikasikan ke layanan "${service.NAMA_LAYANAN}" (${service.KATEGORI_GRUP}) dan ditugaskan kepada ${report.NAMA_PETUGAS_TUGAS}.`,
      DINAS_TUJUAN: '',
      NOMOR_SURAT: '',
      PETUGAS: req.sessionUser!.namaLengkap,
      CREATED_AT: now,
    });

    appendActivityLog(
      db,
      { idUser: req.sessionUser!.idUser, nama: req.sessionUser!.namaLengkap, role: req.sessionUser!.role },
      'CLASSIFY_REPORT',
      report.ID_LAPORAN,
      `Klasifikasi laporan ke ${service.NAMA_LAYANAN}, PJ: ${report.NAMA_PETUGAS_TUGAS}.`
    );
    saveDatabase(db);
    return res.json({ report });
  });

  // ===========================================================================
  // 6. SERVICE BUILDER (DYNAMIC SERVICES & FORM FIELDS)
  // ===========================================================================
  app.get('/api/admin/services', requireAuth(STAFF_ROLES), (_req, res) => {
    const db = loadDatabase();
    const list = db.KATEGORI_LAYANAN.map((s) => ({
      ...s,
      fields: db.KONFIGURASI_FORM.filter((f) => f.ID_LAYANAN === s.ID_LAYANAN).sort(
        (a, b) => a.URUTAN - b.URUTAN
      ),
    }));
    return res.json({ services: list });
  });

  app.post('/api/admin/services', requireAuth(['SUPER_ADMIN', 'OPERATOR']), (req: AuthedRequest, res) => {
    const {
      namaLayanan,
      kategoriGrup,
      deskripsi,
      ikon,
      persyaratanDokumen,
      idPetugasPj,
      alurStatus,
      statusAktif,
      fields,
    } = req.body || {};

    if (typeof namaLayanan !== 'string' || namaLayanan.trim().length < 3) {
      return res.status(400).json({ error: 'Nama layanan wajib diisi (min. 3 karakter).' });
    }
    if (!SERVICE_GROUPS.includes(kategoriGrup)) {
      return res.status(400).json({ error: 'Kategori grup layanan tidak valid.' });
    }

    const db = loadDatabase();
    const officer = db.PETUGAS.find((p) => p.ID_PETUGAS === idPetugasPj);
    const idLayanan = `LAY-${Date.now()}`;
    const now = new Date().toISOString();

    const newService: SheetKategoriLayanan = {
      ID_LAYANAN: idLayanan,
      KODE_LAYANAN: `SRV-${Math.floor(100 + Math.random() * 900)}`,
      NAMA_LAYANAN: namaLayanan.trim(),
      KATEGORI_GRUP: kategoriGrup,
      DESKRIPSI: typeof deskripsi === 'string' ? deskripsi.trim() : '',
      IKON: typeof ikon === 'string' && ikon ? ikon : 'file-text',
      PERSYARATAN_DOKUMEN: typeof persyaratanDokumen === 'string' ? persyaratanDokumen.trim() : 'Opsional',
      ID_PETUGAS_PJ: officer?.ID_PETUGAS || 'PTG-001',
      NAMA_PETUGAS_PJ: officer?.NAMA_PETUGAS || 'Hendra Wijaya',
      ALUR_STATUS: Array.isArray(alurStatus) && alurStatus.length > 0 ? alurStatus : [...REPORT_STATUSES],
      STATUS_AKTIF: statusAktif !== false,
      URUTAN: db.KATEGORI_LAYANAN.length + 1,
      CREATED_AT: now,
    };

    db.KATEGORI_LAYANAN.push(newService);

    if (Array.isArray(fields)) {
      fields.forEach((f, idx) => {
        if (!f || typeof f.LABEL_PERTANYAAN !== 'string' || !f.LABEL_PERTANYAAN.trim()) return;
        const tipe = FORM_FIELD_TYPES.includes(f.TIPE_ISIAN) ? f.TIPE_ISIAN : 'text';
        db.KONFIGURASI_FORM.push({
          ID_FIELD: `FLD-${Date.now()}-${idx}`,
          ID_LAYANAN: idLayanan,
          LABEL_PERTANYAAN: f.LABEL_PERTANYAAN.trim(),
          TIPE_ISIAN: tipe,
          OPSI_PILIHAN: Array.isArray(f.OPSI_PILIHAN) ? f.OPSI_PILIHAN.filter(Boolean) : [],
          WAJIB: Boolean(f.WAJIB),
          PLACEHOLDER: typeof f.PLACEHOLDER === 'string' ? f.PLACEHOLDER : '',
          URUTAN: idx + 1,
        });
      });
    }

    appendActivityLog(
      db,
      { idUser: req.sessionUser!.idUser, nama: req.sessionUser!.namaLengkap, role: req.sessionUser!.role },
      'CREATE_SERVICE',
      idLayanan,
      `Menambahkan jenis layanan baru "${newService.NAMA_LAYANAN}" (${newService.KATEGORI_GRUP}).`
    );
    saveDatabase(db);
    return res.status(201).json({
      service: {
        ...newService,
        fields: db.KONFIGURASI_FORM.filter((f) => f.ID_LAYANAN === idLayanan),
      },
    });
  });

  app.put('/api/admin/services/:id', requireAuth(['SUPER_ADMIN', 'OPERATOR']), (req: AuthedRequest, res) => {
    const db = loadDatabase();
    const svc = db.KATEGORI_LAYANAN.find((s) => s.ID_LAYANAN === req.params.id);
    if (!svc) {
      return res.status(404).json({ error: 'Layanan tidak ditemukan.' });
    }
    const body = req.body || {};
    if (typeof body.namaLayanan === 'string' && body.namaLayanan.trim()) svc.NAMA_LAYANAN = body.namaLayanan.trim();
    if (SERVICE_GROUPS.includes(body.kategoriGrup)) svc.KATEGORI_GRUP = body.kategoriGrup;
    if (typeof body.deskripsi === 'string') svc.DESKRIPSI = body.deskripsi.trim();
    if (typeof body.ikon === 'string') svc.IKON = body.ikon;
    if (typeof body.persyaratanDokumen === 'string') svc.PERSYARATAN_DOKUMEN = body.persyaratanDokumen.trim();
    if (typeof body.statusAktif === 'boolean') svc.STATUS_AKTIF = body.statusAktif;
    if (typeof body.idPetugasPj === 'string') {
      const officer = db.PETUGAS.find((p) => p.ID_PETUGAS === body.idPetugasPj);
      if (officer) {
        svc.ID_PETUGAS_PJ = officer.ID_PETUGAS;
        svc.NAMA_PETUGAS_PJ = officer.NAMA_PETUGAS;
      }
    }
    if (Array.isArray(body.fields)) {
      db.KONFIGURASI_FORM = db.KONFIGURASI_FORM.filter((f) => f.ID_LAYANAN !== svc.ID_LAYANAN);
      body.fields.forEach((f: Partial<SheetKonfigurasiForm>, idx: number) => {
        if (!f || typeof f.LABEL_PERTANYAAN !== 'string' || !f.LABEL_PERTANYAAN.trim()) return;
        const tipe = f.TIPE_ISIAN && FORM_FIELD_TYPES.includes(f.TIPE_ISIAN) ? f.TIPE_ISIAN : 'text';
        db.KONFIGURASI_FORM.push({
          ID_FIELD: f.ID_FIELD || `FLD-${Date.now()}-${idx}`,
          ID_LAYANAN: svc.ID_LAYANAN,
          LABEL_PERTANYAAN: f.LABEL_PERTANYAAN.trim(),
          TIPE_ISIAN: tipe,
          OPSI_PILIHAN: Array.isArray(f.OPSI_PILIHAN) ? f.OPSI_PILIHAN.filter(Boolean) : [],
          WAJIB: Boolean(f.WAJIB),
          PLACEHOLDER: typeof f.PLACEHOLDER === 'string' ? f.PLACEHOLDER : '',
          URUTAN: idx + 1,
        });
      });
    }

    appendActivityLog(
      db,
      { idUser: req.sessionUser!.idUser, nama: req.sessionUser!.namaLengkap, role: req.sessionUser!.role },
      'UPDATE_SERVICE',
      svc.ID_LAYANAN,
      `Memperbarui layanan "${svc.NAMA_LAYANAN}" (aktif: ${svc.STATUS_AKTIF}).`
    );
    saveDatabase(db);
    return res.json({
      service: {
        ...svc,
        fields: db.KONFIGURASI_FORM.filter((f) => f.ID_LAYANAN === svc.ID_LAYANAN),
      },
    });
  });

  app.post('/api/admin/services/import', requireAuth(['SUPER_ADMIN', 'OPERATOR']), (req: AuthedRequest, res) => {
    const items = req.body?.items;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Daftar layanan untuk diimpor kosong.' });
    }
    const db = loadDatabase();
    const now = new Date().toISOString();
    const baseTs = Date.now();
    const createdIds: string[] = [];

    items.forEach((raw: Record<string, unknown>, idx: number) => {
      const namaLayanan = String(raw?.namaLayanan || '').trim();
      const kategoriGrup = raw?.kategoriGrup as (typeof SERVICE_GROUPS)[number];
      if (namaLayanan.length < 3 || !SERVICE_GROUPS.includes(kategoriGrup)) return;

      const idLayanan = `LAY-${baseTs}-${idx}`;
      const requestedPj = String(raw?.idPetugasPj || '').trim();
      const requestedPjName = String(raw?.namaPetugasPj || '').trim();
      const officer =
        db.PETUGAS.find((p) => p.ID_PETUGAS === requestedPj) ||
        db.PETUGAS.find((p) => p.NAMA_PETUGAS.trim().toLowerCase() === requestedPjName.toLowerCase()) ||
        db.PETUGAS[0];

      const newService: SheetKategoriLayanan = {
        ID_LAYANAN: idLayanan,
        KODE_LAYANAN: `SRV-${Math.floor(100 + Math.random() * 900)}`,
        NAMA_LAYANAN: namaLayanan,
        KATEGORI_GRUP: kategoriGrup,
        DESKRIPSI: typeof raw?.deskripsi === 'string' ? raw.deskripsi.trim() : '',
        IKON: typeof raw?.ikon === 'string' && raw.ikon ? raw.ikon : 'file-text',
        PERSYARATAN_DOKUMEN:
          typeof raw?.persyaratanDokumen === 'string' && raw.persyaratanDokumen.trim()
            ? raw.persyaratanDokumen.trim()
            : 'Opsional',
        ID_PETUGAS_PJ: officer?.ID_PETUGAS || 'PTG-001',
        NAMA_PETUGAS_PJ: officer?.NAMA_PETUGAS || requestedPjName || 'Petugas Layanan Kelurahan Ampel',
        ALUR_STATUS: [...REPORT_STATUSES],
        STATUS_AKTIF: raw?.statusAktif !== false,
        URUTAN: db.KATEGORI_LAYANAN.length + 1,
        CREATED_AT: now,
      };
      db.KATEGORI_LAYANAN.push(newService);

      if (Array.isArray(raw?.fields)) {
        raw.fields.forEach((f: Partial<SheetKonfigurasiForm>, fIdx: number) => {
          if (!f || typeof f.LABEL_PERTANYAAN !== 'string' || !f.LABEL_PERTANYAAN.trim()) return;
          const tipe =
            f.TIPE_ISIAN && FORM_FIELD_TYPES.includes(f.TIPE_ISIAN) ? f.TIPE_ISIAN : 'text';
          db.KONFIGURASI_FORM.push({
            ID_FIELD: `FLD-${baseTs}-${idx}-${fIdx}`,
            ID_LAYANAN: idLayanan,
            LABEL_PERTANYAAN: f.LABEL_PERTANYAAN.trim(),
            TIPE_ISIAN: tipe,
            OPSI_PILIHAN: Array.isArray(f.OPSI_PILIHAN) ? f.OPSI_PILIHAN.filter(Boolean) : [],
            WAJIB: Boolean(f.WAJIB),
            PLACEHOLDER: typeof f.PLACEHOLDER === 'string' ? f.PLACEHOLDER : '',
            URUTAN: fIdx + 1,
          });
        });
      }
      createdIds.push(idLayanan);
    });

    if (createdIds.length === 0) {
      return res.status(400).json({ error: 'Tidak ada baris layanan valid yang dapat diimpor.' });
    }

    appendActivityLog(
      db,
      { idUser: req.sessionUser!.idUser, nama: req.sessionUser!.namaLengkap, role: req.sessionUser!.role },
      'IMPORT_SERVICES',
      createdIds[0],
      `Mengimpor ${createdIds.length} jenis layanan dari Excel.`
    );
    saveDatabase(db);
    return res.status(201).json({ ok: true, count: createdIds.length, ids: createdIds });
  });

  app.delete('/api/admin/services/:id', requireAuth(['SUPER_ADMIN', 'OPERATOR']), (req: AuthedRequest, res) => {
    const db = loadDatabase();
    const targetIdx = db.KATEGORI_LAYANAN.findIndex((s) => s.ID_LAYANAN === req.params.id);
    if (targetIdx === -1) {
      return res.status(404).json({ error: 'Layanan tidak ditemukan.' });
    }
    const [removed] = db.KATEGORI_LAYANAN.splice(targetIdx, 1);
    db.KONFIGURASI_FORM = db.KONFIGURASI_FORM.filter((f) => f.ID_LAYANAN !== removed.ID_LAYANAN);
    appendActivityLog(
      db,
      { idUser: req.sessionUser!.idUser, nama: req.sessionUser!.namaLengkap, role: req.sessionUser!.role },
      'DELETE_SERVICE',
      removed.ID_LAYANAN,
      `Menghapus layanan "${removed.NAMA_LAYANAN}" (${removed.KATEGORI_GRUP}).`
    );
    saveDatabase(db);
    return res.json({ ok: true, deletedId: removed.ID_LAYANAN });
  });

  // ===========================================================================
  // 7. USERS (MANUAL LOGIN MANAGEMENT), WARGA, PETUGAS, DRIVE, ANNOUNCEMENTS
  // ===========================================================================
  const VALID_USER_ROLES: UserRole[] = ['WARGA', 'PETUGAS', 'OPERATOR', 'KEPALA_DESA', 'SUPER_ADMIN'];
  const sanitizeAdminUser = (u: SheetUser): PublicAdminUser => ({
    ID_USER: u.ID_USER,
    USERNAME: u.USERNAME,
    NAMA_LENGKAP: u.NAMA_LENGKAP,
    EMAIL: u.EMAIL || '',
    NO_HP: u.NO_HP || '',
    ROLE: u.ROLE || 'WARGA',
    STATUS_AKUN: u.STATUS_AKUN || 'AKTIF',
    CREATED_AT: u.CREATED_AT || '',
  });

  app.get('/api/admin/users', requireAuth(['SUPER_ADMIN', 'OPERATOR']), (req: AuthedRequest, res) => {
    const db = loadDatabase();
    const isSuperAdmin = req.sessionUser!.role === 'SUPER_ADMIN';
    const list = db.USERS.filter((u) => isSuperAdmin || u.ROLE === 'WARGA').map(sanitizeAdminUser);
    return res.json({ users: list });
  });

  app.post('/api/admin/users', requireAuth(['SUPER_ADMIN', 'OPERATOR']), (req: AuthedRequest, res) => {
    const { idUser, username, namaLengkap, email, noHp, password, role, statusAkun } = req.body || {};
    const cleanUsername = typeof username === 'string' ? username.trim() : '';
    const cleanNama = typeof namaLengkap === 'string' ? namaLengkap.trim() : '';
    const cleanPass = typeof password === 'string' ? password : '';
    const reqRole: UserRole = VALID_USER_ROLES.includes(role) ? role : 'WARGA';
    const reqStatus: 'AKTIF' | 'NONAKTIF' = statusAkun === 'NONAKTIF' ? 'NONAKTIF' : 'AKTIF';

    if (cleanUsername.length < 3 || /\s/.test(cleanUsername)) {
      return res.status(400).json({ error: 'Username wajib diisi minimal 3 karakter dan tanpa spasi.' });
    }
    if (cleanNama.length < 2) {
      return res.status(400).json({ error: 'Nama lengkap wajib diisi minimal 2 karakter.' });
    }
    if (cleanPass.length < 6) {
      return res.status(400).json({ error: 'Kata sandi wajib diisi minimal 6 karakter.' });
    }
    if (req.sessionUser!.role !== 'SUPER_ADMIN' && reqRole !== 'WARGA') {
      return res.status(403).json({ error: 'Operator hanya dapat membuat akun dengan role WARGA.' });
    }

    const db = loadDatabase();
    const dup = db.USERS.find((u) => u.USERNAME.trim().toLowerCase() === cleanUsername.toLowerCase());
    if (dup) {
      return res.status(409).json({ error: `Username "${cleanUsername}" sudah digunakan.` });
    }
    const cleanId =
      typeof idUser === 'string' && idUser.trim()
        ? idUser.trim()
        : `USR-${reqRole === 'WARGA' ? 'WRG' : reqRole.slice(0, 3)}-${Date.now()}`;
    if (db.USERS.some((u) => u.ID_USER === cleanId)) {
      return res.status(409).json({ error: `ID User "${cleanId}" sudah digunakan.` });
    }

    const cleanHp = noHp ? normalizeIndonesianPhone(noHp as string | number) || String(noHp).trim() : '';
    const cleanEmail = typeof email === 'string' ? email.trim() : '';
    const now = new Date().toISOString();

    const newUser: SheetUser = {
      ID_USER: cleanId,
      USERNAME: cleanUsername,
      NAMA_LENGKAP: cleanNama,
      EMAIL: cleanEmail,
      NO_HP: cleanHp,
      PASSWORD_HASH: hashPassword(cleanPass),
      ROLE: reqRole,
      STATUS_AKUN: reqStatus,
      CREATED_AT: now,
    };
    db.USERS.push(newUser);
    appendActivityLog(
      db,
      { idUser: req.sessionUser!.idUser, nama: req.sessionUser!.namaLengkap, role: req.sessionUser!.role },
      'CREATE_USER_ACCOUNT',
      newUser.ID_USER,
      `Menambahkan akun login ${newUser.USERNAME} (${newUser.ROLE}).`
    );
    saveDatabase(db);
    return res.status(201).json({ user: sanitizeAdminUser(newUser) });
  });

  app.post('/api/admin/users/import', requireAuth(['SUPER_ADMIN', 'OPERATOR']), (req: AuthedRequest, res) => {
    const items = req.body?.items;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Daftar akun user untuk diimpor kosong.' });
    }
    const db = loadDatabase();
    const isSuperAdmin = req.sessionUser!.role === 'SUPER_ADMIN';
    const now = new Date().toISOString();
    const baseTs = Date.now();
    const createdIds: string[] = [];
    const skipped: string[] = [];

    items.forEach((raw: Record<string, unknown>, idx: number) => {
      const cleanUsername = String(raw?.username || '').trim();
      const cleanNama = String(raw?.namaLengkap || '').trim();
      const cleanPass = String(raw?.password || '');
      const reqRole: UserRole = VALID_USER_ROLES.includes(raw?.role as UserRole)
        ? (raw.role as UserRole)
        : 'WARGA';
      if (cleanUsername.length < 3 || /\s/.test(cleanUsername) || cleanNama.length < 2 || cleanPass.length < 6) {
        return;
      }
      if (!isSuperAdmin && reqRole !== 'WARGA') {
        skipped.push(cleanUsername);
        return;
      }
      if (db.USERS.some((u) => u.USERNAME.trim().toLowerCase() === cleanUsername.toLowerCase())) {
        skipped.push(cleanUsername);
        return;
      }
      let cleanId = String(raw?.idUser || '').trim() || `USR-IMP-${baseTs}-${idx}`;
      if (db.USERS.some((u) => u.ID_USER === cleanId)) {
        cleanId = `${cleanId}-${idx}`;
      }
      const rawHp = String(raw?.noHp || '').trim();
      const cleanHp = rawHp ? normalizeIndonesianPhone(rawHp) || rawHp : '';
      const cleanEmail = String(raw?.email || '').trim();
      const reqStatus: 'AKTIF' | 'NONAKTIF' =
        String(raw?.statusAkun || '').toUpperCase() === 'NONAKTIF' ? 'NONAKTIF' : 'AKTIF';

      db.USERS.push({
        ID_USER: cleanId,
        USERNAME: cleanUsername,
        NAMA_LENGKAP: cleanNama,
        EMAIL: cleanEmail,
        NO_HP: cleanHp,
        PASSWORD_HASH: hashPassword(cleanPass),
        ROLE: reqRole,
        STATUS_AKUN: reqStatus,
        CREATED_AT: now,
      });
      createdIds.push(cleanId);
    });

    if (createdIds.length === 0) {
      return res.status(400).json({
        error:
          skipped.length > 0
            ? `Semua username (${skipped.join(', ')}) sudah terdaftar atau tidak memenuhi hak akses.`
            : 'Tidak ada baris akun user valid yang dapat diimpor.',
      });
    }

    appendActivityLog(
      db,
      { idUser: req.sessionUser!.idUser, nama: req.sessionUser!.namaLengkap, role: req.sessionUser!.role },
      'IMPORT_USERS',
      createdIds[0],
      `Mengimpor ${createdIds.length} akun login dari Excel.`
    );
    saveDatabase(db);
    return res.status(201).json({ ok: true, count: createdIds.length, skipped, ids: createdIds });
  });

  app.put('/api/admin/users/:id', requireAuth(['SUPER_ADMIN', 'OPERATOR']), (req: AuthedRequest, res) => {
    const db = loadDatabase();
    const target = db.USERS.find((u) => u.ID_USER === req.params.id);
    if (!target) {
      return res.status(404).json({ error: 'Akun user tidak ditemukan.' });
    }
    const isSuperAdmin = req.sessionUser!.role === 'SUPER_ADMIN';
    if (!isSuperAdmin && target.ROLE !== 'WARGA') {
      return res.status(403).json({ error: 'Operator hanya dapat mengubah akun Warga.' });
    }

    const { username, namaLengkap, email, noHp, password, role, statusAkun } = req.body || {};
    if (typeof username === 'string' && username.trim()) {
      const nextUname = username.trim();
      if (nextUname.length < 3 || /\s/.test(nextUname)) {
        return res.status(400).json({ error: 'Username minimal 3 karakter dan tanpa spasi.' });
      }
      const dup = db.USERS.find(
        (u) => u.ID_USER !== target.ID_USER && u.USERNAME.trim().toLowerCase() === nextUname.toLowerCase()
      );
      if (dup) {
        return res.status(409).json({ error: `Username "${nextUname}" sudah digunakan akun lain.` });
      }
      target.USERNAME = nextUname;
    }
    if (typeof namaLengkap === 'string' && namaLengkap.trim()) {
      target.NAMA_LENGKAP = namaLengkap.trim();
    }
    if (typeof email === 'string') {
      target.EMAIL = email.trim();
    }
    if (noHp !== undefined) {
      const rawHp = String(noHp || '').trim();
      target.NO_HP = rawHp ? normalizeIndonesianPhone(rawHp) || rawHp : '';
    }
    if (typeof password === 'string' && password.length > 0) {
      if (password.length < 6) {
        return res.status(400).json({ error: 'Kata sandi baru minimal 6 karakter.' });
      }
      target.PASSWORD_HASH = hashPassword(password);
    }
    if (role && VALID_USER_ROLES.includes(role)) {
      if (!isSuperAdmin && role !== 'WARGA') {
        return res.status(403).json({ error: 'Operator tidak dapat mengubah role menjadi non-Warga.' });
      }
      if (target.ID_USER === req.sessionUser!.idUser && role !== target.ROLE) {
        return res.status(400).json({ error: 'Tidak dapat mengubah role akun yang sedang Anda gunakan.' });
      }
      target.ROLE = role;
    }
    if (statusAkun === 'AKTIF' || statusAkun === 'NONAKTIF') {
      if (target.ID_USER === req.sessionUser!.idUser && statusAkun === 'NONAKTIF') {
        return res.status(400).json({ error: 'Tidak dapat menonaktifkan akun yang sedang Anda gunakan.' });
      }
      target.STATUS_AKUN = statusAkun;
    }

    appendActivityLog(
      db,
      { idUser: req.sessionUser!.idUser, nama: req.sessionUser!.namaLengkap, role: req.sessionUser!.role },
      'UPDATE_USER_ACCOUNT',
      target.ID_USER,
      `Memperbarui akun login ${target.USERNAME} (${target.ROLE}, ${target.STATUS_AKUN}).`
    );
    saveDatabase(db);
    return res.json({ user: sanitizeAdminUser(target) });
  });

  app.delete('/api/admin/users/:id', requireAuth(['SUPER_ADMIN', 'OPERATOR']), (req: AuthedRequest, res) => {
    const db = loadDatabase();
    const idx = db.USERS.findIndex((u) => u.ID_USER === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Akun user tidak ditemukan.' });
    }
    const target = db.USERS[idx];
    if (target.ID_USER === req.sessionUser!.idUser) {
      return res.status(400).json({ error: 'Tidak dapat menghapus akun yang sedang Anda gunakan.' });
    }
    if (req.sessionUser!.role !== 'SUPER_ADMIN' && target.ROLE !== 'WARGA') {
      return res.status(403).json({ error: 'Operator hanya dapat menghapus akun Warga.' });
    }
    db.USERS.splice(idx, 1);
    appendActivityLog(
      db,
      { idUser: req.sessionUser!.idUser, nama: req.sessionUser!.namaLengkap, role: req.sessionUser!.role },
      'DELETE_USER_ACCOUNT',
      target.ID_USER,
      `Menghapus akun login ${target.USERNAME} (${target.ROLE}).`
    );
    saveDatabase(db);
    return res.json({ ok: true });
  });

  app.get('/api/admin/warga', requireAuth(STAFF_ROLES), (_req, res) => {
    const db = loadDatabase();
    return res.json({ warga: db.WARGA });
  });

  app.patch('/api/admin/warga/:id/verify', requireAuth(['OPERATOR', 'SUPER_ADMIN']), (req: AuthedRequest, res) => {
    const db = loadDatabase();
    const w = db.WARGA.find((item) => item.ID_WARGA === req.params.id);
    if (!w) return res.status(404).json({ error: 'Data warga tidak ditemukan.' });
    const nextStatus = req.body?.status === 'DITOLAK' ? 'DITOLAK' : 'TERVERIFIKASI';
    w.STATUS_VERIFIKASI = nextStatus;
    if (w.ID_USER) {
      const u = db.USERS.find((usr) => usr.ID_USER === w.ID_USER);
      if (u) u.STATUS_AKUN = nextStatus === 'TERVERIFIKASI' ? 'AKTIF' : 'NONAKTIF';
    }
    appendActivityLog(
      db,
      { idUser: req.sessionUser!.idUser, nama: req.sessionUser!.namaLengkap, role: req.sessionUser!.role },
      'VERIFY_WARGA',
      w.ID_WARGA,
      `Status verifikasi warga ${w.NAMA_LENGKAP} diubah menjadi ${nextStatus}.`
    );
    saveDatabase(db);
    return res.json({ warga: w });
  });

  app.get('/api/admin/petugas', requireAuth(STAFF_ROLES), (_req, res) => {
    const db = loadDatabase();
    return res.json({ petugas: db.PETUGAS });
  });

  app.post('/api/admin/petugas', requireAuth(['SUPER_ADMIN']), (req: AuthedRequest, res) => {
    const { namaPetugas, jabatan, bidangTugas, noHp, username, password } = req.body || {};
    if (typeof namaPetugas !== 'string' || !namaPetugas.trim() || typeof jabatan !== 'string') {
      return res.status(400).json({ error: 'Nama petugas dan jabatan wajib diisi.' });
    }
    const db = loadDatabase();
    const now = new Date().toISOString();
    const idUser = `USR-PTG-${Date.now()}`;
    const idPetugas = `PTG-${Date.now()}`;
    const uname = (typeof username === 'string' && username.trim()) || `petugas${db.PETUGAS.length + 1}`;
    const cleanHp = normalizeIndonesianPhone(noHp as string | number | undefined) || String(noHp || '').trim();
    db.USERS.push({
      ID_USER: idUser,
      USERNAME: uname,
      NAMA_LENGKAP: namaPetugas.trim(),
      EMAIL: `${uname}@ampel.kelurahan.id`,
      NO_HP: cleanHp,
      PASSWORD_HASH: hashPassword(typeof password === 'string' && password.length >= 6 ? password : 'PetugasAmpel2026!'),
      ROLE: 'PETUGAS',
      STATUS_AKUN: 'AKTIF',
      CREATED_AT: now,
    });
    const newOfficer = {
      ID_PETUGAS: idPetugas,
      ID_USER: idUser,
      NAMA_PETUGAS: namaPetugas.trim(),
      JABATAN: jabatan.trim(),
      BIDANG_TUGAS: String(bidangTugas || 'Pelayanan Warga'),
      NO_HP: cleanHp,
      STATUS: 'AKTIF' as const,
      CREATED_AT: now,
    };
    db.PETUGAS.push(newOfficer);
    appendActivityLog(
      db,
      { idUser: req.sessionUser!.idUser, nama: req.sessionUser!.namaLengkap, role: req.sessionUser!.role },
      'ADD_PETUGAS',
      idPetugas,
      `Menambahkan petugas ${newOfficer.NAMA_PETUGAS} (${newOfficer.JABATAN}).`
    );
    saveDatabase(db);
    return res.status(201).json({ petugas: newOfficer });
  });

  app.post('/api/admin/petugas/import', requireAuth(['SUPER_ADMIN']), (req: AuthedRequest, res) => {
    const items = req.body?.items;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Daftar data petugas untuk diimpor kosong.' });
    }
    const db = loadDatabase();
    const now = new Date().toISOString();
    const baseTs = Date.now();
    const createdIds: string[] = [];

    items.forEach((raw: Record<string, unknown>, idx: number) => {
      const namaPetugas = String(raw?.namaPetugas || '').trim();
      const jabatan = String(raw?.jabatan || '').trim();
      if (namaPetugas.length < 2 || jabatan.length < 2) return;
      const bidangTugas = String(raw?.bidangTugas || 'Pelayanan Warga').trim();
      const noHp = normalizeIndonesianPhone(raw?.noHp as string | number | undefined) || String(raw?.noHp || '').trim();
      const idUser = `USR-PTG-${baseTs}-${idx}`;
      const idPetugas = `PTG-${baseTs}-${idx}`;
      const uname = `petugas${db.PETUGAS.length + 1}_${idx}`;
      db.USERS.push({
        ID_USER: idUser,
        USERNAME: uname,
        NAMA_LENGKAP: namaPetugas,
        EMAIL: `${uname}@ampel.kelurahan.id`,
        NO_HP: noHp,
        PASSWORD_HASH: hashPassword('PetugasAmpel2026!'),
        ROLE: 'PETUGAS',
        STATUS_AKUN: 'AKTIF',
        CREATED_AT: now,
      });
      db.PETUGAS.push({
        ID_PETUGAS: idPetugas,
        ID_USER: idUser,
        NAMA_PETUGAS: namaPetugas,
        JABATAN: jabatan,
        BIDANG_TUGAS: bidangTugas,
        NO_HP: noHp,
        STATUS: 'AKTIF',
        CREATED_AT: now,
      });
      createdIds.push(idPetugas);
    });

    if (createdIds.length === 0) {
      return res.status(400).json({ error: 'Tidak ada baris petugas valid yang dapat diimpor.' });
    }

    appendActivityLog(
      db,
      { idUser: req.sessionUser!.idUser, nama: req.sessionUser!.namaLengkap, role: req.sessionUser!.role },
      'IMPORT_PETUGAS',
      createdIds[0],
      `Mengimpor ${createdIds.length} data petugas dari Excel.`
    );
    saveDatabase(db);
    return res.status(201).json({ ok: true, count: createdIds.length, ids: createdIds });
  });

  app.get('/api/admin/drive-tree', requireAuth(STAFF_ROLES), (_req, res) => {
    const db = loadDatabase();
    ensureDriveStructure();
    const ticketFolders = db.LAPORAN.map((r) => r.ID_LAPORAN);
    return res.json({
      rootFolder: 'SIWARGA_DESA',
      subfolders: DRIVE_SUBFOLDERS,
      ticketFolders,
      evidence: db.BUKTI_DOKUMEN,
    });
  });

  app.patch('/api/admin/evidence/:id/drive-link', requireAuth(STAFF_ROLES), (req: AuthedRequest, res) => {
    const { driveFileId, driveWebViewLink } = req.body || {};
    if (typeof driveFileId !== 'string' || !driveFileId.trim()) {
      return res.status(400).json({ error: 'ID file Google Drive wajib diisi.' });
    }
    const db = loadDatabase();
    const doc = db.BUKTI_DOKUMEN.find((b) => b.ID_BUKTI === req.params.id);
    if (!doc) {
      return res.status(404).json({ error: 'Dokumen bukti tidak ditemukan.' });
    }
    doc.DRIVE_FILE_ID = driveFileId.trim();
    if (typeof driveWebViewLink === 'string' && driveWebViewLink.trim()) {
      doc.DRIVE_URL = driveWebViewLink.trim();
    }
    appendActivityLog(
      db,
      { idUser: req.sessionUser!.idUser, nama: req.sessionUser!.namaLengkap, role: req.sessionUser!.role },
      'SYNC_EVIDENCE_DRIVE',
      doc.ID_LAPORAN,
      `Menyinkronkan bukti ${doc.NAMA_FILE} ke Google Drive (ID: ${doc.DRIVE_FILE_ID}).`
    );
    saveDatabase(db);
    return res.json({ evidence: doc });
  });

  app.get('/api/admin/backup-json', requireAuth(['SUPER_ADMIN', 'OPERATOR', 'KEPALA_DESA']), (_req, res) => {
    const db = loadDatabase();
    return res.json(db);
  });

  app.get('/api/admin/announcements', requireAuth(STAFF_ROLES), (_req, res) => {
    const db = loadDatabase();
    return res.json({ announcements: db.PENGUMUMAN });
  });

  app.post('/api/admin/announcements', requireAuth(['SUPER_ADMIN', 'OPERATOR', 'KEPALA_DESA']), (req: AuthedRequest, res) => {
    const { judul, ringkasan, isi, kategori } = req.body || {};
    if (typeof judul !== 'string' || judul.trim().length < 5 || typeof isi !== 'string' || isi.trim().length < 10) {
      return res.status(400).json({ error: 'Judul dan isi pengumuman wajib diisi.' });
    }
    const db = loadDatabase();
    const item = {
      ID_PENGUMUMAN: `PGM-${Date.now()}`,
      JUDUL: judul.trim(),
      RINGKASAN: typeof ringkasan === 'string' && ringkasan.trim() ? ringkasan.trim() : isi.trim().slice(0, 120),
      ISI: isi.trim(),
      KATEGORI: (kategori || 'Pelayanan') as 'Pelayanan' | 'Pembangunan' | 'Bantuan' | 'Jadwal Kelurahan' | 'Jadwal Desa',
      TANGGAL_TERBIT: new Date().toISOString().slice(0, 10),
      PENULIS: req.sessionUser!.namaLengkap,
      AKTIF: true,
    };
    db.PENGUMUMAN.unshift(item);
    appendActivityLog(
      db,
      { idUser: req.sessionUser!.idUser, nama: req.sessionUser!.namaLengkap, role: req.sessionUser!.role },
      'CREATE_ANNOUNCEMENT',
      item.ID_PENGUMUMAN,
      `Menerbitkan pengumuman "${item.JUDUL}".`
    );
    saveDatabase(db);
    return res.status(201).json({ announcement: item });
  });

  app.delete('/api/admin/announcements/:id', requireAuth(['SUPER_ADMIN', 'OPERATOR']), (req: AuthedRequest, res) => {
    const db = loadDatabase();
    db.PENGUMUMAN = db.PENGUMUMAN.filter((p) => p.ID_PENGUMUMAN !== req.params.id);
    saveDatabase(db);
    return res.json({ ok: true });
  });

  app.get('/api/admin/settings', requireAuth(STAFF_ROLES), (_req, res) => {
    const db = loadDatabase();
    return res.json({ settings: db.PENGATURAN });
  });

  app.put('/api/admin/settings', requireAuth(['SUPER_ADMIN']), (req: AuthedRequest, res) => {
    const updates = req.body?.settings;
    if (!Array.isArray(updates)) {
      return res.status(400).json({ error: 'Format pengaturan tidak valid.' });
    }
    const db = loadDatabase();
    for (const item of updates) {
      if (item && typeof item.KUNCI === 'string' && typeof item.NILAI === 'string') {
        if (item.KUNCI === 'TICKET_COUNTER') continue; // Protect sequential lock counter
        setSettingValue(db, item.KUNCI, item.NILAI);
      }
    }
    appendActivityLog(
      db,
      { idUser: req.sessionUser!.idUser, nama: req.sessionUser!.namaLengkap, role: req.sessionUser!.role },
      'UPDATE_SETTINGS',
      'PENGATURAN',
      'Memperbarui konfigurasi sistem WARGA AMPEL.'
    );
    saveDatabase(db);
    return res.json({ settings: db.PENGATURAN });
  });

  app.get('/api/admin/report-sections', requireAuth(STAFF_ROLES), (_req, res) => {
    const db = loadDatabase();
    const sectionItems = extractReportSectionItems(db.PENGATURAN);
    return res.json({
      sections: sectionItems.map((item) => item.nama),
      sectionItems,
    });
  });

  app.put('/api/admin/report-sections', requireAuth(['SUPER_ADMIN']), (req: AuthedRequest, res) => {
    const rawItems = Array.isArray(req.body?.sectionItems) ? req.body.sectionItems : req.body?.sections;
    if (!Array.isArray(rawItems)) {
      return res.status(400).json({ error: 'Daftar bidang / seksi tidak valid.' });
    }
    const db = loadDatabase();
    const existingItems = extractReportSectionItems(db.PENGATURAN);
    const sanitizedItems = sanitizeReportSectionItemsList(rawItems, existingItems);
    if (sanitizedItems.length === 0) {
      return res.status(400).json({ error: 'Minimal harus ada 1 pilihan seksi / bidang pelaporan.' });
    }
    const sectionNames = sanitizedItems.map((item) => item.nama);
    setSettingValue(db, 'BIDANG_PELAPORAN', JSON.stringify(sectionNames));
    setSettingValue(db, 'BIDANG_PELAPORAN_DETAIL', JSON.stringify(sanitizedItems));
    appendActivityLog(
      db,
      { idUser: req.sessionUser!.idUser, nama: req.sessionUser!.namaLengkap, role: req.sessionUser!.role },
      'UPDATE_REPORT_SECTIONS',
      'BIDANG_PELAPORAN',
      `Memperbarui ${sanitizedItems.length} pilihan seksi / bidang pelaporan warga.`
    );
    saveDatabase(db);
    return res.json({ ok: true, sections: sectionNames, sectionItems: sanitizedItems });
  });

  app.post('/api/admin/test-gas', requireAuth(['SUPER_ADMIN']), async (req, res) => {
    const url = String(req.body?.url || '').trim();
    if (!url.startsWith('https://script.google.com/')) {
      return res.status(400).json({ error: 'URL Web App Google Apps Script harus diawali https://script.google.com/...' });
    }
    try {
      const response = await fetch(`${url}?action=ping`);
      const text = await response.text();
      return res.json({ ok: response.ok, status: response.status, preview: text.slice(0, 300) });
    } catch (err) {
      return res.status(502).json({ error: `Gagal menghubungi endpoint GAS: ${(err as Error).message}` });
    }
  });

  app.get('/api/admin/logs', requireAuth(['SUPER_ADMIN', 'KEPALA_DESA', 'OPERATOR']), (_req, res) => {
    const db = loadDatabase();
    return res.json({ logs: db.LOG_AKTIVITAS.slice(0, 200) });
  });

  app.get('/api/admin/export', requireAuth(STAFF_ROLES), (req: AuthedRequest, res) => {
    const db = loadDatabase();
    const csv = buildCsvExport(db.LAPORAN, db.TINDAK_LANJUT);
    appendActivityLog(
      db,
      { idUser: req.sessionUser!.idUser, nama: req.sessionUser!.namaLengkap, role: req.sessionUser!.role },
      'EXPORT_CSV',
      'LAPORAN',
      `Mengekspor ${db.LAPORAN.length} laporan ke CSV.`
    );
    saveDatabase(db);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="LAPORAN_WARGA_AMPEL.csv"');
    return res.send(csv);
  });

  app.get('/api/gas-bundle', requireAuth(STAFF_ROLES), (_req, res) => {
    const gasDir = path.resolve(process.cwd(), 'gas');
    const files = ['Code.gs', 'SetupDatabase.gs', 'SetupDrive.gs', 'Frontend.html', 'DEPLOYMENT_GUIDE.md'];
    const bundle: Record<string, string> = {};
    for (const fname of files) {
      const fp = path.join(gasDir, fname);
      bundle[fname] = fs.existsSync(fp) ? fs.readFileSync(fp, 'utf8') : '';
    }
    return res.json({ bundle });
  });

  // ===========================================================================
  // 8. PORTAL STRUKTUR ORGANISASI WARGA AMPEL (PUBLIC + ADMIN CRUD)
  // ===========================================================================
  app.get('/api/public/org-structure', (_req, res) => {
    const db = loadDatabase();
    return res.json(sanitizePublicOrgData(db));
  });

  app.get('/api/admin/org-structure', requireAuth(STAFF_ROLES), (_req, res) => {
    const db = loadDatabase();
    return res.json({
      kelurahan: [...db.ORG_KELURAHAN].sort((a, b) => a.URUTAN - b.URUTAN),
      tpPkk: [...(db.ORG_TP_PKK || [])].sort((a, b) => a.URUTAN - b.URUTAN),
      lpmk: [...db.ORG_LPMK].sort((a, b) => a.URUTAN - b.URUTAN),
      rw: [...db.ORG_RW].sort((a, b) => a.URUTAN - b.URUTAN),
      rt: [...db.ORG_RT].sort((a, b) => a.URUTAN - b.URUTAN),
      kader: [...db.ORG_KADER].sort((a, b) => a.URUTAN - b.URUTAN),
      sekolah: [...(db.ORG_SEKOLAH || [])].sort((a, b) => a.URUTAN - b.URUTAN),
      guru: [...(db.ORG_GURU || [])].sort((a, b) => a.URUTAN - b.URUTAN),
      balaiRw: [...(db.ORG_BALAI_RW || [])].sort((a, b) => a.URUTAN - b.URUTAN),
      displaySettings: extractOrgDisplaySettings(db.PENGATURAN),
      summary: computeAdminOrgSummary(db),
    });
  });

  const VALID_ORG_ENTITIES: OrgEntityType[] = [
    'kelurahan',
    'tp_pkk',
    'lpmk',
    'rw',
    'rt',
    'kader',
    'sekolah',
    'guru',
    'balai_rw',
  ];

  app.post('/api/admin/org/:entity', requireAuth(['SUPER_ADMIN', 'OPERATOR']), (req: AuthedRequest, res) => {
    const entity = req.params.entity as OrgEntityType;
    if (!VALID_ORG_ENTITIES.includes(entity)) {
      return res.status(400).json({ error: 'Jenis entitas struktur organisasi tidak valid.' });
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const db = loadDatabase();
    const validationError = validateOrgInput(entity, body, db);
    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    const now = new Date().toISOString();
    const tampilkanHp = body.tampilkanHp === true; // Default: disembunyikan (false)
    const tampilkanPublik = body.tampilkanPublik !== false;
    const aktif = body.aktif !== false;
    const urutan = Number(body.urutan) || 99;
    const fotoUrl = String(body.fotoUrl || '').trim();
    const noHp = normalizeIndonesianPhone(body.noHp as string | number | undefined);
    let createdId = '';
    let labelNama = '';

    if (entity === 'kelurahan') {
      createdId = `KEL-${Date.now()}`;
      labelNama = String(body.nama).trim();
      const tingkatRaw = String(body.tingkat || 'STAF').toUpperCase();
      const tingkat = tingkatRaw === 'LURAH' || tingkatRaw === 'KASI' ? tingkatRaw : 'STAF';
      db.ORG_KELURAHAN.push({
        ID_KELURAHAN: createdId,
        NAMA: labelNama,
        JABATAN: String(body.jabatan).trim(),
        TINGKAT: tingkat,
        WILAYAH_TUGAS: String(body.wilayahTugas || '').trim(),
        FOTO_URL: fotoUrl,
        NO_HP: noHp,
        TAMPILKAN_HP: tampilkanHp,
        TAMPILKAN_PUBLIK: tampilkanPublik,
        AKTIF: aktif,
        URUTAN: urutan,
        CREATED_AT: now,
        UPDATED_AT: now,
      });
    } else if (entity === 'tp_pkk') {
      createdId = `PKK-${Date.now()}`;
      labelNama = String(body.nama).trim();
      const jabatan = String(body.jabatan).trim();
      db.ORG_TP_PKK = db.ORG_TP_PKK || [];
      db.ORG_TP_PKK.push({
        ID_PKK: createdId,
        NAMA: labelNama,
        JABATAN: jabatan,
        POKJA: inferTpPkkPokja(jabatan, String(body.pokja || '')),
        BIDANG: String(body.bidang || '').trim(),
        FOTO_URL: fotoUrl,
        NO_HP: noHp,
        TAMPILKAN_HP: tampilkanHp,
        TAMPILKAN_PUBLIK: tampilkanPublik,
        AKTIF: aktif,
        URUTAN: urutan,
        CREATED_AT: now,
        UPDATED_AT: now,
      });
    } else if (entity === 'lpmk') {
      createdId = `LPMK-${Date.now()}`;
      labelNama = String(body.nama).trim();
      db.ORG_LPMK.push({
        ID_LPMK: createdId,
        NAMA: labelNama,
        JABATAN: String(body.jabatan).trim(),
        BIDANG: String(body.bidang || '').trim(),
        FOTO_URL: fotoUrl,
        NO_HP: noHp,
        TAMPILKAN_HP: tampilkanHp,
        TAMPILKAN_PUBLIK: tampilkanPublik,
        AKTIF: aktif,
        URUTAN: urutan,
        CREATED_AT: now,
        UPDATED_AT: now,
      });
    } else if (entity === 'rw') {
      createdId = `RW-${Date.now()}`;
      labelNama = String(body.namaKetua ?? body.nama).trim();
      db.ORG_RW.push({
        ID_RW: createdId,
        NOMOR_RW: String(body.nomorRw).trim(),
        NAMA_KETUA: labelNama,
        JABATAN: String(body.jabatan).trim(),
        WILAYAH_TUGAS: String(body.wilayahTugas).trim(),
        FOTO_URL: fotoUrl,
        NO_HP: noHp,
        TAMPILKAN_HP: tampilkanHp,
        TAMPILKAN_PUBLIK: tampilkanPublik,
        AKTIF: aktif,
        URUTAN: urutan,
        CREATED_AT: now,
        UPDATED_AT: now,
      });
    } else if (entity === 'rt') {
      createdId = `RT-${Date.now()}`;
      labelNama = String(body.namaKetua ?? body.nama).trim();
      db.ORG_RT.push({
        ID_RT: createdId,
        ID_RW: String(body.idRw).trim(),
        NOMOR_RT: String(body.nomorRt).trim(),
        NAMA_KETUA: labelNama,
        JABATAN: String(body.jabatan).trim(),
        WILAYAH_TUGAS: String(body.wilayahTugas || '').trim(),
        FOTO_URL: fotoUrl,
        NO_HP: noHp,
        TAMPILKAN_HP: tampilkanHp,
        TAMPILKAN_PUBLIK: tampilkanPublik,
        AKTIF: aktif,
        URUTAN: urutan,
        CREATED_AT: now,
        UPDATED_AT: now,
      });
    } else if (entity === 'kader') {
      createdId = `KDR-${Date.now()}`;
      labelNama = String(body.nama).trim();
      db.ORG_KADER.push({
        ID_KADER: createdId,
        ID_RT: String(body.idRt).trim(),
        NAMA: labelNama,
        JABATAN: String(body.jabatan).trim(),
        FOTO_URL: fotoUrl,
        NO_HP: noHp,
        TAMPILKAN_HP: tampilkanHp,
        TAMPILKAN_PUBLIK: tampilkanPublik,
        AKTIF: aktif,
        URUTAN: urutan,
        CREATED_AT: now,
        UPDATED_AT: now,
      });
    } else if (entity === 'sekolah') {
      createdId = `SKL-${Date.now()}`;
      labelNama = String(body.namaSekolah ?? body.nama).trim();
      db.ORG_SEKOLAH = db.ORG_SEKOLAH || [];
      db.ORG_SEKOLAH.push({
        ID_SEKOLAH: createdId,
        NAMA_SEKOLAH: labelNama,
        JENJANG: String(body.jenjang || 'SD / MI').trim() as typeof db.ORG_SEKOLAH[number]['JENJANG'],
        KEPALA_SEKOLAH: String(body.kepalaSekolah || '').trim(),
        ALAMAT: String(body.alamat).trim(),
        MAPS_URL: String(body.mapsUrl || '').trim(),
        FOTO_URL: fotoUrl,
        NO_HP: noHp,
        TAMPILKAN_HP: tampilkanHp,
        TAMPILKAN_PUBLIK: tampilkanPublik,
        AKTIF: aktif,
        URUTAN: urutan,
        CREATED_AT: now,
        UPDATED_AT: now,
      });
    } else if (entity === 'guru') {
      createdId = `GRU-${Date.now()}`;
      labelNama = String(body.nama).trim();
      db.ORG_GURU = db.ORG_GURU || [];
      db.ORG_GURU.push({
        ID_GURU: createdId,
        ID_SEKOLAH: String(body.idSekolah).trim(),
        NAMA: labelNama,
        JABATAN: String(body.jabatan).trim(),
        FOTO_URL: fotoUrl,
        NO_HP: noHp,
        TAMPILKAN_HP: tampilkanHp,
        TAMPILKAN_PUBLIK: tampilkanPublik,
        AKTIF: aktif,
        URUTAN: urutan,
        CREATED_AT: now,
        UPDATED_AT: now,
      });
    } else if (entity === 'balai_rw') {
      createdId = `BLI-${Date.now()}`;
      labelNama = String(body.namaBalai ?? body.nama).trim();
      db.ORG_BALAI_RW = db.ORG_BALAI_RW || [];
      db.ORG_BALAI_RW.push({
        ID_BALAI: createdId,
        ID_RW: String(body.idRw).trim(),
        NAMA_BALAI: labelNama,
        ALAMAT: String(body.alamat).trim(),
        JAM_LAYANAN: String(body.jamLayanan || '').trim(),
        MAPS_URL: String(body.mapsUrl || '').trim(),
        FOTO_URL: fotoUrl,
        NO_HP: noHp,
        TAMPILKAN_HP: tampilkanHp,
        TAMPILKAN_PUBLIK: tampilkanPublik,
        AKTIF: aktif,
        URUTAN: urutan,
        CREATED_AT: now,
        UPDATED_AT: now,
      });
    }

    appendActivityLog(
      db,
      { idUser: req.sessionUser!.idUser, nama: req.sessionUser!.namaLengkap, role: req.sessionUser!.role },
      `ORG_CREATE_${entity.toUpperCase()}`,
      createdId,
      `Menambahkan data ${entity.toUpperCase()}: ${labelNama}.`
    );
    saveDatabase(db);
    return res.status(201).json({ ok: true, id: createdId });
  });

  app.post('/api/admin/org/:entity/import', requireAuth(['SUPER_ADMIN', 'OPERATOR']), (req: AuthedRequest, res) => {
    const entity = req.params.entity as OrgEntityType;
    if (!VALID_ORG_ENTITIES.includes(entity)) {
      return res.status(400).json({ error: 'Jenis entitas struktur organisasi tidak valid.' });
    }
    const items = req.body?.items;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Daftar data Excel untuk diimpor kosong.' });
    }

    const db = loadDatabase();
    for (let i = 0; i < items.length; i++) {
      const body = (items[i] || {}) as Record<string, unknown>;
      const validationError = validateOrgInput(entity, body, db);
      if (validationError) {
        return res.status(400).json({ error: `Baris ke-${i + 1}: ${validationError}` });
      }
    }

    const now = new Date().toISOString();
    const baseTs = Date.now();
    const createdIds: string[] = [];

    items.forEach((raw: Record<string, unknown>, idx: number) => {
      const body = raw || {};
      const tampilkanHp = body.tampilkanHp === true;
      const tampilkanPublik = body.tampilkanPublik !== false;
      const aktif = body.aktif !== false;
      const urutan = Number(body.urutan) || idx + 1;
      const fotoUrl = String(body.fotoUrl || '').trim();
      const noHp = normalizeIndonesianPhone(body.noHp as string | number | undefined);

      if (entity === 'kelurahan') {
        const id = `KEL-${baseTs}-${idx}`;
        const tingkatRaw = String(body.tingkat || 'STAF').toUpperCase();
        const tingkat = tingkatRaw === 'LURAH' || tingkatRaw === 'KASI' ? tingkatRaw : 'STAF';
        db.ORG_KELURAHAN.push({
          ID_KELURAHAN: id,
          NAMA: String(body.nama).trim(),
          JABATAN: String(body.jabatan).trim(),
          TINGKAT: tingkat,
          WILAYAH_TUGAS: String(body.wilayahTugas || '').trim(),
          FOTO_URL: fotoUrl,
          NO_HP: noHp,
          TAMPILKAN_HP: tampilkanHp,
          TAMPILKAN_PUBLIK: tampilkanPublik,
          AKTIF: aktif,
          URUTAN: urutan,
          CREATED_AT: now,
          UPDATED_AT: now,
        });
        createdIds.push(id);
      } else if (entity === 'tp_pkk') {
        const id = `PKK-${baseTs}-${idx}`;
        const jabatan = String(body.jabatan).trim();
        db.ORG_TP_PKK = db.ORG_TP_PKK || [];
        db.ORG_TP_PKK.push({
          ID_PKK: id,
          NAMA: String(body.nama).trim(),
          JABATAN: jabatan,
          POKJA: inferTpPkkPokja(jabatan, String(body.pokja || '')),
          BIDANG: String(body.bidang || '').trim(),
          FOTO_URL: fotoUrl,
          NO_HP: noHp,
          TAMPILKAN_HP: tampilkanHp,
          TAMPILKAN_PUBLIK: tampilkanPublik,
          AKTIF: aktif,
          URUTAN: urutan,
          CREATED_AT: now,
          UPDATED_AT: now,
        });
        createdIds.push(id);
      } else if (entity === 'lpmk') {
        const id = `LPMK-${baseTs}-${idx}`;
        db.ORG_LPMK.push({
          ID_LPMK: id,
          NAMA: String(body.nama).trim(),
          JABATAN: String(body.jabatan).trim(),
          BIDANG: String(body.bidang || '').trim(),
          FOTO_URL: fotoUrl,
          NO_HP: noHp,
          TAMPILKAN_HP: tampilkanHp,
          TAMPILKAN_PUBLIK: tampilkanPublik,
          AKTIF: aktif,
          URUTAN: urutan,
          CREATED_AT: now,
          UPDATED_AT: now,
        });
        createdIds.push(id);
      } else if (entity === 'rw') {
        const id = `RW-${baseTs}-${idx}`;
        db.ORG_RW.push({
          ID_RW: id,
          NOMOR_RW: String(body.nomorRw).trim(),
          NAMA_KETUA: String(body.namaKetua ?? body.nama).trim(),
          JABATAN: String(body.jabatan).trim(),
          WILAYAH_TUGAS: String(body.wilayahTugas).trim(),
          FOTO_URL: fotoUrl,
          NO_HP: noHp,
          TAMPILKAN_HP: tampilkanHp,
          TAMPILKAN_PUBLIK: tampilkanPublik,
          AKTIF: aktif,
          URUTAN: urutan,
          CREATED_AT: now,
          UPDATED_AT: now,
        });
        createdIds.push(id);
      } else if (entity === 'rt') {
        const id = `RT-${baseTs}-${idx}`;
        db.ORG_RT.push({
          ID_RT: id,
          ID_RW: String(body.idRw).trim(),
          NOMOR_RT: String(body.nomorRt).trim(),
          NAMA_KETUA: String(body.namaKetua ?? body.nama).trim(),
          JABATAN: String(body.jabatan).trim(),
          WILAYAH_TUGAS: String(body.wilayahTugas || '').trim(),
          FOTO_URL: fotoUrl,
          NO_HP: noHp,
          TAMPILKAN_HP: tampilkanHp,
          TAMPILKAN_PUBLIK: tampilkanPublik,
          AKTIF: aktif,
          URUTAN: urutan,
          CREATED_AT: now,
          UPDATED_AT: now,
        });
        createdIds.push(id);
      } else if (entity === 'kader') {
        const id = `KDR-${baseTs}-${idx}`;
        db.ORG_KADER.push({
          ID_KADER: id,
          ID_RT: String(body.idRt).trim(),
          NAMA: String(body.nama).trim(),
          JABATAN: String(body.jabatan).trim(),
          FOTO_URL: fotoUrl,
          NO_HP: noHp,
          TAMPILKAN_HP: tampilkanHp,
          TAMPILKAN_PUBLIK: tampilkanPublik,
          AKTIF: aktif,
          URUTAN: urutan,
          CREATED_AT: now,
          UPDATED_AT: now,
        });
        createdIds.push(id);
      } else if (entity === 'sekolah') {
        const id = `SKL-${baseTs}-${idx}`;
        db.ORG_SEKOLAH = db.ORG_SEKOLAH || [];
        db.ORG_SEKOLAH.push({
          ID_SEKOLAH: id,
          NAMA_SEKOLAH: String(body.namaSekolah ?? body.nama).trim(),
          JENJANG: String(body.jenjang || 'SD / MI').trim() as typeof db.ORG_SEKOLAH[number]['JENJANG'],
          KEPALA_SEKOLAH: String(body.kepalaSekolah || '').trim(),
          ALAMAT: String(body.alamat).trim(),
          MAPS_URL: String(body.mapsUrl || '').trim(),
          FOTO_URL: fotoUrl,
          NO_HP: noHp,
          TAMPILKAN_HP: tampilkanHp,
          TAMPILKAN_PUBLIK: tampilkanPublik,
          AKTIF: aktif,
          URUTAN: urutan,
          CREATED_AT: now,
          UPDATED_AT: now,
        });
        createdIds.push(id);
      } else if (entity === 'guru') {
        const id = `GRU-${baseTs}-${idx}`;
        db.ORG_GURU = db.ORG_GURU || [];
        db.ORG_GURU.push({
          ID_GURU: id,
          ID_SEKOLAH: String(body.idSekolah).trim(),
          NAMA: String(body.nama).trim(),
          JABATAN: String(body.jabatan).trim(),
          FOTO_URL: fotoUrl,
          NO_HP: noHp,
          TAMPILKAN_HP: tampilkanHp,
          TAMPILKAN_PUBLIK: tampilkanPublik,
          AKTIF: aktif,
          URUTAN: urutan,
          CREATED_AT: now,
          UPDATED_AT: now,
        });
        createdIds.push(id);
      } else if (entity === 'balai_rw') {
        const id = `BLI-${baseTs}-${idx}`;
        db.ORG_BALAI_RW = db.ORG_BALAI_RW || [];
        db.ORG_BALAI_RW.push({
          ID_BALAI: id,
          ID_RW: String(body.idRw).trim(),
          NAMA_BALAI: String(body.namaBalai ?? body.nama).trim(),
          ALAMAT: String(body.alamat).trim(),
          JAM_LAYANAN: String(body.jamLayanan || '').trim(),
          MAPS_URL: String(body.mapsUrl || '').trim(),
          FOTO_URL: fotoUrl,
          NO_HP: noHp,
          TAMPILKAN_HP: tampilkanHp,
          TAMPILKAN_PUBLIK: tampilkanPublik,
          AKTIF: aktif,
          URUTAN: urutan,
          CREATED_AT: now,
          UPDATED_AT: now,
        });
        createdIds.push(id);
      }
    });

    appendActivityLog(
      db,
      { idUser: req.sessionUser!.idUser, nama: req.sessionUser!.namaLengkap, role: req.sessionUser!.role },
      `ORG_IMPORT_${entity.toUpperCase()}`,
      createdIds[0] || entity.toUpperCase(),
      `Mengimpor ${createdIds.length} data ${entity.toUpperCase()} dari file Excel.`
    );
    saveDatabase(db);
    return res.status(201).json({ ok: true, count: createdIds.length, ids: createdIds });
  });

  app.put('/api/admin/org/:entity/:id', requireAuth(['SUPER_ADMIN', 'OPERATOR']), (req: AuthedRequest, res) => {
    const entity = req.params.entity as OrgEntityType;
    const id = req.params.id;
    if (!VALID_ORG_ENTITIES.includes(entity)) {
      return res.status(400).json({ error: 'Jenis entitas struktur organisasi tidak valid.' });
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const db = loadDatabase();
    const validationError = validateOrgInput(entity, body, db);
    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    const now = new Date().toISOString();
    let labelNama = '';

    if (entity === 'kelurahan') {
      const target = db.ORG_KELURAHAN.find((item) => item.ID_KELURAHAN === id);
      if (!target) return res.status(404).json({ error: 'Data kelurahan tidak ditemukan.' });
      const tingkatRaw = String(body.tingkat || target.TINGKAT).toUpperCase();
      target.NAMA = String(body.nama).trim();
      target.JABATAN = String(body.jabatan).trim();
      target.TINGKAT = tingkatRaw === 'LURAH' || tingkatRaw === 'KASI' ? tingkatRaw : 'STAF';
      target.WILAYAH_TUGAS = String(body.wilayahTugas || '').trim();
      target.FOTO_URL = String(body.fotoUrl || '').trim();
      target.NO_HP = normalizeIndonesianPhone(body.noHp as string | number | undefined);
      target.TAMPILKAN_HP = body.tampilkanHp === true;
      target.TAMPILKAN_PUBLIK = body.tampilkanPublik !== false;
      target.AKTIF = body.aktif !== false;
      target.URUTAN = Number(body.urutan) || target.URUTAN;
      target.UPDATED_AT = now;
      labelNama = target.NAMA;
    } else if (entity === 'tp_pkk') {
      const target = (db.ORG_TP_PKK || []).find((item) => item.ID_PKK === id);
      if (!target) return res.status(404).json({ error: 'Data TP PKK tidak ditemukan.' });
      const jabatan = String(body.jabatan).trim();
      target.NAMA = String(body.nama).trim();
      target.JABATAN = jabatan;
      target.POKJA = inferTpPkkPokja(jabatan, String(body.pokja || ''));
      target.BIDANG = String(body.bidang || '').trim();
      target.FOTO_URL = String(body.fotoUrl || '').trim();
      target.NO_HP = normalizeIndonesianPhone(body.noHp as string | number | undefined);
      target.TAMPILKAN_HP = body.tampilkanHp === true;
      target.TAMPILKAN_PUBLIK = body.tampilkanPublik !== false;
      target.AKTIF = body.aktif !== false;
      target.URUTAN = Number(body.urutan) || target.URUTAN;
      target.UPDATED_AT = now;
      labelNama = target.NAMA;
    } else if (entity === 'lpmk') {
      const target = db.ORG_LPMK.find((item) => item.ID_LPMK === id);
      if (!target) return res.status(404).json({ error: 'Data LPMK tidak ditemukan.' });
      target.NAMA = String(body.nama).trim();
      target.JABATAN = String(body.jabatan).trim();
      target.BIDANG = String(body.bidang || '').trim();
      target.FOTO_URL = String(body.fotoUrl || '').trim();
      target.NO_HP = normalizeIndonesianPhone(body.noHp as string | number | undefined);
      target.TAMPILKAN_HP = body.tampilkanHp === true;
      target.TAMPILKAN_PUBLIK = body.tampilkanPublik !== false;
      target.AKTIF = body.aktif !== false;
      target.URUTAN = Number(body.urutan) || target.URUTAN;
      target.UPDATED_AT = now;
      labelNama = target.NAMA;
    } else if (entity === 'rw') {
      const target = db.ORG_RW.find((item) => item.ID_RW === id);
      if (!target) return res.status(404).json({ error: 'Data RW tidak ditemukan.' });
      target.NOMOR_RW = String(body.nomorRw).trim();
      target.NAMA_KETUA = String(body.namaKetua ?? body.nama).trim();
      target.JABATAN = String(body.jabatan).trim();
      target.WILAYAH_TUGAS = String(body.wilayahTugas).trim();
      target.FOTO_URL = String(body.fotoUrl || '').trim();
      target.NO_HP = normalizeIndonesianPhone(body.noHp as string | number | undefined);
      target.TAMPILKAN_HP = body.tampilkanHp === true;
      target.TAMPILKAN_PUBLIK = body.tampilkanPublik !== false;
      target.AKTIF = body.aktif !== false;
      target.URUTAN = Number(body.urutan) || target.URUTAN;
      target.UPDATED_AT = now;
      labelNama = target.NAMA_KETUA;
    } else if (entity === 'rt') {
      const target = db.ORG_RT.find((item) => item.ID_RT === id);
      if (!target) return res.status(404).json({ error: 'Data RT tidak ditemukan.' });
      target.ID_RW = String(body.idRw).trim();
      target.NOMOR_RT = String(body.nomorRt).trim();
      target.NAMA_KETUA = String(body.namaKetua ?? body.nama).trim();
      target.JABATAN = String(body.jabatan).trim();
      target.WILAYAH_TUGAS = String(body.wilayahTugas || '').trim();
      target.FOTO_URL = String(body.fotoUrl || '').trim();
      target.NO_HP = normalizeIndonesianPhone(body.noHp as string | number | undefined);
      target.TAMPILKAN_HP = body.tampilkanHp === true;
      target.TAMPILKAN_PUBLIK = body.tampilkanPublik !== false;
      target.AKTIF = body.aktif !== false;
      target.URUTAN = Number(body.urutan) || target.URUTAN;
      target.UPDATED_AT = now;
      labelNama = target.NAMA_KETUA;
    } else if (entity === 'kader') {
      const target = db.ORG_KADER.find((item) => item.ID_KADER === id);
      if (!target) return res.status(404).json({ error: 'Data Kader tidak ditemukan.' });
      target.ID_RT = String(body.idRt).trim();
      target.NAMA = String(body.nama).trim();
      target.JABATAN = String(body.jabatan).trim();
      target.FOTO_URL = String(body.fotoUrl || '').trim();
      target.NO_HP = normalizeIndonesianPhone(body.noHp as string | number | undefined);
      target.TAMPILKAN_HP = body.tampilkanHp === true;
      target.TAMPILKAN_PUBLIK = body.tampilkanPublik !== false;
      target.AKTIF = body.aktif !== false;
      target.URUTAN = Number(body.urutan) || target.URUTAN;
      target.UPDATED_AT = now;
      labelNama = target.NAMA;
    } else if (entity === 'sekolah') {
      const target = (db.ORG_SEKOLAH || []).find((item) => item.ID_SEKOLAH === id);
      if (!target) return res.status(404).json({ error: 'Data Sekolah tidak ditemukan.' });
      target.NAMA_SEKOLAH = String(body.namaSekolah ?? body.nama).trim();
      target.JENJANG = String(body.jenjang || target.JENJANG).trim() as typeof target.JENJANG;
      target.KEPALA_SEKOLAH = String(body.kepalaSekolah || '').trim();
      target.ALAMAT = String(body.alamat).trim();
      target.MAPS_URL = String(body.mapsUrl || '').trim();
      target.FOTO_URL = String(body.fotoUrl || '').trim();
      target.NO_HP = normalizeIndonesianPhone(body.noHp as string | number | undefined);
      target.TAMPILKAN_HP = body.tampilkanHp === true;
      target.TAMPILKAN_PUBLIK = body.tampilkanPublik !== false;
      target.AKTIF = body.aktif !== false;
      target.URUTAN = Number(body.urutan) || target.URUTAN;
      target.UPDATED_AT = now;
      labelNama = target.NAMA_SEKOLAH;
    } else if (entity === 'guru') {
      const target = (db.ORG_GURU || []).find((item) => item.ID_GURU === id);
      if (!target) return res.status(404).json({ error: 'Data Guru tidak ditemukan.' });
      target.ID_SEKOLAH = String(body.idSekolah).trim();
      target.NAMA = String(body.nama).trim();
      target.JABATAN = String(body.jabatan).trim();
      target.FOTO_URL = String(body.fotoUrl || '').trim();
      target.NO_HP = normalizeIndonesianPhone(body.noHp as string | number | undefined);
      target.TAMPILKAN_HP = body.tampilkanHp === true;
      target.TAMPILKAN_PUBLIK = body.tampilkanPublik !== false;
      target.AKTIF = body.aktif !== false;
      target.URUTAN = Number(body.urutan) || target.URUTAN;
      target.UPDATED_AT = now;
      labelNama = target.NAMA;
    } else if (entity === 'balai_rw') {
      const target = (db.ORG_BALAI_RW || []).find((item) => item.ID_BALAI === id);
      if (!target) return res.status(404).json({ error: 'Data Balai RW tidak ditemukan.' });
      target.ID_RW = String(body.idRw).trim();
      target.NAMA_BALAI = String(body.namaBalai ?? body.nama).trim();
      target.ALAMAT = String(body.alamat).trim();
      target.JAM_LAYANAN = String(body.jamLayanan || '').trim();
      target.MAPS_URL = String(body.mapsUrl || '').trim();
      target.FOTO_URL = String(body.fotoUrl || '').trim();
      target.NO_HP = normalizeIndonesianPhone(body.noHp as string | number | undefined);
      target.TAMPILKAN_HP = body.tampilkanHp === true;
      target.TAMPILKAN_PUBLIK = body.tampilkanPublik !== false;
      target.AKTIF = body.aktif !== false;
      target.URUTAN = Number(body.urutan) || target.URUTAN;
      target.UPDATED_AT = now;
      labelNama = target.NAMA_BALAI;
    }

    appendActivityLog(
      db,
      { idUser: req.sessionUser!.idUser, nama: req.sessionUser!.namaLengkap, role: req.sessionUser!.role },
      `ORG_UPDATE_${entity.toUpperCase()}`,
      id,
      `Memperbarui data ${entity.toUpperCase()}: ${labelNama}.`
    );
    saveDatabase(db);
    return res.json({ ok: true, id });
  });

  app.delete('/api/admin/org/:entity/:id', requireAuth(['SUPER_ADMIN', 'OPERATOR']), (req: AuthedRequest, res) => {
    const entity = req.params.entity as OrgEntityType;
    const id = req.params.id;
    const db = loadDatabase();
    let deletedLabel = '';

    if (entity === 'kelurahan') {
      const idx = db.ORG_KELURAHAN.findIndex((item) => item.ID_KELURAHAN === id);
      if (idx === -1) return res.status(404).json({ error: 'Data kelurahan tidak ditemukan.' });
      deletedLabel = db.ORG_KELURAHAN[idx].NAMA;
      db.ORG_KELURAHAN.splice(idx, 1);
    } else if (entity === 'tp_pkk') {
      db.ORG_TP_PKK = db.ORG_TP_PKK || [];
      const idx = db.ORG_TP_PKK.findIndex((item) => item.ID_PKK === id);
      if (idx === -1) return res.status(404).json({ error: 'Data TP PKK tidak ditemukan.' });
      deletedLabel = db.ORG_TP_PKK[idx].NAMA;
      db.ORG_TP_PKK.splice(idx, 1);
    } else if (entity === 'lpmk') {
      const idx = db.ORG_LPMK.findIndex((item) => item.ID_LPMK === id);
      if (idx === -1) return res.status(404).json({ error: 'Data LPMK tidak ditemukan.' });
      deletedLabel = db.ORG_LPMK[idx].NAMA;
      db.ORG_LPMK.splice(idx, 1);
    } else if (entity === 'rw') {
      if (db.ORG_RT.some((t) => t.ID_RW === id)) {
        return res.status(400).json({
          error: 'RW masih memiliki daftar RT. Pindahkan atau hapus RT di bawah RW ini terlebih dahulu.',
        });
      }
      if ((db.ORG_BALAI_RW || []).some((b) => b.ID_RW === id)) {
        return res.status(400).json({
          error: 'RW masih terhubung dengan data Balai RW. Hapus atau pindahkan Balai RW terlebih dahulu.',
        });
      }
      const idx = db.ORG_RW.findIndex((item) => item.ID_RW === id);
      if (idx === -1) return res.status(404).json({ error: 'Data RW tidak ditemukan.' });
      deletedLabel = `${db.ORG_RW[idx].NOMOR_RW} (${db.ORG_RW[idx].NAMA_KETUA})`;
      db.ORG_RW.splice(idx, 1);
    } else if (entity === 'rt') {
      if (db.ORG_KADER.some((k) => k.ID_RT === id)) {
        return res.status(400).json({
          error: 'RT masih memiliki Kader terdaftar. Pindahkan atau hapus kader di RT ini terlebih dahulu.',
        });
      }
      const idx = db.ORG_RT.findIndex((item) => item.ID_RT === id);
      if (idx === -1) return res.status(404).json({ error: 'Data RT tidak ditemukan.' });
      deletedLabel = `${db.ORG_RT[idx].NOMOR_RT} (${db.ORG_RT[idx].NAMA_KETUA})`;
      db.ORG_RT.splice(idx, 1);
    } else if (entity === 'kader') {
      const idx = db.ORG_KADER.findIndex((item) => item.ID_KADER === id);
      if (idx === -1) return res.status(404).json({ error: 'Data Kader tidak ditemukan.' });
      deletedLabel = db.ORG_KADER[idx].NAMA;
      db.ORG_KADER.splice(idx, 1);
    } else if (entity === 'sekolah') {
      if ((db.ORG_GURU || []).some((g) => g.ID_SEKOLAH === id)) {
        return res.status(400).json({
          error: 'Sekolah masih memiliki daftar Guru. Pindahkan atau hapus data guru di sekolah ini terlebih dahulu.',
        });
      }
      db.ORG_SEKOLAH = db.ORG_SEKOLAH || [];
      const idx = db.ORG_SEKOLAH.findIndex((item) => item.ID_SEKOLAH === id);
      if (idx === -1) return res.status(404).json({ error: 'Data Sekolah tidak ditemukan.' });
      deletedLabel = db.ORG_SEKOLAH[idx].NAMA_SEKOLAH;
      db.ORG_SEKOLAH.splice(idx, 1);
    } else if (entity === 'guru') {
      db.ORG_GURU = db.ORG_GURU || [];
      const idx = db.ORG_GURU.findIndex((item) => item.ID_GURU === id);
      if (idx === -1) return res.status(404).json({ error: 'Data Guru tidak ditemukan.' });
      deletedLabel = db.ORG_GURU[idx].NAMA;
      db.ORG_GURU.splice(idx, 1);
    } else if (entity === 'balai_rw') {
      db.ORG_BALAI_RW = db.ORG_BALAI_RW || [];
      const idx = db.ORG_BALAI_RW.findIndex((item) => item.ID_BALAI === id);
      if (idx === -1) return res.status(404).json({ error: 'Data Balai RW tidak ditemukan.' });
      deletedLabel = db.ORG_BALAI_RW[idx].NAMA_BALAI;
      db.ORG_BALAI_RW.splice(idx, 1);
    } else {
      return res.status(400).json({ error: 'Jenis entitas struktur organisasi tidak valid.' });
    }

    appendActivityLog(
      db,
      { idUser: req.sessionUser!.idUser, nama: req.sessionUser!.namaLengkap, role: req.sessionUser!.role },
      `ORG_DELETE_${entity.toUpperCase()}`,
      id,
      `Menghapus data ${entity.toUpperCase()}: ${deletedLabel}.`
    );
    saveDatabase(db);
    return res.json({ ok: true });
  });

  app.put('/api/admin/org-settings', requireAuth(['SUPER_ADMIN', 'OPERATOR']), (req: AuthedRequest, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const db = loadDatabase();
    if (typeof body.pengumumanBeranda === 'string') {
      setSettingValue(db, 'ORG_PENGUMUMAN', body.pengumumanBeranda.trim());
    }
    if (Array.isArray(body.urutanBagian)) {
      setSettingValue(db, 'ORG_URUTAN_BAGIAN', JSON.stringify(body.urutanBagian));
    }
    if (body.tampilkanBagian && typeof body.tampilkanBagian === 'object') {
      setSettingValue(db, 'ORG_TAMPILKAN_BAGIAN', JSON.stringify(body.tampilkanBagian));
    }
    appendActivityLog(
      db,
      { idUser: req.sessionUser!.idUser, nama: req.sessionUser!.namaLengkap, role: req.sessionUser!.role },
      'ORG_UPDATE_SETTINGS',
      'PENGATURAN',
      'Memperbarui pengaturan tampilan dan pengumuman Struktur Organisasi.'
    );
    saveDatabase(db);
    return res.json({ displaySettings: extractOrgDisplaySettings(db.PENGATURAN) });
  });

  // ===========================================================================
  // BERANDA WARGA AMPEL (PUBLIK & KELOLA KONTEN KHUSUS SUPER_ADMIN)
  // ===========================================================================
  const buildBerandaFooter = (db: SiwargaDatabase): BerandaFooterInfo => ({
    namaKantor: getSettingValue(db, 'FOOTER_NAMA_KANTOR', 'Balai Kelurahan Ampel'),
    alamat: getSettingValue(
      db,
      'FOOTER_ALAMAT',
      'Jl. Raya Kelurahan Ampel No. 01, Kecamatan Wuluhan, Kabupaten Jember'
    ),
    telepon: getSettingValue(db, 'FOOTER_TELEPON', '(0336) 621-104 / 0811-0000-0003'),
    email: getSettingValue(db, 'FOOTER_EMAIL', 'pelayanan@ampel.kelurahan.id'),
    jamLayanan: getSettingValue(
      db,
      'FOOTER_JAM_LAYANAN',
      'Senin–Jumat, 08.00–14.30 WIB (Portal online aktif 24 jam)'
    ),
  });

  const saveBerandaMediaFile = (
    dataUrlOrBase64: string,
    prefix: string,
    rawName?: string
  ): { fotoUrl: string; driveFileId: string; fileName: string } => {
    const cleanInput = String(dataUrlOrBase64 || '').trim();
    if (!cleanInput) {
      throw new Error('Berkas gambar belum dipilih.');
    }
    if (!cleanInput.startsWith('data:image/') && /^https?:\/\//i.test(cleanInput)) {
      return { fotoUrl: cleanInput, driveFileId: '', fileName: rawName || 'external-url' };
    }
    ensureDriveStructure();
    const mediaDir = path.join(DRIVE_ROOT_DIR, '07_MEDIA_BERANDA');
    if (!fs.existsSync(mediaDir)) {
      fs.mkdirSync(mediaDir, { recursive: true });
    }
    const ext = cleanInput.includes('image/png') ? 'png' : 'jpg';
    const safeBase = (rawName || prefix).replace(/\.[^/.]+$/, '').replace(/[^A-Za-z0-9_-]/g, '_');
    const fileName = `${prefix}_${safeBase}_${Date.now()}.${ext}`;
    const buf = parseBase64Upload(cleanInput);
    if (buf.length > 5 * 1024 * 1024) {
      throw new Error('Ukuran gambar melebihi batas 5 MB setelah kompresi.');
    }
    fs.writeFileSync(path.join(mediaDir, fileName), buf);
    return {
      fotoUrl: `/api/public/beranda-media/${encodeURIComponent(fileName)}`,
      driveFileId: `LOCAL-BERANDA-${Date.now()}`,
      fileName,
    };
  };

  app.get('/api/public/beranda-media/:fileName', (req, res) => {
    const safeName = path.basename(String(req.params.fileName || ''));
    const fullPath = path.join(DRIVE_ROOT_DIR, '07_MEDIA_BERANDA', safeName);
    if (!safeName || !fs.existsSync(fullPath)) {
      return res.status(404).json({ error: 'Berkas media beranda tidak ditemukan.' });
    }
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    return res.sendFile(fullPath);
  });

  app.get('/api/public/beranda', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const db = loadDatabase();
    const banners = Array.isArray(db.BANNER) ? db.BANNER : [];
    const activeBanner = banners.find((b) => b.AKTIF !== false) || banners[0] || null;
    const programs = (Array.isArray(db.PROGRAM) ? db.PROGRAM : [])
      .filter((p) => p.AKTIF !== false)
      .sort((a, b) => (Number(a.URUTAN) || 99) - (Number(b.URUTAN) || 99));
    const galeri = (Array.isArray(db.GALERI) ? db.GALERI : [])
      .filter((g) => g.AKTIF !== false)
      .sort((a, b) => (Number(a.URUTAN) || 99) - (Number(b.URUTAN) || 99));
    const pengumuman = (Array.isArray(db.PENGUMUMAN) ? db.PENGUMUMAN : [])
      .filter((p) => p.AKTIF !== false)
      .sort((a, b) => String(b.TANGGAL_TERBIT || '').localeCompare(String(a.TANGGAL_TERBIT || '')))
      .slice(0, 3);

    const nowYm = new Date().toISOString().slice(0, 7);
    const selesaiBulanIni = db.LAPORAN.filter((l) => {
      if (l.STATUS_TERBARU !== 'Sudah diperbaiki atau ditangani') return false;
      const refDate = String(l.UPDATED_AT || l.CREATED_AT || '').slice(0, 7);
      return refDate === nowYm;
    }).length;

    return res.json({
      banner: activeBanner,
      program: programs,
      galeri,
      pengumuman,
      stats: {
        programBerjalan: programs.filter((p) => p.STATUS === 'Berjalan').length,
        pengaduanSelesaiBulanIni: selesaiBulanIni,
        totalProgram: programs.length,
      },
      footer: buildBerandaFooter(db),
      updatedAt: new Date().toISOString(),
    });
  });

  app.get('/api/admin/beranda', requireAuth(['SUPER_ADMIN']), (_req: AuthedRequest, res) => {
    const db = loadDatabase();
    const banners = Array.isArray(db.BANNER) ? db.BANNER : [];
    const program = (Array.isArray(db.PROGRAM) ? db.PROGRAM : [])
      .slice()
      .sort((a, b) => (Number(a.URUTAN) || 99) - (Number(b.URUTAN) || 99));
    const galeri = (Array.isArray(db.GALERI) ? db.GALERI : [])
      .slice()
      .sort((a, b) => (Number(a.URUTAN) || 99) - (Number(b.URUTAN) || 99));
    return res.json({
      banner: banners[0] || null,
      program,
      galeri,
      footer: buildBerandaFooter(db),
      driveFolderId: getSettingValue(db, 'BERANDA_DRIVE_FOLDER_ID', '1wR1Kt5shcFFll0OiM3-Jxtv8MauBOkFv'),
    });
  });

  app.post('/api/admin/beranda/upload', requireAuth(['SUPER_ADMIN']), (req: AuthedRequest, res) => {
    const body = (req.body || {}) as {
      base64?: string;
      fileName?: string;
      category?: string;
    };
    try {
      const saved = saveBerandaMediaFile(
        String(body.base64 || ''),
        String(body.category || 'beranda').toLowerCase(),
        body.fileName
      );
      return res.json({ ok: true, ...saved });
    } catch (err) {
      return res.status(400).json({ error: (err as Error).message || 'Gagal mengunggah media beranda.' });
    }
  });

  app.put('/api/admin/beranda/banner', requireAuth(['SUPER_ADMIN']), (req: AuthedRequest, res) => {
    const body = (req.body || {}) as {
      judul?: string;
      kalimatSambutan?: string;
      gambarUrl?: string;
      driveFileId?: string;
      imageBase64?: string;
      fileName?: string;
    };
    const db = loadDatabase();
    const now = new Date().toISOString();
    let gambarUrl = String(body.gambarUrl || '').trim();
    let driveFileId = String(body.driveFileId || '').trim();
    if (body.imageBase64 && body.imageBase64.startsWith('data:image/')) {
      const saved = saveBerandaMediaFile(body.imageBase64, 'hero', body.fileName || 'hero_banner');
      gambarUrl = saved.fotoUrl;
      driveFileId = saved.driveFileId;
    }
    db.BANNER = Array.isArray(db.BANNER) ? db.BANNER : [];
    const existing = db.BANNER[0];
    const updated: SheetBanner = {
      ID_BANNER: existing?.ID_BANNER || 'BNR-001',
      JUDUL: String(body.judul || existing?.JUDUL || 'WARGA AMPEL').trim(),
      KALIMAT_SAMBUTAN: String(
        body.kalimatSambutan ||
          existing?.KALIMAT_SAMBUTAN ||
          'Ikuti program kegiatan kelurahan, cek kabar terbaru kelurahan, atau sampaikan kebutuhan layanan Anda secara mudah.'
      ).trim(),
      GAMBAR_URL: gambarUrl || existing?.GAMBAR_URL || '',
      DRIVE_FILE_ID: driveFileId || existing?.DRIVE_FILE_ID || '',
      AKTIF: true,
      UPDATED_AT: now,
      UPDATED_BY: req.sessionUser!.namaLengkap,
    };
    if (existing) {
      db.BANNER[0] = updated;
    } else {
      db.BANNER.push(updated);
    }
    appendActivityLog(
      db,
      { idUser: req.sessionUser!.idUser, nama: req.sessionUser!.namaLengkap, role: req.sessionUser!.role },
      'BERANDA_UPDATE_BANNER',
      updated.ID_BANNER,
      `Memperbarui hero banner Beranda (${updated.JUDUL}).`
    );
    saveDatabase(db);
    return res.json({ ok: true, banner: updated });
  });

  app.post('/api/admin/beranda/program', requireAuth(['SUPER_ADMIN']), (req: AuthedRequest, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const judul = String(body.judul || '').trim();
    const tanggal = String(body.tanggal || '').trim();
    const ringkasan = String(body.ringkasan || '').trim();
    const rawStatus = String(body.status || 'Akan Datang').trim() as ProgramStatus;
    if (judul.length < 3 || !ringkasan) {
      return res.status(400).json({ error: 'Judul dan ringkasan program wajib diisi.' });
    }
    const status: ProgramStatus = PROGRAM_STATUS_OPTIONS.includes(rawStatus) ? rawStatus : 'Akan Datang';
    const db = loadDatabase();
    db.PROGRAM = Array.isArray(db.PROGRAM) ? db.PROGRAM : [];
    const now = new Date().toISOString();
    const id = `PRG-${Date.now()}`;
    let fotoUrl = String(body.fotoUrl || '').trim();
    let driveFileId = String(body.driveFileId || '').trim();
    if (typeof body.imageBase64 === 'string' && body.imageBase64.startsWith('data:image/')) {
      const saved = saveBerandaMediaFile(body.imageBase64, 'program', String(body.fileName || id));
      fotoUrl = saved.fotoUrl;
      driveFileId = saved.driveFileId;
    }
    const item: SheetProgram = {
      ID_PROGRAM: id,
      JUDUL: judul,
      TANGGAL: tanggal || now.slice(0, 10),
      RINGKASAN: ringkasan,
      STATUS: status,
      FOTO_URL: fotoUrl,
      DRIVE_FILE_ID: driveFileId,
      URUTAN: Number(body.urutan) || db.PROGRAM.length + 1,
      AKTIF: body.aktif !== false,
      CREATED_AT: now,
      UPDATED_AT: now,
    };
    db.PROGRAM.unshift(item);
    appendActivityLog(
      db,
      { idUser: req.sessionUser!.idUser, nama: req.sessionUser!.namaLengkap, role: req.sessionUser!.role },
      'BERANDA_CREATE_PROGRAM',
      id,
      `Menambah program kelurahan: ${judul}`
    );
    saveDatabase(db);
    return res.status(201).json({ ok: true, program: item });
  });

  app.put('/api/admin/beranda/program/:id', requireAuth(['SUPER_ADMIN']), (req: AuthedRequest, res) => {
    const id = String(req.params.id || '');
    const body = (req.body || {}) as Record<string, unknown>;
    const db = loadDatabase();
    db.PROGRAM = Array.isArray(db.PROGRAM) ? db.PROGRAM : [];
    const target = db.PROGRAM.find((p) => p.ID_PROGRAM === id);
    if (!target) {
      return res.status(404).json({ error: 'Program kelurahan tidak ditemukan.' });
    }
    const judul = String(body.judul ?? target.JUDUL).trim();
    const ringkasan = String(body.ringkasan ?? target.RINGKASAN).trim();
    if (judul.length < 3 || !ringkasan) {
      return res.status(400).json({ error: 'Judul dan ringkasan program wajib diisi.' });
    }
    const rawStatus = String(body.status ?? target.STATUS).trim() as ProgramStatus;
    let fotoUrl = String(body.fotoUrl ?? target.FOTO_URL).trim();
    let driveFileId = String(body.driveFileId ?? target.DRIVE_FILE_ID ?? '').trim();
    if (typeof body.imageBase64 === 'string' && body.imageBase64.startsWith('data:image/')) {
      const saved = saveBerandaMediaFile(body.imageBase64, 'program', String(body.fileName || id));
      fotoUrl = saved.fotoUrl;
      driveFileId = saved.driveFileId;
    }
    target.JUDUL = judul;
    target.TANGGAL = String(body.tanggal ?? target.TANGGAL).trim();
    target.RINGKASAN = ringkasan;
    target.STATUS = PROGRAM_STATUS_OPTIONS.includes(rawStatus) ? rawStatus : target.STATUS;
    target.FOTO_URL = fotoUrl;
    target.DRIVE_FILE_ID = driveFileId;
    target.URUTAN = Number(body.urutan) || target.URUTAN;
    target.AKTIF = body.aktif !== undefined ? body.aktif !== false : target.AKTIF;
    target.UPDATED_AT = new Date().toISOString();
    appendActivityLog(
      db,
      { idUser: req.sessionUser!.idUser, nama: req.sessionUser!.namaLengkap, role: req.sessionUser!.role },
      'BERANDA_UPDATE_PROGRAM',
      id,
      `Memperbarui program kelurahan: ${judul}`
    );
    saveDatabase(db);
    return res.json({ ok: true, program: target });
  });

  app.delete('/api/admin/beranda/program/:id', requireAuth(['SUPER_ADMIN']), (req: AuthedRequest, res) => {
    const id = String(req.params.id || '');
    const db = loadDatabase();
    db.PROGRAM = Array.isArray(db.PROGRAM) ? db.PROGRAM : [];
    const idx = db.PROGRAM.findIndex((p) => p.ID_PROGRAM === id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Program kelurahan tidak ditemukan.' });
    }
    const deletedTitle = db.PROGRAM[idx].JUDUL;
    db.PROGRAM.splice(idx, 1);
    appendActivityLog(
      db,
      { idUser: req.sessionUser!.idUser, nama: req.sessionUser!.namaLengkap, role: req.sessionUser!.role },
      'BERANDA_DELETE_PROGRAM',
      id,
      `Menghapus program kelurahan: ${deletedTitle}`
    );
    saveDatabase(db);
    return res.json({ ok: true });
  });

  app.post('/api/admin/beranda/galeri', requireAuth(['SUPER_ADMIN']), (req: AuthedRequest, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const judul = String(body.judul || '').trim();
    if (judul.length < 2) {
      return res.status(400).json({ error: 'Judul foto kegiatan wajib diisi.' });
    }
    const db = loadDatabase();
    db.GALERI = Array.isArray(db.GALERI) ? db.GALERI : [];
    const now = new Date().toISOString();
    const id = `GLR-${Date.now()}`;
    let fotoUrl = String(body.fotoUrl || '').trim();
    let driveFileId = String(body.driveFileId || '').trim();
    if (typeof body.imageBase64 === 'string' && body.imageBase64.startsWith('data:image/')) {
      const saved = saveBerandaMediaFile(body.imageBase64, 'galeri', String(body.fileName || id));
      fotoUrl = saved.fotoUrl;
      driveFileId = saved.driveFileId;
    }
    if (!fotoUrl) {
      return res.status(400).json({ error: 'Foto kegiatan wajib diunggah atau diisi URL-nya.' });
    }
    const item: SheetGaleri = {
      ID_GALERI: id,
      JUDUL: judul,
      KETERANGAN: String(body.keterangan || '').trim(),
      TANGGAL: String(body.tanggal || now.slice(0, 10)).trim(),
      FOTO_URL: fotoUrl,
      DRIVE_FILE_ID: driveFileId,
      URUTAN: Number(body.urutan) || db.GALERI.length + 1,
      AKTIF: body.aktif !== false,
      CREATED_AT: now,
    };
    db.GALERI.unshift(item);
    appendActivityLog(
      db,
      { idUser: req.sessionUser!.idUser, nama: req.sessionUser!.namaLengkap, role: req.sessionUser!.role },
      'BERANDA_CREATE_GALERI',
      id,
      `Menambah foto galeri: ${judul}`
    );
    saveDatabase(db);
    return res.status(201).json({ ok: true, galeri: item });
  });

  app.put('/api/admin/beranda/galeri/:id', requireAuth(['SUPER_ADMIN']), (req: AuthedRequest, res) => {
    const id = String(req.params.id || '');
    const body = (req.body || {}) as Record<string, unknown>;
    const db = loadDatabase();
    db.GALERI = Array.isArray(db.GALERI) ? db.GALERI : [];
    const target = db.GALERI.find((g) => g.ID_GALERI === id);
    if (!target) {
      return res.status(404).json({ error: 'Item galeri tidak ditemukan.' });
    }
    let fotoUrl = String(body.fotoUrl ?? target.FOTO_URL).trim();
    let driveFileId = String(body.driveFileId ?? target.DRIVE_FILE_ID ?? '').trim();
    if (typeof body.imageBase64 === 'string' && body.imageBase64.startsWith('data:image/')) {
      const saved = saveBerandaMediaFile(body.imageBase64, 'galeri', String(body.fileName || id));
      fotoUrl = saved.fotoUrl;
      driveFileId = saved.driveFileId;
    }
    target.JUDUL = String(body.judul ?? target.JUDUL).trim();
    target.KETERANGAN = String(body.keterangan ?? target.KETERANGAN).trim();
    target.TANGGAL = String(body.tanggal ?? target.TANGGAL).trim();
    target.FOTO_URL = fotoUrl;
    target.DRIVE_FILE_ID = driveFileId;
    target.URUTAN = Number(body.urutan) || target.URUTAN;
    target.AKTIF = body.aktif !== undefined ? body.aktif !== false : target.AKTIF;
    appendActivityLog(
      db,
      { idUser: req.sessionUser!.idUser, nama: req.sessionUser!.namaLengkap, role: req.sessionUser!.role },
      'BERANDA_UPDATE_GALERI',
      id,
      `Memperbarui foto galeri: ${target.JUDUL}`
    );
    saveDatabase(db);
    return res.json({ ok: true, galeri: target });
  });

  app.delete('/api/admin/beranda/galeri/:id', requireAuth(['SUPER_ADMIN']), (req: AuthedRequest, res) => {
    const id = String(req.params.id || '');
    const db = loadDatabase();
    db.GALERI = Array.isArray(db.GALERI) ? db.GALERI : [];
    const idx = db.GALERI.findIndex((g) => g.ID_GALERI === id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Item galeri tidak ditemukan.' });
    }
    const deletedTitle = db.GALERI[idx].JUDUL;
    db.GALERI.splice(idx, 1);
    appendActivityLog(
      db,
      { idUser: req.sessionUser!.idUser, nama: req.sessionUser!.namaLengkap, role: req.sessionUser!.role },
      'BERANDA_DELETE_GALERI',
      id,
      `Menghapus foto galeri: ${deletedTitle}`
    );
    saveDatabase(db);
    return res.json({ ok: true });
  });

  app.put('/api/admin/beranda/footer', requireAuth(['SUPER_ADMIN']), (req: AuthedRequest, res) => {
    const body = (req.body || {}) as Partial<BerandaFooterInfo>;
    const db = loadDatabase();
    if (typeof body.namaKantor === 'string') setSettingValue(db, 'FOOTER_NAMA_KANTOR', body.namaKantor.trim());
    if (typeof body.alamat === 'string') setSettingValue(db, 'FOOTER_ALAMAT', body.alamat.trim());
    if (typeof body.telepon === 'string') setSettingValue(db, 'FOOTER_TELEPON', body.telepon.trim());
    if (typeof body.email === 'string') setSettingValue(db, 'FOOTER_EMAIL', body.email.trim());
    if (typeof body.jamLayanan === 'string') setSettingValue(db, 'FOOTER_JAM_LAYANAN', body.jamLayanan.trim());
    appendActivityLog(
      db,
      { idUser: req.sessionUser!.idUser, nama: req.sessionUser!.namaLengkap, role: req.sessionUser!.role },
      'BERANDA_UPDATE_FOOTER',
      'PENGATURAN',
      'Memperbarui informasi kontak dan jam layanan Footer Beranda.'
    );
    saveDatabase(db);
    return res.json({ ok: true, footer: buildBerandaFooter(db) });
  });

  // ===========================================================================
  // 10. CONTOH FILE & BLANGKO LAYANAN (UPLOAD SUPER ADMIN -> UNDUH WARGA/PUBLIK)
  // ===========================================================================
  const saveTemplateUploadFile = (
    dataUrlOrBase64: string,
    rawFileName: string,
    rawMimeType?: string
  ): {
    fileUrl: string;
    previewUrl: string;
    driveFileId: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
  } => {
    const cleanInput = String(dataUrlOrBase64 || '').trim();
    if (!cleanInput) {
      throw new Error('File atau URL contoh belum dipilih.');
    }
    if (!cleanInput.startsWith('data:') && /^https?:\/\//i.test(cleanInput)) {
      return {
        fileUrl: cleanInput,
        previewUrl: cleanInput,
        driveFileId: '',
        fileName: rawFileName || 'Tautan Eksternal',
        mimeType: rawMimeType || 'application/octet-stream',
        sizeBytes: 0,
      };
    }

    ensureDriveStructure();
    const targetDir = path.join(DRIVE_ROOT_DIR, '08_CONTOH_FILE_LAYANAN');
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }

    const mimeMatch = cleanInput.match(/^data:([^;]+);base64,/i);
    const detectedMime = mimeMatch?.[1] || rawMimeType || 'application/octet-stream';
    const extFromName = path.extname(String(rawFileName || '')).toLowerCase();
    const allowedExt = new Set(['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.png', '.jpg', '.jpeg', '.webp', '.txt']);
    let ext = extFromName;
    if (!ext || !allowedExt.has(ext)) {
      if (detectedMime.includes('pdf')) ext = '.pdf';
      else if (detectedMime.includes('wordprocessingml')) ext = '.docx';
      else if (detectedMime.includes('msword')) ext = '.doc';
      else if (detectedMime.includes('spreadsheetml')) ext = '.xlsx';
      else if (detectedMime.includes('ms-excel')) ext = '.xls';
      else if (detectedMime.includes('png')) ext = '.png';
      else if (detectedMime.includes('webp')) ext = '.webp';
      else if (detectedMime.includes('jpeg') || detectedMime.includes('jpg')) ext = '.jpg';
      else ext = '.pdf';
    }

    const safeBase =
      path
        .basename(String(rawFileName || 'contoh_file'), path.extname(String(rawFileName || '')))
        .replace(/[^A-Za-z0-9_-]/g, '_')
        .slice(0, 50) || 'contoh_file';
    const storedName = `${safeBase}_${Date.now()}${ext}`;
    const buf = parseBase64Upload(cleanInput);
    if (buf.length > 5 * 1024 * 1024) {
      throw new Error('Ukuran file maksimal 5 MB.');
    }
    fs.writeFileSync(path.join(targetDir, storedName), buf);
    const basePublic = `/api/public/template-files/raw/${encodeURIComponent(storedName)}`;
    return {
      fileUrl: `${basePublic}?download=1`,
      previewUrl: basePublic,
      driveFileId: `LOCAL-FILE-${Date.now()}`,
      fileName: rawFileName || storedName,
      mimeType: detectedMime,
      sizeBytes: buf.length,
    };
  };

  app.get('/api/public/template-files/raw/:fileName', (req, res) => {
    const safeName = path.basename(String(req.params.fileName || ''));
    const fullPath = path.join(DRIVE_ROOT_DIR, '08_CONTOH_FILE_LAYANAN', safeName);
    if (!safeName || !fs.existsSync(fullPath)) {
      return res.status(404).json({ error: 'Berkas contoh tidak ditemukan.' });
    }
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    if (req.query.download === '1') {
      return res.download(fullPath, safeName);
    }
    return res.sendFile(fullPath);
  });

  app.get('/api/public/template-files', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const db = loadDatabase();
    const list = (Array.isArray(db.CONTOH_FILE) ? db.CONTOH_FILE : [])
      .filter((f) => f.AKTIF !== false)
      .sort((a, b) => (Number(a.URUTAN) || 99) - (Number(b.URUTAN) || 99));
    return res.json({ files: list });
  });

  app.get('/api/admin/template-files', requireAuth(['SUPER_ADMIN']), (_req: AuthedRequest, res) => {
    const db = loadDatabase();
    const list = (Array.isArray(db.CONTOH_FILE) ? db.CONTOH_FILE : [])
      .slice()
      .sort((a, b) => (Number(a.URUTAN) || 99) - (Number(b.URUTAN) || 99));
    return res.json({ files: list });
  });

  app.post('/api/admin/template-files', requireAuth(['SUPER_ADMIN']), (req: AuthedRequest, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const judulFile = String(body.judulFile || '').trim();
    const idLayanan = String(body.idLayanan || 'UMUM').trim() || 'UMUM';
    if (judulFile.length < 2) {
      return res.status(400).json({ error: 'Judul contoh file wajib diisi.' });
    }
    const db = loadDatabase();
    db.CONTOH_FILE = Array.isArray(db.CONTOH_FILE) ? db.CONTOH_FILE : [];
    const matchedSvc = db.KATEGORI_LAYANAN.find((s) => s.ID_LAYANAN === idLayanan);
    const namaLayanan =
      idLayanan === 'UMUM'
        ? 'Semua Layanan / Umum'
        : String(body.namaLayanan || matchedSvc?.NAMA_LAYANAN || idLayanan).trim();

    let fileUrl = String(body.fileUrl || '').trim();
    let previewUrl = String(body.previewUrl || fileUrl).trim();
    let driveFileId = String(body.driveFileId || '').trim();
    let namaFileAsli = String(body.fileName || judulFile).trim();
    let mimeType = String(body.mimeType || 'application/octet-stream').trim();
    let ukuranBytes = Number(body.sizeBytes) || 0;

    if (typeof body.fileBase64 === 'string' && body.fileBase64.trim()) {
      try {
        const saved = saveTemplateUploadFile(
          body.fileBase64,
          String(body.fileName || judulFile),
          String(body.mimeType || '')
        );
        fileUrl = saved.fileUrl;
        previewUrl = saved.previewUrl;
        driveFileId = saved.driveFileId;
        namaFileAsli = saved.fileName;
        mimeType = saved.mimeType;
        ukuranBytes = saved.sizeBytes;
      } catch (err) {
        return res.status(400).json({ error: (err as Error).message });
      }
    }

    if (!fileUrl) {
      return res.status(400).json({ error: 'Pilih file untuk diunggah atau isi tautan file.' });
    }

    const now = new Date().toISOString();
    const id = `FILE-${Date.now()}`;
    const item: SheetContohFile = {
      ID_FILE: id,
      ID_LAYANAN: idLayanan,
      NAMA_LAYANAN: namaLayanan,
      JUDUL_FILE: judulFile,
      KETERANGAN: String(body.keterangan || '').trim(),
      NAMA_FILE_ASLI: namaFileAsli,
      MIME_TYPE: mimeType,
      UKURAN_BYTES: ukuranBytes,
      FILE_URL: fileUrl,
      PREVIEW_URL: previewUrl || fileUrl,
      DRIVE_FILE_ID: driveFileId,
      URUTAN: Number(body.urutan) || db.CONTOH_FILE.length + 1,
      AKTIF: body.aktif !== false,
      CREATED_AT: now,
      UPDATED_AT: now,
      UPLOADED_BY: req.sessionUser!.namaLengkap,
    };
    db.CONTOH_FILE.unshift(item);
    appendActivityLog(
      db,
      { idUser: req.sessionUser!.idUser, nama: req.sessionUser!.namaLengkap, role: req.sessionUser!.role },
      'TEMPLATE_FILE_CREATE',
      id,
      `Mengunggah contoh file "${judulFile}" untuk ${namaLayanan}.`
    );
    saveDatabase(db);
    return res.status(201).json({ ok: true, file: item });
  });

  app.put('/api/admin/template-files/:id', requireAuth(['SUPER_ADMIN']), (req: AuthedRequest, res) => {
    const id = String(req.params.id || '');
    const body = (req.body || {}) as Record<string, unknown>;
    const db = loadDatabase();
    db.CONTOH_FILE = Array.isArray(db.CONTOH_FILE) ? db.CONTOH_FILE : [];
    const target = db.CONTOH_FILE.find((f) => f.ID_FILE === id);
    if (!target) {
      return res.status(404).json({ error: 'Contoh file tidak ditemukan.' });
    }

    const judulFile = String(body.judulFile ?? target.JUDUL_FILE).trim();
    if (judulFile.length < 2) {
      return res.status(400).json({ error: 'Judul contoh file wajib diisi.' });
    }

    const idLayanan = String(body.idLayanan ?? target.ID_LAYANAN).trim() || 'UMUM';
    const matchedSvc = db.KATEGORI_LAYANAN.find((s) => s.ID_LAYANAN === idLayanan);
    const namaLayanan =
      idLayanan === 'UMUM'
        ? 'Semua Layanan / Umum'
        : String(body.namaLayanan ?? matchedSvc?.NAMA_LAYANAN ?? target.NAMA_LAYANAN).trim();

    if (typeof body.fileBase64 === 'string' && body.fileBase64.trim()) {
      try {
        const saved = saveTemplateUploadFile(
          body.fileBase64,
          String(body.fileName || target.NAMA_FILE_ASLI || judulFile),
          String(body.mimeType || '')
        );
        target.FILE_URL = saved.fileUrl;
        target.PREVIEW_URL = saved.previewUrl;
        target.DRIVE_FILE_ID = saved.driveFileId;
        target.NAMA_FILE_ASLI = saved.fileName;
        target.MIME_TYPE = saved.mimeType;
        target.UKURAN_BYTES = saved.sizeBytes;
      } catch (err) {
        return res.status(400).json({ error: (err as Error).message });
      }
    } else if (typeof body.fileUrl === 'string' && body.fileUrl.trim()) {
      target.FILE_URL = body.fileUrl.trim();
      target.PREVIEW_URL = String(body.previewUrl || body.fileUrl).trim();
    }

    target.ID_LAYANAN = idLayanan;
    target.NAMA_LAYANAN = namaLayanan;
    target.JUDUL_FILE = judulFile;
    target.KETERANGAN = String(body.keterangan ?? target.KETERANGAN).trim();
    target.URUTAN = Number(body.urutan) || target.URUTAN;
    target.AKTIF = body.aktif !== undefined ? body.aktif !== false : target.AKTIF;
    target.UPDATED_AT = new Date().toISOString();

    appendActivityLog(
      db,
      { idUser: req.sessionUser!.idUser, nama: req.sessionUser!.namaLengkap, role: req.sessionUser!.role },
      'TEMPLATE_FILE_UPDATE',
      id,
      `Memperbarui contoh file "${target.JUDUL_FILE}".`
    );
    saveDatabase(db);
    return res.json({ ok: true, file: target });
  });

  app.delete('/api/admin/template-files/:id', requireAuth(['SUPER_ADMIN']), (req: AuthedRequest, res) => {
    const id = String(req.params.id || '');
    const db = loadDatabase();
    db.CONTOH_FILE = Array.isArray(db.CONTOH_FILE) ? db.CONTOH_FILE : [];
    const idx = db.CONTOH_FILE.findIndex((f) => f.ID_FILE === id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Contoh file tidak ditemukan.' });
    }
    const deletedTitle = db.CONTOH_FILE[idx].JUDUL_FILE;
    db.CONTOH_FILE.splice(idx, 1);
    appendActivityLog(
      db,
      { idUser: req.sessionUser!.idUser, nama: req.sessionUser!.namaLengkap, role: req.sessionUser!.role },
      'TEMPLATE_FILE_DELETE',
      id,
      `Menghapus contoh file "${deletedTitle}".`
    );
    saveDatabase(db);
    return res.json({ ok: true });
  });

  // ===========================================================================
  // VITE MIDDLEWARE (DEV) OR STATIC DIST (PROD)
  // ===========================================================================
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SIWARGA Kelurahan Ampel running at http://localhost:${PORT}`);
  });
}

startServer();
