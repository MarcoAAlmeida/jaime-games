// Attrition look test: a 3D miniature of the front, made in code. Standalone, not game code.
const qs = new URLSearchParams(location.search);
const SHOT = qs.get('shot') || 'wide';
const TIME = qs.get('time') || 'day';
const canvas = document.getElementById('c');
const engine = new BABYLON.Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true }, true);
const scene = new BABYLON.Scene(engine);
scene.clearColor = new BABYLON.Color4(0.11, 0.085, 0.075, 1);
const V3 = BABYLON.Vector3, C3 = BABYLON.Color3;

let seed = 11;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const hash2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const vnoise = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi; const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf); const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
const fbm = (x, y) => vnoise(x, y) * 0.55 + vnoise(x * 2.1 + 5, y * 2.1 + 3) * 0.3 + vnoise(x * 4.3 + 9, y * 4.3 + 1) * 0.15;
const hex = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const mul = (a, k) => a.map((v) => Math.min(1, v * k));
const jit = (a, k) => mul(a, 1 + (rnd() - 0.5) * k);
const sstep = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

// ---------- materials and instanced prototypes ----------
const mat = new BABYLON.StandardMaterial('m', scene);
mat.diffuseColor = new C3(1, 1, 1); mat.specularColor = new C3(0, 0, 0);
mat.backFaceCulling = false; mat.twoSidedLighting = true;
const protos = [];
function proto(mesh, material = mat, caster = true) {
  mesh.convertToFlatShadedMesh(); mesh.material = material; mesh.receiveShadows = true;
  const p = { mesh, m: [], c: [], caster }; protos.push(p); return p;
}
const base0 = (m) => { m.position.y = 0.5; m.bakeCurrentTransformIntoVertices(); return m; };
const MB = BABYLON.MeshBuilder;
const BOX = proto(base0(MB.CreateBox('box', { size: 1 }, scene)));
const CYL = proto(base0(MB.CreateCylinder('cyl', { height: 1, diameter: 1, tessellation: 10 }, scene)));
const CONE = proto(base0(MB.CreateCylinder('cone', { height: 1, diameterTop: 0, diameterBottom: 1, tessellation: 8 }, scene)));
const TENT = proto(base0(MB.CreateCylinder('tent', { height: 1, diameterTop: 0, diameterBottom: 1, tessellation: 4 }, scene)));
const ICO = proto(MB.CreateIcoSphere('ico', { radius: 0.5, subdivisions: 1 }, scene));
const RIM = proto(MB.CreateTorus('rim', { diameter: 1, thickness: 0.34, tessellation: 14 }, scene), mat, false);
const DISC = proto(MB.CreateCylinder('disc', { height: 0.004, diameter: 1, tessellation: 16 }, scene), mat, false);
const wedgeMesh = (() => {
  const m = new BABYLON.Mesh('wedge', scene), vd = new BABYLON.VertexData();
  vd.positions = [-0.5, 0, -0.5, -0.5, 0, 0.5, -0.5, 0.5, 0, 0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0.5, 0];
  vd.indices = [0, 2, 1, 3, 4, 5, 0, 3, 5, 0, 5, 2, 1, 2, 5, 1, 5, 4, 0, 1, 4, 0, 4, 3];
  const n = []; BABYLON.VertexData.ComputeNormals(vd.positions, vd.indices, n); vd.normals = n; vd.applyToMesh(m); return m;
})();
const WEDGE = proto(wedgeMesh);
const hexMesh = MB.CreateCylinder('hex', { height: 1, diameter: 2, tessellation: 6 }, scene);
{ const p = hexMesh.getVerticesData('position'); let best = 0; for (let i = 0; i < p.length; i += 3) if (Math.abs(p[i + 1] - 0.5) < 1e-4 && Math.hypot(p[i], p[i + 2]) > 0.99) { best = Math.atan2(p[i + 2], p[i]); break; }
  hexMesh.rotation.y = -(Math.PI / 2 - best); }
const HEX = proto(base0(hexMesh));

const Q = BABYLON.Quaternion;
function put(p, x, y, z, sx, sy, sz, ry = 0, col = [1, 1, 1], rx = 0, rz = 0) {
  p.m.push(BABYLON.Matrix.Compose(new V3(sx, sy, sz), Q.RotationYawPitchRoll(ry, rx, rz), new V3(x, y, z)));
  p.c.push(col[0], col[1], col[2], 1);
}
// a part placed relative to an object at (x,y,z) turned by yaw
function part(p, o, dx, dy, dz, sx, sy, sz, col, rx = 0, rz = 0, dry = 0) {
  const k = o.s || 1; dx *= k; dy *= k; dz *= k; sx *= k; sy *= k; sz *= k;
  const v = V3.TransformCoordinates(new V3(dx, dy, dz), BABYLON.Matrix.RotationY(o.yaw));
  put(p, o.x + v.x, o.y + v.y, o.z + v.z, sx, sy, sz, o.yaw + dry, col, rx, rz);
}

// ---------- the board ----------
const SQ3 = Math.sqrt(3), COLS = 62, ROWS = 38;
const X0 = -SQ3 * (COLS - 1) / 2, Z0 = -1.5 * (ROWS - 1) / 2;
const cx = (q, r) => X0 + SQ3 * (q + 0.5 * (r & 1)), cz = (r) => Z0 + 1.5 * r;
const frontZ = (x) => 1.4 * Math.sin(x / 16 + 0.5) + 0.7 * Math.sin(x / 6.5);
const wadiQ = (x) => -15 + 2.5 * Math.sin(x / 9 + 1), wadiD = (x) => 16.5 + 2.5 * Math.sin(x / 11 + 2);
const T = [];
function tileAt(x, z) {
  const px = x - X0, pz = z - Z0;
  const qa = (SQ3 / 3 * px - pz / 3), ra = (2 / 3) * pz;
  let rx = Math.round(qa), rz = Math.round(ra), ry = Math.round(-qa - ra);
  const dx = Math.abs(rx - qa), dz = Math.abs(rz - ra), dy = Math.abs(ry + qa + ra);
  if (dx > dy && dx > dz) rx = -ry - rz; else if (!(dy > dz)) rz = -rx - ry;
  const row = rz, col = rx + (rz - (rz & 1)) / 2;
  return T[row] && T[row][col] || null;
}
const groundY = (x, z) => { const t = tileAt(x, z); return t ? t.h : 0; };

