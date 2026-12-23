/* ── 共用：數學、彈簧、旋轉、球面網格、WebGL ── */
const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const damp = (rate, dt) => 1 - Math.exp(-rate * dt);
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s, r = document) => r.querySelector(s);
const rngOf = (seed) => { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const mixHex = (a, b, t) => { const p = hex(a), q = hex(b); return 'rgb(' + p.map((v, i) => Math.round(lerp(v, q[i], t) * 255)).join(',') + ')'; };

class Spring {
  constructor(v = 0, k = 170, c = 20) { this.x = v; this.to = v; this.v = 0; this.k = k; this.c = c; }
  step(dt) {
    const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n;
    for (let i = 0; i < n; i++) { this.v += (-this.k * (this.x - this.to) - this.c * this.v) * h; this.x += this.v * h; }
    return this.x;
  }
  set(v) { this.x = this.to = v; this.v = 0; }
}

/* 旋轉矩陣（列優先 3×3）。拖曳 +ax 讓正面往右，+ay 讓正面往 y 正向 */
const rotI = () => [1, 0, 0, 0, 1, 0, 0, 0, 1];
const rotMul = (a, b) => { const o = new Array(9); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c]; return o; };
const rotX = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c]; };
const rotY = (a) => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, s, 0, -s, c]; };
const rotZ = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, s, c, 0, 0, 0, 1]; };
const rotDrag = (R, ax, ay, az = 0) => { let M = rotMul(rotX(ax), rotMul(rotY(ay), R)); if (az) M = rotMul(rotZ(az), M); return ortho(M); };
function ortho(m) {
  let l = Math.hypot(m[0], m[1], m[2]); const a = [m[0] / l, m[1] / l, m[2] / l];
  const d = a[0] * m[3] + a[1] * m[4] + a[2] * m[5];
  let b = [m[3] - d * a[0], m[4] - d * a[1], m[5] - d * a[2]]; l = Math.hypot(...b); b = b.map((v) => v / l);
  return [...a, ...b, a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

/* 細分二十面體 */
function icosphere(sub) {
  const t = (1 + Math.sqrt(5)) / 2;
  let P = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map((p) => { const l = Math.hypot(...p); return p.map((v) => v / l); });
  let F = [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1];
  for (let s = 0; s < sub; s++) {
    const map = new Map(), G = [];
    const mid = (a, b) => { const k = a < b ? a * 65536 + b : b * 65536 + a; let i = map.get(k); if (i === undefined) { const p = P[a], q = P[b], m = [p[0] + q[0], p[1] + q[1], p[2] + q[2]], l = Math.hypot(...m); i = P.length; P.push([m[0] / l, m[1] / l, m[2] / l]); map.set(k, i); } return i; };
    for (let i = 0; i < F.length; i += 3) { const a = F[i], b = F[i + 1], c = F[i + 2], x = mid(a, b), y = mid(b, c), z = mid(c, a); G.push(a, x, z, b, y, x, c, z, y, x, y, z); }
    F = G;
  }
  const dir = new Float32Array(P.length * 3); P.forEach((p, i) => dir.set(p, i * 3));
  return { n: P.length, dir, idx: new Uint16Array(F) };
}
/* 依半徑算平滑法線 */
/* 法線：normalsAcc 累加一段三角形，normalsEnd 收尾，分開是為了能分幾格算 */
function normalsAcc(mesh, r, N, i0, i1) {
  const { dir, idx } = mesh;
  for (let i = i0; i < i1; i += 3) {
    const a = idx[i], b = idx[i + 1], c = idx[i + 2], a3 = a * 3, b3 = b * 3, c3 = c * 3, ra = r[a], rb = r[b], rc = r[c];
    const ax = dir[a3] * ra, ay = dir[a3 + 1] * ra, az = dir[a3 + 2] * ra, ux = dir[b3] * rb - ax, uy = dir[b3 + 1] * rb - ay, uz = dir[b3 + 2] * rb - az, vx = dir[c3] * rc - ax, vy = dir[c3 + 1] * rc - ay, vz = dir[c3 + 2] * rc - az;
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    N[a3] += x; N[a3 + 1] += y; N[a3 + 2] += z; N[b3] += x; N[b3 + 1] += y; N[b3 + 2] += z; N[c3] += x; N[c3 + 1] += y; N[c3 + 2] += z;
  }
}
function normalsEnd(N) { for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; } return N; }
function normalsOf(mesh, r) { const N = new Float32Array(mesh.n * 3); normalsAcc(mesh, r, N, 0, mesh.idx.length); return normalsEnd(N); }
const lump = (x, y, z, c, w) => Math.exp((x * c[0] + y * c[1] + z * c[2] - 1) / w);
const unit = (x, y, z) => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };

/* 星形立體從某方向看的輪廓：每個角度的最大半徑 */
function silhouette(mesh, r, R, out) {
  const B = out.length, d = mesh.dir; out.fill(0);
  for (let i = 0, j = 0; i < mesh.n; i++, j += 3) {
    const x = d[j], y = d[j + 1], z = d[j + 2], q = r[i];
    const px = (R[0] * x + R[1] * y + R[2] * z) * q, py = (R[3] * x + R[4] * y + R[5] * z) * q;
    const l = px * px + py * py;
    let b = Math.floor((Math.atan2(py, px) / TAU + 1) * B) % B;
    if (l > out[b]) out[b] = l;
  }
  for (let i = 0; i < B; i++) out[i] = Math.sqrt(out[i]);
  const a = Float32Array.from(out);
  for (let i = 0; i < B; i++) out[i] = a[(i + B - 2) % B] * .1 + a[(i + B - 1) % B] * .24 + a[i] * .32 + a[(i + 1) % B] * .24 + a[(i + 2) % B] * .1;
  return out;
}

/* WebGL2 小工具 */
function glOf(canvas) { return canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' }); }
function prog(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const o = gl.createShader(t); gl.shaderSource(o, '#version 300 es\nprecision highp float;\n' + s); gl.compileShader(o);
    if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o));
    gl.attachShader(p, o);
  }
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i), name = a.name.replace('[0]', ''); u[name] = gl.getUniformLocation(p, a.name); }
  return { p, u };
}
/* attrs: [[location, size, data, usage?], ...] 回傳 vao 與各 buffer */
function vaoOf(gl, attrs, idx) {
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const bufs = attrs.map(([loc, size, data, usage]) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, usage || gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0); return b; });
  if (idx) { const b = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW); }
  gl.bindVertexArray(null);
  return { vao, bufs };
}
const VS_FULL = 'out vec2 uv; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); uv=p; gl_Position=vec4(p*2.-1.,0.,1.); }';

/* 拖曳：把 pointer 事件整理成 down / move / up，支援兩指 */
function pointers(el, h) {
  const live = new Map();
  const at = (e) => ({ x: e.clientX, y: e.clientY });
  el.addEventListener('pointerdown', (e) => { if (e.button) return; try { el.setPointerCapture(e.pointerId); } catch (_) {} live.set(e.pointerId, at(e)); h.down(at(e), live.size, e); });
  el.addEventListener('pointermove', (e) => {
    const p = live.get(e.pointerId); if (!p) { h.hover && h.hover(at(e), e); return; }
    for (const ev of (e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e])) {
      const q = at(ev), other = [...live].find(([id]) => id !== e.pointerId);
      let twist = 0; if (other) { const o = other[1]; twist = Math.atan2(q.y - o.y, q.x - o.x) - Math.atan2(p.y - o.y, p.x - o.x); if (twist > Math.PI) twist -= TAU; if (twist < -Math.PI) twist += TAU; }
      h.move(q, q.x - p.x, q.y - p.y, live.size, twist, { x: p.x, y: p.y }); p.x = q.x; p.y = q.y;
    }
  });
  const end = (e) => { if (!live.has(e.pointerId)) return; live.delete(e.pointerId); h.up(at(e), live.size, e.type === 'pointercancel'); };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  el.addEventListener('pointerleave', () => h.hover && !live.size && h.hover(null));
}

