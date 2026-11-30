#!/usr/bin/env node
/*
 * Runs every runnable example in knowledge/<agent>/examples/ and reports pass/fail.
 *
 *   OPENCV_DIR=/path/to/split/opencv  node tools/run-knowledge-examples.cjs [filter]
 *
 * - Only files named NN-*.html / NN-*.mjs (two-digit prefix) are examples; others are support files.
 * - Browser examples: files named NN-*.html. Each page must set
 *   window.__result = { ok: boolean, details: any } when it finishes.
 *   They are opened in Chromium (Playwright) from a local static server that:
 *     * serves the repository root,
 *     * serves OPENCV_DIR at /vendor/opencv/ (opencv.js + opencv.wasm, D4 split),
 *     * sends .wasm as application/wasm, except under /__octet/ (wrong MIME, for demos),
 *     * applies extra response headers from an optional sidecar <page>.headers.json
 *       ({ "<variant>": { "Header": "value" } }, chosen with ?variant=<variant>).
 * - Node examples: files named NN-*.mjs (run with node; exit code 0 = pass).
 * - Files named *.spec.mjs are Playwright Test specs and are skipped here
 *   (run them with `npx playwright test`, see the QA knowledge folder).
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const OPENCV_DIR = process.env.OPENCV_DIR;
const filter = process.argv[2] || '';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.cjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm',
  '.md': 'text/markdown', '.png': 'image/png', '.svg': 'image/svg+xml' };

function serve(req, res) {
  const url = new URL(req.url, 'http://x');
  let p = decodeURIComponent(url.pathname);
  let octet = false;
  if (p.startsWith('/__octet/')) { octet = true; p = p.slice('/__octet'.length); }
  let file;
  if (p.startsWith('/vendor/opencv/')) {
    if (!OPENCV_DIR) { res.writeHead(404); return res.end('OPENCV_DIR not set'); }
    file = path.join(OPENCV_DIR, p.slice('/vendor/opencv/'.length));
  } else file = path.join(ROOT, p);
  if (!file.startsWith(OPENCV_DIR || ROOT) && !file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); return res.end('not found'); }
    const ext = path.extname(file);
    const headers = { 'Content-Type': octet ? 'application/octet-stream' : (TYPES[ext] || 'application/octet-stream'),
                      'Cache-Control': 'no-store' };
    const side = file.replace(/\.html$/, '.headers.json');
    const variant = url.searchParams.get('variant');
    if (ext === '.html' && variant && fs.existsSync(side)) Object.assign(headers, JSON.parse(fs.readFileSync(side, 'utf8'))[variant] || {});
    res.writeHead(200, headers); res.end(buf);
  });
}

function findExamples() {
  const out = [];
  for (const agent of fs.readdirSync(path.join(ROOT, 'knowledge'))) {
    const dir = path.join(ROOT, 'knowledge', agent, 'examples');
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir).sort()) {
      const rel = `knowledge/${agent}/examples/${f}`;
      if (!rel.includes(filter)) continue;
      if (!/^\d\d-/.test(f) || f.endsWith('.spec.mjs')) continue;    // examples are NN-*.html / NN-*.mjs
      if (f.endsWith('.html') && !f.includes('.frame.')) out.push({ kind: 'browser', rel });
      else if (f.endsWith('.mjs')) out.push({ kind: 'node', rel });
    }
  }
  return out;
}

(async () => {
  const server = http.createServer(serve).listen(0);
  const port = server.address().port;
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  let failed = 0;
  for (const ex of findExamples()) {
    const t0 = Date.now();
    let ok = false, details;
    try {
      if (ex.kind === 'node') {
        details = execFileSync(process.execPath, [path.join(ROOT, ex.rel)], { cwd: ROOT, encoding: 'utf8', timeout: 120000 }).trim().split('\n').slice(-3).join(' | ');
        ok = true;
      } else {
        const page = await browser.newPage();
        const logs = [];
        page.on('console', (m) => logs.push(m.text()));
        page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
        await page.goto(`http://localhost:${port}/${ex.rel}`);
        await page.waitForFunction(() => window.__result !== undefined, null, { timeout: 120000 });
        const r = await page.evaluate(() => window.__result);
        ok = r.ok === true; details = JSON.stringify(r.details);
        if (!ok) details += ' | logs: ' + logs.slice(-5).join(' / ');
        await page.close();
      }
    } catch (e) { details = String(e.message || e).split('\n')[0]; }
    if (!ok) failed++;
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${ex.rel}  (${Date.now() - t0} ms)\n      ${details}`);
  }
  await browser.close(); server.close();
  console.log(failed ? `\n${failed} example(s) failed` : '\nAll examples passed');
  process.exit(failed ? 1 : 0);
})();