const COL = {
  qSand: hex('#e4c795'), dSand: hex('#e2b07c'), rock: hex('#a06a4a'), rockHi: hex('#b07d5a'),
  wadiQ: hex('#b98c5a'), wadiD: hex('#b8845a'), bleak: hex('#75665a'), torn: hex('#a58f73'), field: hex('#8fa648'),
};
for (let r = 0; r < ROWS; r++) {
  T[r] = [];
  for (let q = 0; q < COLS; q++) {
    const x = cx(q, r), z = cz(r), zf = z - frontZ(x), side = zf < 0 ? 'q' : 'd';
    const t = { q, r, x, z, zf, side, h: 0, type: 'sand' };
    let col;
    const rk = fbm(x * 0.085 + 40, z * 0.085 - 20);
    if (side === 'q') { const n = fbm(x * 0.07, z * 0.07); const lv = Math.max(0, Math.min(3, Math.floor((n - 0.32) * 9))); t.h = lv * 0.2; col = mul(COL.qSand, 0.96 + lv * 0.03); }
    else { const n = fbm(x * 0.045, z * 0.15 + 7); const lv = Math.max(0, Math.min(4, Math.floor((n - 0.3) * 10))); t.h = lv * 0.2; col = mul(COL.dSand, 0.95 + lv * 0.035); }
    if (rk > 0.67) { t.type = 'rock'; t.h = rk > 0.71 ? 1.7 : 1.0; col = rk > 0.7 ? COL.rockHi : COL.rock; }
    const wq = Math.abs(z - wadiQ(x)), wd = Math.abs(z - wadiD(x));
    if ((wq < 0.95 || wd < 0.95) && t.type !== 'rock') { t.type = 'wadi'; t.h = -0.14; col = side === 'q' ? COL.wadiQ : COL.wadiD; }
    else if (wq < 1.9 || wd < 1.9) t.bank = true;
    const rag = (fbm(x * 0.22, z * 0.22) - 0.5) * 3.2; const b = sstep(4.8 + rag, 2.0 + rag * 0.6, Math.abs(zf));
    if (b > 0) {
      if (b > 0.45) { t.type = 'front'; t.h = rnd() < 0.25 ? -0.03 : 0; t.bank = false; }
      col = mix(col, b > 0.8 ? mix(jit(COL.bleak, 0.14), COL.torn, rnd() * 0.35) : COL.torn, Math.min(1, b * 1.15));
    }
    t.col = jit(col, t.type === 'front' ? 0.1 : 0.025);
    T[r][q] = t;
  }
}
const tilesNear = (x, z, rad) => { const out = []; for (const row of T) for (const t of row) if (Math.hypot(t.x - x, t.z - z) < rad) out.push(t); return out; };
const flatten = (x, z, rad, h = 0, tag = 'busy') => tilesNear(x, z, rad).forEach((t) => { if (t.type === 'front') return; t.h = h; t.type = tag; t.bank = false; });

// ---------- features: towns, fields, oil, roads ----------
const ZQ = (x, d) => frontZ(x) - d, ZD = (x, d) => frontZ(x) + d;
const qTown = { x: 22, z: -21.5 }, qOil = { x: -35, z: -21 }, dVill = [{ x: -22, z: 21.5 }, { x: 31, z: 22.5 }];
flatten(qTown.x, qTown.z, 3.2, 0, 'town');
const pivots = [{ x: 13, z: -22.5, r: 2.4 }, { x: 31, z: -23, r: 2.1 }, { x: 25, z: -25.5, r: 1.7 }, { x: 4, z: -21, r: 2.2 }];
pivots.forEach((p) => flatten(p.x, p.z, p.r + 0.8, 0, 'field'));
flatten(qOil.x, qOil.z, 4, 0, 'oil');
dVill.forEach((v) => flatten(v.x, v.z, 2.4, 0, 'town'));

function path(fn, x0, x1, step = 0.5) { const pts = []; for (let x = x0; x <= x1; x += step) pts.push([x, fn(x)]); return pts; }
function line(a, b, step = 0.5) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / step)), pts = []; for (let i = 0; i <= n; i++) pts.push([a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]); return pts; }
const roads = [];
const qMain = path((x) => -9.8 + 0.9 * Math.sin(x / 19), -53, 53);
roads.push({ pts: qMain, w: 0.24, col: hex('#4d4844'), dash: true });
[-30, 5, 33].forEach((x) => roads.push({ pts: line([x, -9.8 + 0.9 * Math.sin(x / 19)], [x + 1, ZQ(x + 1, 2.9)]), w: 0.2, col: hex('#4d4844') }));
roads.push({ pts: line([qTown.x - 1, -9.8 + 0.9 * Math.sin((qTown.x - 1) / 19)], [qTown.x, qTown.z + 2]), w: 0.22, col: hex('#4d4844'), dash: true });
roads.push({ pts: line([qOil.x + 1, -9.8 + 0.9 * Math.sin((qOil.x + 1) / 19)], [qOil.x, qOil.z + 3]), w: 0.2, col: hex('#4d4844') });
const dMain = path((x) => 10 + 1.4 * Math.sin(x / 13), -53, 53, 0.6);
roads.push({ pts: dMain.map(([x, z]) => [x, z + 0.3 * Math.sin(x * 1.3)]), w: 0.15, col: hex('#b48a5c') });
[-14, 17, 40].forEach((x) => roads.push({ pts: line([x, 10 + 1.4 * Math.sin(x / 13)], [x - 1.5, ZD(x - 1.5, 2.9)]), w: 0.13, col: hex('#b48a5c') }));
dVill.forEach((v) => roads.push({ pts: line([v.x + 1, 10 + 1.4 * Math.sin((v.x + 1) / 13)], [v.x, v.z - 1.5]), w: 0.13, col: hex('#b48a5c') }));
roads.forEach((rd) => rd.pts.forEach(([x, z]) => tilesNear(x, z, 1.05).forEach((t) => { if (t.type === 'front' || t.type === 'wadi') return; if (Math.hypot(t.x - x, t.z - z) < 1.05) { t.h = Math.min(t.h, 0); if (t.type === 'rock' || t.type === 'sand') t.type = 'road'; t.col = t.type === 'road' ? mix(t.col, t.side === 'q' ? COL.qSand : COL.dSand, 0.7) : t.col; } })));

