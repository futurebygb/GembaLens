// AC-NET-01..05: public/_headers as Netlify applies it (all matching rules, values concatenated).
// Owner: Vera (qa-test-engineer), rules from Bo (netlify-release-engineer) and Juno (privacy-security-reviewer).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseHeaders, headersFor } from '../server/serve.mjs';

const rules = parseHeaders(fs.readFileSync(new URL('../../public/_headers', import.meta.url), 'utf8'));
const H = (u) => headersFor(rules, u);
const DOCS = ['/', '/index.html', '/how-it-works.html', '/resources.html'];

test('AC-NET-01 opencv.wasm is application/wasm and immutable for a year', () => {
  const w = H('/vendor/opencv/4.13.0/opencv.wasm');
  assert.equal(w['content-type'], 'application/wasm');
  assert.equal(w['cache-control'], 'public, max-age=31536000, immutable');
  assert.equal(H('/vendor/opencv/4.13.0/opencv.js')['cache-control'], 'public, max-age=31536000, immutable');
});

test('AC-NET-02 app shell revalidates and no path gets two Cache-Control values', () => {
  for (const u of [...DOCS, '/js/app.js', '/js/worker/cv-worker.js', '/css/app.css']) assert.equal(H(u)['cache-control'], 'public, max-age=0, must-revalidate', u);
  // Netlify concatenates repeated headers with ',', so each value must be exactly one of the intended policies.
  const allowed = [undefined, 'public, max-age=31536000, immutable', 'public, max-age=0, must-revalidate', 'public, max-age=3600'];
  for (const u of ['/vendor/opencv/4.13.0/opencv.wasm', '/samples/5s-standard.jpg', '/samples/walk-overhead.webm', '/favicon.svg', '/js/ui/dom.js'])
    assert.ok(allowed.includes(H(u)['cache-control']), `${u}: ${H(u)['cache-control']}`);
});

test('AC-NET-03 documents get a strict CSP: wasm-unsafe-eval yes, unsafe-eval / unsafe-inline no, connect-src self', () => {
  for (const u of DOCS) {
    const csp = H(u)['content-security-policy'];
    assert.ok(csp, `CSP on ${u}`);
    assert.ok(!csp.includes(','), `one policy only on ${u}`);
    assert.match(csp, /script-src 'self' 'wasm-unsafe-eval'/);
    assert.ok(!/'unsafe-eval'|'unsafe-inline'/.test(csp.replace("'wasm-unsafe-eval'", '')), u);
    assert.match(csp, /connect-src 'self'/); assert.match(csp, /object-src 'none'/); assert.match(csp, /frame-ancestors 'none'/);
  }
});

test("AC-NET-04 (D7) only the CV worker allows 'unsafe-eval', and it may still only connect to its own origin", () => {
  const csp = H('/js/worker/cv-worker.js')['content-security-policy'];
  assert.equal(csp, "default-src 'none'; script-src 'self' 'unsafe-eval' 'wasm-unsafe-eval'; connect-src 'self'");
  for (const u of ['/js/app.js', '/js/ui/audit.js', '/js/cv/five-s.js']) assert.equal(H(u)['content-security-policy'], undefined, u);
});

test('AC-NET-05 privacy headers on every response', () => {
  for (const u of [...DOCS, '/js/app.js', '/vendor/opencv/4.13.0/opencv.wasm', '/samples/walk-overhead.webm']) {
    const h = H(u);
    assert.equal(h['permissions-policy'], 'camera=(self), microphone=(), geolocation=()', u);
    assert.equal(h['x-content-type-options'], 'nosniff', u);
    assert.equal(h['referrer-policy'], 'no-referrer', u);
  }
});

test('AC-NET-06 netlify.toml publishes public/ with no build command', () => {
  const t = fs.readFileSync(new URL('../../netlify.toml', import.meta.url), 'utf8');
  assert.match(t, /publish\s*=\s*"public"/); assert.match(t, /command\s*=\s*""/);
});
