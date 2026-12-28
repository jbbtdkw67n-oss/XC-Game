/*
 * Build the shippable web bundle (Update 13 — iPhone groundwork; bundled in
 * the speed pass).
 *
 * Capacitor packages a single web directory into the native app shell, and
 * the PWA is served from the same files. The sources stay as ~110 separate
 * scripts at the root (open index.html straight from disk, no build step),
 * but a phone shouldn't fetch and parse 110 files on every cold start. So
 * www/ gets:
 *
 *   - js/app.js: every script index.html loads, in the same order, joined
 *     into one classic script, with comments and extra whitespace removed
 *     by esbuild. Nothing is renamed or rewritten for older browsers, so
 *     the code runs exactly as it does from the separate files.
 *   - index.html loading that one file in place of the separate tags.
 *   - sw.js precaching the bundle in place of the separate files, with its
 *     cache version tied to the bundle's contents.
 *   - css/, assets/, manifest.webmanifest as they are.
 *
 * Run via `npm run build:www` (or automatically by `npm run ios:add` /
 * `npm run ios:sync`). `--no-bundle` copies the separate files instead.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.resolve(__dirname, '..');
const out = path.join(root, 'www');
const BUNDLE = 'js/app.js';
const noBundle = process.argv.includes('--no-bundle');

const COPY = ['manifest.webmanifest', 'css', 'assets'];

function fail(msg) {
  console.error(`build:www — ${msg}`);
  process.exit(1);
}

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const entry of COPY) {
  const src = path.join(root, entry);
  if (!fs.existsSync(src)) fail(`missing ${entry}`);
  fs.cpSync(src, path.join(out, entry), { recursive: true });
}

const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');

if (noBundle) {
  fs.cpSync(path.join(root, 'js'), path.join(out, 'js'), { recursive: true });
  fs.writeFileSync(path.join(out, 'index.html'), html);
  fs.writeFileSync(path.join(out, 'sw.js'), sw);
  console.log('build:www — copied the separate scripts → www/ (no bundle)');
  process.exit(0);
}

// Every local script tag, in page order.
const TAG = /^[ \t]*<script src="(js\/[^"]+\.js)"><\/script>[ \t]*\r?\n/gm;
const files = [...html.matchAll(TAG)].map((m) => m[1]);
if (!files.length) fail('no <script src="js/..."> tags found in index.html');
const missing = files.filter((f) => !fs.existsSync(path.join(root, f)));
if (missing.length) fail(`index.html loads missing files: ${missing.join(', ')}`);

// Join as separate statements (a file may end without a semicolon or with a
// line comment), then strip comments and whitespace. esbuild only reprints:
// identifiers, syntax level and evaluation order stay as written.
const joined = files.map((f) => `/* ${f} */\n${fs.readFileSync(path.join(root, f), 'utf8')}\n;`).join('\n');
let code;
try {
  code = require('esbuild').transformSync(joined, {
    loader: 'js',
    target: 'esnext',       // no down-levelling: run the code as written
    minifyWhitespace: true,
    minifySyntax: false,
    minifyIdentifiers: false,
    legalComments: 'none',
    charset: 'utf8'
  }).code;
} catch (e) {
  fail(`esbuild failed: ${e.message}`);
}
fs.mkdirSync(path.dirname(path.join(out, BUNDLE)), { recursive: true });
fs.writeFileSync(path.join(out, BUNDLE), code);
const hash = crypto.createHash('sha1').update(code).digest('hex').slice(0, 10);

// index.html: the first tag becomes the bundle, the rest go.
let first = true;
const page = html.replace(TAG, (m) => {
  if (!first) return '';
  first = false;
  const indent = (m.match(/^[ \t]*/) || [''])[0];
  return `${indent}<script src="${BUNDLE}?v=${hash}"></script>\n`;
});
fs.writeFileSync(path.join(out, 'index.html'), page);

// sw.js: precache the bundle instead of the separate files.
const listed = new Set(files.map((f) => `./${f}`));
let swOut = sw.replace(/^\s*'(\.\/js\/[^']+)',?\s*\r?\n/gm, (m, f) => (listed.has(f) ? '' : m));
swOut = swOut.replace("  './index.html',\n", `  './index.html',\n  './${BUNDLE}?v=${hash}',\n`);
swOut = swOut.replace(/const CACHE_VERSION = '([^']+)';/, (m, v) => `const CACHE_VERSION = '${v}-${hash}';`);
if (!swOut.includes(`./${BUNDLE}?v=${hash}`)) fail('could not add the bundle to sw.js ASSETS');
fs.writeFileSync(path.join(out, 'sw.js'), swOut);

const kb = (n) => `${Math.round(n / 1024)} KB`;
const srcBytes = files.reduce((s, f) => s + fs.statSync(path.join(root, f)).size, 0);
console.log(`build:www — ${files.length} scripts → ${BUNDLE} (${kb(srcBytes)} → ${kb(Buffer.byteLength(code))}), plus ${COPY.join(', ')} → www/`);
