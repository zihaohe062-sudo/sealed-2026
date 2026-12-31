import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(path.join(dist, 'assets', 'fonts'), { recursive: true });

// Choose final copy if the copywriter has delivered it; otherwise English fallback.
const copyPath = path.join(root, 'content', 'copy.json');
let copy = JSON.parse(fs.readFileSync(path.join(root, 'src', 'copy.fallback.json'), 'utf8'));
if (fs.existsSync(copyPath)) {
  try {
    const delivered = JSON.parse(fs.readFileSync(copyPath, 'utf8'));
    const isComplete = delivered && delivered.en && delivered['zh-Hans'] && delivered['zh-Hant'] && delivered.en.home && delivered.en.home.heroLine1;
    if (isComplete) { copy = delivered; console.log('Using content/copy.json'); }
    else console.log('content/copy.json found but incomplete; using fallback');
  } catch (e) { console.log('content/copy.json invalid:', e.message); }
}
fs.writeFileSync(path.join(root, 'src', 'copy.generated.js'), 'export default ' + JSON.stringify(copy) + ';\n');
fs.copyFileSync(path.join(root, 'src', 'config.js'), path.join(root, 'src', 'config.js'));
fs.copyFileSync(path.join(root, 'src', 'styles.css'), path.join(dist, 'styles.css'));

await build({
  entryPoints: [path.join(root, 'src', 'app.js')],
  bundle: true,
  format: 'esm',
  target: ['es2020'],
  minify: false,
  sourcemap: false,
  outfile: path.join(dist, 'app.js'),
  loader: { '.woff2': 'file', '.png': 'file', '.svg': 'file' },
  logLevel: 'info'
});

// Fonts + static assets
fs.copyFileSync(path.join(root, 'assets', 'fonts', 'fonts.css'), path.join(dist, 'assets', 'fonts', 'fonts.css'));
for (const f of fs.readdirSync(path.join(root, 'assets', 'fonts'))) {
  if (f.endsWith('.woff2')) fs.copyFileSync(path.join(root, 'assets', 'fonts', f), path.join(dist, 'assets', 'fonts', f));
}
for (const f of fs.readdirSync(path.join(root, 'assets'))) {
  const p = path.join(root, 'assets', f);
  if (fs.statSync(p).isFile()) fs.copyFileSync(p, path.join(dist, 'assets', f));
}

const rootAssets = path.join(root, 'assets', 'root');
if (fs.existsSync(rootAssets)) {
  for (const f of fs.readdirSync(rootAssets)) {
    const p = path.join(rootAssets, f);
    if (fs.statSync(p).isFile()) fs.copyFileSync(p, path.join(dist, f));
  }
}

// Copy final copy for reference (app imports generated copy)
if (fs.existsSync(copyPath)) fs.copyFileSync(copyPath, path.join(dist, 'copy.json'));

// HTML with cache-busting build stamp
let html = fs.readFileSync(path.join(root, 'src', 'index.html'), 'utf8');
const stamp = Date.now().toString(36);
html = html.replaceAll('__BUILD__', stamp);
fs.writeFileSync(path.join(dist, 'index.html'), html);
fs.writeFileSync(path.join(root, 'dist', 'BUILD.txt'), new Date().toISOString() + '\n' + stamp + '\n');
console.log('Built dist with stamp', stamp);