// tiles
const props = [];
for (const row of T) for (const t of row) put(HEX, t.x, -0.6, t.z, 1, t.h + 0.6, 1, 0, t.col);
// the table the board stands on
{ const w = SQ3 * COLS + 1.5, d = 1.5 * ROWS + 1.5; const pl = MB.CreateBox('plinth', { width: w, depth: d, height: 1.4 }, scene); pl.position.y = -1.15; const pm = new BABYLON.StandardMaterial('pm', scene); pm.diffuseColor = C3.FromHexString('#4a3424'); pm.specularColor = new C3(0.05, 0.04, 0.03); pl.material = pm; pl.receiveShadows = true;
  const tb = MB.CreateBox('table', { width: 400, depth: 400, height: 0.5 }, scene); tb.position.y = -2.1; const tm = new BABYLON.StandardMaterial('tm', scene); tm.diffuseColor = C3.FromHexString('#2a1f19'); tm.specularColor = new C3(0, 0, 0); tb.material = tm; tb.receiveShadows = true; }

// roads
roads.forEach((rd) => {
  for (let i = 1; i < rd.pts.length; i++) {
    const [ax, az] = rd.pts[i - 1], [bx, bz] = rd.pts[i];
    if (Math.abs(ax) > 53 || Math.abs(bx) > 53) continue;
    const mx = (ax + bx) / 2, mz = (az + bz) / 2, L = Math.hypot(bx - ax, bz - az), ry = Math.atan2(-(bz - az), bx - ax);
    const y = groundY(mx, mz) + 0.004;
    put(BOX, mx, y, mz, L + rd.w * 0.6, 0.012, rd.w, ry, jit(rd.col, 0.04));
    if (rd.dash && i % 2) put(BOX, mx, y + 0.012, mz, L * 0.4, 0.004, 0.03, ry, hex('#d9cfba'));
  }
});

