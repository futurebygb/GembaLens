import { test, expect } from './fixtures.mjs';

test('fake camera: getUserMedia works on a secure origin and tracks are released', async ({ page, context, baseURL }) => {
  await context.grantPermissions(['camera'], { origin: baseURL });
  await page.goto('/knowledge/qa-test-engineer/examples/static-server.mjs');
  const r = await page.evaluate(async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 } }, audio: false });
    const track = stream.getVideoTracks()[0];
    const settings = track.getSettings();
    stream.getTracks().forEach((t) => t.stop());
    return { secure: isSecureContext, width: settings.width, label: track.label, ended: track.readyState === 'ended', audioTracks: stream.getAudioTracks().length };
  });
  expect(r.secure).toBe(true);          // http://localhost is a secure context
  expect(r.width).toBeGreaterThan(0);
  expect(r.audioTracks).toBe(0);        // never request audio
  expect(r.ended).toBe(true);           // camera released (privacy)
});
