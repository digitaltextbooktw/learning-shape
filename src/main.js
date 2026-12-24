/* ── 分頁與主迴圈 ── */
const Scenes = { carve: Carve, find: Find, shadow: Turn };
const tabs = [...document.querySelectorAll('[data-tab]')], pill = $('.tab-pill'), pillX = new Spring(0, 260, 24), pillW = new Spring(88, 260, 24);
let now = null, leaving = null, leaveAt = 0, clock = 0, prev = 0, slow = 0, seen = new Set();

/* 版面一律用畫面實際排出來的大小。平板的網址列收合時視窗高度會變，只靠 resize 事件會漏掉 */
const view = () => { const r = $('main').getBoundingClientRect(); return [Math.round(r.width) || innerWidth, Math.round(r.height) || innerHeight]; };
/* 首頁：標題放大在正中央；進入分頁時縮回左上角。
   停著的時候一律用真正的字級顯示（--k 是放大倍率），只有移動的那一下用縮放，字才不會糊 */
const brand = $('.brand'); let brandT = 0;
function placeBrand(snap) {
  clearTimeout(brandT); const isHome = document.body.classList.contains('home'), st = brand.style;
  st.transition = 'none'; st.setProperty('--k', 1); st.width = st.height = st.transform = '';
  const [W, H] = view(), w = brand.offsetWidth, h = brand.offsetHeight, s = Math.min(2.4, (W - 48) / w), tx = W / 2 - w * s / 2 - brand.offsetLeft, ty = H * .47 - h * s / 2 - brand.offsetTop, scaled = `translate(${tx}px,${ty}px) scale(${s})`;
  /* 放大後的實際字級：外框維持原本大小，版面不會被撐開 */
  const big = () => { st.transition = 'none'; st.setProperty('--k', s); st.width = w + 'px'; st.height = h + 'px'; st.transform = `translate(${tx}px,${ty + (h * s - h) / 2}px)`; };
  if (isHome) { if (snap) big(); else { brand.getBoundingClientRect(); st.transition = ''; st.transform = scaled; brandT = setTimeout(big, 830); } }
  else if (snap) { brand.getBoundingClientRect(); st.transition = ''; }
  else { st.transform = scaled; brand.getBoundingClientRect(); st.transition = ''; st.transform = ''; }
}
function home(snap) {
  if (now) Scenes[now].root.classList.remove('on'); now = null; leaving = null; Face.clear(); Cam.stop(); document.body.classList.add('home');
  tabs.forEach((b) => { b.setAttribute('aria-selected', false); b.tabIndex = 0; }); placeBrand(snap); history.replaceState(null, '', location.pathname + location.search);
}
brand.onclick = (e) => { e.preventDefault(); if (now) home(); };
function movePill(snap) { const b = tabs.find((x) => x.dataset.tab === now); pillX.to = b.offsetLeft; pillW.to = b.offsetWidth; if (snap) { pillX.set(pillX.to); pillW.set(pillW.to); } }
function show(name) {
  if (name === now) return; const first = !now; { const was = document.body.classList.contains('home'); document.body.classList.remove('home'); placeBrand(!was); }
  if (now) { Scenes[now].root.classList.remove('on'); leaving = now; leaveAt = clock + .45; }
  now = name; const s = Scenes[now]; s.resize(...view()); if (!seen.has(now)) { s.reset(); seen.add(now); }
  Face.clear(); if (s.done) Face.show(); else Cam.stop(); s.root.classList.add('on'); if (leaving === now) leaving = null; slow = 0;
  tabs.forEach((b) => { const on = b.dataset.tab === now; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; }); movePill(first);
  history.replaceState(null, '', '#' + now);
}
tabs.forEach((b, i) => { b.onclick = () => show(b.dataset.tab); b.onkeydown = (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { const n = tabs[(i + d + 3) % 3]; n.focus(); show(n.dataset.tab); } }; });
$('#again').onclick = () => { if (!now) return; Face.hide(); Scenes[now].reset(); };
document.querySelectorAll('[data-act=ok]').forEach((b) => { b.onclick = () => Scenes[now].confirm(); });
/* 改畫布大小會把畫面清成黑色。所以改大小只在每一格的開頭做，同一格緊接著重畫，黑色那一格就不會被看到 */
let lastView = '', fitDue = false, lowerDue = false;
const refit = () => { fitDue = true; };
const fitNow = () => { const v = view(); if (v.join() === lastView) return; lastView = v.join(); if (!now) { placeBrand(true); return; } Scenes[now].resize(...v); movePill(true); };
addEventListener('resize', refit); if (window.visualViewport) visualViewport.addEventListener('resize', refit); if (window.ResizeObserver) new ResizeObserver(refit).observe($('main'));

const stats = { ms: [] };
function loop(ts) {
  const raw = (ts - prev) / 1000; prev = ts; const dt = clamp(raw, .001, .04); clock += dt;
  if (fitDue) { fitDue = false; fitNow(); } if (lowerDue) { lowerDue = false; if (now) Scenes[now].lowerQuality(); }
  const t0 = performance.now(); if (now) Scenes[now].frame(dt, clock); if (leaving) { if (clock > leaveAt) leaving = null; }
  Face.frame(dt); pillX.step(dt); pillW.step(dt); pill.style.transform = `translateX(${pillX.x}px)`; pill.style.width = pillW.x + 'px';
  stats.ms.push(performance.now() - t0); if (stats.ms.length > 240) stats.ms.shift();
  /* 裝置跟不上時自動降低繪圖解析度，維持順暢 */
  if (raw > .024 && raw < .2) slow++; else slow = Math.max(0, slow - .5); if (slow > 40) { slow = 0; lowerDue = true; }
  requestAnimationFrame(loop);
}
if (Scenes[location.hash.slice(1)]) show(location.hash.slice(1)); else home(true);
document.fonts && document.fonts.ready.then(() => { if (now) movePill(true); else placeBrand(true); });
requestAnimationFrame((t) => { prev = t; loop(t); });
