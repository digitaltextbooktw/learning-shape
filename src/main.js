/* ── 分頁與主迴圈 ── */
const Scenes = { carve: Carve, find: Find, turn: Turn };
const tabs = [...document.querySelectorAll('[data-tab]')], pill = $('.tab-pill'), pillX = new Spring(0, 260, 24), pillW = new Spring(88, 260, 24);
let now = null, leaving = null, leaveAt = 0, clock = 0, prev = 0, slow = 0, seen = new Set();

/* 版面一律用畫面實際排出來的大小。平板的網址列收合時視窗高度會變，只靠 resize 事件會漏掉 */
const view = () => { const r = $('main').getBoundingClientRect(); return [Math.round(r.width) || innerWidth, Math.round(r.height) || innerHeight]; };
function movePill(snap) { const b = tabs.find((x) => x.dataset.tab === now); pillX.to = b.offsetLeft; pillW.to = b.offsetWidth; if (snap) { pillX.set(pillX.to); pillW.set(pillW.to); } }
function show(name) {
  if (name === now) return; const first = !now;
  if (now) { Scenes[now].root.classList.remove('on'); leaving = now; leaveAt = clock + .45; }
  now = name; const s = Scenes[now]; s.resize(...view()); if (!seen.has(now)) { s.reset(); seen.add(now); }
  Face.clear(); if (s.done) Face.show(); else Cam.stop(); s.root.classList.add('on'); if (leaving === now) leaving = null; slow = 0;
  tabs.forEach((b) => { const on = b.dataset.tab === now; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; }); movePill(first);
  history.replaceState(null, '', '#' + now);
}
tabs.forEach((b, i) => { b.onclick = () => show(b.dataset.tab); b.onkeydown = (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { const n = tabs[(i + d + 3) % 3]; n.focus(); show(n.dataset.tab); } }; });
$('#again').onclick = () => { Face.hide(); Scenes[now].reset(); };
document.querySelectorAll('[data-act=ok]').forEach((b) => { b.onclick = () => Scenes[now].confirm(); });
let lastView = '';
const refit = () => { const v = view(); if (!now || v.join() === lastView) return; lastView = v.join(); Scenes[now].resize(...v); movePill(true); };
addEventListener('resize', refit); if (window.visualViewport) visualViewport.addEventListener('resize', refit); if (window.ResizeObserver) new ResizeObserver(refit).observe($('main'));

const stats = { ms: [] };
function loop(ts) {
  const raw = (ts - prev) / 1000; prev = ts; const dt = clamp(raw, .001, .04); clock += dt;
  const t0 = performance.now(); Scenes[now].frame(dt, clock); if (leaving) { if (clock > leaveAt) leaving = null; }
  Face.frame(dt); pillX.step(dt); pillW.step(dt); pill.style.transform = `translateX(${pillX.x}px)`; pill.style.width = pillW.x + 'px';
  stats.ms.push(performance.now() - t0); if (stats.ms.length > 240) stats.ms.shift();
  /* 裝置跟不上時自動降低繪圖解析度，維持順暢 */
  if (raw > .024 && raw < .2) slow++; else slow = Math.max(0, slow - .5); if (slow > 40) { slow = 0; Scenes[now].lowerQuality(); }
  requestAnimationFrame(loop);
}
show(Scenes[location.hash.slice(1)] ? location.hash.slice(1) : 'carve');
document.fonts && document.fonts.ready.then(() => movePill(true));
requestAnimationFrame((t) => { prev = t; loop(t); });
