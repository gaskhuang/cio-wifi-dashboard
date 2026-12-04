// 3D 封包流向圖：AP → Alta 交換器 → MikroTik RB4011 → HiNet / 5G
// 資料來自頁面內的 <script id="flow-data">，每次頁面自動更新後重新讀取。
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const host = document.createElement('div');
host.className = 'flow3d';
const legend = document.createElement('div');
legend.className = 'flow3d-legend';
legend.innerHTML = '<div><span><i class="up"></i>橘色點：上行封包（用戶 → 網際網路）</span><span><i class="down"></i>藍色點：下行封包（網際網路 → 用戶）</span></div>'
  + '<div><span>AP 外圈依人數變色：</span><span><i class="ok"></i>35 人以下</span><span><i class="warn"></i>超過 35 人</span><span><i class="crit"></i>超過 50 人</span></div>'
  + '<div class="hint">拖曳旋轉 · 滾輪縮放</div>';
host.appendChild(legend);

function cssVar(n, fb) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  return v || fb;
}
let C = {};
function readColors() {
  C = {
    ok: cssVar('--ok', '#2E8B62'), warn: cssVar('--warn', '#C07A16'), crit: cssVar('--crit', '#C0392F'),
    accent: cssVar('--accent', '#4B4FA6'), info: cssVar('--info', '#4B6EA9'), ink: cssVar('--ink', '#1B1F27'),
    ink3: cssVar('--ink3', '#8B93A3'), line: cssVar('--line', '#E1E4EA'), panel: cssVar('--panel', '#FFFFFF'),
  };
}
readColors();

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
} catch (e) {
  host.innerHTML = '<div class="flow3d-fallback">這台裝置的瀏覽器不支援 3D 顯示</div>';
}

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, 2, 0.1, 200);
camera.position.set(0, 11, 19.5);
let labelR, controls;

if (renderer) {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  host.appendChild(renderer.domElement);
  labelR = new CSS2DRenderer();
  labelR.domElement.className = 'flow3d-labels';
  host.appendChild(labelR.domElement);
  controls = new OrbitControls(camera, labelR.domElement);
  controls.enableDamping = true;
  controls.autoRotate = !reduce;
  controls.autoRotateSpeed = 0.5;
  controls.maxPolarAngle = Math.PI * 0.47;
  controls.minDistance = 8;
  controls.maxDistance = 32;
  controls.target.set(0, 1, 1.2);
  controls.addEventListener('start', () => { controls.autoRotate = false; });

  scene.add(new THREE.HemisphereLight(0xffffff, 0x556677, 1.15));
  const dl = new THREE.DirectionalLight(0xffffff, 1.1);
  dl.position.set(6, 12, 8);
  scene.add(dl);
  const grid = new THREE.GridHelper(32, 32, C.ink3, C.ink3);
  grid.material.transparent = true;
  grid.material.opacity = 0.14;
  scene.add(grid);
}

function label(html, cls) {
  const d = document.createElement('div');
  d.className = 'f3l' + (cls ? ' ' + cls : '');
  d.innerHTML = html;
  return new CSS2DObject(d);
}
const IMG = window.FLOW_IMG || {};
const texLoader = new THREE.TextureLoader();
function imgSprite(src, w, h) {
  const t = texLoader.load(src);
  t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true }));
  sp.scale.set(w, h, 1);
  return sp;
}
const mat = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.1, ...opts });

// ---- 固定的設備：交換器、路由器、兩條對外線路 ----
const POS = {
  sw: new THREE.Vector3(0, 0.35, -1.2),
  mt: new THREE.Vector3(0, 0.35, 3.2),
  hinet: new THREE.Vector3(-4.2, 1.3, 7.4),
  g5: new THREE.Vector3(4.2, 0.7, 7.4),
};
const statics = new THREE.Group();
scene.add(statics);