// ---------- props on tiles ----------
const scrubQ = hex('#7f8a45'), scrubD = hex('#8c8748'), boulder = hex('#8d6b55');
function palm(x, z, s = 2.3) {
  const y = groundY(x, z), lean = (rnd() - 0.5) * 0.25, h = (0.32 + rnd() * 0.12) * s, yaw = rnd() * 6.28;
  const o = { x, y, z, yaw };
  part(CYL, o, 0, 0, 0, 0.028 * s, h, 0.028 * s, hex('#7a5a3c'), 0, lean);
  const tx = -Math.sin(lean) * h;
  for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + rnd() * 0.3; put(BOX, x + Math.cos(a + yaw) * 0.07 * s + tx, y + h - 0.02, z + Math.sin(a + yaw) * 0.07 * s, 0.17 * s, 0.012, 0.045 * s, -(a + yaw), jit(hex('#4f7a32'), 0.2), 0, -0.45); }
}
function house(x, z, q) {
  const y = groundY(x, z), w = 0.28 + rnd() * 0.22, d = 0.26 + rnd() * 0.2, h = 0.15 + rnd() * 0.15, yaw = Math.round(rnd() * 3) * Math.PI / 2 + 0.1;
  const c = q ? (rnd() < 0.5 ? hex('#f1ebe0') : hex('#e5d5b7')) : (rnd() < 0.6 ? hex('#c4996b') : hex('#b48a60'));
  put(BOX, x, y, z, w, h, d, yaw, jit(c, 0.06));
  put(BOX, x, y + h, z, w + 0.025, 0.025, d + 0.025, yaw, mul(c, 0.86));
  if (q && rnd() < 0.3) put(BOX, x + 0.02, y + h, z, w * 0.4, h * 0.6, d * 0.45, yaw, jit(c, 0.05));
}
for (const row of T) for (const t of row) {
  const n = t.type === 'front' ? 14 : t.type === 'field' || t.type === 'town' ? 0 : 3;
  for (let i = 0; i < n; i++) { const x = t.x + (rnd() - 0.5) * 1.5, z = t.z + (rnd() - 0.5) * 1.3; if (tileAt(x, z) !== t) continue; const s = 0.02 + rnd() * 0.035; put(ICO, x, t.h, z, s, s * 0.55, s, rnd() * 6, mul(t.col, 0.78 + rnd() * 0.15)); }
}
for (const row of T) for (const t of row) {
  const r = () => [t.x + (rnd() - 0.5) * 1.3, t.z + (rnd() - 0.5) * 1.1];
  if (t.type === 'rock') { const n = 2 + Math.floor(rnd() * 3); for (let i = 0; i < n; i++) { const [x, z] = r(); const s = 0.25 + rnd() * 0.35; put(ICO, x, t.h + s * 0.15, z, s * 1.3, s * 0.8, s, rnd() * 6, jit(boulder, 0.2)); } }
  if (t.type === 'sand' || t.type === 'road') {
    const pScrub = t.side === 'q' ? 0.06 : 0.16, pRock = t.side === 'q' ? 0.04 : 0.06;
    if (rnd() < pScrub) { const n = 1 + Math.floor(rnd() * (t.side === 'q' ? 2 : 4)); for (let i = 0; i < n; i++) { const [x, z] = r(); const s = 0.12 + rnd() * 0.12; put(ICO, x, t.h + s * 0.25, z, s, s * 0.7, s, rnd() * 6, jit(t.side === 'q' ? scrubQ : scrubD, 0.2)); } }
    if (rnd() < pRock) { const [x, z] = r(); const s = 0.14 + rnd() * 0.2; put(ICO, x, t.h + s * 0.1, z, s * 1.2, s * 0.7, s, rnd() * 6, jit(boulder, 0.2)); }
  }
  if (t.type === 'wadi') {
    for (let i = 0; i < 5; i++) { const [x, z] = r(); const s = 0.03 + rnd() * 0.04; put(ICO, x, t.h + 0.005, z, s, s * 0.5, s, rnd() * 6, jit(hex('#b39270'), 0.15)); }
    if (rnd() < 0.55) { const [x, z] = r(); const s = 0.06 + rnd() * 0.05; put(ICO, x, t.h + 0.02, z, s, s * 0.7, s, 0, jit(hex('#6f8a3c'), 0.2)); }
  }
  if (t.bank && (t.type === 'sand' || t.type === 'road')) {
    const n = t.side === 'q' ? (rnd() < 0.5 ? 1 + Math.floor(rnd() * 2) : 0) : (rnd() < 0.3 ? 1 : 0);
    for (let i = 0; i < n; i++) { const [x, z] = r(); palm(x, z); }
  }
}
// Qasr town and villages
for (let i = 0; i < 24; i++) { const a = rnd() * 6.28, d = Math.sqrt(rnd()) * 2.7; const x = qTown.x + Math.cos(a) * d * 1.2, z = qTown.z + Math.sin(a) * d * 0.9; if (tileAt(x, z)?.type === 'town') house(x, z, true); }
for (let i = 0; i < 10; i++) palm(qTown.x + (rnd() - 0.5) * 5, qTown.z + (rnd() - 0.5) * 4, 2.1);
dVill.forEach((v) => {
  for (let i = 0; i < 9; i++) { const a = rnd() * 6.28, d = Math.sqrt(rnd()) * 1.8; house(v.x + Math.cos(a) * d, v.z + Math.sin(a) * d * 0.8, false); }
  for (let i = 0; i < 7; i++) { const x = v.x + (rnd() - 0.5) * 4.5, z = v.z + (rnd() - 0.5) * 3.4; put(TENT, x, groundY(x, z), z, 0.42, 0.26, 0.34, rnd() * 3, jit(hex('#d9c6a0'), 0.1)); }
});
// center-pivot fields: money in the desert
pivots.forEach((p) => {
  put(DISC, p.x, 0.003, p.z, p.r * 2, 1, p.r * 2, 0, hex('#87a043'));
  for (let k = 1; k < 4; k++) put(RIM, p.x, 0.004, p.z, p.r * 2 * k / 4, 0.02, p.r * 2 * k / 4, 0, hex('#7a933c'));
  const a = rnd() * 6.28;
  put(BOX, p.x + Math.cos(a) * p.r / 2, 0.05, p.z + Math.sin(a) * p.r / 2, p.r, 0.02, 0.025, -a, hex('#d8d8d0'));
  for (let k = 0; k <= 4; k++) put(BOX, p.x + Math.cos(a) * p.r * k / 4, 0, p.z + Math.sin(a) * p.r * k / 4, 0.03, 0.06, 0.03, -a, hex('#9a9a92'));
});
// oil field: pumpjacks, tanks, pipes and a fence
{
  const o = qOil;
  for (let i = 0; i < 9; i++) {
    const x = o.x + (i % 3 - 1) * 2.1 + (rnd() - 0.5) * 0.5, z = o.z + (Math.floor(i / 3) - 1) * 1.8 + (rnd() - 0.5) * 0.4, y = groundY(x, z);
    const P = { x, y, z, yaw: 0.4 + rnd() * 0.3, s: 2.2 };
    part(BOX, P, 0, 0, 0, 0.36, 0.03, 0.1, hex('#6c6a66'));
    part(BOX, P, -0.02, 0.03, 0.03, 0.025, 0.16, 0.025, hex('#3f3d3a'), 0, 0.15);
    part(BOX, P, -0.02, 0.03, -0.03, 0.025, 0.16, 0.025, hex('#3f3d3a'), 0, 0.15);
    part(BOX, P, 0, 0.18, 0, 0.36, 0.035, 0.04, hex('#d8a23a'), 0, -0.18 + rnd() * 0.36);
    part(BOX, P, 0.17, 0.12, 0, 0.05, 0.1, 0.06, hex('#3f3d3a'));
    part(BOX, P, -0.15, 0.03, 0, 0.08, 0.06, 0.06, hex('#5c5a56'));
  }
  for (let i = 0; i < 4; i++) { const x = o.x + 3.6, z = o.z - 1.5 + i * 0.95, y = groundY(x, z); put(CYL, x, y, z, 0.85, 0.6, 0.85, 0, hex('#eeeeea')); put(CYL, x, y + 0.38, z, 0.86, 0.09, 0.86, 0, hex('#1f9b93')); }
  for (let i = 0; i < 3; i++) { const z = o.z - 1.8 + i * 1.8; put(BOX, o.x + 1.1, groundY(o.x, z) + 0.03, z, 4.6, 0.025, 0.025, 0, hex('#8f8c86')); }
  const fx0 = o.x - 3.4, fx1 = o.x + 4.4, fz0 = o.z - 3, fz1 = o.z + 2.7;
  const fence = (a, b) => line(a, b, 0.28).forEach(([x, z]) => put(BOX, x, groundY(x, z), z, 0.015, 0.07, 0.015, 0, hex('#5b5954')));
  fence([fx0, fz0], [fx1, fz0]); fence([fx1, fz0], [fx1, fz1]); fence([fx1, fz1], [fx0, fz1]); fence([fx0, fz1], [fx0, fz0]);
}