/* 轉盤：一圈跟著物件一起轉的點，本身可以拖 */
class Turntable {
  constructor(svg, color, onDrag) {
    this.svg = svg; this.yaw = 0; this.dots = [];
    const NS = 'http://www.w3.org/2000/svg';
    this.hit = document.createElementNS(NS, 'ellipse'); this.hit.setAttribute('fill', 'transparent'); svg.append(this.hit);
    for (let i = 0; i < 36; i++) { const c = document.createElementNS(NS, 'circle'); c.setAttribute('fill', color); svg.append(c); this.dots.push(c); }
    pointers(svg, { down() {}, move: (p, dx) => onDrag(dx), up() {} });
  }
  place(x, y, rx) { this.svg.style.transform = `translate(${x}px,${y}px)`; this.svg.setAttribute('width', 1); this.svg.setAttribute('height', 1); this.rx = rx; this.ry = rx * .2; this.hit.setAttribute('rx', rx + 30); this.hit.setAttribute('ry', this.ry + 26); this.draw(true); }
  draw(force) {
    if (!force && Math.abs(this.yaw - this.last) < 1e-4) return; this.last = this.yaw;
    this.dots.forEach((c, i) => { const a = this.yaw + i / 36 * TAU, s = Math.sin(a), k = (s + 1) / 2, big = i % 9 === 0;
      c.setAttribute('cx', (Math.cos(a) * this.rx).toFixed(1)); c.setAttribute('cy', (s * this.ry).toFixed(1));
      c.setAttribute('r', ((big ? 5 : 2) * (.55 + .45 * k)).toFixed(2)); c.setAttribute('opacity', (.12 + .7 * k * k).toFixed(2)); });
  }
}

/* 數位化身的身體明暗，寫成著色器：亮面是外框在背光那一側往內收的形狀。sV 是外框在背光側的邊界（沿光的方向量），由 Face 每格算好（Face.shade） */
const SHADE_GLSL = `uniform vec4 sA, sB; uniform float sV[48], sH;
  float avatarDark(vec2 fc){ vec2 p=vec2(fc.x/sB.w, sH-fc.y/sB.w)-sA.xy; float u=sA.w*p.x-sA.z*p.y, v=sA.z*p.x+sA.w*p.y, hw=max((sB.y-sB.x)*.5,1.), mid=(sB.x+sB.y)*.5;
    float f=clamp((u-sB.x)/(hw*2.),0.,1.)*47.; int i=int(min(floor(f),46.)); float V=mix(sV[i],sV[i+1],f-float(i)), q=clamp((u-mid)/hw,-1.,1.); q*=q;
    return smoothstep(-.75,.75,(v-(1.-sB.z+sB.z*q*q)*V)*sB.w)*min(1.,sB.z*25.); }`;
function setShade(gl, u, S, dpr, H, k) { if (!S || !(k > 0)) { gl.uniform4f(u.sB, 0, 1, 0, 1); return; } gl.uniform4f(u.sA, S.a[0], S.a[1], S.a[2], S.a[3]); gl.uniform4f(u.sB, S.left, S.right, S.band * k, dpr); gl.uniform1fv(u.sV, S.V); gl.uniform1f(u.sH, H); }
/* 把輪廓鼓成有厚度的石頭：正面看輪廓不變，側面是圓的（尋找、投影共用）。RING 是每一圈的縮放與厚度 */
const RING = Array.from({ length: 12 }, (_, i) => { const u = (i + 1) / 13 * Math.PI / 2; return [Math.pow(Math.sin(u), .8), Math.pow(Math.cos(u), .9)]; });
function puffGeo(rim, T) {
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
  return { pos, N, idx: new Uint16Array(I) };
}
