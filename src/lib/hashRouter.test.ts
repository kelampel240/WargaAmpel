import test from 'node:test';
import assert from 'node:assert/strict';
import { buildHashFromState, parseHashToState } from './hashRouter.ts';

test('hashRouter serializes and parses public, service detail, dashboard, admin tab, and wizard hashes', () => {
  assert.deepEqual(parseHashToState(''), { kind: 'route', route: 'home' });
  assert.deepEqual(parseHashToState('#/beranda'), { kind: 'route', route: 'home' });

  const svcHash = buildHashFromState({ kind: 'route', route: 'services', serviceId: 'LAY-C01' });
  assert.equal(svcHash, '#/layanan/LAY-C01');
  assert.deepEqual(parseHashToState(svcHash), {
    kind: 'route',
    route: 'services',
    serviceId: 'LAY-C01',
  });

  const trackHash = buildHashFromState({
    kind: 'route',
    route: 'track',
    ticketId: 'SW-2026-000001',
  });
  assert.equal(trackHash, '#/cek-laporan?tiket=SW-2026-000001');
  assert.deepEqual(parseHashToState(trackHash), {
    kind: 'route',
    route: 'track',
    ticketId: 'SW-2026-000001',
  });

  const citizenHash = buildHashFromState({ kind: 'route', route: 'citizen-dashboard' });
  assert.equal(citizenHash, '#/akun-saya');
  assert.deepEqual(parseHashToState(citizenHash), {
    kind: 'route',
    route: 'citizen-dashboard',
  });

  const adminHash = buildHashFromState({
    kind: 'route',
    route: 'admin',
    adminTab: 'kelola-user',
  });
  assert.equal(adminHash, '#/admin/kelola-user');
  assert.deepEqual(parseHashToState(adminHash), {
    kind: 'route',
    route: 'admin',
    adminTab: 'kelola-user',
  });

  const wizardHash = buildHashFromState({
    kind: 'wizard',
    mode: 'pengaduan',
    serviceId: 'LAY-A01',
  });
  assert.equal(wizardHash, '#/buat-laporan/pengaduan/LAY-A01');
  assert.deepEqual(parseHashToState(wizardHash), {
    kind: 'wizard',
    mode: 'pengaduan',
    serviceId: 'LAY-A01',
  });

  const gakinHash = buildHashFromState({ kind: 'route', route: 'cek-gakin' });
  assert.equal(gakinHash, '#/cek-keluarga-miskin');
  assert.deepEqual(parseHashToState(gakinHash), {
    kind: 'route',
    route: 'cek-gakin',
  });

  const sayangWargaHash = buildHashFromState({ kind: 'route', route: 'sayang-warga' });
  assert.equal(sayangWargaHash, '#/sayang-warga');
  assert.deepEqual(parseHashToState(sayangWargaHash), {
    kind: 'route',
    route: 'sayang-warga',
  });
  assert.deepEqual(parseHashToState('#/ssw-alfa'), {
    kind: 'route',
    route: 'sayang-warga',
  });
});