// ---------- the front ----------
const bagCol = hex('#b5a07e'), cutCol = hex('#3a2d24'), cutDeep = hex('#1f1812'), wireCol = hex('#2c241e');
function strip(a, b, w, col, y = 0.006, hgt = 0.01) {
  const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-4) return;
  put(BOX, mx, groundY(mx, mz) + y, mz, L + w, hgt, w, Math.atan2(-(b[1] - a[1]), b[0] - a[0]), col);
}
function bags(a, b, off, layers, sign) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-4) return;
  const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L; let nx = -uz, nz = ux; if (nz * sign < 0 && Math.abs(nz) > 0.1) { nx = -nx; nz = -nz; }
  const ry = Math.atan2(-uz, ux);
  [off, -off * 0.8].forEach((o, side) => {
    const ly = side ? Math.max(1, layers - 1) : layers;
    for (let s = 0; s < L; s += 0.07) for (let k = 0; k < ly; k++) {
      const x = a[0] + ux * (s + (k % 2) * 0.035) + nx * o, z = a[1] + uz * (s + (k % 2) * 0.035) + nz * o;
      put(BOX, x + (rnd() - 0.5) * 0.01, groundY(x, z) + k * 0.026, z + (rnd() - 0.5) * 0.01, 0.066, 0.028, 0.04, ry + (rnd() - 0.5) * 0.25, jit(bagCol, 0.16));
    }
  });
}
function trench(pts, sign, main) {
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i]; if (Math.abs(a[0]) > 52.5 || Math.abs(b[0]) > 52.5 || Math.abs(a[1]) > 27 || Math.abs(b[1]) > 27) continue;
    strip(a, b, main ? 0.17 : 0.12, cutCol, 0.004);
    if (main) strip(a, b, 0.09, cutDeep, 0.007);
    bags(a, b, main ? 0.13 : 0.1, main ? 2 : 1, -sign);
  }
}
const lines = {};
[-1, 1].forEach((sign) => {
  const pts = []; let x = -54, i = 0;
  while (x < 54) {
    const len = 0.4 + 0.45 * rnd(), off = (i % 2 ? 1 : -1) * (0.13 + 0.12 * rnd());
    const zf = sign * 1.45 + off + 0.28 * Math.sin(x / 3.3 + sign) + 0.15 * Math.sin(x * 1.7);
    pts.push([x, frontZ(x) + zf], [x + len, frontZ(x + len) + zf]); x += len; i++;
  }
  lines[sign] = pts; trench(pts, sign, true);
  // communication trenches back to the rear, with dugouts
  for (let xc = -50 + rnd() * 4; xc < 52; xc += 6 + rnd() * 6) {
    const cp = []; let z = frontZ(xc) + sign * 1.6, xx = xc;
    for (let k = 0; k < 9; k++) { cp.push([xx, z]); z += sign * (0.35 + rnd() * 0.25); xx += (k % 2 ? 1 : -1) * (0.18 + rnd() * 0.15); }
    trench(cp, sign, false);
    const [dx, dz] = cp[3 + Math.floor(rnd() * 4)]; put(BOX, dx + 0.15, groundY(dx, dz), dz, 0.18, 0.04, 0.14, 0, hex('#5a4a3b'));
  }
  // wire in front of each line
  const posts = []; for (let x = -52.5; x < 52.5; x += 0.3 + rnd() * 0.08) { const z = frontZ(x) + sign * (0.85 + 0.12 * Math.sin(x * 0.9)); posts.push([x, z]); put(BOX, x, groundY(x, z), z, 0.012, 0.075, 0.012, 0, wireCol); }
  for (let k = 1; k < posts.length; k++) { const a = posts[k - 1], b = posts[k]; const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, L = Math.hypot(b[0] - a[0], b[1] - a[1]), ry = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
    put(BOX, mx, groundY(mx, mz) + 0.06, mz, L, 0.005, 0.005, ry, wireCol); put(BOX, mx, groundY(mx, mz) + 0.035, mz, L * 1.05, 0.005, 0.005, ry, wireCol, 0, 0.22); put(BOX, mx, groundY(mx, mz) + 0.035, mz, L * 1.05, 0.005, 0.005, ry, wireCol, 0, -0.22); }
});
// craters and scorch marks
function crater(x, z, r) {
  const t = tileAt(x, z); if (!t || t.type === 'wadi') return; const y = t.h;
  put(DISC, x, y + 0.003 + rnd() * 0.001, z, r * 2.6, 1, r * 2.6, 0, mix(t.col, hex('#4a3f36'), 0.3));
  put(DISC, x, y + 0.005 + rnd() * 0.001, z, r * 1.5, 1, r * 1.5, 0, mix(t.col, jit(hex('#2e251f'), 0.15), 0.8));
  for (let k = 0; k < 3; k++) { const a = rnd() * 6.28, d = r * (1.3 + rnd() * 0.5); put(ICO, x + Math.cos(a) * d, y, z + Math.sin(a) * d, r * 0.35, r * 0.2, r * 0.3, a, mul(t.col, 0.85)); }
}
for (let i = 0; i < 260; i++) { const x = (rnd() - 0.5) * 105, z = frontZ(x) + (rnd() - 0.5) * 3.6; const r = 0.25 + rnd() * 0.6; const t = tileAt(x, z); if (t) put(DISC, x, t.h + 0.0015 + i * 0.000003, z, r * 2, 1, r * 1.6, rnd() * 3, jit(hex('#5e544b'), 0.12)); }
for (let i = 0; i < 1700; i++) {
  const x = (rnd() - 0.5) * 105, u = rnd();
  const zf = u < 0.62 ? (rnd() - 0.5) * 2.4 : u < 0.9 ? (rnd() < 0.5 ? -1 : 1) * (1.2 + rnd() * 2.4) : (rnd() < 0.5 ? -1 : 1) * (3.5 + rnd() * 7);
  crater(x, frontZ(x) + zf, 0.05 + Math.pow(rnd(), 2) * 0.24);
}
for (let i = 0; i < 18; i++) { const x = (rnd() - 0.5) * 100, z = frontZ(x) + (rnd() - 0.5) * 1.6, y = groundY(x, z); put(BOX, x, y, z, 0.45, 0.14, 0.24, rnd() * 6, hex('#2f2a26'), 0, (rnd() - 0.5) * 0.4); }

