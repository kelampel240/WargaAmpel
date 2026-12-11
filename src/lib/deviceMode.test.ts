import test from 'node:test';
import assert from 'node:assert/strict';
import { detectDeviceExperience } from './deviceMode';

test('detectDeviceExperience returns android for Android user agents even on wide viewports', () => {
  const androidPhoneUa =
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36';
  assert.equal(detectDeviceExperience(androidPhoneUa, 412, true), 'android');
  assert.equal(detectDeviceExperience(androidPhoneUa, 1080, false), 'android');
});

test('detectDeviceExperience returns android for narrow viewports and touch tablets', () => {
  const desktopUa =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
  assert.equal(detectDeviceExperience(desktopUa, 390, false), 'android');
  assert.equal(detectDeviceExperience(desktopUa, 900, true), 'android');
});

test('detectDeviceExperience returns web for desktop browsers at desktop widths', () => {
  const desktopUa =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
  assert.equal(detectDeviceExperience(desktopUa, 1440, false), 'web');
  assert.equal(detectDeviceExperience(desktopUa, 1024, false), 'web');
});
