export type RouterPublicRoute =
  | 'home'
  | 'services'
  | 'track'
  | 'announcements'
  | 'struktur'
  | 'cek-gakin'
  | 'sayang-warga'
  | 'citizen-dashboard'
  | 'admin';

export type RouterWizardMode = 'pengaduan' | 'bantuan' | 'administrasi' | 'tidak-tahu';

export type RouterAdminTab =
  | 'dashboard'
  | 'kelola-beranda'
  | 'contoh-file'
  | 'laporan-masuk'
  | 'permohonan-bantuan'
  | 'layanan-administrasi'
  | 'pengaduan'
  | 'kelola-layanan'
  | 'struktur-organisasi'
  | 'kelola-user'
  | 'data-warga'
  | 'data-petugas'
  | 'bukti-penanganan'
  | 'google-sheets'
  | 'laporan-statistik'
  | 'pengumuman'
  | 'pengaturan'
  | 'log-aktivitas';

export type AppHashState =
  | {
      kind: 'route';
      route: RouterPublicRoute;
      serviceId?: string;
      ticketId?: string;
      adminTab?: RouterAdminTab;
    }
  | {
      kind: 'wizard';
      mode: RouterWizardMode;
      serviceId?: string;
    };

const VALID_WIZARD_MODES: readonly RouterWizardMode[] = [
  'pengaduan',
  'bantuan',
  'administrasi',
  'tidak-tahu',
];

const VALID_ADMIN_TABS: readonly RouterAdminTab[] = [
  'dashboard',
  'kelola-beranda',
  'contoh-file',
  'laporan-masuk',
  'permohonan-bantuan',
  'layanan-administrasi',
  'pengaduan',
  'kelola-layanan',
  'struktur-organisasi',
  'kelola-user',
  'data-warga',
  'data-petugas',
  'bukti-penanganan',
  'google-sheets',
  'laporan-statistik',
  'pengumuman',
  'pengaturan',
  'log-aktivitas',
];

export function buildHashFromState(state: AppHashState): string {
  if (state.kind === 'wizard') {
    const mode = VALID_WIZARD_MODES.includes(state.mode) ? state.mode : 'pengaduan';
    return state.serviceId
      ? `#/buat-laporan/${mode}/${encodeURIComponent(state.serviceId)}`
      : `#/buat-laporan/${mode}`;
  }

  switch (state.route) {
    case 'services':
      return state.serviceId ? `#/layanan/${encodeURIComponent(state.serviceId)}` : '#/layanan';
    case 'track':
      return state.ticketId
        ? `#/cek-laporan?tiket=${encodeURIComponent(state.ticketId)}`
        : '#/cek-laporan';
    case 'announcements':
      return '#/pengumuman';
    case 'struktur':
      return '#/struktur';
    case 'cek-gakin':
      return '#/cek-keluarga-miskin';
    case 'sayang-warga':
      return '#/sayang-warga';
    case 'citizen-dashboard':
      return '#/akun-saya';
    case 'admin':
      return state.adminTab && state.adminTab !== 'dashboard'
        ? `#/admin/${encodeURIComponent(state.adminTab)}`
        : '#/admin';
    case 'home':
    default:
      return '#/beranda';
  }
}

export function parseHashToState(rawHash: string): AppHashState {
  const cleaned = String(rawHash || '').replace(/^#\/?/, '').trim();
  if (!cleaned) {
    return { kind: 'route', route: 'home' };
  }

  const [pathPart, queryPart = ''] = cleaned.split('?');
  const segments = pathPart
    .split('/')
    .map((seg) => {
      try {
        return decodeURIComponent(seg);
      } catch {
        return seg;
      }
    })
    .filter(Boolean);

  const head = (segments[0] || '').toLowerCase();
  const params = new URLSearchParams(queryPart);

  if (head === '' || head === 'beranda' || head === 'home') {
    return { kind: 'route', route: 'home' };
  }
  if (head === 'layanan' || head === 'services') {
    return { kind: 'route', route: 'services', serviceId: segments[1] || undefined };
  }
  if (head === 'cek-laporan' || head === 'track') {
    const ticketId = params.get('tiket') || segments[1] || undefined;
    return { kind: 'route', route: 'track', ticketId };
  }
  if (head === 'pengumuman' || head === 'announcements') {
    return { kind: 'route', route: 'announcements' };
  }
  if (head === 'struktur') {
    return { kind: 'route', route: 'struktur' };
  }
  if (
    head === 'cek-keluarga-miskin' ||
    head === 'cek-gakin' ||
    head === 'cekinwarga' ||
    head === 'cek-warga'
  ) {
    return { kind: 'route', route: 'cek-gakin' };
  }
  if (head === 'sayang-warga' || head === 'ssw-alfa' || head === 'ssw') {
    return { kind: 'route', route: 'sayang-warga' };
  }
  if (head === 'akun-saya' || head === 'citizen-dashboard') {
    return { kind: 'route', route: 'citizen-dashboard' };
  }
  if (head === 'admin') {
    const rawTab = (segments[1] || 'dashboard') as RouterAdminTab;
    const adminTab = VALID_ADMIN_TABS.includes(rawTab) ? rawTab : 'dashboard';
    return { kind: 'route', route: 'admin', adminTab };
  }
  if (head === 'buat-laporan') {
    const rawMode = (segments[1] || 'pengaduan') as RouterWizardMode;
    const mode = VALID_WIZARD_MODES.includes(rawMode) ? rawMode : 'pengaduan';
    return { kind: 'wizard', mode, serviceId: segments[2] || undefined };
  }

  return { kind: 'route', route: 'home' };
}