// ---------- placeholder pieces ----------
const QC = hex('#1f9e95'), DC = hex('#6e7d34'), DR = hex('#b0582e'), steel = hex('#5b6164'), wall = hex('#ded0b2');
const PS = 3.4;
function ring(x, z, rad, n) { for (let k = 0; k < n; k++) { const a = k / n * 6.28; if (a > 1.2 && a < 1.9) continue; const px = x + Math.cos(a) * rad, pz = z + Math.sin(a) * rad; for (let l = 0; l < 2; l++) put(BOX, px, groundY(px, pz) + l * 0.026, pz, 0.066, 0.028, 0.04, -a + Math.PI / 2, jit(bagCol, 0.15)); } }
function battery(x, z, side) {
  const y = groundY(x, z), yaw = side === 'q' ? 0 : Math.PI, c = side === 'q' ? QC : DC, o = { x, y, z, yaw , s: PS };
  part(BOX, o, 0, 0.05, -0.05, 0.22, 0.06, 0.34, c);
  part(CYL, o, 0, 0.1, 0.02, 0.045, 0.32, 0.045, steel, Math.PI / 2 - 0.45);
  part(BOX, o, 0, 0.08, 0.05, 0.26, 0.12, 0.03, c, -0.15);
  part(CYL, o, 0.14, 0.06, -0.02, 0.13, 0.035, 0.13, hex('#33302c'), 0, Math.PI / 2);
  part(CYL, o, -0.14, 0.06, -0.02, 0.13, 0.035, 0.13, hex('#33302c'), 0, Math.PI / 2);
  part(BOX, o, 0.05, 0, -0.32, 0.03, 0.03, 0.3, c, 0, 0, 0.25); part(BOX, o, -0.05, 0, -0.32, 0.03, 0.03, 0.3, c, 0, 0, -0.25);
  for (let k = 0; k < 3; k++) part(BOX, o, 0.3, 0, -0.15 + k * 0.08, 0.07, 0.05, 0.06, hex('#7a6a48'));
  ring(x, z, 0.5 * PS, 56);
}
function barracks(x, z, side) {
  const y = groundY(x, z), c = side === 'q' ? QC : DR, o = { x, y, z, yaw: (rnd() - 0.5) * 0.3 , s: PS };
  [[-0.2, 0], [0.24, 0.05]].forEach(([dx, dz], k) => { part(BOX, o, dx, 0, dz, k ? 0.3 : 0.4, 0.13, 0.22, wall); part(WEDGE, o, dx, 0.13, dz, k ? 0.33 : 0.43, 0.13, 0.26, c); });
  part(BOX, o, 0.05, 0, 0.32, 0.012, 0.36, 0.012, hex('#3b332d'));
  part(BOX, o, 0.12, 0.29, 0.32, 0.13, 0.07, 0.006, c);
}
function depot(x, z, side, burning) {
  const y = groundY(x, z), c = side === 'q' ? QC : DR, o = { x, y, z, yaw: 0 , s: PS };
  [[-0.18, -0.08], [0.06, 0.1], [0.24, -0.12]].forEach(([dx, dz], k) => {
    part(CYL, o, dx, 0, dz, 0.2, 0.17, 0.2, burning ? hex('#3a332e') : hex('#e4e4de'));
    if (!burning) part(CYL, o, dx, 0.1, dz, 0.205, 0.035, 0.205, c);
  });
  for (let k = 0; k < 4; k++) part(BOX, o, -0.35 + (k % 2) * 0.09, 0, 0.2 + Math.floor(k / 2) * 0.08, 0.08, 0.06, 0.07, burning ? hex('#2f2924') : hex('#8a7552'));
}
const pieces = { q: [], d: [] };
[-26, 4].forEach((x) => { battery(x, ZQ(x, 6.5), 'q'); pieces.q.push([x, ZQ(x, 6.5)]); });
[-36, 14].forEach((x) => battery(x, ZD(x, 6.8), 'd'));
[-40, -14, 12, 36].forEach((x) => { barracks(x, ZQ(x, 4.3), 'q'); barracks(x + 5, ZD(x + 5, 4.4), 'd'); });
[-20, 18, 42].forEach((x) => depot(x, ZQ(x, 12.5), 'q'));
[-28, 10, 40].forEach((x) => depot(x, ZD(x, 12), 'd', x === 10));

