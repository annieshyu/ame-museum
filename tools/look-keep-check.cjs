// Studio 存的 Font、Size、Color、Corners、Header／Footer 底色，網站重建後還在不在
// 做法：複製一份網站，把每一項都設成不是預設的值，重建，再看每一項有沒有寫進網頁。用法：node tools/look-keep-check.cjs
const fs = require('fs'), os = require('os'), path = require('path'), { execSync } = require('child_process');
const root = path.join(__dirname, '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'keep-'));
for (const f of ['src', 'public', 'astro.config.mjs', 'package.json', 'tsconfig.json']) if (fs.existsSync(path.join(root, f))) fs.cpSync(path.join(root, f), path.join(tmp, f), { recursive: true });
fs.symlinkSync(path.join(root, 'node_modules'), path.join(tmp, 'node_modules'));
const css = fs.readFileSync(path.join(root, 'src/theme-css.ts'), 'utf8');
const keys = (name) => [...css.slice(css.indexOf(`export const ${name}`)).split('\n};')[0].matchAll(/(?:^|[\s,{])(\w+): '([^']+)'/g)].map((m) => [m[1], m[2]]);
const type = keys('TYPE'), corners = keys('CORNERS');
const file = path.join(tmp, 'src/data/theme.json'), t = JSON.parse(fs.readFileSync(file, 'utf8'));
t.look = { corners: {}, head: { bg: '#123456', opacity: 55, height: 140 }, foot: { opacity: 45 } };
const want = [['Header Background', '#123456 55%'], ['Header Height', 'height:67px'], ['Footer Opacity', '45%']];
type.forEach(([k, sel], i) => { const c = `#a1b2${(16 + i).toString(16)}`; t.look[k] = { font: 'outfit', color: c, size: 130 }; want.push([`${k} Color`, `color:${c}`], [`${k} Font／Size`, new RegExp(`${sel.replace(/[.*+?^$()[\]|>]/g, '\\$&')}\\{font-family:'Outfit'[^}]*1\\.3`)]); });
corners.forEach(([k, sel], i) => { t.look.corners[k] = 30 + i * 5; want.push([`${k} Corners`, `${sel}{--radius:`]); });
fs.writeFileSync(file, JSON.stringify(t, null, 2));
try {
  execSync('npx astro build', { cwd: tmp, stdio: 'pipe', env: { ...process.env, SITE_BASE: '/preview' } });
  const m = /id="ed-look"[^>]*>([^<]*)/.exec(fs.readFileSync(path.join(tmp, 'dist/index.html'), 'utf8'));
  const out = m ? m[1].replace(/html:root /g, '') : '';
  const bad = want.filter(([, w]) => !(w instanceof RegExp ? w.test(out) : out.includes(w)));
  bad.forEach(([n]) => console.log('✗', n, '存了，重建後不見'));
  console.log(`✓ ${want.length - bad.length}　✗ ${bad.length}`);
  process.exitCode = bad.length ? 1 : 0;
} finally { fs.rmSync(tmp, { recursive: true, force: true }); } // 只刪自己剛複製的那一份
