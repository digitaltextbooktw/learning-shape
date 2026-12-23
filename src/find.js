/* ── 尋找：桌上都是灰色的形狀，拿起來才看見它的顏色 ── */
const Find = (() => {
  const root = $('#s-find'), cv = $('canvas', root), gl = glOf(cv), dock = $('.dock', root);
  const { Engine, Bodies, Body, Composite, Constraint, Query } = Matter;
  /* 外框、顏色、尺寸與登入頁相同；fx、fy 是平台眼睛的位置 */
  const SHAPES = [
    ['#FF854A', 212, 218, 110, 96, 'M42 34 C60 4 90 -4 120 4 C150 12 176 24 188 36 C210 54 214 82 210 104 C200 140 150 190 112 214 C80 222 56 200 40 184 C20 164 2 140 0 112 C-2 80 26 60 42 34Z'],
    ['#03C5E9', 180, 176, 94, 78, 'M28 20 C46 6 90 0 112 2 C130 4 142 18 152 28 C172 48 182 90 178 120 C176 150 160 166 132 174 C96 182 50 176 20 158 C0 146 -2 126 4 106 C12 80 14 40 28 20Z'],
    ['#F3C11B', 183, 160, 94, 72, 'M10 30 C30 4 90 -2 128 2 C160 6 172 28 182 70 C190 104 176 126 140 146 C110 162 60 160 36 146 C14 134 6 104 2 80 C-2 56 0 42 10 30Z'],
    ['#7F6CDF', 165, 140, 86, 62, 'M18 22 C40 6 70 -2 96 2 C124 8 156 12 162 26 C166 38 158 60 150 88 C140 106 126 118 108 124 C90 130 70 140 50 138 C36 136 24 120 14 102 C2 80 -2 40 18 22Z'],
    ['#93663C', 125, 130, 66, 66, 'M30 30 C42 10 52 0 68 2 C92 6 120 18 124 36 C128 60 120 84 106 104 C92 120 70 128 46 130 C28 130 20 118 14 100 C6 80 -2 64 4 52 C10 42 22 40 30 30Z'],
    ['#FF87C7', 144, 138, 72, 64, 'M35 1 L98 0 L144 41 L130 90 L105 128 L55 138 L9 112 L0 42Z'],
    ['#00A36E', 104, 116, 54, 54, 'M8 22 C20 4 46 -2 66 6 C88 14 102 32 104 56 C106 80 98 100 78 110 C56 120 30 116 20 98 C8 80 -2 60 0 42 C2 32 4 28 8 22Z'],
    ['#F0FF62', 165, 112, 92, 46, 'M10 8 C40 0 140 -4 160 6 C166 30 166 52 160 66 C148 90 132 108 112 108 C92 108 76 92 56 86 C36 80 14 62 6 44 C0 30 2 14 10 8Z'],
  ].map(([color, w, h, fx, fy, d]) => {
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); const L = p.getTotalLength();
    const take = (n) => Array.from({ length: n }, (_, i) => { const q = p.getPointAtLength(L * i / n); return { x: q.x, y: q.y }; });
    const hull = Matter.Vertices.hull(take(40)), c = Matter.Vertices.centre(hull), rim = take(120).map((q) => [q.x - c.x, q.y - c.y]);
    return { col: hex(color), hull: hull.map((q) => ({ x: q.x - c.x, y: q.y - c.y })), ex: fx - c.x, ey: fy - c.y, rim, T: Math.min(w, h) * .33, half: Math.max(w, h) / 2, mesh: puff(rim, Math.min(w, h) * .33) };
  });

  const RING = Array.from({ length: 12 }, (_, i) => { const u = (i + 1) / 13 * Math.PI / 2; return [Math.pow(Math.sin(u), .8), Math.pow(Math.cos(u), .9)]; });
  /* 把輪廓鼓成有厚度的石頭：正面看輪廓不變，側面是圓的 */
  function puff(rim, T) {
    const K = 13, n = rim.length, P = [], I = [];
    for (const s of [1, -1]) { const o = P.length / 3; P.push(0, 0, T * s);
      for (let k = 1; k <= K; k++) { const u = k / K * Math.PI / 2, q = Math.pow(Math.sin(u), .8), z = T * Math.pow(Math.cos(u), .9) * s; for (const [x, y] of rim) P.push(x * q, y * q, k === K ? 0 : z); }
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; I.push(o, o + 1 + i, o + 1 + j); for (let k = 0; k < K - 1; k++) { const a = o + 1 + k * n; I.push(a + i, a + n + i, a + j, a + j, a + n + i, a + n + j); } }
    }
    const pos = new Float32Array(P), N = new Float32Array(P.length);
    for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3], ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
      let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const s = x * (pos[a] + pos[b] + pos[c]) + y * (pos[a + 1] + pos[b + 1] + pos[c + 1]) + z * (pos[a + 2] + pos[b + 2] + pos[c + 2]) < 0 ? -1 : 1; for (const q of [a, b, c]) { N[q] += x * s; N[q + 1] += y * s; N[q + 2] += z * s; } }
    /* 邊緣一圈前後兩半共用法線 */
    const half = P.length / 2; for (let i = 0; i < n; i++) { const a = (1 + (K - 1) * n + i) * 3, b = a + half; for (let k = 0; k < 3; k++) N[a + k] = N[b + k] = N[a + k] + N[b + k]; }
    for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
    return { ...vaoOf(gl, [[0, 3, pos], [1, 3, N]], new Uint16Array(I)), n: I.length };
  }
  const P0 = prog(gl, `layout(location=0) in vec3 p; layout(location=1) in vec3 n; uniform mat3 R; uniform vec3 at; uniform vec2 view, sq; uniform float s, flip; out vec3 N;
    void main(){ vec3 f=vec3(flip,1.,1.); vec3 q=R*(p*f*s); q.xy*=sq; N=R*(n*f); vec2 c=(at.xy+q.xy)/view*2.-1.; gl_Position=vec4(c.x,-c.y,-(at.z+q.z)/2000.,1.); }`,
  `in vec3 N; out vec4 o; uniform vec3 col; uniform float sh, tn;
    void main(){ float l=dot(normalize(N),normalize(vec3(-.5,-.62,.6))), w=fwidth(l)*.8; o=vec4(mix(mix(col*mix(vec3(.84,.84,.86),vec3(.8,.74,.86),tn),col,smoothstep(.04-w,.04+w,l)),vec3(.89,.89,.91),sh),1.); }`);

  let W = 1, H = 1, top = 80, dpr = 1, items = [], state = 'find', focus = null, engine, walls = [], acc = 0, ready = false, grab = null, broom = null, clear = null, bar = null, down = null, hover = null, hopAt = 3, last = 0, round = 0;
  const room = new Spring(0, 120, 17);

  function bodyOf(p, x, y, a) {
    const b = Bodies.fromVertices(x, y, [p.S.hull.map((q) => ({ x: q.x * p.s * p.flip, y: q.y * p.s }))], { restitution: .42, friction: .12, frictionAir: .042, density: .002 });
    Body.setAngle(b, a); b.item = p; p.body = b; p.px = b.position.x; p.py = b.position.y; p.pa = a; Composite.add(engine.world, b); return b;
  }
  function bounds() {
    if (walls.length) Composite.remove(engine.world, walls); const o = { isStatic: true, friction: .4 }, t = 400;
    walls = state === 'done' ? [] : [Bodies.rectangle(-t / 2, H / 2, t, H * 3, o), Bodies.rectangle(W + t / 2, H / 2, t, H * 3, o), Bodies.rectangle(W / 2, top - t / 2, W * 3, t, o), Bodies.rectangle(W / 2, H + t / 2, W * 3, t, o)]; Composite.add(engine.world, walls);
  }
  /* 俯視的桌面：沒有重力，形狀平躺、散開 */
  function build() {
    if (engine) Engine.clear(engine); engine = Engine.create({ positionIterations: 8, velocityIterations: 6 }); engine.gravity.y = 0; walls = []; state = 'find'; focus = null; grab = broom = clear = bar = down = hover = null; dock.classList.remove('on');
    const r = rngOf(40 + round++ * 17), n = W * H < 5e5 ? 15 : 22, sizes = Array.from({ length: n }, (_, i) => .74 + ((i * 7 + (r() * 5 | 0)) % 9) / 8 * .56);
    let area = 0; sizes.forEach((s, i) => { area += s * s * Matter.Vertices.area(SHAPES[i % 8].hull, false); }); const U = Math.sqrt(W * (H - top) * .46 / area);
    items = sizes.map((s, i) => ({ S: SHAPES[i % 8], s: s * U, flip: r() < .5 ? 1 : -1, mode: 'pile', sq: new Spring(1, 260, 13), lift: new Spring(0, 220, 20), pop: new Spring(REDUCED ? 1 : 0, 190, 15), wait: 0, tint: new Spring(0, 80, 15), c: SHAPES[r() * 8 | 0].col, g: .79 + r() * .1 }));
    bounds(); const put = [];
    for (const p of [...items].sort((a, b) => b.s * b.S.half - a.s * a.S.half)) { const m = p.S.half * p.s; let best = null, bd = -1e9;
      for (let k = 0; k < 60; k++) { const x = lerp(m, W - m, r()), y = lerp(top + m, H - m, r()); let d = 1e9; for (const q of put) d = Math.min(d, Math.hypot(x - q[0], y - q[1]) - q[2] - m * .9); if (d > bd) { bd = d; best = [x, y]; } if (d > 6) break; }
      put.push([...best, m * .9]); bodyOf(p, best[0], best[1], r() * TAU); p.wait = .1 + put.length * .035; }
    for (let i = 0; i < 90; i++) Engine.update(engine, 1000 / 60); for (const p of items) { p.px = p.body.position.x; p.py = p.body.position.y; p.pa = p.body.angle; Body.setVelocity(p.body, { x: 0, y: 0 }); }
    acc = 0; hopAt = 5; ready = true;
  }
  /* 拿起來的那顆：留在原地附近，放大一點，周圍的被推開 */
  const lifted = (p) => Math.max(p.s * 1.25, Math.min(p.s * 1.9, Math.min(W, H - top) * .23 / p.S.half));
  function settle(p) { const m = p.S.half * lifted(p) * 1.08; p.X.to = clamp(p.X.to, m, Math.max(m, W - m)); p.Y.to = clamp(p.Y.to, top + m, Math.max(top + m, H - m - 84)); p.Z.to = lifted(p); room.to = p.S.half * lifted(p) * 1.16; }
  function pick(p) {
    if (p.mode !== 'pile' || state !== 'find') return; if (focus) drop(focus);
    const b = p.body; p.mode = 'float'; p.X = new Spring(b.position.x, 110, 16); p.Y = new Spring(b.position.y, 110, 16); p.Z = new Spring(p.s, 130, 13); p.R = rotZ(b.angle); p.w = [0, 0]; p.tint.to = 1; Composite.remove(engine.world, b); p.body = null; focus = p;
    room.set(p.S.half * p.s * .8); clear = Bodies.circle(p.X.x, p.Y.x, room.x, { isStatic: true, friction: .05 }); bar = Bodies.rectangle(W / 2, H - 54, 250, 78, { isStatic: true, chamfer: { radius: 38 } }); Composite.add(engine.world, [clear, bar]); settle(p); dock.classList.add('on');
  }
  function drop(p) {
    if (!p || p.mode !== 'float') return; const s = p.R[8] >= 0 ? 1 : -1; p.flip *= s; const a = Math.atan2(s * p.R[3], s * p.R[0]);
    p.mode = 'pile'; p.tint.to = 0; p.shrink = new Spring(p.Z.x / p.s, 170, 19); p.shrink.to = 1; if (clear) { Composite.remove(engine.world, [clear, bar]); clear = bar = null; } bodyOf(p, p.X.x, p.Y.x, a); p.dx = p.X.x; p.dy = p.Y.x;
    if (focus === p) focus = null; dock.classList.remove('on');
  }
  function confirm() {
    if (!focus || state !== 'find') return; state = 'done'; const p = focus; dock.classList.remove('on'); bounds(); if (clear) { Composite.remove(engine.world, [clear, bar]); clear = bar = null; }
    /* 其他的往四周散出畫面 */
    for (const q of items) if (q.body) { const b = q.body, dx = b.position.x - p.X.x, dy = b.position.y - p.Y.x, l = Math.hypot(dx, dy) || 1, v = 26 + Math.random() * 14; b.frictionAir = .004; Body.setVelocity(b, { x: dx / l * v, y: dy / l * v }); Body.setAngularVelocity(b, (Math.random() - .5) * .2); }
    place(); p.Z.v += 1.2; setTimeout(() => state === 'done' && Face.show(), REDUCED ? 100 : 800);
  }
  /* 完成後：依形狀實際的寬高，放在標題列和鏡頭按鈕之間的正中央，太長就縮小 */
  const place = () => { const p = focus, R = p.R; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [x, y] of p.S.rim) { const fx = x * p.flip, X = R[0] * fx + R[1] * y, Y = R[3] * fx + R[4] * y; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); }
    const lo = top + 8, hi = H - 118, z = Math.min(Math.min(W, H) * .27 / p.S.half, (hi - lo) * .84 / Math.max(1, y1 - y0), W * .56 / Math.max(1, x1 - x0)); p.Z.to = z; p.X.to = W / 2 - (x0 + x1) / 2 * z; p.Y.to = (lo + hi) / 2 - (y0 + y1) / 2 * z; };

  const piled = () => items.filter((p) => p.mode === 'pile' && p.body);
  const bodyAt = (x, y, pad = 0) => { const bs = piled().map((p) => p.body), h = Query.point(bs, { x, y })[0]; if (h || !pad) return h && h.item; let best = null, bd = pad; for (const b of bs) { const d = Math.hypot(b.position.x - x, b.position.y - y) - b.item.S.half * b.item.s * .8; if (d < bd) { bd = d; best = b.item; } } return best; };
  const onFocus = (x, y) => focus && Math.hypot(x - focus.X.x, y - focus.Y.x) < focus.S.half * focus.Z.x * 1.05;
  pointers(cv, {
    down(p, n) {
      if (n > 1) return; if (state === 'done') { if (onFocus(p.x, p.y)) poke(focus); return; }
      const f = onFocus(p.x, p.y) ? focus : null, b = f ? null : bodyAt(p.x, p.y, 10); down = { x: p.x, y: p.y, t: performance.now(), far: 0, f, b }; last = performance.now(); cv.style.cursor = 'grabbing';
      if (f) { f.held = true; f.w = [0, 0]; }
      else if (b) { const c = b.body; grab = Constraint.create({ pointA: { x: p.x, y: p.y }, bodyB: c, pointB: { x: p.x - c.position.x, y: p.y - c.position.y }, length: 0, stiffness: .055, damping: .1 }); Composite.add(engine.world, grab); }
      else { /* 手指在空桌面：一顆看不見的圓跟著手，慢慢把東西撥開 */ broom = Bodies.circle(p.x, p.y, 24, { density: .012, frictionAir: .2, friction: .05 }); grab = Constraint.create({ pointA: { x: p.x, y: p.y }, bodyB: broom, pointB: { x: 0, y: 0 }, length: 0, stiffness: .09, damping: .2 }); Composite.add(engine.world, [broom, grab]); }
    },
    move(p, dx, dy) {
      if (!down) return; down.far = Math.max(down.far, Math.hypot(p.x - down.x, p.y - down.y)); const now = performance.now(), dt = Math.max(4, now - last) / 1000; last = now;
      if (down.f) { const k = 1 / (down.f.S.half * down.f.Z.x * .75), ax = dx * k, ay = dy * k; down.f.R = rotDrag(down.f.R, ax, ay); down.f.w = [lerp(down.f.w[0], clamp(ax / dt, -16, 16), .5), lerp(down.f.w[1], clamp(ay / dt, -16, 16), .5)]; }
      else if (grab) { grab.pointA.x = p.x; grab.pointA.y = p.y; }
      
    },
    up(p, n, cancel) {
      if (!down) return; const tap = !cancel && down.far < 9 && performance.now() - down.t < 500, d = down; down = null; cv.style.cursor = '';
      if (grab) { Composite.remove(engine.world, grab); grab = null; } if (broom) { Composite.remove(engine.world, broom); broom = null; }
      if (d.f) { d.f.held = false; if (performance.now() - last > 80) d.f.w = [0, 0]; if (tap) poke(d.f); }
      else if (tap && state === 'find') { if (d.b && d.b.mode === 'pile') pick(d.b); else if (focus) drop(focus); }
    },
    hover(p) { if (!p) { hover = null; return; } if (state === 'done') return; const f = onFocus(p.x, p.y); hover = f ? null : bodyAt(p.x, p.y); cv.style.cursor = f || hover ? 'grab' : ''; },
  });
  const poke = (p) => { p.sq.v += 5; };
  cv.addEventListener('keydown', (e) => {
    if (state !== 'find') return; const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (k && focus && e.shiftKey) { focus.w[0] += k[0] * 6; focus.w[1] += k[1] * 6; e.preventDefault(); }
    else if (k) { const v = piled(), c = hover || v[0]; let b = null, bd = 1e9; for (const p of v) { if (p === c) continue; const dx = p.dx - c.dx, dy = p.dy - c.dy, f = dx * k[0] + dy * k[1]; if (f <= 0) continue; const d = f + 2.2 * Math.abs(dx * k[1] - dy * k[0]); if (d < bd) { bd = d; b = p; } } hover = b || c; e.preventDefault(); }
    else if ((e.key === 'Enter' || e.key === ' ') && hover) { pick(hover); hover = null; e.preventDefault(); }
    else if (e.key === 'Escape') drop(focus);
  });
  $('[data-act=back]', dock).onclick = () => drop(focus);

  function step(dt) {
    if (broom && broom.goal) { const dx = clamp(broom.goal.x - broom.position.x, -26, 26), dy = clamp(broom.goal.y - broom.position.y, -26, 26); Body.setPosition(broom, { x: broom.position.x + dx, y: broom.position.y + dy }); Body.setVelocity(broom, { x: dx, y: dy }); }
    if (clear && focus) { const r = Math.max(8, room.step(dt)), k = r / clear.circleRadius; if (Math.abs(k - 1) > .002) Body.scale(clear, k, k); Body.setPosition(clear, { x: focus.X.x, y: focus.Y.x }); }
    for (const p of items) if (p.body) { p.px = p.body.position.x; p.py = p.body.position.y; p.pa = p.body.angle; }
    Engine.update(engine, 1000 / 60);
    for (const p of items) if (p.body) { const v = p.body.velocity, s = Math.hypot(v.x, v.y); if (s > 44) Body.setVelocity(p.body, { x: v.x / s * 44, y: v.y / s * 44 }); /* 被撞到時彈一下 */ const dv = Math.hypot(v.x - (p.vx || 0), v.y - (p.vy || 0)); if (dv > 2.2 && !(grab && grab.bodyB === p.body)) p.sq.v += Math.min(2.2, dv * .2) * (p.sq.v < 0 ? -1 : 1); p.vx = v.x; p.vy = v.y; }
  }
  function draw(p, x, y, z, s, R, sh) {
    const u = P0.u; gl.uniformMatrix3fv(u.R, false, [R[0], R[3], R[6], R[1], R[4], R[7], R[2], R[5], R[8]]); gl.uniform3f(u.at, x, y, z); gl.uniform1f(u.s, s); gl.uniform1f(u.flip, p.flip); const q = clamp(p.sq.x, .75, 1.25); gl.uniform2f(u.sq, 2 - q, q); const tn = clamp(p.tint.x), g = p.g; gl.uniform3f(u.col, lerp(g, p.c[0], tn), lerp(g, p.c[1], tn), lerp(g + .015, p.c[2], tn)); gl.uniform1f(u.tn, tn); gl.uniform1f(u.sh, sh);
    gl.bindVertexArray(p.S.mesh.vao); gl.drawElements(gl.TRIANGLES, p.S.mesh.n, gl.UNSIGNED_SHORT, 0);
  }
  return {
    root, reset: build, confirm, get done() { return state === 'done'; },
    debug: { get items() { return items; }, pick, drop, get focus() { return focus; } },
    resize(w, h) {
      const ow = W, oh = H; W = w; H = h; top = w < 760 ? 118 : 76; dpr = Math.min(devicePixelRatio || 1, 2); cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      if (!ready) return; for (const p of items) if (p.body) Body.setPosition(p.body, { x: p.body.position.x * w / ow, y: p.body.position.y * h / oh }); bounds();
      if (bar) Body.setPosition(bar, { x: w / 2, y: h - 54 }); if (focus) { if (state === 'done') place(); else { focus.X.to *= w / ow; focus.Y.to *= h / oh; settle(focus); } }
    },
    lowerQuality() { if (dpr > 1) { dpr = Math.max(1, dpr * .8); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); } },
    frame(dt, t) {
      acc = Math.min(acc + dt, .05); while (acc >= 1 / 60) { step(1 / 60); acc -= 1 / 60; } const k = acc * 60;
      if (!REDUCED && state === 'find' && !down && (hopAt -= dt) < 0) { hopAt = 2.5 + Math.random() * 3; const v = piled(), p = v[Math.random() * v.length | 0]; if (p) { Body.setAngularVelocity(p.body, (Math.random() - .5) * .05); p.sq.v += 1.5; } }
      gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(1, 1, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.useProgram(P0.p); gl.uniform2f(P0.u.view, W, H);
      for (const p of items) { p.sq.step(dt); p.tint.step(dt); if ((p.wait -= dt) < 0) { p.pop.to = 1; p.pop.step(dt); } if (!p.body) continue; const b = p.body; p.dx = lerp(p.px, b.position.x, k); p.dy = lerp(p.py, b.position.y, k); p.lift.to = p === hover ? 1 : 0; p.lift.step(dt);
        let s = p.s * (1 + p.lift.x * .05) * Math.max(0, p.pop.x); if (p.shrink) { s = p.s * p.shrink.step(dt); if (Math.abs(p.shrink.x - 1) < .004 && Math.abs(p.shrink.v) < .05) p.shrink = null; }
        if (s > 0 && p.dx > -400 && p.dx < W + 400 && p.dy > -400 && p.dy < H + 400) draw(p, p.dx, p.dy, p.shrink ? 300 : 0, s, rotZ(lerp(p.pa, b.angle, k)), 0); }
      const p = focus; if (!p) { gl.bindVertexArray(null); return; }
      if (state === 'done') place(); p.X.step(dt); p.Y.step(dt); p.Z.step(dt);
      if (!p.held) { /* 順著慣性翻，慢下來時落回最近的一面 */
        p.R = rotDrag(p.R, p.w[0] * dt, p.w[1] * dt); const e = Math.exp(-dt * 2.4); p.w[0] *= e; p.w[1] *= e; const sg = p.R[8] >= 0 ? 1 : -1, pull = 46 * (state === 'done' ? 1 : smooth(6, 1, Math.hypot(...p.w))); p.w[0] -= sg * p.R[2] * pull * dt; p.w[1] -= sg * p.R[5] * pull * dt; const g = Math.exp(-dt * 4 * smooth(6, 1, Math.hypot(...p.w))); p.w[0] *= g; p.w[1] *= g;
      }
      /* 離開桌面的高度，用一片平的影子表示 */
      const up = Math.max(0, p.Z.x / p.s - 1) * (state === 'done' ? 0 : 1); gl.clear(gl.DEPTH_BUFFER_BIT); if (up > .02) draw(p, p.X.x + up * 9, p.Y.x + up * 15, 0, p.Z.x, p.R, 1);
      const Rr = state === 'done' ? rotMul(Face.headRot(true), p.R) : p.R; gl.clear(gl.DEPTH_BUFFER_BIT); draw(p, p.X.x, p.Y.x, 0, p.Z.x, Rr, 0);
      if (state === 'done') { const ex = p.S.ex * p.flip * .8, ey = p.S.ey * .8, z = p.Z.x; const q = clamp(p.sq.x, .75, 1.25), rim = p.S.rim, poly = new Float32Array(rim.length * 2), T = p.S.T;
        /* 轉動後的輪廓：每個方向取鼓起來的面投影最遠的那一圈 */
        rim.forEach(([x, y], i) => { const fx = x * p.flip, ax = Rr[0] * fx + Rr[1] * y, ay = Rr[3] * fx + Rr[4] * y, l = Math.hypot(ax, ay) || 1; let bx = ax, by = ay, bd = l;
          for (const [k, zz] of RING) for (const sg of [1, -1]) { const X = ax * k + Rr[2] * zz * T * sg, Y = ay * k + Rr[5] * zz * T * sg, d = (X * ax + Y * ay) / l; if (d > bd) { bd = d; bx = X; by = Y; } }
          poly[i * 2] = p.X.x + bx * z * (2 - q); poly[i * 2 + 1] = p.Y.x + by * z * q; });
        const ez = T * .7 * (p.R[8] < 0 ? -1 : 1), bx = p.X.x + (p.R[0] * ex + p.R[1] * ey) * z, by = p.Y.x + (p.R[3] * ex + p.R[4] * ey) * z;
        Face.place(bx, by, p.S.half * z * .92, { poly, color: [p.c[0] * .8, p.c[1] * .74, p.c[2] * .86], mode: 'flat', ox: p.X.x + (Rr[0] * ex + Rr[1] * ey + Rr[2] * ez) * z - bx, oy: p.Y.x + (Rr[3] * ex + Rr[4] * ey + Rr[5] * ez) * z - by, rollK: 1 }); }
      gl.bindVertexArray(null);
    },
  };
})();