// ---------- smoke, fire, shell ----------
const smokeMat = new BABYLON.StandardMaterial('sm', scene); smokeMat.diffuseColor = new C3(1, 1, 1); smokeMat.specularColor = new C3(0, 0, 0); smokeMat.alpha = 0.6; smokeMat.emissiveColor = new C3(0.15, 0.14, 0.13);
const SMOKE = proto(MB.CreateIcoSphere('smoke', { radius: 0.5, subdivisions: 2 }, scene), smokeMat, false);
const fireMat = new BABYLON.StandardMaterial('fm', scene); fireMat.disableLighting = true; fireMat.emissiveColor = new C3(1, 1, 1);
const FIRE = proto(base0(MB.CreateCylinder('fire', { height: 1, diameterTop: 0, diameterBottom: 1, tessellation: 7 }, scene)), fireMat, false);
function column(x, z, n, dark, scale = 1) {
  const y = groundY(x, z);
  for (let j = 0; j < n; j++) { const s = (0.12 + j * 0.07) * scale; put(SMOKE, x + j * j * 0.012 * scale + j * 0.05 * scale, y + 0.1 * scale + j * 0.17 * scale, z + j * 0.02, s * 1.2, s, s, rnd() * 6, dark && j < 4 ? hex('#2b2521') : mul(hex('#77706a'), 1 + j * 0.03)); }
}
{ const x = 10, z = ZD(10, 12), y = groundY(x, z);
  [[-0.18, -0.08], [0.06, 0.1], [0.24, -0.12]].forEach(([dx, dz]) => { put(FIRE, x + dx, y + 0.16, z + dz, 0.16, 0.34 + rnd() * 0.15, 0.16, 0, hex('#ff7a1c')); put(FIRE, x + dx, y + 0.16, z + dz, 0.09, 0.2, 0.09, 0, hex('#ffd45a')); });
  column(x, z, 16, true, 1.3); }
for (let i = 0; i < 7; i++) { const x = (rnd() - 0.5) * 90, z = frontZ(x) + (rnd() - 0.5) * 2; column(x, z, 6, false, 0.7); }
column(pieces.q[1][0] + 0.4, pieces.q[1][1] + 0.3, 4, false, 0.4);

let shellMesh = null;
if (SHOT === 'shell') {
  const [bx, bz] = pieces.q[1], tx = 10, tz = ZD(10, 12), H = 4.2, t1 = 0.6;
  const arc = (t) => new V3(bx + (tx - bx) * t, 0.25 + 4 * H * t * (1 - t), bz + (tz - bz) * t);
  const pts = []; for (let t = 0; t <= t1; t += 0.02) pts.push(arc(t));
  const trail = MB.CreateTube('trail', { path: pts, radius: 0.025, tessellation: 8 }, scene);
  const trm = new BABYLON.StandardMaterial('trm', scene); trm.disableLighting = true; trm.emissiveColor = new C3(1, 0.92, 0.75); trm.alpha = 0.35; trail.material = trm;
  shellMesh = MB.CreateSphere('shell', { diameter: 0.11, segments: 8 }, scene); shellMesh.position = arc(t1);
  const shm = new BABYLON.StandardMaterial('shm', scene); shm.disableLighting = true; shm.emissiveColor = new C3(1, 0.95, 0.8); shellMesh.material = shm;
  column(bx, bz + 0.3, 5, false, 0.5);
}

// ---------- finish instances ----------
// time of day: the sun's direction, colour and strength, the sky's light, the backdrop
const TOD = {
  day: { dir: [0.62, -0.62, 0.48], sun: '#fff6ea', si: 2.2, sky: '#d2e2ff', gnd: '#8a6a4c', ki: 0.6, bg: [0.11, 0.085, 0.075], exp: 1.0, fire: 1 },
  dusk: { dir: [0.9, -0.22, 0.38], sun: '#ff9a52', si: 2.0, sky: '#8f86b8', gnd: '#5a3c34', ki: 0.42, bg: [0.09, 0.06, 0.07], exp: 1.05, fire: 1.6 },
  night: { dir: [-0.35, -0.75, 0.55], sun: '#7f9cd8', si: 0.55, sky: '#41507a', gnd: '#1c1a22', ki: 0.32, bg: [0.03, 0.035, 0.05], exp: 1.15, fire: 2.6 },
}[TIME];
scene.clearColor = new BABYLON.Color4(...TOD.bg, 1);
const sun = new BABYLON.DirectionalLight('sun', new V3(...TOD.dir).normalize(), scene);
sun.intensity = TOD.si; sun.diffuse = C3.FromHexString(TOD.sun);
const sky = new BABYLON.HemisphericLight('sky', new V3(0, 1, 0), scene);
sky.intensity = TOD.ki; sky.diffuse = C3.FromHexString(TOD.sky); sky.groundColor = C3.FromHexString(TOD.gnd); sky.specular = new C3(0, 0, 0);
// at dusk and night the fires light the ground around them
if (TIME !== 'day') {
  const fx = 10, fz = ZD(10, 12);
  const pl = new BABYLON.PointLight('fireLight', new V3(fx, groundY(fx, fz) + 0.9, fz), scene); pl.diffuse = C3.FromHexString('#ff8a2a'); pl.intensity = 6 * TOD.fire; pl.range = 9; pl.specular = new C3(0, 0, 0);
  const [bx, bz] = pieces.q[1]; const fl = new BABYLON.PointLight('flash', new V3(bx, groundY(bx, bz) + 0.8, bz + 0.6), scene); fl.diffuse = C3.FromHexString('#ffd28a'); fl.intensity = 1.6 * TOD.fire; fl.range = 3.5; fl.specular = new C3(0, 0, 0);
  put(FIRE, bx, groundY(bx, bz) + 0.55, bz + 0.75, 0.35, 0.5, 0.35, 0, hex('#ffe08a'), -1.0);
  mat.maxSimultaneousLights = 6;
}
const sg = new BABYLON.ShadowGenerator(4096, sun);
sg.usePercentageCloserFiltering = true; sg.filteringQuality = BABYLON.ShadowGenerator.QUALITY_HIGH; sg.bias = 0.00004; sg.normalBias = 0.004; sg.darkness = 0.25;
for (const p of protos) {
  if (!p.m.length) { p.mesh.setEnabled(false); continue; }
  const buf = new Float32Array(p.m.length * 16); p.m.forEach((m, i) => m.copyToArray(buf, i * 16));
  p.mesh.thinInstanceSetBuffer('matrix', buf, 16, true);
  p.mesh.thinInstanceSetBuffer('color', new Float32Array(p.c), 4, true);
  if (p.caster) sg.addShadowCaster(p.mesh);
}
const glow = new BABYLON.GlowLayer('glow', scene, { mainTextureSamples: 1, blurKernelSize: 48 }); glow.intensity = 0.9 * TOD.fire;
glow.addIncludedOnlyMesh(FIRE.mesh); if (shellMesh) glow.addIncludedOnlyMesh(shellMesh);

