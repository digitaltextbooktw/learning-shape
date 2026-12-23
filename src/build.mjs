// 把 src 合成 site/index.html：node src/build.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const r = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
const js = ['matter.min.js', 'core.js', 'face.js', 'carve.js', 'find.js', 'turn.js', 'main.js'].map(r).join('\n');
writeFileSync(new URL('../site/index.html', import.meta.url), r('page.html').replace('/*{{CSS}}*/', () => r('style.css')).replace('/*{{JS}}*/', () => js));