const swBox = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.38, 1.3), mat(0x5a6478));
swBox.add(new THREE.LineSegments(new THREE.EdgesGeometry(swBox.geometry), new THREE.LineBasicMaterial({ color: 0xaab4c8 })));
swBox.position.copy(POS.sw);
statics.add(swBox);
const swLabel = label('');
swLabel.position.set(0, 0.75, 0);
swBox.add(swLabel);
const portLeds = new THREE.Group();
swBox.add(portLeds);

const mtBox = new THREE.Mesh(new THREE.BoxGeometry(3, 0.42, 1.2), mat(0x6a5a78));
mtBox.add(new THREE.LineSegments(new THREE.EdgesGeometry(mtBox.geometry), new THREE.LineBasicMaterial({ color: 0xc4b4d8 })));
mtBox.position.copy(POS.mt);
statics.add(mtBox);
if (IMG.rb4011) {
  mtBox.visible = false;
  const rbImg = imgSprite(IMG.rb4011, 3.4, 3.4 * 177 / 285);
  rbImg.position.copy(POS.mt).add(new THREE.Vector3(0, 0.6, 0));
  statics.add(rbImg);
}
const mtLabel = label('');
mtLabel.position.set(IMG.rb4011 ? 3.4 : 0, IMG.rb4011 ? 0.6 : 0.8, 0);
mtBox.add(mtLabel);

const cloud = new THREE.Group();
[[0, 0, 0, 0.75], [-0.7, -0.15, 0.1, 0.55], [0.7, -0.15, 0, 0.6], [0.25, 0.35, -0.1, 0.5]].forEach(([x, y, z, r]) => {
  const s = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), mat(0xdfe6f2, { roughness: 0.9 }));
  s.position.set(x, y, z);
  cloud.add(s);
});
cloud.position.copy(POS.hinet);
statics.add(cloud);
if (IMG.cht) {
  cloud.children.forEach(c => { c.visible = false; });
  const logo = imgSprite(IMG.cht, 2.6, 2.6);
  cloud.add(logo);
}
const hinetLabel = label('');
hinetLabel.position.set(0, IMG.cht ? 1.7 : 1.25, 0);
cloud.add(hinetLabel);

const g5 = new THREE.Group();
const g5body = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.5, 0.8), mat(0xe9ecf1));
g5.add(g5body);
[-0.35, 0.35].forEach(x => {
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.9, 10), mat(0x2a2f3a));
  ant.position.set(x, 0.65, -0.3);
  g5.add(ant);
});
g5.position.copy(POS.g5);
statics.add(g5);
const g5Label = label('');
g5Label.position.set(0, 1.4, 0);
g5.add(g5Label);

// ---- 會隨資料變動的部分：AP、線材、封包路徑 ----
let dyn = new THREE.Group();
scene.add(dyn);
let routes = [];      // 每顆 AP 一條完整路徑（AP→交換器→路由器→目前的對外線路）
let packets = [];
const pGeo = new THREE.SphereGeometry(0.13, 12, 8);
let upMat, downMat;
let rate = { total: 6, up: 0.3 };
let lastTs = null;

function arc(a, b, lift) {
  const mid = a.clone().add(b).multiplyScalar(0.5);
  mid.y += lift;
  return new THREE.QuadraticBezierCurve3(a.clone(), mid, b.clone());
}
function cable(curve, color, opacity, dashed) {
  const pts = curve.getPoints(40);
  const g = new THREE.BufferGeometry().setFromPoints(pts);
  const m = dashed
    ? new THREE.LineDashedMaterial({ color, dashSize: 0.25, gapSize: 0.2, transparent: true, opacity })
    : new THREE.LineBasicMaterial({ color, transparent: true, opacity });
  const l = new THREE.Line(g, m);
  if (dashed) l.computeLineDistances();
  return l;
}
function clearGroup(g) {
  g.traverse(o => {
    if (o.isCSS2DObject && o.element.parentNode) o.element.parentNode.removeChild(o.element);
    if (o.geometry && o.geometry !== pGeo) o.geometry.dispose();
  });
  scene.remove(g);
}
function loadClass(n) { return n > 50 ? 'crit' : n > 35 ? 'warn' : 'ok'; }