// ---------- shots ----------
const yaw = -Math.PI / 2 - 0.3;
const SHOTS = {
  wide: { t: [0, 0, -1], a: yaw, b: 0.82, r: 122, fov: 0.42, fl: 260, fs: 1.6, ao: 1.4, sh: 70, cap: '1 · The whole front, zoomed out', note: 'About 2,300 tiles of 150 m. Pieces and props drawn 3–4× true size. The front cuts through the sunny sectors in greys.' },
  mid: { t: [8, 0, -1], a: yaw, b: 0.9, r: 30, fov: 0.42, fl: 110, fs: 1.4, ao: 0.4, sh: 18, cap: '2 · One sector, medium zoom', note: 'Terraces in sand, cliffs at rock, palms along the dry river, the trench lines, an enemy depot burning.' },
  close: { t: [5, 0, frontZ(5) - 1.2], a: yaw, b: 1.0, r: 5.5, fov: 0.42, fl: 50, fs: 1.2, ao: 0.12, sh: 5, cap: '3 · The trenches, close up', note: 'Sandbagged fire bays, wire, craters in no man’s land; the enemy line beyond.' },
  shell: { cap: '4 · From the shell camera', note: 'Following a shell from a Qasr battery to the burning depot. The world is 3D, so any angle works.', fov: 0.6, fl: 50, fs: 2.8, ao: 0.4, sh: 24 },
};
const S = SHOTS[SHOT];
let cam;
if (SHOT === 'shell') {
  const [bx, bz] = pieces.q[1], tx = 10, tz = ZD(10, 12);
  const dx = bx - tx, dz = bz - tz, d = Math.hypot(dx, dz);
  cam = new BABYLON.ArcRotateCamera('cam', Math.atan2(dz, dx) + 0.22, 1.2, d * 0.78, new V3(tx, 0.6, tz), scene);
  S.t = [tx, 0, tz]; S.r = d * 0.78;
} else {
  cam = new BABYLON.ArcRotateCamera('cam', S.a, S.b, S.r, new V3(...S.t), scene);
}
cam.fov = S.fov; cam.minZ = 0.3; cam.maxZ = 500;
sun.autoUpdateExtends = false;
sun.position = new V3(S.t[0], 0, S.t[2]).subtract(sun.direction.scale(120));
sun.orthoLeft = -S.sh; sun.orthoRight = S.sh; sun.orthoTop = S.sh; sun.orthoBottom = -S.sh; sun.shadowMinZ = 80; sun.shadowMaxZ = 170;

const ssao = new BABYLON.SSAO2RenderingPipeline('ssao', scene, { ssaoRatio: 0.75, blurRatio: 1 }, [cam], true);
ssao.radius = S.ao; ssao.totalStrength = 1.1; ssao.base = 0.15; ssao.samples = 16; ssao.maxZ = 400; ssao.expensiveBlur = true;
const pp = new BABYLON.DefaultRenderingPipeline('pp', true, scene, [cam]);
pp.samples = 4;
pp.depthOfFieldEnabled = true; pp.depthOfFieldBlurLevel = BABYLON.DepthOfFieldEffectBlurLevel.High;
pp.depthOfField.focusDistance = S.r * 1000; pp.depthOfField.focalLength = S.fl; pp.depthOfField.fStop = S.fs;
pp.imageProcessingEnabled = true; pp.imageProcessing.contrast = 1.3; pp.imageProcessing.exposure = TOD.exp;
pp.imageProcessing.toneMappingEnabled = false; pp.imageProcessing.toneMappingType = BABYLON.ImageProcessingConfiguration.TONEMAPPING_ACES;
pp.imageProcessing.vignetteEnabled = true; pp.imageProcessing.vignetteWeight = 2.2; pp.imageProcessing.vignetteColor = new BABYLON.Color4(0.1, 0.06, 0.04, 0);
pp.sharpenEnabled = true; pp.sharpen.edgeAmount = 0.2;

if (TIME !== 'day') { S.cap = S.cap.replace(/^(\d) · .*/, '$1 · ' + (TIME === 'dusk' ? 'Dusk' : 'Night')); S.note = TIME === 'dusk' ? 'The same scene late in the day: a low orange sun, long shadows, fires starting to show.' : 'Moonlight, and the front lit by its fires and a battery’s muzzle flash. Firing at night gives a battery away.'; }
document.getElementById('capT').textContent = S.cap; document.getElementById('capN').textContent = S.note;
window.__stats = { tiles: ROWS * COLS, instances: protos.reduce((n, p) => n + p.m.length, 0) };
scene.executeWhenReady(() => { let n = 0; engine.runRenderLoop(() => { scene.render(); if (++n === 6) { engine.stopRenderLoop(); window.__done = true; } }); });
window.addEventListener('error', (e) => { window.__err = String(e.message); });
