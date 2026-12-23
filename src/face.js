/* ── 臉與手：眼睛、嘴巴、手的畫法取自「我的分身」第 17 版，身體由各分頁提供 ── */

/* 鏡頭追蹤：從網址開啟時才載入（雙擊開檔案時瀏覽器不給載模組，按鈕就不出現） */
const Cam = {
  file: location.protocol === 'file:', ok: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia), mod: null, dock: null,
  get live() { return this.mod && this.mod.live; },
  init() {
    this.dock = $('#cam'); const btn = $('button', this.dock), info = $('#info');
    /* 黑色是開著，灰色是關著 */
    this.ui = { label: (s) => { const on = s !== '開啟鏡頭', n = on ? '關閉鏡頭' : '開啟鏡頭'; btn.setAttribute('aria-pressed', on); btn.setAttribute('aria-label', n); btn.title = n; }, info: (s) => { info.textContent = s; } };
    btn.onclick = async () => { if (this.file) { this.ui.info('鏡頭需從 Start-Windows.bat 開啟'); return; } try { await this.load(); } catch (e) { console.warn(e); this.ui.info('追蹤載入失敗'); return; } this.mod.toggle(this.ui); };
  },
  /* 一進站，畫面出來後就在背景把辨識模型載好 */
  warm() { if (this.ok && !this.file) this.load().then((m) => m.preload()).catch(() => {}); },
  async load() { this.mod = this.mod || await import('./avatar/track.js'); return this.mod; },
  /* 按鈕一出現就在背景把辨識模型載好 */
  show(on) { this.dock.classList.toggle('on', on && this.ok); if (!on) { this.stop(); this.ui.info(''); } else if (this.ok && !this.file) this.load().then((m) => m.preload()).catch(() => {}); },
  stop() { if (this.mod && this.mod.live.running) this.mod.stop(); },
};
Cam.init();
/* 進站 3 秒後才在背景啟動模型；手指正按著畫面就等放開，舊裝置操作時不會頓 */
{ let held = 0; addEventListener('pointerdown', () => { held++; }, true); for (const k of ['pointerup', 'pointercancel']) addEventListener(k, () => { held = Math.max(0, held - 1); }, true);
  const go = () => { if (held) setTimeout(go, 400); else Cam.warm(); }; setTimeout(go, 3000); }