function update(D) {
  if (!D || !renderer) return;
  readColors();
  upMat = new THREE.MeshBasicMaterial({ color: C.warn });
  downMat = new THREE.MeshBasicMaterial({ color: C.info });
  clearGroup(dyn);
  dyn = new THREE.Group();
  scene.add(dyn);
  packets.forEach(p => scene.remove(p.mesh));
  packets = [];

  const aps = D.aps || [];
  const mt = D.mt || {};
  const sw = D.sw || {};
  const activeWan = mt.active === '5G' ? 'g5' : 'hinet';

  // 交換器：使用中的埠亮燈
  while (portLeds.children.length) portLeds.remove(portLeds.children[0]);
  const nPorts = Math.max(sw.ports_total || 18, 1);
  (sw.ports || []).forEach(p => {
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.06),
      new THREE.MeshBasicMaterial({ color: p.up ? C.ok : C.ink3 }));
    led.position.set(-2.1 + (4.2 * (p.idx - 1)) / (nPorts - 1), 0.05, 0.66);
    portLeds.add(led);
  });
  swLabel.element.innerHTML = `<div>${sw.name || 'Alta 交換器'}</div><b>${sw.ports_up || 0}</b> 埠使用中 · PoE <b>${sw.poe_used ?? '-'}</b> W`;

  const cpuCls = (mt.cpu || 0) > 70 ? 'crit' : (mt.cpu || 0) > 50 ? 'warn' : '';
  mtLabel.element.className = 'f3l ' + cpuCls;
  mtLabel.element.innerHTML = mt.ok === false
    ? '<div>MikroTik RB4011</div>讀不到資料'
    : `<div>MikroTik RB4011</div>CPU <b>${mt.cpu ?? '-'}</b>% · 租約 <b>${mt.leases ?? '-'}</b>/${mt.pool ?? '-'}<br>↓ <b>${mt.down ?? '-'}</b> ↑ <b>${mt.up ?? '-'}</b> Mbps`;
  hinetLabel.element.className = 'f3l ' + (activeWan === 'hinet' ? 'on' : 'off');
  hinetLabel.element.innerHTML = `<div>中華電信 HiNet</div>${activeWan === 'hinet' ? '使用中' : (mt.hinet_up ? '待命' : '<span class="x">斷線</span>')}`;
  g5Label.element.className = 'f3l ' + (activeWan === 'g5' ? 'on' : 'off');
  g5Label.element.innerHTML = `<div>5G 備援</div>${activeWan === 'g5' ? '使用中' : (mt.g5_up ? '待命' : '<span class="x">斷線</span>')}`;

  // 路由器到兩條對外線路的線材：使用中的實線，另一條虛線
  const swToMt = arc(POS.sw.clone().add(new THREE.Vector3(0, 0, 0.65)), POS.mt.clone().add(new THREE.Vector3(0, 0, -0.6)), 0.4);
  dyn.add(cable(swToMt, C.accent, 0.9, false));
  const toWan = {
    hinet: arc(POS.mt.clone().add(new THREE.Vector3(-0.8, 0, 0.6)), POS.hinet, 1.2),
    g5: arc(POS.mt.clone().add(new THREE.Vector3(0.8, 0, 0.6)), POS.g5, 1.0),
  };
  dyn.add(cable(toWan.hinet, activeWan === 'hinet' ? C.accent : C.ink3, activeWan === 'hinet' ? 0.9 : 0.4, activeWan !== 'hinet'));
  dyn.add(cable(toWan.g5, activeWan === 'g5' ? C.accent : C.ink3, activeWan === 'g5' ? 0.9 : 0.4, activeWan !== 'g5'));

  // AP：在後方天花板高度排成一列
  routes = [];
  const n = aps.length || 1;
  aps.forEach((a, i) => {
    const x = n === 1 ? 0 : -8 + (16 * i) / (n - 1);
    const pos = new THREE.Vector3(x, 3.2, -6.5 + Math.abs(x) * 0.12);
    const cls = loadClass(a.clients || 0);
    const puck = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.8, 0.2, 40), mat(0xf4f5f7));
    puck.position.copy(pos);
    dyn.add(puck);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.05, 8, 48),
      new THREE.MeshBasicMaterial({ color: C[cls] }));
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, -0.11, 0);
    puck.add(ring);
    const lb = label(`<div>${a.name}</div><b>${a.clients}</b> 人${a.port ? ` · 埠 ${a.port}` : ''}`, cls === 'ok' ? '' : cls);
    lb.position.set(0, 0.85, 0);
    puck.add(lb);

    // 線材落點：交換器上對應的埠
    const px = a.port ? -2.1 + (4.2 * (a.port - 1)) / (nPorts - 1) : -1.5 + i * 0.75;
    const swIn = POS.sw.clone().add(new THREE.Vector3(px, 0.2, -0.6));
    const apDown = arc(pos.clone().add(new THREE.Vector3(0, -0.15, 0)), swIn, 0.6);
    dyn.add(cable(apDown, C.line === '#E1E4EA' ? 0x9aa3b2 : C.ink3, 0.8, false));
    const path = new THREE.CurvePath();
    path.add(apDown);
    path.add(new THREE.LineCurve3(swIn, POS.sw.clone().add(new THREE.Vector3(0, 0, 0.65))));
    path.add(swToMt);
    path.add(toWan[activeWan]);
    routes.push({ path, weight: Math.max(a.clients || 0, 1) });
  });

  // 封包量：依照即時頻寬換算，上限避免手機跑不動
  const down = +mt.down || 0, up = +mt.up || 0;
  rate.total = reduce ? 4 : Math.min(60, Math.max(8, (down + up) / 2));
  rate.up = down + up > 0 ? Math.min(0.6, Math.max(0.15, up / (down + up))) : 0.3;
}

