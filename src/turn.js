/* ── 轉動：一盞燈照著一件怪東西，影子落在牆上 ── */
const Turn = (() => {
  const root = $('#s-turn'), cv = $('canvas', root), dock = $('.dock', root), gl = glOf(cv);
  /* ── 距離場造型 ── */
  const len = Math.hypot, box = (x, y, z, a, b, c, r) => { const p = Math.abs(x) - a + r, q = Math.abs(y) - b + r, s = Math.abs(z) - c + r; return len(Math.max(p, 0), Math.max(q, 0), Math.max(s, 0)) + Math.min(Math.max(p, q, s), 0) - r; };
  const cap = (x, y, z, a, b, r, r2 = r) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], t = clamp(((x - a[0]) * ux + (y - a[1]) * uy + (z - a[2]) * uz) / (ux * ux + uy * uy + uz * uz)); return len(x - a[0] - ux * t, y - a[1] - uy * t, z - a[2] - uz * t) - lerp(r, r2, t); };
  const ball = (x, y, z, c, r) => len(x - c[0], y - c[1], z - c[2]) - r;
  const ring = (x, y, z, c, n, R, r) => { const dx = x - c[0], dy = y - c[1], dz = z - c[2], h = dx * n[0] + dy * n[1] + dz * n[2]; return len(len(dx - h * n[0], dy - h * n[1], dz - h * n[2]) - R, h) - r; };
  const disc = (x, y, z, c, n, R, h0, r) => { const dx = x - c[0], dy = y - c[1], dz = z - c[2], h = dx * n[0] + dy * n[1] + dz * n[2], a = len(dx - h * n[0], dy - h * n[1], dz - h * n[2]) - R + r, b = Math.abs(h) - h0 + r; return len(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r; };
  const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
  const rbox = (x, y, z, c, a, h, r) => { x -= c[0]; y -= c[1]; z -= c[2]; const ca = Math.cos(a), sa = Math.sin(a), u = x * ca - y * sa, v = x * sa + y * ca; return box(u, v * ca - z * sa, v * sa + z * ca, h[0], h[1], h[2], r); };
  /* 削平的面：交界磨圓，網格才不會在稜線上起鋸齒 */
  const cut = (d, x, y, z, n, h) => { const p = x * n[0] + y * n[1] + z * n[2] - h, k = .06, q = Math.max(k - Math.abs(d - p), 0) / k; return Math.max(d, p) + q * q * k * .25; };
  /* 四個造型：都是結實的一團，沒有細長凸出的部分；稜角來自削平的面和方塊的角，另一側保持圓潤 */
  const OBJ = [
    /* 圓球長出方角 */ (x, y, z) => { let d = smin(ball(x, y, z, [-.08, -.08, 0], .58), rbox(x, y, z, [.2, .2, .05], .6, [.44, .42, .4], .07), .2); d = cut(d, x, y, z, unit(.35, -.85, .4), .5); return cut(d, x, y, z, unit(-.8, .3, .5), .54); },
    /* 方塊鼓一邊 */ (x, y, z) => { let d = smin(rbox(x, y, z, [0, -.05, 0], .25, [.54, .46, .44], .1), ball(x, y, z, [.12, .18, .06], .5), .24); d = cut(d, x, y, z, unit(.6, .2, -.77), .5); return cut(d, x, y, z, unit(-.55, .7, .45), .6); },
    /* 楔形 */ (x, y, z) => { let d = rbox(x, y, z, [0, 0, 0], .2, [.62, .56, .5], .12); d = cut(d, x, y, z, unit(.75, .6, .2), .32); d = cut(d, x, y, z, unit(-.6, .5, -.6), .44); return cut(d, x, y, z, unit(-.2, -.6, .78), .48); },
    /* 兩塊方塊交疊 */ (x, y, z) => { let d = smin(rbox(x, y, z, [-.1, -.08, 0], .3, [.46, .46, .42], .08), rbox(x, y, z, [.16, .14, .06], 1.3, [.4, .36, .4], .08), .16); return cut(d, x, y, z, unit(.2, -.9, -.4), .5); },
    /* 圓潤的一顆：三團由大到小排成一列的圓融成蛋形，一頭大一頭小、中間沒有脖子，整顆壓扁；沒有切面也沒有方角 */ (x, y, z) => { const w = z / .6; return smin(smin(ball(x, y, w, [-.26, -.06, 0], .6), ball(x, y, w, [.18, .04, .02], .44), .5), ball(x, y, w, [.52, .12, .04], .27), .5) * .6; },
  ];
  /* 表面網格（surface nets） */
  function nets(f, n = 100, b = 1.08) {
    const m = n + 1, V = new Float32Array(m * m * m), h = 2 * b / n, id = new Int32Array(m * m * m).fill(-1), P = [], I = []; let q = 0; for (let k = 0; k < m; k++) for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) V[q++] = f(i * h - b, j * h - b, k * h - b);
    const at = (i, j, k) => i + j * m + k * m * m, ED = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
    for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const g = []; let s = 0; for (let c = 0; c < 8; c++) { const v = V[at(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2))]; g.push(v); if (v < 0) s++; } if (!s || s === 8) continue;
      let x = 0, y = 0, z = 0, w = 0; for (const [a, c] of ED) if (g[a] < 0 !== g[c] < 0) { const t = g[a] / (g[a] - g[c]); x += lerp(a & 1, c & 1, t); y += lerp(a >> 1 & 1, c >> 1 & 1, t); z += lerp(a >> 2, c >> 2, t); w++; } id[at(i, j, k)] = P.length / 3; P.push((i + x / w) * h - b, (j + y / w) * h - b, (k + z / w) * h - b); }
    for (let k = 1; k < n; k++) for (let j = 1; j < n; j++) for (let i = 1; i < n; i++) { const s = V[at(i, j, k)] < 0; for (const [d, u, v] of [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]]]) { if (s === V[at(i + d[0], j + d[1], k + d[2])] < 0) continue; const a = id[at(i, j, k)], c = id[at(i - u[0], j - u[1], k - u[2])], e = id[at(i - v[0], j - v[1], k - v[2])], g = id[at(i - u[0] - v[0], j - u[1] - v[1], k - u[2] - v[2])]; I.push(a, c, e, e, c, g); } }
    const N = new Float32Array(P.length), e = .004; for (let i = 0; i < P.length; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2]; N.set(unit(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)), i); }
    return mk(new Float32Array(P), N, new Uint32Array(I));
  }
  const mk = (p, n, i) => ({ ...vaoOf(gl, [[0, 3, p], [1, 3, n]], i), n: i.length });
  /* 燈具：旋轉體 */
  function lathe(prof) { const K = 48, P = [], N = [], I = []; for (let s = 0; s < prof.length - 1; s++) { const [r0, z0] = prof[s], [r1, z1] = prof[s + 1], l = len(z1 - z0, r1 - r0) || 1, nr = (z1 - z0) / l, nz = -(r1 - r0) / l, o = P.length / 3; for (let k = 0; k <= K; k++) { const a = k / K * TAU, c = Math.cos(a), q = Math.sin(a); P.push(c * r0, q * r0, z0, c * r1, q * r1, z1); N.push(c * nr, q * nr, nz, c * nr, q * nr, nz); if (k < K) { const b = o + k * 2; I.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); } } } return mk(new Float32Array(P), new Float32Array(N), new Uint32Array(I)); }
  const HEAD = lathe([[0, -.5], [.13, -.5], [.17, -.46], [.19, -.1], [.27, .02], [.27, .2], [.235, .2], [.225, .08]]), LENS = lathe([[.23, .09], [.12, .13], [0, .14]]), POLE = lathe([[.028, 0], [.028, 1]]), BASE = lathe([[0, .07], [.3, .07], [.33, .04], [.33, 0]]);
  const cache = []; const meshOf = (i) => cache[i] || (cache[i] = nets(OBJ[i])); 

  const VS = `layout(location=0) in vec3 p; layout(location=1) in vec3 n; uniform mat3 R; uniform vec3 at, cam; uniform vec2 half_, tilt; uniform float s; out vec3 W,N;
    void main(){ W=at+R*(p*s); N=R*n; vec2 q=vec2(W.x-cam.x, W.y*tilt.x-W.z*tilt.y-cam.y); gl_Position=vec4(q/half_,-(W.y*tilt.y+W.z*tilt.x)*.08,1.); }`;
  const objP = prog(gl, VS, `in vec3 W,N; out vec4 o; uniform vec3 L,col; uniform vec2 tilt; uniform float glow,shine; void main(){ vec3 n=normalize(N), l=normalize(L-W), v=vec3(0.,tilt.y,tilt.x); if(dot(n,v)<0.) n=-n; float d=max(dot(n,l),0.); vec3 h=normalize(l+v);
      float am=.5+.14*n.y+.08*n.x; vec3 c=col*(am*vec3(.92,.95,1.02)+d*vec3(.56,.55,.5)); c+=shine*(pow(max(dot(n,h),0.),48.)*.55+pow(1.-max(dot(n,v),0.),4.)*.22); o=vec4(mix(c,vec3(1.,1.,.82),glow),1.); }`);
  /* 影子：每個點沿著光線推到牆上 */
  const shaP = prog(gl, `layout(location=0) in vec3 p; uniform mat3 R; uniform vec3 at,L; uniform vec2 C; uniform float s,ext; void main(){ vec3 w=at+R*(p*s); float t=L.z/(L.z-w.z); vec2 q=L.xy+(w.xy-L.xy)*t; gl_Position=vec4((q-C)/ext,0.,1.); }`, 'out vec4 o; void main(){ o=vec4(1.); }');
  const roomP = prog(gl, VS_FULL, `in vec2 uv; out vec4 o; uniform sampler2D S; uniform vec2 res,half_,tilt,C,wc,ws,pc; uniform mat2 wi; uniform vec3 cam,L,ax,col,at; uniform float fl,ext,cone,blur,room,obj,ink,shOn;
    float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
    float sh(vec2 q, float b){ if(max(abs(q.x),abs(q.y))>1.2) return 0.; vec2 u=q*.5+.5; float n=h(gl_FragCoord.xy)*6.28, s=0.; float lod=max(0.,log2(b*400.)); for(int i=0;i<12;i++){ float f=(float(i)+.5)/12., a=float(i)*2.4+n; s+=textureLod(S,u+vec2(cos(a),sin(a))*sqrt(f)*b,lod).r; } return s/12.; }
    void main(){ vec2 s=(uv*2.-1.)*half_+cam.xy, px=uv*res; float yw=s.y/tilt.x; bool F=yw<fl; vec3 P=F?vec3(s.x,fl,(fl*tilt.x-s.y)/tilt.y):vec3(s.x,yw,0.);
      vec3 v=P-L; float dl=length(v), a=dot(v/dl,ax), c=smoothstep(cos(cone*1.07),cos(cone*.97),a);
      float edge=F?exp(-P.z*1.5):exp(-(P.y-fl)*2.2); vec3 amb=(F?vec3(.925):vec3(.9,.9,.912))*(1.-.07*edge);
      vec3 lit=F?vec3(.985,.985,.965):vec3(1.,1.,.985); vec3 bg=mix(amb,lit,c*(F?.7:1.));
      /* 燈光走過空氣的光束 */
      vec2 ls=vec2(L.x,L.y*tilt.x-L.z*tilt.y), cs=vec2(C.x,C.y*tilt.x), u=cs-ls; float LL=length(u); u/=LL; vec2 q=s-ls; float t=dot(q,u)/LL, w=abs(dot(q,vec2(-u.y,u.x))), rr=mix(.2,tan(cone)*length(vec3(C,0.)-L)*.98,clamp(t,0.,1.)); float bm=smoothstep(rr*1.02,rr*.9,w)*smoothstep(0.,.03,t)*smoothstep(1.02,.55,t); 
      bg=mix(bg,vec3(1.,1.,.93),bm*mix(.8,.15,smoothstep(0.,.9,t)));
      /* 物件正下方的地板淡影 */
      if(F){ vec2 g=(P.xz-at.xz)/vec2(.62,.62); bg*=1.-.16*obj*smoothstep(1.,.0,length(g)); }
      if(F && P.z<at.z){ float k=L.z/(L.z-P.z); vec2 w2=(L.xy+(P.xy-L.xy)*k-C)/ext; bg=mix(bg,bg*.82,sh(w2,.03)*c*obj); }
      bg=mix(vec3(.961),bg,room);
      vec2 w3=(pc+wi*(px-pc)-wc)/ws; if(!F||room<.99){ float m=sh(w3,max(blur,.006)); m=smoothstep(.5-min(.5,.2+blur*22.),.5+min(.5,.2+blur*22.),m); vec3 k=col; k=mix(k+(h(px)-.5)*.035,k,ink); bg=mix(bg,k,m*shOn*mix(max(c,.0),1.,1.-room)); }
      bg+=(h(px+3.)-.5)*.008; o=vec4(bg,1.); }`);
  /* 確認後的身體：影子的輪廓鼓成立體，兩個色階的平塗。k 從 0 到 1 是由平面鼓起來的過程，暗面從邊緣滑進來 */
  const bodyP = prog(gl, `layout(location=0) in vec3 p; layout(location=1) in vec3 n; uniform mat3 R; uniform vec2 c, org, sc, res; uniform float k; out vec3 N;
    void main(){ vec3 q=R*vec3(p.xy,p.z*k); N=R*vec3(n.xy*k,n.z); vec2 px=org+(c+q.xy)*sc; gl_Position=vec4(px/res*2.-1.,-q.z*.5,1.); }`,
  `in vec3 N; out vec4 o; uniform vec3 col, col2; void main(){ float l=dot(normalize(N),normalize(vec3(-.5,.62,.6))), w=fwidth(l)*.8; o=vec4(mix(col2,col,smoothstep(.04-w,.04+w,l)),1.); }`);
  const puffK = new Spring(.02, 46, 13.6); let body = null, col2 = [0, 0, 0], bodyH = rotI(), bodyK = .02;
  const E0 = gl.createVertexArray(), SZ = 1024, tex = gl.createTexture(), fbo = gl.createFramebuffer(), fbs = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 11, gl.RGBA8, SZ, SZ); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  /* 八個平台色分給八個方向，每次重來重新洗牌，同一個角度不會每次都是同一個顏色 */
  const PAL = [['#7F6CDF', '#6853C4'], ['#FF87C7', '#EA66AB'], ['#FF854A', '#ED5F2C'], ['#F3C11B', '#E2A200'], ['#03C5E9', '#00A5CE'], ['#00A36E', '#00855C'], ['#93663C', '#7A5230'], ['#F0FF62', '#D6E640']].map(([c, sh]) => Object.assign(hex(c), { sh: hex(sh) })), AX = []; let near = 0;
  const deal = () => { for (let i = PAL.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [PAL[i], PAL[j]] = [PAL[j], PAL[i]]; } const T = rotDrag(rotI(), Math.random() * TAU, Math.random() * TAU, Math.random() * TAU); AX.length = 0; for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) { const v = unit(x, y, z); AX.push([T[0] * v[0] + T[1] * v[1] + T[2] * v[2], T[3] * v[0] + T[4] * v[1] + T[5] * v[2], T[6] * v[0] + T[7] * v[1] + T[8] * v[2]]); } };
  deal();
  /* 兩個方向之間的顏色隨角度慢慢過渡。沿著色相環走，中間色保持鮮明，不會混成灰 */
  const toLch = (c) => { const [r, g, b] = c.map((v) => v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4)), l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), n = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
    const L = .2104542553 * l + .793617785 * m - .0040720468 * n, A = 1.9779984951 * l - 2.428592205 * m + .4505937099 * n, B = .0259040371 * l + .7827717662 * m - .808675766 * n; return [L, Math.hypot(A, B), Math.atan2(B, A)]; };
  const fromLch = ([L, C, h]) => { const A = C * Math.cos(h), B = C * Math.sin(h), l = (L + .3963377774 * A + .2158037573 * B) ** 3, m = (L - .1055613458 * A - .0638541728 * B) ** 3, n = (L - .0894841775 * A - 1.291485548 * B) ** 3;
    return [4.0767416621 * l - 3.3077115913 * m + .2309699292 * n, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * n, -.0041960863 * l - .7034186147 * m + 1.707614701 * n].map((v) => { v = clamp(v); return v <= .0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - .055; }); };
  const colorAt = (d) => { let i1 = 0, i2 = 0, d1 = -2, d2 = -2; AX.forEach((a, i) => { const w = a[0] * d[0] + a[1] * d[1] + a[2] * d[2]; if (w > d1) { d2 = d1; i2 = i1; d1 = w; i1 = i; } else if (w > d2) { d2 = w; i2 = i; } });
    near = i1; const t = .5 - .5 * smooth(0, .5, d1 - d2), p = toLch(PAL[i1]), q = toLch(PAL[i2]); let dh = q[2] - p[2]; if (dh > Math.PI) dh -= TAU; if (dh < -Math.PI) dh += TAU; return fromLch([lerp(p[0], q[0], t), lerp(p[1], q[1], t), p[2] + dh * t]); };
  let W = 1, H = 1, dpr = 1, R = rotI(), av = [0, 0], dragging = 0, state = 'find', table, lastMove = 0, moved = 0, col = PAL[0].slice(), which = -1, G = null, eye = null, Z = 1;
  const obj = new Spring(0, 90, 13), room = new Spring(1, 50, 14), blur = new Spring(.05, 60, 15), wx = new Spring(0, 60, 11), wy = new Spring(0, 60, 11), ws = new Spring(1, 80, 10), wt = new Spring(1, 60, 14);
  const TILT = [Math.cos(.2), Math.sin(.2)];
  function layout() {
    const port = W < H * .95;
    /* 位置都是同一個空間裡的座標：燈 L、物件 O，影子落點 C 由光線算出 */
    G = port ? { L: [-1.14, -2.1, 3.9], O: [-.32, -1.05, 1.95], s: .46, fl: -2.6, hw: 1.62, hh: 0, cy: -1.2, cone: .25 } : { L: [-2.95, -.75, 4], O: [-1.05, -.3, 1.84], s: .52, fl: -1.5, hw: 3, hh: 2.02, cy: -.5, cx: -.44, cone: .222 };
    const { L, O } = G, k = L[2] / (L[2] - O[2]); G.C = [L[0] + (O[0] - L[0]) * k, L[1] + (O[1] - L[1]) * k]; G.ax = unit(O[0] - L[0], O[1] - L[1], O[2] - L[2]); G.k = k; G.ext = G.s * 1.25 * k * 1.35;
    if (port) { G.cx = (G.C[0] + L[0]) / 2 + .18; G.hh = 2.45; } Z = Math.min(W / 2 / G.hw, H / 2 / G.hh); G.half = [W / 2 / Z, H / 2 / Z]; G.port = port;
    const S = scr(G.C[0], G.C[1], 0), o = scr(...G.O); dock.style.left = port ? 0 : `${clamp(S[0] - W / 2, -W / 2, W / 2) * 2}px`; table.place(...scr(O[0], G.fl, O[2]), G.s * (port ? .92 : 1.35) * Z);
    if (state === 'done' && ready) final(); else if (state !== 'done') { wx.to = S[0]; wy.to = S[1]; ws.to = G.ext * Z; wt.to = TILT[0]; } G.o = o;
  }
  const scr = (x, y, z) => [W / 2 + (x - G.cx) * Z, H / 2 - (y * TILT[0] - z * TILT[1] - G.cy) * Z];
  /* 完成後：影子放在標題列和鏡頭按鈕之間的正中央，太長就縮小 */
  function final() { const lo = (W < 760 ? 118 : 76) + 8, hi = H - 118, q = Math.min(Math.min(W, H) * .29, (hi - lo) * .42) / eye.r; ws.to = q; wt.to = TILT[0]; wx.to = W / 2 - eye.cx * q; wy.to = (lo + hi) / 2 + eye.cy * q * TILT[0]; }
  /* 確認時要讀回影子的樣子。直接讀會讓畫面停住幾十毫秒，所以改成先送出讀取、過幾格資料好了再分析 */
  let pending = null, ready = false, lastMeasure = 0, jobs = [];
  /* 分析拆成幾小段，一格做一段，每段都在幾毫秒內，畫面不會頓 */
  function work() { if (state !== 'done') { jobs = []; return; } const t0 = performance.now(); jobs.shift()(); lastMeasure = Math.max(lastMeasure, performance.now() - t0); }
  function request() {
    if (pending) { gl.deleteSync(pending.sync); gl.deleteBuffer(pending.pbo); } const M = 256, pbo = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo); gl.bufferData(gl.PIXEL_PACK_BUFFER, M * M * 4, gl.STREAM_READ);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbs); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 2); gl.readPixels(0, 0, M, M, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    pending = { pbo, M, sync: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), n: 0 }; gl.flush();
  }
  function poll() {
    const p = pending, st = gl.clientWaitSync(p.sync, 0, 0); if (st !== gl.ALREADY_SIGNALED && st !== gl.CONDITION_SATISFIED && ++p.n < 90) return;
    const D = new Uint8Array(p.M * p.M * 4); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, p.pbo); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, D); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.deleteSync(p.sync); gl.deleteBuffer(p.pbo); pending = null;
    if (state !== 'done') return; lastMeasure = 0; jobs = measure(D);
  }
  /* 找影子裡最寬的地方放眼睛，並量出輪廓、鼓成立體 */
  function measure(D) { let rim, r2, T, geo, K2 = 160, cx, cy; return [() => {
    const M = 256, n = 64, on8 = new Uint8Array(n * n), dist = new Float32Array(n * n); let x0 = 99, x1 = 0, y0 = 99, y1 = 0, sx = 0, sy = 0, cnt = 0;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (D[((y * 4 + 2) * M + x * 4 + 2) * 4] > 127) { on8[y * n + x] = 1; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); sx += x; sy += y; cnt++; }
    if (!cnt) { on8[32 * n + 32] = 1; x0 = x1 = y0 = y1 = sx = sy = 32; cnt = 1; }
    /* 每一格離邊緣多遠：來回各掃一次 */
    const g = (x, y) => x < 0 || y < 0 || x >= n || y >= n ? 0 : dist[y * n + x];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) dist[y * n + x] = on8[y * n + x] ? Math.min(g(x - 1, y) + 1, g(x, y - 1) + 1, g(x - 1, y - 1) + 1.414, g(x + 1, y - 1) + 1.414) : 0;
    let b = 0, p = [32, 32];
    for (let y = n - 1; y >= 0; y--) for (let x = n - 1; x >= 0; x--) { if (!on8[y * n + x]) continue; const v = dist[y * n + x] = Math.min(dist[y * n + x], g(x + 1, y) + 1, g(x, y + 1) + 1, g(x + 1, y + 1) + 1.414, g(x - 1, y + 1) + 1.414); }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (on8[y * n + x]) { const m = dist[y * n + x] + (y - y0) / (y1 - y0 + 1) * 1.2; if (m > b) { b = m; p = [x, y]; } }
    const u = (v) => (v + .5) / 32 - 1;
    eye = { cx: (u(x0) + u(x1)) / 2, cy: (u(y0) + u(y1)) / 2, r: Math.max(x1 - x0, y1 - y0) / 64 + .02, ex: u(p[0]), ey: u(p[1]), w: b / 32 };
    /* 輪廓：沿 160 個方向量到邊緣，邊緣取到小數才不會有階梯 */
    const at = (i, j) => D[(clamp(j, 0, M - 1) * M + clamp(i, 0, M - 1)) * 4] / 255, val = (x, y) => { x -= .5; y -= .5; const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j; return lerp(lerp(at(i, j), at(i + 1, j), fx), lerp(at(i, j + 1), at(i + 1, j + 1), fx), fy); };
    cx = (sx / cnt + .5) * 4; cy = (sy / cnt + .5) * 4; r2 = [];
    for (let k = 0; k < K2; k++) { const a = k / K2 * TAU, ca = Math.cos(a), sa = Math.sin(a); let q = 0, v0 = val(cx, cy), v1 = v0; while (q < M) { q += 1; v1 = val(cx + ca * q, cy + sa * q); if (v1 < .5) break; v0 = v1; } r2.push(Math.max(2, q - 1 + clamp((v0 - .5) / Math.max(1e-4, v0 - v1)))); }
    for (let n2 = 0; n2 < 2; n2++) r2 = r2.map((_, k) => r2[(k + K2 - 1) % K2] * .25 + r2[k] * .5 + r2[(k + 1) % K2] * .25);
    rim = r2.map((q, k) => [Math.cos(k / K2 * TAU) * q / 128, Math.sin(k / K2 * TAU) * q / 128]); const xs = rim.map((q) => q[0]), ys = rim.map((q) => q[1]); T = .33 * Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  }, () => { geo = puffGeo(rim, T); }, () => {
    /* 明暗用抹平過的輪廓來算：輪廓有凹口時，暗面的邊界才不會跟著出現摺痕 */
    let r3 = r2; for (let n2 = 0; n2 < 90; n2++) r3 = r3.map((_, k) => r3[(k + K2 - 1) % K2] * .25 + r3[k] * .5 + r3[(k + 1) % K2] * .25); geo.N = puffGeo(r3.map((q, k) => [Math.cos(k / K2 * TAU) * q / 128, Math.sin(k / K2 * TAU) * q / 128]), T).N;
  }, () => {
    if (body) { body.bufs.forEach((q) => gl.deleteBuffer(q)); gl.deleteVertexArray(body.vao); } const m = vaoOf(gl, [[0, 3, geo.pos], [1, 3, geo.N]], geo.idx); body = { vao: m.vao, bufs: m.bufs, n: geo.idx.length };
    eye.c = [cx / 128 - 1, cy / 128 - 1]; eye.rim2 = rim; eye.T = T; const [L, C, h] = toLch(col); col2 = fromLch([L - .07, C * 1.06, h]);
    ready = true; final(); puffK.set(.02); setTimeout(() => { if (state === 'done') puffK.to = 1; }, REDUCED ? 0 : 340);
  }]; }
  const turn = (ax, ay, az = 0) => { R = rotDrag(R, ax, ay, az); table.yaw -= ax; moved += len(ax, ay, az); if (moved > .4 && state === 'find') dock.classList.add('on'); };
  const track = (ax, ay) => { const now = performance.now(), dt = Math.max(4, now - lastMove) / 1000, k = Math.min(1, dt * 30); lastMove = now; av[0] = lerp(av[0], clamp(ax / dt, -10, 10), k); av[1] = lerp(av[1], clamp(ay / dt, -10, 10), k); };
  let hold = false; const onObj = (p) => Math.hypot(p.x - G.o[0], p.y - G.o[1]) < G.s * 1.3 * Z + 28;
  pointers(cv, {
    /* 只有抓著模型才會轉，拖影子或牆面沒有反應 */
    down(p) { if (state === 'find') { hold = onObj(p); if (!hold) return; dragging = 1; av = [0, 0]; cv.style.cursor = 'grabbing'; } else ws.v -= ws.x * 1.3; },
    move(p, dx, dy, n, tw) { if (state !== 'find' || !hold) return; const s = 1 / (G.s * Z * 1.25 * n); turn(dx * s, -dy * s, n > 1 ? -tw : 0); track(dx * s, -dy * s); },
    up(p, n) { if (!n) { if (hold && performance.now() - lastMove > 80) av = [0, 0]; hold = false; dragging = 0; cv.style.cursor = ''; } },
    hover(p) { if (p) { cv.style.cursor = state === 'find' && onObj(p) ? 'grab' : ''; } },
  });
  table = new Turntable($('.table', root), '#1A1A1A', (dx) => { const a = dx / (G.s * Z * 1.25); turn(a, 0); track(a, 0); });
  cv.addEventListener('keydown', (e) => { const k = { ArrowLeft: [-1.2, 0], ArrowRight: [1.2, 0], ArrowUp: [0, 1.2], ArrowDown: [0, -1.2] }[e.key]; if (k && state === 'find') { av[0] += k[0]; av[1] += k[1]; e.preventDefault(); } });
  function build() { deal(); which = (which + 1) % OBJ.length; meshOf(which); setTimeout(() => meshOf((which + 1) % OBJ.length), 1600); state = 'find'; layout(); R = rotDrag(rotI(), .5, .25); av = REDUCED ? [0, 0] : [1.6, .3]; moved = -.95; obj.set(0); obj.to = 1; room.set(room.x < .5 ? 0 : 1); room.to = 1; blur.set(.08); wx.set(wx.to); wy.set(wy.to); ws.set(ws.to); wt.set(wt.to); dock.classList.remove('on'); table.svg.classList.remove('off'); }
  function confirm() { if (state !== 'find') return; ready = false; request(); state = 'done'; dock.classList.remove('on'); table.svg.classList.add('off'); av = [0, 0]; obj.to = 0; room.to = 0; blur.to = 0; ws.v += ws.x * 1.6; setTimeout(() => state === 'done' && Face.show(), REDUCED ? 100 : 850); }
  const m3 = (m) => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];

  return {
    root, reset: build, confirm, get done() { return state === 'done'; },
    debug: { turn, get measureMs() { return lastMeasure; }, get ready() { return ready; }, get R() { return R; }, get n() { return OBJ.length; }, get o() { return G.o; }, set: (r) => { R = r; av = [0, 0]; } },
    resize(w, h) { W = w; H = h; dpr = Math.min(devicePixelRatio || 1, 2); cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); layout(); for (const s of [wx, wy, ws, wt]) s.set(s.to); },
    lowerQuality() { if (dpr > 1) { dpr = Math.max(1, dpr * .8); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); } },
    frame(dt, t) {
      if (state === 'find' && !dragging) { if (av[0] || av[1]) { turn(av[0] * dt, av[1] * dt); const f = Math.exp(-dt * 1.9); av = av.map((v) => Math.abs(v) < .004 ? 0 : v * f); } } else if (dragging && performance.now() - lastMove > 60) av = av.map((v) => v * .8);
      if (pending) poll(); else if (jobs.length) work();
      const speed = len(...av), k = clamp(obj.step(dt), 0, 1.2), O = [G.O[0], G.O[1] + (REDUCED || state === 'done' ? 0 : Math.sin(t * 1.2) * .018), G.O[2]], Ms = meshOf(which); for (const s of [room, blur, wx, wy, ws, wt]) s.step(dt);
      if (state === 'find') {
        const a = G.ax, d = [R[0] * -a[0] + R[3] * -a[1] + R[6] * -a[2], R[1] * -a[0] + R[4] * -a[1] + R[7] * -a[2], R[2] * -a[0] + R[5] * -a[1] + R[8] * -a[2]], c = colorAt(d), q = damp(7, dt); col = col.map((v, i) => lerp(v, c[i], q)); blur.to = .002 + Math.min(.05, speed * .009);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, SZ, SZ); gl.disable(gl.DEPTH_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.useProgram(shaP.p); const u = shaP.u; gl.uniformMatrix3fv(u.R, false, m3(R)); gl.uniform3fv(u.at, O); gl.uniform3fv(u.L, G.L); gl.uniform2fv(u.C, G.C); gl.uniform1f(u.s, G.s * k); gl.uniform1f(u.ext, G.ext); gl.bindVertexArray(Ms.vao); gl.drawElements(gl.TRIANGLES, Ms.n, gl.UNSIGNED_INT, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, tex); gl.generateMipmap(gl.TEXTURE_2D);
      }
      const rm = clamp(room.x), cam = [G.cx, G.cy, 0]; gl.viewport(0, 0, cv.width, cv.height); gl.disable(gl.DEPTH_TEST); gl.useProgram(roomP.p); let u = roomP.u; gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform2f(u.res, cv.width, cv.height); gl.uniform2fv(u.half_, G.half); gl.uniform2fv(u.tilt, TILT); gl.uniform2fv(u.C, G.C); gl.uniform2f(u.wc, wx.x * dpr, (H - wy.x) * dpr); gl.uniform2f(u.ws, ws.x * dpr, ws.x * wt.x * dpr); gl.uniform3fv(u.cam, cam); gl.uniform3fv(u.L, G.L); gl.uniform3fv(u.ax, G.ax); gl.uniform3fv(u.col, col); gl.uniform3fv(u.at, O); gl.uniform1f(u.fl, G.fl); gl.uniform1f(u.ext, G.ext); gl.uniform1f(u.cone, G.cone); gl.uniform1f(u.blur, Math.max(0, blur.x)); gl.uniform1f(u.room, rm); gl.uniform1f(u.obj, clamp(k)); gl.uniform1f(u.ink, 1 - rm);
      /* 完成後，影子跟著頭傾斜、轉向 */
      const hd = { yaw: 0, pitch: 0, roll: 0 }, hdc = Math.cos(hd.roll), hds = Math.sin(hd.roll), hdx = Math.cos(hd.yaw * .8), hdy = Math.cos(hd.pitch * .8), pcx = eye && ready ? wx.x + eye.cx * ws.x : 0, pcy = eye && ready ? wy.x - eye.cy * ws.x * wt.x : 0;
      const tf = (x, y) => { const dx = (x - pcx) * hdx, dy = (y - pcy) * hdy; return [pcx + hdc * dx - hds * dy, pcy + hds * dx + hdc * dy]; };
      gl.uniform1f(u.shOn, state === 'done' && ready ? 0 : 1); gl.uniform2f(u.pc, pcx * dpr, (H - pcy) * dpr); gl.uniformMatrix2fv(u.wi, false, [hdc / hdx, hds / hdy, -hds / hdx, hdc / hdy]);
      gl.bindVertexArray(E0); gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (state === 'done' && ready) { /* 身體跟著頭或游標轉，和尋找頁一樣。顏色滑到最接近的平台色，暗面用它成對的深色 */
        { const q = damp(5, dt), to = PAL[near]; col = col.map((v, i) => lerp(v, to[i], q)); col2 = col2.map((v, i) => lerp(v, to.sh[i], q)); }
        bodyH = Face.headRot(); bodyK = clamp(puffK.step(dt), .02, 1); const b = bodyP.u; gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(bodyP.p);
        gl.uniformMatrix3fv(b.R, false, m3(bodyH)); gl.uniform2fv(b.c, eye.c); gl.uniform2f(b.org, wx.x * dpr, (H - wy.x) * dpr); gl.uniform2f(b.sc, ws.x * dpr, ws.x * wt.x * dpr); gl.uniform2f(b.res, cv.width, cv.height); gl.uniform1f(b.k, bodyK); gl.uniform3fv(b.col, col); gl.uniform3fv(b.col2, col2);
        gl.bindVertexArray(body.vao); gl.drawElements(gl.TRIANGLES, body.n, gl.UNSIGNED_SHORT, 0); gl.disable(gl.DEPTH_TEST); }
      if (rm > .01) {
        gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(objP.p); u = objP.u; gl.uniform3fv(u.cam, cam); gl.uniform2fv(u.half_, G.half); gl.uniform2fv(u.tilt, TILT); gl.uniform3fv(u.L, G.L);
        const put = (M, r, at, s, c, glow, shine) => { gl.uniformMatrix3fv(u.R, false, m3(r)); gl.uniform3fv(u.at, at); gl.uniform1f(u.s, s); gl.uniform3fv(u.col, c); gl.uniform1f(u.glow, glow); gl.uniform1f(u.shine, shine); gl.bindVertexArray(M.vao); gl.drawElements(gl.TRIANGLES, M.n, gl.UNSIGNED_INT, 0); };
        if (k > .01) put(Ms, R, O, G.s * k, [.95, .95, .955], 0, .55);
        const a = G.ax, x = unit(a[2], 0, -a[0]), y = [a[1] * x[2] - a[2] * x[1], a[2] * x[0] - a[0] * x[2], a[0] * x[1] - a[1] * x[0]], A = [x[0], y[0], a[0], x[1], y[1], a[1], x[2], y[2], a[2]], sink = (1 - rm) * 3.2, Lp = [G.L[0], G.L[1] - sink, G.L[2]], ink = [.13, .13, .135], up = [1, 0, 0, 0, 0, 1, 0, -1, 0];
        put(HEAD, A, Lp, 1, ink, 0, .8); put(LENS, A, Lp, 1, [1, 1, .9], 1, 0); const ph = G.L[1] - G.fl - .1; put(POLE, [1, 0, 0, 0, 0, ph, 0, -1, 0], [Lp[0] - a[0] * .2, G.fl - sink, Lp[2] - a[2] * .2], 1, ink, 0, .5); put(BASE, up, [Lp[0] - a[0] * .2, G.fl - sink, Lp[2] - a[2] * .2], 1, ink, 0, .5);
      }
      gl.bindVertexArray(null); table.draw(); if (state === 'done' && ready) { const Hd = bodyH, rim = eye.rim2, T = eye.T * bodyK, poly = new Float32Array(rim.length * 2), sx = ws.x, sy = ws.x * wt.x, ox0 = wx.x + eye.c[0] * sx, oy0 = wy.x - eye.c[1] * sy;
        rim.forEach(([x, y], i) => { const ax = Hd[0] * x + Hd[1] * y, ay = Hd[3] * x + Hd[4] * y, l = Math.hypot(ax, ay) || 1; let bx = ax, by = ay, bd = l;
          for (const [q, zz] of RING) for (const sg of [1, -1]) { const X = ax * q + Hd[2] * zz * T * sg, Y = ay * q + Hd[5] * zz * T * sg, d = (X * ax + Y * ay) / l; if (d > bd) { bd = d; bx = X; by = Y; } }
          poly[i * 2] = ox0 + bx * sx; poly[i * 2 + 1] = oy0 - by * sy; });
        const ex = eye.ex - eye.c[0], ey = eye.ey - eye.c[1], ez = eye.T * .7 * bodyK, bx = ox0 + ex * sx, by = oy0 - ey * sy;
        Face.place(bx, by, Math.min(ws.x * eye.w * 1.55, Math.min(W, H) * .24), { poly, color: col2, mode: 'flat', ox: (Hd[0] * ex + Hd[1] * ey + Hd[2] * ez - ex) * sx, oy: -(Hd[3] * ex + Hd[4] * ey + Hd[5] * ez - ey) * sy, rollK: 1 }); }
    },
  };
})();
