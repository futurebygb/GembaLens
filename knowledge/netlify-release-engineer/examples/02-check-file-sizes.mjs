// Fails if any file to be deployed is ≥ 10 MB (Netlify: "Files over 10 MB in size are not well-supported").
// run: node <this file> <publish dir>   (no argument: checks OPENCV_DIR if set, else this folder)
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const LIMIT = 10 * 1000 * 1000;
const dir = process.argv[2] || process.env.OPENCV_DIR || path.dirname(fileURLToPath(import.meta.url));
const rows = []; const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else rows.push({ file: path.relative(dir, p), bytes: fs.statSync(p).size }); } };
walk(dir);
const big = rows.filter((r) => r.bytes >= LIMIT);
console.table(rows.sort((a, b) => b.bytes - a.bytes).slice(0, 5));
if (big.length) { console.error('Too large for Netlify:', big); process.exit(1); }
console.log(`OK: ${rows.length} files, largest ${rows[0].bytes} bytes (< 10 MB)`);