const Face = (() => {
  const cv = document.createElement('canvas'), c = cv.getContext('2d'); cv.id = 'face'; cv.setAttribute('aria-hidden', 'true'); $('main').insertBefore(cv, $('#cam'));
  const { PI, sin, cos, abs, min, max } = Math, INK = '#1A1A1A', cl = (n, a = -1, b = 1) => max(a, min(b, n));
  const ramp = (x, a, b) => { const u = max(0, min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
  const open = new Spring(0, 200, 21), fit = new Spring(0, 120, 20), keep = new Spring(1, 120, 20), head = { yaw: 0, pitch: 0, roll: 0 }, arms = [{ lift: 0, angle: 0 }, { lift: 0, angle: 0 }], ptr = { x: 0, y: 0, down: false, last: -5, move: -5 };
  let W = 0, H = 0, D = 1, on = false, shownAt = 0, shade = null, vis = false, B = null, v = {}, grain = null;
  const sec = () => performance.now() / 1000;
  addEventListener('pointerdown', (e) => { ptr.x = e.clientX; ptr.y = e.clientY; ptr.move = sec(); if (e.target.tagName === 'CANVAS') ptr.down = true; }, true);
  addEventListener('pointermove', (e) => { ptr.x = e.clientX; ptr.y = e.clientY; ptr.move = sec(); }, true);
  for (const k of ['pointerup', 'pointercancel']) addEventListener(k, () => { if (ptr.down) { ptr.down = false; ptr.last = sec(); } }, true);
  const css = (q, a = 1) => `rgba(${q.map((x) => Math.round(cl(x, 0, 1) * 255)).join(',')},${a})`;

  /* 以下三段畫法與原模組相同 */
  function drawEye(i, f, gx, gy, ink) {
    const shut = f['close' + i], lift = f['lift' + i];
    const top = -22 + f['upper' + i] * 23, bottom = 22 - f['lower' + i] * 23;
    const angle = i * (f.worry * .39 - f.furrow * .51);
    const radius = 20 + f.wide * 1.3 + f.worry;
    const pupil = 10.1 - f.wide * 4.25 + f.worry * 1.7 + f.soft * 3.9 + f.focus * 1.1;
    const sideGaze = cl(gx * .56 + f.glance);
    const upDown = cl(gy * .48 + f.gazeY);
    c.translate(0, -lift * 4);
    if (f.cross || f.strain) {
      c.lineWidth = 5.6; c.lineJoin = 'round'; c.strokeStyle = ink;
      c.scale(-i, 1); c.beginPath();
      if (f.cross) { c.moveTo(-11, -10); c.lineTo(11, 10); c.moveTo(-11, 10); c.lineTo(11, -10); }
      else { c.moveTo(-13, -9); c.lineTo(12, 0); c.lineTo(-13, 9); }
      c.stroke();
      return;
    }
    const bend = ramp(shut, .53, .99), join = ramp(shut, .56, .73);
    const thin = ramp(shut, .56, .66);
    const height = Math.hypot(radius * (1 - shut), 2.8 * shut) * (1 - thin) + 2.8 * thin;
    const w = radius + (14 - radius) * join;
    const y = 6 * bend;
    const theta = PI * .5 * ramp(shut, .61, .96);
    const rxCap = 2.8 * thin * sin(theta), ryCap = 2.8 * thin * cos(theta);
    const hi = min(-1.5, top), lo = max(1.5, bottom);
    const dy = upDown + (hi + lo) * .024;
    const travel = (radius - pupil - 2.5 + 2.1 * abs(f.glance)) / max(1, Math.hypot(sideGaze, dy));
    const free = 1 - join;
    c.rotate(angle * free);
    c.beginPath(); c.rect(-26, hi * free - 26 * join, 52, (lo - hi) * free + 52 * join); c.clip();
    c.rotate(-angle * free);
    function lid(x0, y0, width, h, fill) {
      const k = .55228475;
      function half(sign, dir) {
        const center = y0 + sign * h - y;
        const edge = y0 + y + sign * ryCap;
        const x = dir * (width - sign * rxCap);
        const reach = width * .29 * thin;
        const dx = dir * reach * cos(theta);
        const dy = k * sign * h * (1 - thin) - sin(theta) * k * (12 - sign * 2.8) * thin;
        c.bezierCurveTo(x0 - x + dx, edge + dy, x0 - k * x, center, x0, center);
        c.bezierCurveTo(x0 + k * x, center, x0 + x - dx, edge + dy, x0 + x, edge);
        const end = x0 + dir * (width + sign * rxCap);
        const next = y0 + y - sign * ryCap;
        c.bezierCurveTo(x0 + x + dir * 1.33 * ryCap, edge + 1.33 * rxCap, end + dir * 1.33 * ryCap, next + 1.33 * rxCap, end, next);
      }
      c.beginPath(); c.moveTo(x0 - width - rxCap, y0 + y - ryCap);
      half(-1, 1); half(1, -1);
      c.closePath(); c.fillStyle = fill; c.fill();
    }
    if (join < 1) {
      const keep = c.globalAlpha; c.globalAlpha = keep * (1 - ramp(shut, .57, .65));
      lid(0, 0, w, height, '#fff'); c.clip(); c.globalAlpha = keep;
    }
    lid(sideGaze * travel * free, dy * travel * free, pupil * free + w * join, min(pupil, height + max(0, .56 - shut) * 12) * free + height * join, ink);
  }
  function drawMouth(open, smile, pucker, ink, pout) {
    const round = cl(open * 1.6, 0, 1);
    const w = (11 + smile * 5) * (1 - .28 * pucker) - round * 2;
    const h = 1.65 + open * (12.5 + 2 * pucker);
    const bow = (1.8 + smile * 6 - pout * 8) * (1 - round * .92);
    const y = bow * .5;
    if (open < .025) {
      c.beginPath(); c.moveTo(-w, -y); c.quadraticCurveTo(0, y * 3, w, -y);
      c.lineWidth = 3.3; c.strokeStyle = ink; c.stroke(); return;
    }
    c.beginPath();
    c.moveTo(-w, -y);
    c.bezierCurveTo(-w, -y - h * .58, -w * .56, y - h, 0, y - h);
    c.bezierCurveTo(w * .56, y - h, w, -y - h * .58, w, -y);
    c.bezierCurveTo(w, -y + h * .58, w * .56, y + h, 0, y + h);
    c.bezierCurveTo(-w * .56, y + h, -w, -y + h * .58, -w, -y);
    c.fillStyle = ink; c.fill();
  }
  function sampleAt(hand, t) {
    const samples = hand && hand.samples;
    if (!samples || !samples.length) return hand;
    if (t <= samples[0].time) return samples[0];
    for (let i = 1; i < samples.length; i++) {
      const a = samples[i - 1], b = samples[i];
      if (t > b.time) continue;
      const u = (t - a.time) / (b.time - a.time);
      return { dx: a.dx + (b.dx - a.dx) * u, dy: a.dy + (b.dy - a.dy) * u, tilt: a.tilt + (b.tilt - a.tilt) * u };
    }
    return hand;
  }
  function armMotion(a, hand, side, now, dt) {
    hand = sampleAt(hand, now - .044);
    const u = hand ? hand.dx * side : 1;
    const y = hand ? hand.dy : 1;
    const tilt = ((hand && hand.tilt) || 0) * side;
    const reach = Math.hypot(.54, Math.max(0, u - .72));
    const height = y <= 0 ? y : y / (1 + .85 * y);
    const angle = hand ? cl(Math.atan2(-height, reach) - tilt * .29, -1.08, 1.32) : a.angle;
    const lift = hand ? cl(1 - .14 * Math.max(0, y - .64), .78, 1) : 0;
    for (const [key, target, rate] of [['angle', angle, 33], ['lift', lift, hand ? 31 : 19], ['tilt', tilt, 29]]) {
      const delta = (a[key] || 0) - target, s = a[key + 'Speed'] || 0;
      const k = s + rate * delta, decay = Math.exp(-rate * dt);
      a[key] = target + (delta + k * dt) * decay;
      a[key + 'Speed'] = (s - rate * k * dt) * decay;
    }
    a.lift = cl(a.lift, 0, 1);
  }

  /* 手從身體輪廓的邊緣長出來。A 是一個單位的像素長度 */
  function arm(side, hand, touch, dt, t, body, A) {
    const a = arms[side < 0 ? 0 : 1], { path, cx, cy, far } = body;
    if (touch) {
      const hz = abs(ptr.x - cx) / A / 80, vt = (ptr.y - cy) / A / 80, dir = cl(Math.atan2(-vt, max(.12, hz - .67)), -.78, 1.32);
      a.lift += (1 - a.lift) * (1 - Math.exp(-dt * 14)); a.angle += (dir - a.angle) * (1 - Math.exp(-dt * 15)); a.tilt = a.angleSpeed = a.liftSpeed = a.tiltSpeed = 0;
    } else armMotion(a, hand, side, t, dt);
    if (a.lift < .008) return;
    const sh = cl(a.angle * .5, -.36, .47), ux = side * cos(sh), uy = -sin(sh);
    let lo = 0, hi = far * 1.05; c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
    for (let j = 0; j < 10; j++) { const mid = (lo + hi) / 2; if (c.isPointInPath(path, cx + mid * ux, cy + mid * uy)) lo = mid; else hi = mid; }
    c.restore();
    const length = 37 * a.lift, radius = 18 * Math.sqrt(a.lift), bend = cl(-a.angle * .08 + (a.tilt || 0) * .16, -.32, .32), h = 24 + length - radius, tip = bend * length;
    const soft = B.mode === 'grain', OFF = soft ? 4000 : 0;
    c.save(); if (soft) c.translate(-OFF, 0);
    c.translate(cx, cy); c.scale(side, 1); c.rotate(-sh); c.translate(lo, 0); c.rotate(sh - a.angle); c.scale(A, A); c.translate(-24, 0);
    c.beginPath(); c.moveTo(0, -radius * .82);
    c.bezierCurveTo(16, -radius * .86, h * .64, tip - radius, h, tip - radius);
    c.arc(h, tip, radius, -PI / 2, PI / 2);
    c.bezierCurveTo(h * .65, tip + radius, 15, radius * .8, 0, radius * .8);
    c.closePath();
    if (soft) { /* 柔邊的身體：手畫成同色的柔邊，根部淡入身體 */
      const g = c.createLinearGradient(2, 0, 30, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, '#000');
      c.shadowColor = css(B.color); c.shadowBlur = B.blur * D; c.shadowOffsetX = OFF * D; c.fillStyle = g;
    } else c.fillStyle = css(B.color);
    c.fill(); c.restore();
  }
  function noise() { const n = document.createElement('canvas'); n.width = n.height = 160; const x = n.getContext('2d'), d = x.createImageData(160, 160); for (let i = 3; i < d.data.length; i += 4) d.data[i] = Math.random() * 120; x.putImageData(d, 0, 0); return c.createPattern(n, 'repeat'); }

  function frame(dt) {
    const o = open.step(dt);
    if ((!on && o < .02 && !(B && B.lit)) || !B) { if (vis) { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height); vis = false; } return; }
    const d = Math.min(devicePixelRatio || 1, 2); const vw = cv.clientWidth || innerWidth, vh = cv.clientHeight || innerHeight; if (W !== vw || H !== vh || D !== d) { W = vw; H = vh; D = d; cv.width = Math.round(W * D); cv.height = Math.round(H * D); }
    c.setTransform(D, 0, 0, D, 0, 0); c.clearRect(0, 0, W, H); vis = true; c.lineCap = 'round';
    const t = sec(), L = Cam.live, live = !!L && t - L.seen < .38, running = !!L && L.running, target = L ? L.target : {}, reach = ptr.down || t - ptr.last < .28;
    const ease = (k, n, rate = 15) => { const a = v[k] || 0; return v[k] = a + (n - a) * (1 - Math.exp(-dt * rate)); };
    const U = B.r * .0105, alpha = cl(o * 2.5, 0, 1), appear = cl(o, 0, 1);
    /* 沒開鏡頭時，身體朝游標或手指的方向轉；兩秒沒動就回到輕輕晃動（與原模組相同） */
    /* 臉出現後先停在原本的方向一秒，之後才開始跟游標或手指，跟隨的速度慢慢加上來 */
    const t0 = shownAt + 1, focus = on && t - ptr.move < 2 && ptr.move > t0, fr = 9 * (.25 + .75 * cl((t - t0) / 1.2, 0, 1)), mx = focus ? cl((ptr.x - B.x) / (B.r * 1.7)) : REDUCED ? 0 : sin(t * .9) * .07, my = focus ? cl((ptr.y - B.y) / (B.r * 1.7)) : 0;
    const roll = ease('r', live ? target.roll || 0 : REDUCED ? 0 : .027 * sin(t * 1.5));
    const yaw = .87 * Math.tanh(ease('yaw', live ? (target.yaw === undefined ? (target.gx || 0) * .55 : target.yaw) : running ? 0 : mx * .74, live ? 18 : fr) / .83);
    const pitch = .71 * Math.tanh(ease('pitch', live ? (target.pitch === undefined ? (target.gy || 0) * .45 : target.pitch) : running ? 0 : my * .68, live ? 18 : fr) / .82);
    /* 沒開鏡頭時，眼睛看著手指 */
    const dx = ptr.x - B.x, dy = ptr.y - B.y, l = Math.hypot(dx, dy) || 1, m = min(1, l / 260) * .7;
    head.yaw = yaw; head.pitch = pitch; head.roll = roll;
    const lx = ease('lx', running ? 0 : dx / l * m, 9), ly = ease('ly', running ? 0 : dy / l * m, 9), gx = sin(yaw) + lx, gy = sin(pitch) + ly;

    let body = null;
    if (B.poly) {
      const P = B.poly, n = P.length / 2; let path = new Path2D(), cx = 0, cy = 0, far = 0;
      for (let i = 0; i < n; i++) { if (!B.hull) { if (i) path.lineTo(P[i * 2], P[i * 2 + 1]); else path.moveTo(P[0], P[1]); } cx += P[i * 2]; cy += P[i * 2 + 1]; } path.closePath(); cx /= n; cy /= n;
      for (let i = 0; i < n; i++) far = max(far, Math.hypot(P[i * 2] - cx, P[i * 2 + 1] - cy));
      if (B.lit) {
        /* 乾淨的外框：各方向的最遠點、相鄰切線的交點（與數位化身的 volume() 相同）。傳進來的點順序不固定也沒關係 */
        const K = 180, rr = new Float32Array(K), E = new Float32Array(K * 2);
        for (let j = 0; j < K; j++) { const a = j * PI * 2 / K, ux = cos(a), uy = sin(a); let h = -1e9; for (let i = 0, m = n * 2; i < m; i += 2) { const d = (P[i] - cx) * ux + (P[i + 1] - cy) * uy; if (d > h) h = d; } rr[j] = h; }
        for (let j = 0; j < K; j++) { const k = (j + 1) % K, a = j * PI * 2 / K, a2 = k * PI * 2 / K, ax = cos(a), ay = sin(a), ux = cos(a2), uy = sin(a2), det = ax * uy - ay * ux; E[j * 2] = (rr[j] * uy - rr[k] * ay) / det; E[j * 2 + 1] = (ax * rr[k] - ux * rr[j]) / det; }
        if (B.hull) { path = new Path2D(); for (let j = 0; j < K; j++) path.lineTo(cx + E[j * 2], cy + E[j * 2 + 1]); path.closePath(); }
        /* 明暗照數位化身的 shade()：光固定在左上，臉朝哪邊，亮面就往哪邊移。這裡只算出參數，由各頁的著色器畫在身體上 */
        const dx0 = cos(1.02) - 1.65 * sin(yaw), dy0 = sin(1.02) - .85 * sin(pitch), len = Math.hypot(dx0, dy0) || 1, dx = dx0 / len, dy = dy0 / len, V = new Float32Array(48).fill(-1e9); let left = 1e9, right = -1e9;
        for (let j = 0; j < K; j++) { const u = dy * E[j * 2] - dx * E[j * 2 + 1]; left = min(left, u); right = max(right, u); }
        const span = right - left || 1;
        for (let j = 0; j < K; j++) { const k = (j + 1) % K, u0 = dy * E[j * 2] - dx * E[j * 2 + 1], v0 = dx * E[j * 2] + dy * E[j * 2 + 1], u1 = dy * E[k * 2] - dx * E[k * 2 + 1], v1 = dx * E[k * 2] + dy * E[k * 2 + 1];
          for (let q = Math.ceil((min(u0, u1) - left) / span * 47 - 1e-6), e = Math.floor((max(u0, u1) - left) / span * 47 + 1e-6); q <= e; q++) { if (q < 0 || q > 47) continue; const us = left + q / 47 * span, w = abs(u1 - u0) < 1e-6 ? 0 : cl((us - u0) / (u1 - u0), 0, 1), vv = v0 + (v1 - v0) * w; if (vv > V[q]) V[q] = vv; } }
        for (let q = 0; q < 48; q++) if (V[q] < -1e8) V[q] = 0;
        shade = { a: [cx, cy, dx, dy], left, right, band: cl(.31 * len, 0, .54), V };
      }
      body = { path, cx, cy, far };
      c.save(); c.globalAlpha = alpha;
      /* 地上的影子（與數位化身相同：身體最低點下方的一片淡橢圓） */
      if (B.lit) { let base = -1e9; for (let i = 0; i < n; i++) base = max(base, P[i * 2 + 1]); c.beginPath(); c.ellipse(cx, base + 5 * U, 65 * U, 4.5 * U, 0, 0, PI * 2); c.fillStyle = 'rgba(0,0,0,.063)'; c.fill(); }
      for (const i of [-1, 1]) arm(i, L ? L.hands.find((h) => h.side === i && t - h.time < .27) : null, reach && (ptr.x < cx ? -1 : 1) === i, dt, t, body, U);
      c.globalAlpha = 1; c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000';
      if (B.mode === 'flat') { /* 平塗的身體：手是暗面色，只留在輪廓外面，看起來從身體後面伸出來 */ c.translate(cx, cy); c.scale(.988, .988); c.translate(-cx, -cy); c.fill(path); }
      else if (B.mode === 'grain') { grain = grain || noise(); c.fillStyle = grain; c.fillRect(cx - far * 2.2, cy - far * 2.2, far * 4.4, far * 4.4); }
      c.restore();
    }

    const idle = { focus: 0, soft: 0, smile: reach ? 1 : .2, worry: 0, furrow: 0, wide: 0, pout: 0, strain: 0, cross: 0, glance: 0, gazeY: 0 }, blink = !running && t % 4.7 > 4.56;
    for (const i of [-1, 1]) { idle['close' + i] = +(blink || reach); idle['lift' + i] = idle['upper' + i] = idle['lower' + i] = 0; }
    const f = {};
    for (const k in idle) {
      const val = live && target.face ? target.face[k] : idle[k];
      if (k === 'strain' || k === 'cross') { f[k] = val; continue; }
      if (k.startsWith('close')) { const key = 'face' + k, prev = v[key] || 0, step = min(.32, dt * 14); f[k] = v[key] = prev + cl((val - prev) * (1 - Math.exp(-dt * 44)), -step, step); }
      else f[k] = ease('face' + k, val, k === 'glance' ? 20 : 14);
    }
    for (const i of [-1, 1]) f['close' + i] = max(f['close' + i], 1 - appear);
    const mouth = ease('open', live ? target.open || 0 : 0, live && target.open > 0 ? 21 : 28), pucker = ease('pucker', live ? target.pucker || 0 : 0);
    /* 嘴巴要留在身體裡：超出輪廓就把整張臉往上移 */
    let up = 0; if (body) { c.save(); c.setTransform(1, 0, 0, 1, 0, 0); for (; up < 40; up += 4) if (c.isPointInPath(body.path, B.x, B.y + (41 - up) * U)) break; c.restore(); }
    fit.to = up; fit.step(dt);
    /* 臉跟著頭的方向在身體上移動，碰到輪廓就停 */
    const gap = 17 + 10 * cos(yaw), ox = B.ox === undefined ? sin(yaw) * B.r * .15 : B.ox, oy = B.oy === undefined ? sin(pitch) * B.r * .1 : B.oy, fy = B.y + (12 - fit.x) * U; let k = 1;
    if (body) { c.save(); c.setTransform(1, 0, 0, 1, 0, 0); const ok = (q) => [[-gap - 22, -12], [gap + 22, -12], [-gap, -34], [gap, -34], [-gap, 10], [gap, 10], [0, 27]].every(([a, b]) => c.isPointInPath(body.path, B.x + ox * q + a * U, fy + oy * q + b * U)); while (k > 0 && !ok(k)) k -= .125; c.restore(); }
    keep.to = max(0, k); keep.step(dt);
    c.save(); c.globalAlpha = alpha; c.translate(B.x + ox * keep.x, fy + oy * keep.x); c.rotate((B.tilt || 0) + roll * B.rollK); c.scale(U, U);
    for (const i of [-1, 1]) { c.save(); c.translate(i * gap, -12); drawEye(i, f, gx, gy, INK); c.restore(); }
    c.save(); c.translate(0, 18 + mouth * 4); c.scale(appear, appear); drawMouth(mouth, f.smile, pucker, INK, max(f.pout, f.furrow * .68 + f.focus * .21)); c.restore();
    c.restore();
  }
  return {
    frame, look: ptr,
    show() { on = true; shownAt = sec(); open.to = 1; Cam.show(true); },
    hide() { on = false; open.to = 0; Cam.show(false); },
    clear() { on = false; open.set(0); B = null; shade = null; v = {}; keep.set(1); head.yaw = head.pitch = head.roll = 0; arms.forEach((a) => { a.lift = 0; }); this.dock(false); },
    dock(s) { Cam.dock.classList.toggle('on', s && Cam.ok); },
    /* 眼睛中心、身體大小，以及身體的輪廓（畫面座標）、顏色、畫法 */
    place(x, y, r, o) { B = Object.assign({ x, y, r, tilt: 0, poly: null, color: [.2, .2, .2], mode: 'flat', blur: 0, rollK: .5 }, o); },
    /* 頭的方向（開鏡頭時才有值）。headRot 是身體要跟著轉的旋轉矩陣，down 表示 y 軸朝下的座標 */
    head, get shade() { return shade; },
    headRot(down) { const cy = cos(head.yaw), sy = sin(head.yaw), cp = cos(head.pitch), sp = sin(head.pitch), cr = cos(head.roll), sr = sin(head.roll);
      const M = rotMul([cr, sr, 0, -sr, cr, 0, 0, 0, 1], rotMul([1, 0, 0, 0, cp, -sp, 0, sp, cp], [cy, 0, sy, 0, 1, 0, -sy, 0, cy])); if (down) for (const i of [1, 3, 5, 7]) M[i] = -M[i]; return M; },
    debug: { arms, get body() { return B; } },
  };
})();