function spawn() {
  if (!routes.length) return;
  const tot = routes.reduce((s, r) => s + r.weight, 0);
  let k = Math.random() * tot, r = routes[0];
  for (const x of routes) { k -= x.weight; if (k <= 0) { r = x; break; } }
  const isUp = Math.random() < rate.up;
  const m = new THREE.Mesh(pGeo, isUp ? upMat : downMat);
  scene.add(m);
  packets.push({ mesh: m, path: r.path, u: 0, up: isUp, speed: 0.22 + Math.random() * 0.12 });
}

let acc = 0, prev = performance.now();
function tick(now) {
  requestAnimationFrame(tick);
  if (!renderer || !host.isConnected) return;
  const dt = Math.min((now - prev) / 1000, 0.1);
  prev = now;
  acc += dt * rate.total;
  while (acc >= 1) { spawn(); acc -= 1; }
  for (let i = packets.length - 1; i >= 0; i--) {
    const p = packets[i];
    p.u += dt * p.speed;
    if (p.u >= 1) { scene.remove(p.mesh); packets.splice(i, 1); continue; }
    p.mesh.position.copy(p.path.getPointAt(p.up ? p.u : 1 - p.u));
  }
  controls.update();
  renderer.render(scene, camera);
  labelR.render(scene, camera);
}

function resize() {
  if (!renderer) return;
  const w = host.clientWidth || 800, h = host.clientHeight || 440;
  renderer.setSize(w, h);
  labelR.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(host);

function readData() {
  const el = document.getElementById('flow-data');
  if (!el) return null;
  try { return JSON.parse(el.textContent); } catch (e) { return null; }
}
// 頁面每次自動更新會換掉 .wrap 的內容：把同一個 3D 畫布搬回新的位置，資料有變才重建
function mount() {
  const slot = document.getElementById('flow3d-slot');
  if (slot && host.parentNode !== slot) { slot.appendChild(host); resize(); }
  const D = readData();
  if (D && D.ts !== lastTs) { lastTs = D.ts; update(D); }
}
mount();
const wrap = document.querySelector('.wrap');
if (wrap) new MutationObserver(mount).observe(wrap, { childList: true });
if (renderer) requestAnimationFrame(tick);
