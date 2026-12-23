/* ── 雕刻：灰色原石裡整顆都是光。一刀切下一塊，留下一個平面，形狀由每一刀決定 ── */
const Carve = (() => {
  const root = $('#s-carve'), cv = $('canvas', root), dock = $('.dock', root), gl = glOf(cv);
  const mesh = icosphere(6), HMIN = .36, EDGE = .06;
  /* 每顆石頭一組色：底色上、底色下、外層底色、影子、內部主色、暈色一、暈色二、邊緣光 */
  const STONES = [
    ['#7C9DB3', '#C3CBCB', '#E6EAF2', '#567488', '#F7EBD6', '#F2946B', '#E9B9C9', '#FFD9BE'],
    ['#F4F0E3', '#DCE0F2', '#ECEBF4', '#6F7BA6', '#F7BD98', '#EC6A42', '#6C8CEB', '#FFE9CF'],
    ['#F3F1F1', '#F3E1E4', '#F0E9EE', '#8C7A88', '#F8C6D0', '#D91A58', '#F7EDB4', '#FFE6EA'],
    ['#D3DDE6', '#EFE6F0', '#E8EEF3', '#6E7D97', '#F3EEDC', '#8FDCE4', '#C79FF0', '#FFD3EA'],
  ];
  let stone = -1, W = 1, H = 1, scale = 1, cx = 0, cy = 0, R = rotI(), av = [0, 0], mode = null, state = 'find', cuts = 0, cutN = 0, touched = false, table, dirty = true, silR = null, lastMove = 0, spinAcc = 0, sp = 0, knife = null, ka = 0, kl = [0, 0, 0, 0], capI = 0, idle = 0, ptr = null, hov = null, planes = [], jobs = [];
  const jobMs = [];
  const reveal = new Spring(0, 34, 11), size = new Spring(0, 70, 11), lift = new Spring(0, 60, 14);
  /* 刀：跟著手指或游標，沒人動的時候自己示範一刀 */
  const blade = document.createElement('div'); blade.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;opacity:0;transition:opacity .18s;will-change:transform';
  blade.innerHTML = '<svg width="64" height="64" viewBox="-14 -56 64 64" aria-hidden="true"><g transform="rotate(34)"><path d="M0 0 L8 -25 H-1.5 Z" fill="#fff" stroke="#1A1A1A" stroke-width="1.7" stroke-linejoin="round"/><rect x="-2.6" y="-52" width="11.6" height="28" rx="5.4" fill="#1A1A1A"/></g></svg>'; blade.firstChild.style.cssText = 'display:block;transform:translate(-14px,-56px)'; root.append(blade);
  const outer = new Float32Array(mesh.n), tr = new Float32Array(mesh.n), rad = new Float32Array(mesh.n), soft = new Float32Array(mesh.n), ft = new Float32Array(mesh.n), cur = new Float32Array(mesh.n), dyn = new Float32Array(mesh.n * 2), silD = new Float32Array(96), silS = { k: null }, polyD = new Float32Array(192), sil = new Float32Array(96), pn = new Float32Array(mesh.n * 3);

  const NOISE = `float h3(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
    float n3(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
    /* 灰色外層：靜止時只有淡淡的虹彩，轉動時鐳射色才亮起來 */
    uniform float spin;
    vec3 laser(vec3 N, vec3 p, vec3 base, vec3 a, vec3 b){
      float fl=n3(p*1.5)*1.1+n3(p*3.1+4.)*.4, ph=N.x*.5+N.y*.75+(1.-N.z)*.9+fl*1.25;
      vec3 rb=.5+.5*cos(6.2832*(ph*1.1+vec3(.02,.36,.68))); rb=mix(rb,vec3(1.),.25);
      float ridge=pow(.5+.5*cos(6.2832*(ph*1.75+.15)),2.2), rim=pow(1.-clamp(N.z,0.,1.),2.5);
      vec3 g=mix(vec3(.69,.7,.73),base,.1)*(.88+.14*N.y+.05*N.x)*(.95+.08*n3(p*2.4));
      vec3 c=mix(g,rb,clamp((.05+.1*spin)*(.3+.7*ridge)+rim*(.12+.06*spin),0.,.4));
      c*=.93+.12*smoothstep(-.6,.8,dot(N,normalize(vec3(-.4,.7,.5))));
      float s=dot(N,normalize(vec3(-.36,.52,.92))); c+=vec3(1.)*(pow(max(s,0.),90.)*.4+smoothstep(.93,.97,s)*.06);
      c+=vec3(1.)*rim*.16; return c; }`;
  const FS = `in vec3 vp, vd, vn, vo; in float cut, vr; uniform int np; uniform vec4 pl[48]; uniform mat3 RF; layout(location=0) out vec4 c0; layout(location=1) out vec4 c1; uniform vec3 pal[8]; uniform float reveal; ${NOISE}
    void main(){
      vec3 O=normalize(vo), d=normalize(vd), V=normalize(vn); float ct=cut;
      /* 切面逐像素由平面算出：兩個面的交界是一條直線，跟網格的三角形無關 */
      if(np>0){ float t1=9., t2=9.; vec3 n1=vec3(0.), n2=vec3(0.);
        for(int i=0;i<np;i++){ float dn=dot(pl[i].xyz,d), t=dn>1e-3?pl[i].w/dn:9.; if(t<t1){ t2=t1; n2=n1; t1=t; n1=pl[i].xyz; } else if(t<t2){ t2=t; n2=pl[i].xyz; } }
        if(t1<8.){ float g=t2-t1, w=smoothstep(0.,fwidth(g)*1.5+1e-4,g); V=mix(RF*normalize(mix(normalize(n1+n2),n1,w)),V,reveal); }
        ct=clamp((vr-t1)/.09,0.,1.); }
      vec3 n=normalize(mix(O,V,max(smoothstep(.2,.7,ct),reveal))); float m=n3(vd*4.), dep=1.-clamp(length(vd),0.,1.);
      float a=smoothstep(-.35,.95,dot(d,normalize(vec3(-.6,-.45,.65)))+(m-.5)*.3), b=smoothstep(.0,1.,dot(d,normalize(vec3(.75,.35,-.2)))+(m-.5)*.3), b2=smoothstep(.1,1.,dot(d,normalize(vec3(.1,.2,-1.))));
      /* 內部的顏色跟位置和深度有關：切在哪裡、切多深，露出來的就不一樣 */
      vec3 co=mix(pal[4],pal[5],clamp(a*.95+dep*.35,0.,1.)); co=mix(co,pal[6],b*.9); co=mix(co,mix(pal[5],pal[6],.5),b2*.7);
      co*=.9+.13*n.y+.06*n.x; co=mix(co,pal[7],pow(1.-clamp(n.z,0.,1.),2.2)*.6);
      float k=(1.-smoothstep(.25,.75,ct))*(1.-reveal);
      vec3 c=mix(co,laser(O,vd,pal[2],pal[5],pal[6]),k);
      c0=vec4(c,1.); c1=vec4(co*(1.-k)*mix(.5,1.,reveal), mix(.03,mix(.1,1.,reveal),1.-k)); }`;
  const mainP = prog(gl, `layout(location=0) in vec3 dir; layout(location=1) in vec2 dyn; layout(location=2) in vec3 on; layout(location=3) in vec3 cn; layout(location=4) in float orad;
    uniform mat3 R; uniform vec2 off, asp; uniform float sc; out vec3 vp, vd, vn, vo; out float cut, vr;
    void main(){ vec3 o=dir*dyn.x, p=R*o; vp=p; vd=o; vn=R*cn; vo=R*on; cut=dyn.y; vr=orad; gl_Position=vec4((p.xy*sc+off)*asp, -p.z*.3, 1.); }`, FS);
  /* 切下來的那一塊 */
  const capP = prog(gl, `layout(location=0) in vec3 pos; layout(location=1) in float fl; uniform mat3 M; uniform vec3 T; uniform vec2 off, asp; uniform float sc; out vec3 vp, vd, vn, vo; out float cut, vr;
    void main(){ vr=0.; vec3 p=M*pos+T; vp=p; vd=pos; vn=M*normalize(pos); vo=vn; cut=fl; gl_Position=vec4((p.xy*sc+off)*asp, -p.z*.2, 1.); }`, FS);
  /* 後製：背景、露出來的光暈、完成後的顆粒柔邊、刀痕 */
  const postP = prog(gl, VS_FULL, `in vec2 uv; out vec4 o; uniform sampler2D A,E; uniform vec3 pal[8]; uniform vec2 res,ctr; uniform vec4 kn; uniform float rad,glow,sz,ka,lw;
    float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
    void main(){
      vec2 px=gl_FragCoord.xy; float n=h(px), n2=h(px+91.7), n3=h(px*1.3+17.1); vec2 rel=(px-ctr)/sz;
      vec2 pl=(rel-vec2(0.,-1.04))*vec2(.78,3.6); vec3 bg=vec3(1.)-vec3(.075,.075,.07)*exp(-dot(pl,pl));
      vec4 cA=textureLod(A,uv,0.); float cs=smoothstep(.02,.5,textureLod(E,uv,log2(rad*.55)).a); vec3 sum=mix(bg,cA.rgb,cA.a)*.6; float w=.6;
      for(int i=0;i<13;i++){ float f=(float(i)+n)/13., an=(float(i)*2.39996+n2*6.2831), r=f*f; vec4 a=textureLod(A,uv+vec2(cos(an),sin(an))*r*rad/res,0.); float ok=step(r,cs*cs); sum+=mix(bg,a.rgb,a.a)*ok; w+=ok; }
      vec3 c=sum/w; vec2 j=(vec2(n2,n3)-.5)*sz*.28/res; vec3 g=textureLod(E,uv+j,4.).rgb*.25+textureLod(E,uv+j*2.2,5.).rgb*.4+textureLod(E,uv+j*3.4,6.).rgb*.55;
      float gv=clamp(max(g.r,max(g.g,g.b)),0.,1.); c=mix(c,g/max(gv,.001),gv*.42*glow*(1.-cA.a*.8)); c+=(n3-.5)*mix(.06,.035,cA.a*(1.-cs))*smoothstep(0.,.08,max(cA.a,cs));
      vec2 pa=px-kn.xy, ba=kn.zw-kn.xy; float t=clamp(dot(pa,ba)/max(dot(ba,ba),1.),0.,1.), dl=length(pa-ba*t); c=mix(c,vec3(.1),ka*smoothstep(lw*1.5,lw*.6,dl));
      o=vec4(c,1.); }`);

  const M = vaoOf(gl, [[0, 3, mesh.dir], [1, 2, dyn, gl.DYNAMIC_DRAW], [2, 3, new Float32Array(mesh.n * 3), gl.DYNAMIC_DRAW], [3, 3, new Float32Array(mesh.n * 3), gl.DYNAMIC_DRAW], [4, 1, new Float32Array(mesh.n), gl.DYNAMIC_DRAW]], mesh.idx);
  const upload = (i, a) => { gl.bindBuffer(gl.ARRAY_BUFFER, M.bufs[i]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, a); };
  const caps = [0, 1, 2].map(() => ({ ...vaoOf(gl, [[0, 3, new Float32Array(mesh.n * 3), gl.DYNAMIC_DRAW], [1, 1, new Float32Array(mesh.n), gl.DYNAMIC_DRAW]], mesh.idx), pos: new Float32Array(mesh.n * 3), fl: new Float32Array(mesh.n), life: 9 }));
  const E0 = gl.createVertexArray(), texA = gl.createTexture(), texE = gl.createTexture(), dep = gl.createRenderbuffer(), fbo = gl.createFramebuffer();
  let bw = 0, bh = 0, quality = 1;
  function alloc() {
    const d = Math.min(devicePixelRatio || 1, 1.75) * quality; bw = cv.width = Math.max(2, Math.round(W * d)); bh = cv.height = Math.max(2, Math.round(H * d));
    for (const t of [texA, texE]) { gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, bw, bh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, t === texE ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); }
    gl.bindRenderbuffer(gl.RENDERBUFFER, dep); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, bw, bh); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texA, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, texE, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, dep); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  function build() {
    stone = (stone + 1) % STONES.length; const r = rngOf(100 + stone * 31);
    /* 原石：幾個大平面磨圓的一塊 */
    const faces = Array.from({ length: 15 }, (_, i) => { const y = 1 - (i + .5) / 15 * 2, q = Math.sqrt(1 - y * y), a = i * 2.39996 + stone; return [unit(Math.cos(a) * q + (r() - .5) * .5, y + (r() - .5) * .5, Math.sin(a) * q + (r() - .5) * .5), .93 + r() * .13]; });
    for (let i = 0, j = 0; i < mesh.n; i++, j += 3) { const x = mesh.dir[j], y = mesh.dir[j + 1], z = mesh.dir[j + 2]; let s = 0; for (const [f, h] of faces) s += Math.exp(17 * (x * f[0] + y * f[1] + z * f[2]) / h); outer[i] = 17 / Math.log(s) * 1.05; }
    blur(outer, 5); upload(4, outer); planes = []; const N = normalsOf(mesh, outer); upload(2, N); pn.set(N); upload(3, pn);
    R = rotDrag(rotI(), .3, .12); av = [0, 0]; cuts = 0; cutN = 0; touched = false; knife = null; ka = 0; mode = null; idle = 0; jobs = []; state = 'find'; for (const c of caps) c.life = 9;
    rad.set(outer); tr.set(outer); ft.fill(0); cur.fill(0);
    dirty = true; reveal.set(0); size.set(REDUCED ? 1 : .55); size.to = 1; dock.classList.remove('on'); table && table.svg.classList.remove('off');
  }
  function blur(a, times) { const f = mesh.idx, cnt = new Float32Array(mesh.n), sum = new Float32Array(mesh.n); for (let it = 0; it < times; it++) { cnt.fill(0); sum.fill(0); for (let i = 0; i < f.length; i += 3) { const x = f[i], y = f[i + 1], z = f[i + 2]; sum[x] += a[y] + a[z]; sum[y] += a[x] + a[z]; sum[z] += a[x] + a[y]; cnt[x] += 2; cnt[y] += 2; cnt[z] += 2; } for (let i = 0; i < mesh.n; i++) a[i] = lerp(a[i], sum[i] / cnt[i], .85); } }
  const toLocal = (p) => [(p.x - cx) / scale / size.x, -(p.y - cy) / scale / size.x];
  const inside = (q, pad = 0) => { if (silR !== R) { silhouette(mesh, rad, R, sil); silR = R; } const b = Math.floor((Math.atan2(q[1], q[0]) / TAU + 1) * 96) % 96; return Math.hypot(q[0], q[1]) < sil[b] + pad; };

  /* 沿平面切掉外側的一塊。n 是物件座標的法線，h 是平面離中心的距離 */
  function slice(n, h, silent) {
    const d = mesh.dir, cap = caps[capI], P = cap.pos, F = cap.fl, c = [n[0] * h, n[1] * h, n[2] * h]; let cnt = 0;
    for (let i = 0, j = 0; i < mesh.n; i++, j += 3) {
      const dn = d[j] * n[0] + d[j + 1] * n[1] + d[j + 2] * n[2], lim = dn > 1e-3 ? h / dn : 9;
      if (lim < tr[i] - .003) { const q = rad[i]; P[j] = d[j] * q; P[j + 1] = d[j + 1] * q; P[j + 2] = d[j + 2] * q; F[i] = cur[i]; pn[j] = n[0]; pn[j + 1] = n[1]; pn[j + 2] = n[2]; cnt++; }
      else { P[j] = c[0]; P[j + 1] = c[1]; P[j + 2] = c[2]; F[i] = 1; }
      /* 稜線稍微磨圓，邊緣才不會跟著網格起鋸齒 */
      if (lim < tr[i] + EDGE) { const old = tr[i], e = Math.max(EDGE - Math.abs(old - lim), 0) / EDGE, nw = Math.min(old, lim) - e * e * EDGE * .25, f = clamp((old - nw) / .09); tr[i] = nw; if (f > ft[i]) { if (ft[i] < .5 && f >= .5) cutN++; ft[i] = f; } }
    }
    if (!cnt) return false; planes.push([n[0], n[1], n[2], h]); prune(); dirty = true; upload(3, pn); if (silent) return true;
    gl.bindBuffer(gl.ARRAY_BUFFER, cap.bufs[0]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, P); gl.bindBuffer(gl.ARRAY_BUFFER, cap.bufs[1]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, F);
    const nv = [R[0] * n[0] + R[1] * n[1] + R[2] * n[2], R[3] * n[0] + R[4] * n[1] + R[5] * n[2], R[6] * n[0] + R[7] * n[1] + R[8] * n[2]];
    Object.assign(cap, { life: 0, R: R.slice(), nv, c: nv.map((v) => v * h), ax: unit(-nv[1], nv[0], .3), w: (Math.random() < .5 ? -1 : 1) * (1.2 + Math.random() * 1.4) }); capI = (capI + 1) % caps.length;
    cuts++; if (navigator.vibrate) navigator.vibrate(8); if (cuts >= 2 && state === 'find') dock.classList.add('on'); return true;
  }
  /* 平面太多時，只留還露在表面上的 */
  function prune() {
    if (planes.length <= 40) return; const d = mesh.dir, used = new Uint8Array(planes.length);
    for (let i = 0, j = 0; i < mesh.n; i++, j += 3) { let b = -1, m = outer[i] + .02; for (let k = 0; k < planes.length; k++) { const q = planes[k], dn = d[j] * q[0] + d[j + 1] * q[1] + d[j + 2] * q[2], t = dn > 1e-3 ? q[3] / dn : 9; if (t < m) { m = t; b = k; } } if (b >= 0) used[b] = 1; }
    planes = planes.filter((_, k) => used[k]).slice(-48);
  }
  /* 畫面上的一條刀痕 → 一個順著視線切下去的平面，留下靠中心的那一邊 */
  function cutLine(a, b) {
    let dx = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dx, dy); if (l < .08) return; dx /= l; dy /= l;
    let nx = -dy, ny = dx, h = a[0] * nx + a[1] * ny; if (h < 0) { nx = -nx; ny = -ny; h = -h; } h = Math.max(h, HMIN);
    slice([R[0] * nx + R[3] * ny, R[1] * nx + R[4] * ny, R[2] * nx + R[5] * ny], h); kl = [...a, ...b]; ka = 1;
  }

  const turn = (ax, ay, az) => { spinAcc += Math.hypot(ax, ay, az || 0); R = rotDrag(R, ax, ay, az); table.yaw -= ax; };
  const track = (ax, ay) => { const now = performance.now(), dt = Math.max(4, now - lastMove) / 1000, k = Math.min(1, dt * 30); lastMove = now; av[0] = lerp(av[0], clamp(ax / dt, -8, 8), k); av[1] = lerp(av[1], clamp(ay / dt, -8, 8), k); };
  /* 抓著石頭是轉動；從石頭外面劃進來是下刀 */
  pointers(cv, {
    down(p, n) { const q = toLocal(p); av = [0, 0]; touched = true; idle = 0; ptr = p; hov = null; if (state !== 'find') return; if (n > 1) { mode = 'turn'; knife = null; return; } if (inside(q, .02)) { mode = 'turn'; cv.style.cursor = 'grabbing'; } else { mode = 'knife'; knife = { a: q, b: q, in: false }; kl = [...q, ...q]; } },
    move(p, dx, dy, n, twist) {
      ptr = p; if (state !== 'find') return;
      if (mode === 'knife' && knife) { const q = toLocal(p); knife.b = q; kl = [...knife.a, ...q]; ka = 1;
        return; }
      if (mode === 'turn') { const ax = dx / scale * 1.15 / n, ay = -dy / scale * 1.15 / n; turn(ax, ay, n > 1 ? -twist : 0); track(ax, ay); }
    },
    up(p, n) { if (n) return; /* 放開才下刀：這條線有碰到石頭就沿著它切 */ if (knife && state === 'find') { let hit = false; for (let k = 0; k <= 16 && !hit; k++) hit = inside([lerp(knife.a[0], knife.b[0], k / 16), lerp(knife.a[1], knife.b[1], k / 16)]); if (hit) cutLine(knife.a, knife.b); } knife = null; mode = null; cv.style.cursor = ''; if (performance.now() - lastMove > 90) av = [0, 0]; },
    hover(p, e) { if (!p) { hov = null; return; } const on = state === 'find' && !inside(toLocal(p), .02); hov = on && e && e.pointerType === 'mouse' ? p : null; cv.style.cursor = state !== 'find' ? '' : on ? 'none' : 'grab'; },
  });
  table = new Turntable($('.table', root), '#1A1A1A', (dx) => { const a = dx / scale * 1.15; touched = true; turn(a, 0); track(a, 0); });
  cv.addEventListener('keydown', (e) => { if (state !== 'find') return; const k = { ArrowLeft: [-1.6, 0], ArrowRight: [1.6, 0], ArrowUp: [0, 1.6], ArrowDown: [0, -1.6] }[e.key]; if (k) { touched = true; av[0] += k[0]; av[1] += k[1]; e.preventDefault(); } if (e.key === ' ' || e.key === 'Enter') { touched = true; const x = .45 + Math.random() * .3; cutLine([x, -1.6], [x + (Math.random() - .5) * .8, 1.6]); e.preventDefault(); } });

  function confirm() {
    if (state !== 'find') return; state = 'done'; dock.classList.remove('on'); table.svg.classList.add('off'); av = [0, 0]; knife = null; mode = null; rad.set(tr); cur.set(ft);
    /* 保留削出來的形狀，只把稜線磨順 */
    /* 這些計算分到接下來幾格做，按下去的那一格才不會頓 */
    soft.set(tr); jobs = [0, 1, 2, 3, 4].map(() => () => blur(soft, 1)); const NS = new Float32Array(mesh.n * 3), L = mesh.idx.length, q = Math.ceil(L / 9) * 3; for (let i = 0; i < L; i += q) jobs.push(() => normalsAcc(mesh, soft, NS, i, Math.min(L, i + q))); jobs.push(() => upload(3, normalsEnd(NS)), () => { silhouette(mesh, soft, R, silD); silS.k = null; dirty = true; reveal.to = 1; size.v += 1.6; }); setTimeout(() => state === 'done' && Face.show(), REDUCED ? 100 : 850);
  }
  const m3 = (m) => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
  return {
    root, reset: build, confirm, get done() { return state === 'done'; },
    debug: { jobMs, get R() { return R; }, get cuts() { return cuts; } },
    resize(w, h) { W = w; H = h; scale = Math.min(w * .35, h * .265); cx = w / 2; cy = h * (w < 760 ? .47 : .45); alloc(); table.place(cx, cy + scale * 1.2, scale * 1.14); },
    lowerQuality() { if (quality > .55) { quality *= .8; alloc(); } },
    frame(dt, t) {
      /* 完成後如果會碰到下面的鏡頭按鈕，就整顆往上移 */
      lift.to = state === 'done' ? Math.min(0, H - 118 - scale * 1.15 - cy) : 0; const cyv = cy + lift.step(dt);
      const D = STONES[stone]; if (jobs.length) { const t0 = performance.now(); jobs.shift()(); jobMs.push(+(performance.now() - t0).toFixed(1)); }
      if (state === 'find' && !mode) { if (!touched && !REDUCED) turn(.16 * dt * Math.cos(t * .6), 0); if (av[0] || av[1]) { turn(av[0] * dt, av[1] * dt); const f = Math.exp(-dt * 2.8); av = av.map((v) => Math.abs(v) < .01 ? 0 : v * f); } }
      if (mode === 'turn' && performance.now() - lastMove > 60) av = av.map((v) => v * .8);
      sp = lerp(sp, clamp(spinAcc / Math.max(dt, .004) / 2.4), damp(6, dt)); spinAcc = 0; size.step(dt); const rv = clamp(reveal.step(dt), 0, 1.06); if (!knife) ka = Math.max(0, ka - dt * 3.2);
      const bp = mode === 'knife' ? ptr : hov, bo = bp ? 1 : 0;
      blade.style.opacity = bo; if (bp) blade.style.transform = `translate(${bp.x}px,${bp.y}px)`;
      if (state === 'done' && Math.abs(reveal.v) > 1e-4) dirty = true;
      if (dirty) {
        const e = damp(24, dt), e2 = damp(15, dt), done = state === 'done', k = Math.min(1, rv); let live = false;
        for (let i = 0; i < mesh.n; i++) { let d = tr[i] - rad[i]; if (d < -.0005) { rad[i] += d * e; live = true; } else rad[i] = tr[i]; d = ft[i] - cur[i]; if (d > .003) { cur[i] += d * e2; live = true; } else cur[i] = ft[i]; dyn[i * 2] = done ? lerp(rad[i], soft[i], k) : rad[i]; dyn[i * 2 + 1] = cur[i]; }
        dirty = live; silR = null; upload(1, dyn);
      }
      /* 完成後，身體跟著頭轉 */
      const Hd = state === 'done' ? Face.headRot() : null, Rr = Hd ? rotMul(Hd, R) : R; if (Hd) { const key = Hd[2] + Hd[5] * 3 + Hd[1] * 7; if (key !== silS.k) { silS.k = key; silhouette(mesh, soft, Rr, silD); } }
      const pal = new Float32Array(D.flatMap(hex)), bob = REDUCED || state !== 'done' ? 0 : Math.sin(t * 1.1) * .012, sc = scale * size.x, off = [cx - W / 2, H / 2 - cyv + bob * scale], asp = [2 / W, 2 / H];
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, bw, bh); gl.enable(gl.DEPTH_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(mainP.p); let u = mainP.u; gl.uniformMatrix3fv(u.R, false, m3(Rr)); gl.uniform2fv(u.off, off); gl.uniform2fv(u.asp, asp); gl.uniform1f(u.sc, sc); gl.uniform3fv(u.pal, pal); gl.uniform1f(u.reveal, clamp(rv)); gl.uniform1f(u.spin, sp); gl.uniform1i(u.np, planes.length); if (planes.length) gl.uniform4fv(u.pl, planes.flat()); gl.uniformMatrix3fv(u.RF, false, m3(Rr)); gl.bindVertexArray(M.vao); gl.drawElements(gl.TRIANGLES, mesh.idx.length, gl.UNSIGNED_SHORT, 0);
      /* 切下來的塊：順著切面的方向滑開、翻轉、落下 */
      for (const c of caps) { if (c.life > 1.15) continue; c.life += dt; const q = c.life, s = 1 - smooth(.75, 1.15, q), a = c.w * q, co = Math.cos(a), si = Math.sin(a), [x, y, z] = c.ax, A = [co + x * x * (1 - co), x * y * (1 - co) - z * si, x * z * (1 - co) + y * si, y * x * (1 - co) + z * si, co + y * y * (1 - co), y * z * (1 - co) - x * si, z * x * (1 - co) - y * si, z * y * (1 - co) + x * si, co + z * z * (1 - co)].map((v) => v * s);
        const o = [c.nv[0] * q * 1.1, c.nv[1] * q * 1.1 - 3.4 * q * q, c.nv[2] * q * .6 + q * .5], T = [0, 1, 2].map((k) => c.c[k] + o[k] - (A[k * 3] * c.c[0] + A[k * 3 + 1] * c.c[1] + A[k * 3 + 2] * c.c[2]));
        gl.useProgram(capP.p); u = capP.u; gl.uniformMatrix3fv(u.M, false, m3(rotMul(A, c.R))); gl.uniform3fv(u.T, T); gl.uniform2fv(u.off, off); gl.uniform2fv(u.asp, asp); gl.uniform1f(u.sc, sc); gl.uniform3fv(u.pal, pal); gl.uniform1f(u.reveal, 0); gl.uniform1f(u.spin, sp); gl.bindVertexArray(c.vao); gl.drawElements(gl.TRIANGLES, mesh.idx.length, gl.UNSIGNED_SHORT, 0); }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.disable(gl.DEPTH_TEST); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texE); gl.generateMipmap(gl.TEXTURE_2D); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texA);
      const d = bw / W, px = (x, y) => [(cx + x * sc) * d, (H - cyv + y * sc) * d];
      gl.useProgram(postP.p); u = postP.u; gl.uniform1i(u.A, 0); gl.uniform1i(u.E, 1); gl.uniform3fv(u.pal, pal); gl.uniform2f(u.res, bw, bh); gl.uniform2f(u.ctr, cx * d, (H - cyv) * d); gl.uniform1f(u.sz, scale * d); gl.uniform1f(u.rad, scale * .3 * d); gl.uniform1f(u.glow, clamp(rv));
      gl.uniform4f(u.kn, ...px(kl[0], kl[1]), ...px(kl[2], kl[3])); gl.uniform1f(u.ka, state === 'find' ? ka * .9 : 0); gl.uniform1f(u.lw, d * 1.3); gl.bindVertexArray(E0); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null);
      table.draw(); if (state === 'done') { const y0 = cyv - bob * scale; for (let b = 0; b < 96; b++) { const a = (b + .5) / 96 * TAU; polyD[b * 2] = cx + Math.cos(a) * silD[b] * sc; polyD[b * 2 + 1] = y0 - Math.sin(a) * silD[b] * sc; }
        Face.place(cx, y0 - scale * .04, scale * .82, { poly: polyD, color: hex(D[5]).map((x) => lerp(x, 1, .4)), mode: 'grain', blur: scale * .06, ox: Hd[2] * .5 * sc, oy: -Hd[5] * .5 * sc, rollK: 1 }); }
    },
  };
})();
