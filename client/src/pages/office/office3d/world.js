// Mundo 3D do Escritório Virtual de IA (three.js).
// Escritório em vista reta (de frente) com setores, mesas, sala de reunião, copa e quadro de tarefas.
// Os personagens trabalham nas mesas conforme o status e circulam pelo escritório.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CHARS, SECTORS, STATUS, TASK_STATUS } from './roster.js';

const SLOTS = [[-2.6, -1.6], [2.6, -1.6], [-2.6, 2.4], [2.6, 2.4]];
const ZONE_W = 11;
const ZONE_D = 9;
const v2 = (x, z) => new THREE.Vector2(x, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.05, ...opts });
}
function box(w, h, d, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// ---------- Texturas das telas dos computadores ----------
function screenTextures() {
  const code = canvasTex(128, 256, (g, w, h) => {
    g.fillStyle = '#0f1b24';
    g.fillRect(0, 0, w, h);
    const colors = ['#7dd3fc', '#a7f3d0', '#fde68a', '#f9a8d4', '#c4b5fd'];
    for (let y = 6; y < h; y += 11) {
      let x = 6 + Math.floor(Math.random() * 3) * 10;
      const n = 1 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n && x < w - 10; i++) {
        const len = 12 + Math.random() * 40;
        g.fillStyle = pick(colors);
        g.fillRect(x, y, Math.min(len, w - x - 6), 5);
        x += len + 6;
      }
    }
  });
  code.wrapS = code.wrapT = THREE.RepeatWrapping;
  code.repeat.set(1, 0.5);
  const chart = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#10202c';
    g.fillRect(0, 0, w, h);
    const bars = [40, 70, 55, 90, 65, 100];
    bars.forEach((b, i) => {
      g.fillStyle = i % 2 ? '#38bdf8' : '#e8c547';
      g.fillRect(10 + i * 19, h - 12 - b, 13, b);
    });
    g.strokeStyle = '#a7f3d0';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(8, 80);
    g.lineTo(40, 60);
    g.lineTo(70, 66);
    g.lineTo(118, 22);
    g.stroke();
  });
  const idle = canvasTex(128, 128, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, '#1f2937');
    gr.addColorStop(1, '#374151');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#e8c547';
    g.font = 'bold 54px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('G', w / 2, h / 2 + 2);
  });
  const done = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#0f2a1d';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#4ade80';
    g.lineWidth = 12;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(34, 66);
    g.lineTo(56, 88);
    g.lineTo(96, 40);
    g.stroke();
  });
  return { trabalhando: code, analisando: chart, aguardando: idle, concluido: done };
}

// ---------- Etiqueta acima do personagem ----------
function labelSprite() {
  const c = document.createElement('canvas');
  c.width = 384;
  c.height = 136;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false }));
  sp.scale.set(3.5, 1.24, 1);
  sp.renderOrder = 10;
  sp.userData.draw = (name, icon, text, color, selected) => {
    const g = c.getContext('2d');
    g.clearRect(0, 0, c.width, c.height);
    g.fillStyle = selected ? '#000000' : 'rgba(21,23,26,.92)';
    roundRect(g, 8, 14, 368, 88, 44);
    g.fill();
    if (selected) { g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.stroke(); }
    g.fillStyle = color;
    g.beginPath();
    g.arc(50, 58, 10, 0, Math.PI * 2);
    g.fill();
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.fillStyle = '#ffffff';
    g.font = '600 30px sans-serif';
    g.fillText(name, 76, 44);
    g.fillStyle = '#b9bcc2';
    g.font = '22px sans-serif';
    const t = text.length > 24 ? text.slice(0, 23) + '…' : text;
    g.fillText(t, 76, 76);
    tex.needsUpdate = true;
  };
  return sp;
}

// ---------- Personagem ----------
function buildPerson(look) {
  // Personagem 3D estilizado em roupa social (blazer, camisa, gravata opcional), cabelo e rosto.
  const g = new THREE.Group();
  const skin = mat(look.skin, { roughness: 0.55 });
  const hairM = mat(look.hair, { roughness: 0.85 });
  const jacket = mat(look.shirt, { roughness: 0.75 });
  const shirtM = mat(look.inner || '#f4f2ee', { roughness: 0.7 });
  const pants = mat(look.pants || '#2b2f3a', { roughness: 0.8 });
  const shoes = mat(look.shoes || '#3a2a20', { roughness: 0.5 });
  const parts = {};
  const limb = (r, len, m) => {
    const geo = new THREE.CapsuleGeometry(r, len, 6, 14);
    geo.translate(0, -len / 2 - r * 0.6, 0);
    const mesh = new THREE.Mesh(geo, m);
    mesh.castShadow = true;
    return mesh;
  };
  // pernas (pivô no quadril)
  ['L', 'R'].forEach((s, i) => {
    const pivot = new THREE.Group();
    pivot.position.set(i ? 0.1 : -0.1, 0.86, 0);
    pivot.add(limb(0.08, 0.62, pants));
    const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.14, 4, 10), shoes);
    shoe.rotation.x = Math.PI / 2;
    shoe.position.set(0, -0.83, 0.05);
    pivot.add(shoe);
    g.add(pivot);
    parts[`leg${s}`] = pivot;
  });
  const body = new THREE.Group();
  g.add(body);
  parts.body = body;
  // tronco: blazer + camisa à mostra + gravata
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.36, 8, 18), jacket);
  torso.position.y = 1.17;
  torso.scale.set(1.05, 1, 0.68);
  torso.castShadow = true;
  body.add(torso);
  parts.torso = torso;
  const vee = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.3, 3), shirtM);
  vee.rotation.set(Math.PI, 0, 0);
  vee.position.set(0, 1.36, 0.135);
  vee.scale.set(1, 1, 0.25);
  body.add(vee);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, 0.06, 14), shirtM);
  collar.position.set(0, 1.49, 0);
  body.add(collar);
  if (look.tie) {
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.24, 0.02), mat(look.tie, { roughness: 0.5 }));
    tie.position.set(0, 1.33, 0.15);
    body.add(tie);
  }
  ['L', 'R'].forEach((s, i) => {
    const pivot = new THREE.Group();
    pivot.position.set(i ? 0.28 : -0.28, 1.4, 0);
    pivot.add(limb(0.062, 0.42, jacket));
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.04, 10), shirtM);
    cuff.position.y = -0.53;
    pivot.add(cuff);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.062, 12, 10), skin);
    hand.position.y = -0.6;
    pivot.add(hand);
    body.add(pivot);
    parts[`arm${s}`] = pivot;
  });
  // cabeça
  const head = new THREE.Group();
  head.position.y = 1.7;
  body.add(head);
  parts.head = head;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.14, 12), skin);
  neck.position.y = -0.18;
  head.add(neck);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.2, 28, 22), skin);
  skull.scale.set(0.95, 1.05, 0.98);
  skull.castShadow = true;
  head.add(skull);
  [-1, 1].forEach((sd) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), skin);
    ear.position.set(sd * 0.19, -0.01, 0);
    ear.scale.set(0.6, 1, 0.8);
    head.add(ear);
  });
  // rosto: olhos, sobrancelhas, nariz e sorriso discreto
  const white = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 });
  const iris = new THREE.MeshStandardMaterial({ color: look.eyes || '#3b2a20', roughness: 0.3 });
  const brow = mat(look.hair, { roughness: 0.9 });
  [-0.068, 0.068].forEach((x) => {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.03, 14, 12), white);
    e.position.set(x, 0.015, 0.17);
    e.scale.set(1, 1.1, 0.6);
    head.add(e);
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 10), iris);
    p.position.set(x, 0.013, 0.188);
    head.add(p);
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.012, 0.015), brow);
    b.position.set(x, 0.065, 0.18);
    b.rotation.z = x > 0 ? -0.12 : 0.12;
    head.add(b);
  });
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), skin);
  nose.position.set(0, -0.025, 0.195);
  nose.scale.set(0.9, 1.1, 1);
  head.add(nose);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.007, 6, 14, Math.PI), mat('#8a4a3c'));
  lip.position.set(0, -0.075, 0.178);
  lip.rotation.z = Math.PI;
  head.add(lip);
  // cabelo
  const hairStyle = look.style || (look.long ? 'long' : look.bun ? 'bun' : 'short');
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.212, 26, 16, 0, Math.PI * 2, 0, Math.PI * 0.5), hairM);
  cap.position.set(0, 0.02, -0.01);
  cap.rotation.x = -0.32;
  cap.castShadow = true;
  if (hairStyle === 'afro') {
    const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(0.27, 2), hairM);
    puff.position.set(0, 0.08, -0.04);
    puff.scale.set(1, 0.85, 0.95);
    puff.castShadow = true;
    head.add(puff);
  } else {
    head.add(cap);
  }
  if (hairStyle === 'side') {
    const quiff = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 10), hairM);
    quiff.position.set(0.05, 0.17, 0.08);
    quiff.scale.set(1.4, 0.55, 0.9);
    head.add(quiff);
  }
  if (hairStyle === 'long' || hairStyle === 'bob') {
    const len = hairStyle === 'long' ? 0.46 : 0.26;
    const back = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, len - 0.2, 6, 14), hairM);
    back.position.set(0, -0.02 - (len - 0.26) / 2, -0.08);
    back.scale.set(1.25, 1, 0.75);
    back.castShadow = true;
    head.add(back);
    [-1, 1].forEach((sd) => {
      const side = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, len - 0.12, 4, 10), hairM);
      side.position.set(sd * 0.17, -0.04 - (len - 0.26) / 2, 0.02);
      head.add(side);
    });
  }
  if (hairStyle === 'bun') {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 12), hairM);
    bun.position.set(0, 0.16, -0.15);
    head.add(bun);
  }
  if (look.glasses) {
    const gm = new THREE.MeshStandardMaterial({ color: '#1d1d1f', roughness: 0.3 });
    [-0.068, 0.068].forEach((x) => {
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.006, 6, 18), gm);
      r.position.set(x, 0.015, 0.198);
      head.add(r);
    });
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.006, 0.006), gm);
    bridge.position.set(0, 0.02, 0.2);
    head.add(bridge);
  }
  g.userData.mats = [jacket];
  return { group: g, parts };
}

// ---------- Mobília ----------
function plant(x, z, s = 1) {
  const g = new THREE.Group();
  g.add(box(0.42 * s, 0.4 * s, 0.42 * s, mat('#d9d6d0'), 0, 0.2 * s, 0));
  const leaves = mat('#5d8a66', { roughness: 0.9 });
  for (let i = 0; i < 4; i++) {
    const l = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3 * s, 0), leaves);
    l.position.set(rnd(-0.12, 0.12) * s, (0.62 + i * 0.16) * s, rnd(-0.12, 0.12) * s);
    l.castShadow = true;
    g.add(l);
  }
  g.position.set(x, 0, z);
  return g;
}
function chair(color) {
  const g = new THREE.Group();
  const m = mat(color);
  g.add(box(0.5, 0.08, 0.5, m, 0, 0.47, 0));
  g.add(box(0.5, 0.55, 0.08, m, 0, 0.78, -0.24));
  const leg = mat('#333');
  g.add(box(0.06, 0.42, 0.06, leg, 0, 0.22, 0));
  g.add(box(0.5, 0.04, 0.06, leg, 0, 0.03, 0));
  g.add(box(0.06, 0.04, 0.5, leg, 0, 0.03, 0));
  return g;
}

export class OfficeWorld {
  constructor(el, cb) {
    this.el = el;
    this.cb = cb;
    this.speed = 1;
    this.simMinutes = new Date().getHours() * 60 + new Date().getMinutes();
    this.chars = {};
    this.pickables = [];
    this.occupied = new Set();
    this.selected = null;
    this.hover = null;
    this.particles = [];
    this.floaters = [];
    this.nextMeeting = rnd(25, 45);
    this.focusTarget = null;
    this.t = 0;

    const w = el.clientWidth || 800;
    const h = el.clientHeight || 600;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#e9e5df');
    // Vista reta (de frente, sem girar), centralizada no escritório inteiro.
    this.tilt = 1.0; // ângulo da câmera a partir da vertical
    this.home = new THREE.Vector3(4.5, 0, 1.6);
    this.camera = new THREE.PerspectiveCamera(38, w / h, 0.5, 500);
    this.dist0 = this.fitDist(w, h);
    this.camera.position.copy(this.home).add(this.viewDir().multiplyScalar(this.dist0));
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(this.home);
    this.controls.minPolarAngle = 0.45;
    this.controls.maxPolarAngle = 1.25;
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = this.dist0 / 3.2;
    this.controls.maxDistance = this.dist0 / 0.7;
    this.controls.screenSpacePanning = false;
    this.controls.zoomToCursor = true;
    // A rodinha do mouse rola a página; para aproximar, use Ctrl + rodinha (ou o gesto de pinça) ou os botões + e −.
    this.controls.enableZoom = false;
    this.onWheelGate = (e) => { this.controls.enableZoom = !!(e.ctrlKey || e.metaKey); };
    el.addEventListener('wheel', this.onWheelGate, { capture: true, passive: true });
    this.setZoom(1.3); // começa mais perto, como uma vista de interior (sem aparecer a borda do piso)
    this.controls.update();

    this.scene.add(new THREE.HemisphereLight('#fff8ee', '#cbbfae', 1.3));
    const sun = new THREE.DirectionalLight('#fff1dd', 1.75);
    sun.position.set(-14, 30, 18);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 24, bottom: -24, near: 1, far: 90 });
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.03;
    this.scene.add(sun);

    this.screens = screenTextures();
    this.build();
    this.spawn();

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.down = null;
    this.onDown = (e) => { this.down = { x: e.clientX, y: e.clientY }; };
    this.onUp = (e) => {
      if (!this.down) return;
      const moved = Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y);
      this.down = null;
      if (moved > 6) return;
      const hit = this.pickAt(e);
      if (hit?.charKey) this.cb.onSelect?.(hit.charKey);
      else if (hit?.board) this.cb.onBoard?.();
      else if (hit?.meeting) this.cb.onMeetingRoom?.();
    };
    this.onMove = (e) => {
      const hit = this.pickAt(e);
      const key = hit?.charKey || (hit?.board ? '__board' : hit?.meeting ? '__meeting' : null);
      this.renderer.domElement.style.cursor = key ? 'pointer' : 'grab';
      if (key !== this.hover) {
        if (this.hover && this.chars[this.hover]) this.highlight(this.hover, false);
        this.hover = key;
        if (key && this.chars[key]) this.highlight(key, true);
      }
    };
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onDown);
    dom.addEventListener('pointerup', this.onUp);
    dom.addEventListener('pointermove', this.onMove);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(el);

    this.clock = new THREE.Clock();
    this.running = true;
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
  }

  // ---------- Cenário ----------
  build() {
    const S = this.scene;
    // piso geral
    const floorTex = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#d9c9b1';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(120,90,60,${Math.random() * 0.05})`; g.fillRect(0, Math.random() * h, w, 1 + Math.random() * 2); }
      g.strokeStyle = 'rgba(90,65,40,.14)';
      g.lineWidth = 1.5;
      for (let i = 0; i <= 4; i++) {
        g.beginPath();
        g.moveTo(0, (i * h) / 4);
        g.lineTo(w, (i * h) / 4);
        g.stroke();
      }
      for (let r = 0; r < 4; r++) for (let i = 0; i < 3; i++) {
        const x = ((i + (r % 2) * 0.5) * w) / 2;
        g.beginPath();
        g.moveTo(x, (r * h) / 4);
        g.lineTo(x, ((r + 1) * h) / 4);
        g.stroke();
      }
    });
    floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.repeat.set(12, 7);
    const floor = new THREE.Mesh(new THREE.BoxGeometry(46.5, 0.3, 25.5), mat('#ffffff', { map: floorTex, roughness: 0.85 }));
    floor.position.set(4.5, -0.15, 0);
    floor.receiveShadow = true;
    S.add(floor);
    // o piso continua para a frente (sai do enquadramento): sem borda de maquete
    const front = new THREE.Mesh(new THREE.BoxGeometry(46.5, 0.3, 30), mat('#ffffff', { map: floorTex, roughness: 0.85 }));
    front.position.set(4.5, -0.151, 27.7);
    front.receiveShadow = true;
    S.add(front);
    S.add(box(0.3, 3, 30, mat('#f6f6f4', { roughness: 0.9 }), -18.6, 1.5, 27.7));
    S.add(box(0.3, 3, 30, mat('#f6f6f4', { roughness: 0.9 }), 27.6, 1.5, 27.7));
    // base (borda do "diorama")
    

    // paredes do fundo e da esquerda (estilo maquete: as da frente ficam abertas)
    const wallM = mat('#f6f6f4', { roughness: 0.9 });
    const trim = mat('#d6d6d2');
    S.add(box(46.5, 4.2, 0.3, wallM, 4.5, 2.1, -12.9));
    S.add(box(0.3, 4.2, 25.5, wallM, -18.6, 2.1, 0));
    S.add(box(46.5, 0.15, 0.34, trim, 4.5, 4.25, -12.9));
    S.add(box(0.34, 0.15, 25.5, trim, -18.6, 4.25, 0));
    S.add(box(0.3, 4.2, 25.5, wallM, 27.6, 2.1, 0));
    S.add(box(0.34, 0.15, 25.5, trim, 27.6, 4.25, 0));
    S.add(box(46.5, 0.12, 0.32, mat('#cbbfae'), 4.5, 0.06, -12.72));
    // janelas
    const glass = new THREE.MeshStandardMaterial({ color: '#d9e4ea', emissive: '#e6eef2', emissiveIntensity: 0.25, roughness: 0.1 });
    for (let x = -14; x <= 26; x += 6.5) {
      const win = box(3.2, 1.5, 0.05, glass, x, 1.75, -12.72);
      win.castShadow = false;
      S.add(win);
      S.add(box(3.4, 0.06, 0.1, mat('#2b2d31'), x, 0.98, -12.7));
      S.add(box(3.4, 0.06, 0.1, mat('#2b2d31'), x, 2.52, -12.7));
    }
    // corredor (passadeira)
    const runner = new THREE.Mesh(new THREE.PlaneGeometry(36, 2.4), mat('#cbbfae', { roughness: 0.95, transparent: true, opacity: 0 }));
    runner.rotation.x = -Math.PI / 2;
    runner.position.set(0.5, 0.01, 0);
    runner.receiveShadow = true;
    S.add(runner);

    // setores
    this.desks = {};
    SECTORS.forEach((sec) => {
      const rug = new THREE.Mesh(new THREE.PlaneGeometry(ZONE_W, ZONE_D), mat('#d3cfc8', { roughness: 1 }));
      rug.rotation.x = -Math.PI / 2;
      rug.position.set(sec.x, 0.012, sec.z);
      rug.receiveShadow = true;
      S.add(rug);
      const back = sec.z < 0 ? sec.z - ZONE_D / 2 : sec.z + ZONE_D / 2;
      const front = sec.z < 0 ? sec.z + ZONE_D / 2 : sec.z - ZONE_D / 2;
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(ZONE_W, 0.12), mat(sec.accent, { roughness: 0.9 }));
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(sec.x, 0.014, front);
      S.add(stripe);
      // divisórias laterais baixas
      const part = new THREE.MeshStandardMaterial({ color: '#dfe3e6', transparent: true, opacity: 0.55, roughness: 0.2 });
      [-1, 1].forEach((sd) => {
        const px = sec.x + sd * (ZONE_W / 2 + 0.45);
        if (px > 17.6) return;
        const len = ZONE_D - 1.2;
        const pz = sec.z < 0 ? back + len / 2 : back - len / 2;
        S.add(box(0.12, 1.05, len, part, px, 0.52, pz));
      });
      // placa do setor
      const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(512, 128, (g, w, h) => {
        g.fillStyle = '#ffffff';
        roundRect(g, 4, 4, w - 8, h - 8, 14);
        g.fill();
        g.strokeStyle = '#d6d6d2';
        g.lineWidth = 3;
        g.stroke();
        g.fillStyle = sec.accent;
        g.fillRect(4, 4, 14, h - 8);
        g.fillStyle = '#1f2328';
        g.font = '600 52px sans-serif';
        g.textBaseline = 'middle';
        g.fillText(sec.label.toUpperCase(), 48, h / 2 + 3);
      }), transparent: true, depthWrite: false }));
      sign.scale.set(3.6, 0.9, 1);
      sign.position.set(sec.x - 3.4, 3.4, sec.z < 0 ? back + 0.6 : back - 0.6);
      S.add(sign);
      // mesas
      const people = CHARS.filter((c) => c.sector === sec.key);
      people.forEach((c, i) => {
        const [ox, oz] = SLOTS[i];
        const dx = sec.x + ox;
        const dz = sec.z + oz;
        this.addDesk(c, dx, dz, sec);
      });
    });

    // sala de reunião
    const mr = { x0: 18.4, x1: 27, z0: -12.6, z1: -3.6 };
    const mrFloor = new THREE.Mesh(new THREE.PlaneGeometry(mr.x1 - mr.x0, mr.z1 - mr.z0), mat('#e3e5e8', { roughness: 0.9 }));
    mrFloor.rotation.x = -Math.PI / 2;
    mrFloor.position.set((mr.x0 + mr.x1) / 2, 0.013, (mr.z0 + mr.z1) / 2);
    mrFloor.receiveShadow = true;
    mrFloor.userData.meeting = true;
    S.add(mrFloor);
    this.pickables.push(mrFloor);
    const glassWall = new THREE.MeshStandardMaterial({ color: '#cfe9f5', transparent: true, opacity: 0.28, roughness: 0.05 });
    const frame = mat('#444');
    S.add(box(0.08, 2.4, mr.z1 - mr.z0, glassWall, mr.x0, 1.2, (mr.z0 + mr.z1) / 2));
    S.add(box(2.2, 2.4, 0.08, glassWall, mr.x0 + 1.1, 1.2, mr.z1));
    S.add(box(4.6, 2.4, 0.08, glassWall, mr.x1 - 2.3, 1.2, mr.z1));
    S.add(box(0.1, 0.1, mr.z1 - mr.z0, frame, mr.x0, 2.4, (mr.z0 + mr.z1) / 2));
    const table = box(4.6, 0.1, 2, mat('#cdb89c', { roughness: 0.55 }), 23, 0.78, -8);
    S.add(table);
    S.add(box(0.3, 0.72, 0.3, mat('#333'), 23, 0.36, -8));
    this.meetingSeats = [];
    [-1.6, 0, 1.6].forEach((ox) => [[-9.55, 0], [-6.45, Math.PI]].forEach(([z, ry]) => {
      const ch = chair('#3a3f47');
      ch.position.set(23 + ox, 0, z + (ry ? 0.25 : -0.25));
      ch.rotation.y = ry;
      S.add(ch);
      this.meetingSeats.push({ p: v2(23 + ox, z), face: ry ? Math.PI : 0, sit: true, approach: [v2(21.6, 0), v2(21.6, -4.5), v2(23 + ox + 0.01, z + (ry ? 1.2 : -1.2) * 0)].slice(0, 2) });
    }));
    const lampM = mat('#2b2d31', { roughness: 0.4 });
    [-1.4, 1.4].forEach((ox) => {
      S.add(box(0.02, 1.0, 0.02, lampM, 23 + ox, 2.6, -8));
      const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.32, 0.26, 20, 1, true), mat('#2b2d31', { side: THREE.DoubleSide }));
      shade.position.set(23 + ox, 2.0, -8);
      S.add(shade);
      const bulb = new THREE.PointLight('#ffd9a8', 1.2, 4.5, 2);
      bulb.position.set(23 + ox, 1.85, -8);
      S.add(bulb);
    });
    const tvTex = canvasTex(512, 256, (g, w, h) => {
      g.fillStyle = '#111';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#ffffff';
      g.font = '600 44px sans-serif';
      g.fillText('Reunião de alinhamento', 28, 70);
      g.fillStyle = '#ddd';
      g.font = '30px sans-serif';
      ['• Metas da semana', '• Projetos em andamento', '• Próximos passos'].forEach((t, i) => g.fillText(t, 36, 130 + i * 40));
    });
    S.add(box(3.6, 1.9, 0.08, new THREE.MeshBasicMaterial({ map: tvTex }), 23, 1.9, -12.7));

    // copa / lounge
    const lounge = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 8.8), mat('#e9e6e0', { roughness: 0.95 }));
    lounge.rotation.x = -Math.PI / 2;
    lounge.position.set(22.7, 0.013, 8);
    lounge.receiveShadow = true;
    S.add(lounge);
    const counter = box(1, 1, 3.2, mat('#ffffff'), 26.4, 0.5, 6.4);
    S.add(counter);
    S.add(box(0.5, 0.6, 0.45, mat('#222'), 26.4, 1.3, 5.6));
    S.add(box(0.08, 0.15, 0.2, mat('#9ca3af'), 26.13, 1.4, 5.6));
    S.add(box(0.5, 0.6, 0.45, mat('#9ca3af'), 26.4, 1.3, 7.2));
    const sofaM = mat('#8d9198', { roughness: 0.9 });
    S.add(box(3.4, 0.45, 1.1, sofaM, 22.6, 0.32, 11.3));
    S.add(box(3.4, 0.7, 0.3, sofaM, 22.6, 0.7, 11.8));
    S.add(box(0.3, 0.6, 1.1, sofaM, 20.75, 0.5, 11.3));
    S.add(box(0.3, 0.6, 1.1, sofaM, 24.45, 0.5, 11.3));
    S.add(box(1.6, 0.4, 0.9, mat('#cdb89c'), 22.6, 0.2, 9.4));
    const rugL = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 3.2), mat('#bfb4a3', { roughness: 1 }));
    rugL.rotation.x = -Math.PI / 2;
    rugL.position.set(22.6, 0.016, 10.2);
    S.add(rugL);
    const cooler = box(0.5, 1.3, 0.5, mat('#e5e7eb'), 19.4, 0.65, 11.6);
    S.add(cooler);
    S.add(box(0.42, 0.5, 0.42, new THREE.MeshStandardMaterial({ color: '#7cc4f5', transparent: true, opacity: 0.75 }), 19.4, 1.55, 11.6));
    S.add(plant(26.3, 11.6, 1.3));
    S.add(plant(-17.6, -11.8, 1.3));
    S.add(plant(-17.6, 11.6, 1.2));
    // estante
    const shelfM = mat('#cdb89c');
    S.add(box(3, 2.4, 0.5, shelfM, -15.5 + 21, 1.2, -12.5));
    for (let i = 0; i < 3; i++) for (let j = 0; j < 6; j++) {
      S.add(box(0.3, 0.5, 0.35, mat(pick(['#2b2d31', '#6b7078', '#e5e5e2'])), 4.3 + j * 0.45, 0.55 + i * 0.72, -12.35));
    }

    this.coffeeSpots = [{ p: v2(25.5, 5.6), face: Math.PI / 2 }, { p: v2(25.5, 7.2), face: Math.PI / 2 }];
    this.sofaSpots = [{ p: v2(21.9, 11.05), face: Math.PI, sit: true, low: true }, { p: v2(23.3, 11.05), face: Math.PI, sit: true, low: true }];
    this.coolerSpots = [{ p: v2(19.4, 10.7), face: 0 }];
    [...this.coffeeSpots, ...this.sofaSpots, ...this.coolerSpots].forEach((s) => { s.approach = [v2(22.2, 0), v2(22.2, 4)]; });
    this.meetingSeats.forEach((s) => { s.approach = [v2(21.6, 0), v2(21.6, -4.6)]; });

    // quadro de tarefas (parede esquerda)
    this.boardCanvas = document.createElement('canvas');
    this.boardCanvas.width = 1024;
    this.boardCanvas.height = 512;
    this.boardTex = new THREE.CanvasTexture(this.boardCanvas);
    this.boardTex.colorSpace = THREE.SRGBColorSpace;
    const board = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 3.2), new THREE.MeshBasicMaterial({ map: this.boardTex }));
    board.position.set(-18.33, 1.75, 0);
    board.rotation.y = Math.PI / 2;
    board.userData.board = true;
    S.add(board);
    S.add(box(0.12, 3.4, 6.6, mat('#2b2b2b'), -18.46, 1.75, 0));
    this.pickables.push(board);
    this.boardSpots = [-1.6, 0, 1.6].map((z) => ({ p: v2(-16.6, z), face: -Math.PI / 2, approach: [v2(-15.5, 0)] }));
    this.drawBoard({ cols: TASK_STATUS.map((s) => ({ ...s, n: 0, items: [] })), projects: [] });
  }

  addDesk(c, dx, dz, sec) {
    const S = this.scene;
    const g = new THREE.Group();
    const top = mat('#d9c7ab', { roughness: 0.5 });
    const legM = mat('#2b2d31');
    g.add(box(2.2, 0.08, 1.1, top, 0, 0.76, 0));
    [[-1.02, -0.48], [1.02, -0.48], [-1.02, 0.48], [1.02, 0.48]].forEach(([x, z]) => g.add(box(0.06, 0.74, 0.06, legM, x, 0.37, z)));
    g.add(box(0.5, 0.55, 0.9, mat('#d4d6d9'), 0.75, 0.38, 0.05));
    // notebook aberto (tampa de costas para a câmera, tela para o personagem): deixa o rosto à mostra
    const monitor = new THREE.Group();
    const alu = mat('#b9bcc1', { roughness: 0.35, metalness: 0.6 });
    monitor.add(box(0.5, 0.02, 0.34, alu, 0, 0.81, 0.02));
    const lid = new THREE.Group();
    lid.position.set(0, 0.82, 0.19);
    lid.rotation.x = 0.28;
    lid.add(box(0.5, 0.32, 0.015, alu, 0, 0.16, 0));
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.28), new THREE.MeshBasicMaterial({ map: this.screens.aguardando, toneMapped: false }));
    screen.position.set(0, 0.16, -0.009);
    screen.rotation.y = Math.PI;
    lid.add(screen);
    const glow = new THREE.Mesh(new THREE.CircleGeometry(0.03, 16), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false }));
    glow.position.set(0, 0.17, 0.009);
    lid.add(glow);
    monitor.add(lid);
    g.add(monitor);
    g.add(box(0.6, 0.03, 0.2, mat('#e5e7eb'), -0.1, 0.81, -0.12));
    const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.13, 10), mat('#f4f4f2'));
    mug.position.set(-0.8, 0.86, 0.1);
    g.add(mug);
    g.add(box(0.03, 0.42, 0.03, legM, -0.95, 1.0, 0.38));
    g.add(box(0.22, 0.05, 0.12, legM, -0.88, 1.2, 0.33));
    g.add(box(0.24, 0.02, 0.32, mat('#7b8794'), 0.3, 0.81, -0.28));
    const papers = box(0.35, 0.04, 0.26, mat('#ffffff'), 0.65, 0.82, -0.15);
    g.add(papers);
    g.position.set(dx, 0, dz);
    g.traverse((o) => { if (o.isMesh) { o.userData.charKey = c.key; this.pickables.push(o); } });
    S.add(g);
    const ch = chair('#3a3f47');
    ch.position.set(dx, 0, dz - 0.95);
    S.add(ch);
    const side = dx > sec.x ? 1 : -1;
    const edge = sec.z < 0 ? -2.4 : 2.4;
    this.desks[c.key] = {
      seat: { p: v2(dx, dz - 0.72), face: 0, sit: true },
      approach: [v2(dx + side * 1.45, edge), v2(dx + side * 1.45, dz - 0.72)],
      visit: { p: v2(dx - side * 0.0 + side * 1.25, dz - 0.35), face: -side * Math.PI / 2, approach: [v2(dx + side * 1.45, edge)] },
      screen,
      glow,
      papers,
    };
  }

  drawBoard({ cols, projects }) {
    const g = this.boardCanvas.getContext('2d');
    const W = 1024;
    const H = 512;
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#1f2328';
    g.fillRect(0, 0, W, 64);
    g.fillStyle = '#ffffff';
    g.font = '600 34px sans-serif';
    g.textBaseline = 'middle';
    g.fillText('Quadro de tarefas', 22, 33);
    g.fillStyle = '#ddd';
    g.font = '24px sans-serif';
    g.textAlign = 'right';
    g.fillText(projects.length ? `${projects.length} projeto(s)` : 'Clique para abrir', W - 22, 33);
    g.textAlign = 'left';
    const cw = (W - 24) / cols.length;
    cols.forEach((col, i) => {
      const x = 12 + i * cw;
      g.fillStyle = '#f0f0ee';
      roundRect(g, x + 4, 76, cw - 8, H - 88, 10);
      g.fill();
      g.fillStyle = col.color;
      g.beginPath();
      g.arc(x + 26, 104, 10, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#111';
      g.font = 'bold 22px sans-serif';
      g.fillText(`${col.label} (${col.n})`, x + 44, 105);
      col.items.slice(0, 5).forEach((it, j) => {
        const y = 128 + j * 66;
        g.fillStyle = '#fff';
        roundRect(g, x + 12, y, cw - 24, 56, 10);
        g.fill();
        g.fillStyle = col.color;
        g.fillRect(x + 12, y + 10, 5, 36);
        g.fillStyle = '#222';
        g.font = '18px sans-serif';
        const t = it.title.length > 17 ? it.title.slice(0, 16) + '…' : it.title;
        g.fillText(t, x + 24, y + 20);
        g.fillStyle = '#777';
        g.font = '15px sans-serif';
        g.fillText(it.who, x + 24, y + 42);
      });
    });
    this.boardTex.needsUpdate = true;
  }

  spawn() {
    CHARS.forEach((c) => {
      const { group, parts } = buildPerson(c.look);
      const label = labelSprite();
      label.position.y = 2.55;
      group.add(label);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.55, 32), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.03;
      group.add(ring);
      group.traverse((o) => { if (o.isMesh) { o.userData.charKey = c.key; this.pickables.push(o); } });
      this.scene.add(group);
      const desk = this.desks[c.key];
      const ch = {
        c, group, parts, label, ring, desk,
        pos: desk.seat.p.clone(),
        facing: 0,
        state: 'sit', // sit | walk | stay | cheer
        path: [],
        after: null,
        timer: rnd(4, 14),
        status: 'aguardando',
        task: '',
        activity: '',
        spot: null,
        phase: Math.random() * 10,
      };
      this.chars[c.key] = ch;
      this.place(ch, desk.seat);
      this.refreshLabel(ch);
    });
  }

  // ---------- API usada pela tela ----------
  setStates(map) {
    Object.entries(map).forEach(([k, s]) => {
      const ch = this.chars[k];
      if (!ch) return;
      const changed = ch.status !== s.status || ch.task !== s.task;
      ch.status = s.status;
      ch.task = s.task || '';
      ch.papers = s.load || 0;
      if (changed) this.refreshLabel(ch);
      ch.desk.papers.scale.y = 1 + Math.min(ch.papers, 8) * 1.6;
      ch.desk.papers.position.y = 0.82 + Math.min(ch.papers, 8) * 0.03;
    });
  }
  setBoard(data) { this.drawBoard(data); }
  setSpeed(s) { this.speed = s; }
  select(key) {
    if (this.selected && this.chars[this.selected]) {
      this.chars[this.selected].ring.material.opacity = 0;
      this.refreshLabel(this.chars[this.selected], false);
    }
    this.selected = key;
    const ch = this.chars[key];
    if (ch) {
      ch.ring.material.opacity = 0.7;
      this.refreshLabel(ch, true);
      this.focusTarget = new THREE.Vector3(ch.pos.x, 0, ch.pos.y);
      this.focusZoom = Math.max(this.zoom(), 1.8);
    }
  }
  focusChars(keys) {
    const list = keys.map((k) => this.chars[k]).filter(Boolean);
    if (!list.length) return;
    if (this.selected) this.select(null);
    const x = list.reduce((n, ch) => n + ch.desk.seat.p.x, 0) / list.length;
    const z = list.reduce((n, ch) => n + ch.desk.seat.p.y, 0) / list.length;
    this.focusTarget = new THREE.Vector3(x, 0, z);
    this.focusZoom = list.length > 2 ? 1.5 : 1.8;
  }
  focusAll() {
    this.focusTarget = this.home.clone();
    this.focusZoom = 1.3;
    this.straighten = true;
  }
  celebrate(key, text = '+50 XP') {
    const ch = this.chars[key];
    if (!ch) return;
    const colors = ['#e8c547', '#4ade80', '#38bdf8', '#f472b6', '#ffffff'];
    for (let i = 0; i < 46; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.02), new THREE.MeshBasicMaterial({ color: pick(colors), transparent: true }));
      m.position.set(ch.pos.x, 2.1, ch.pos.y);
      this.scene.add(m);
      this.particles.push({ m, v: new THREE.Vector3(rnd(-2.2, 2.2), rnd(3, 6), rnd(-2.2, 2.2)), life: rnd(1.3, 2) });
    }
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(256, 96, (g, w, h) => {
      g.fillStyle = '#111';
      roundRect(g, 6, 10, w - 12, h - 20, 30);
      g.fill();
      g.fillStyle = '#e8c547';
      g.font = 'bold 44px sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, w / 2, h / 2 + 2);
    }), transparent: true, depthTest: false }));
    sp.scale.set(1.8, 0.68, 1);
    sp.position.set(ch.pos.x, 3, ch.pos.y);
    sp.renderOrder = 20;
    this.scene.add(sp);
    this.floaters.push({ sp, life: 2.2 });
    if (ch.state === 'sit') { ch.state = 'cheer'; ch.timer = 2.4; this.stand(ch); }
  }
  startMeeting() { this.nextMeeting = 0; }

  // ---------- Comportamento ----------
  refreshLabel(ch, selected = this.selected === ch.c.key) {
    const st = STATUS_MAP[ch.status] || STATUS_MAP.aguardando;
    const text = ch.state === 'sit' || ch.state === 'cheer' ? (ch.task ? ch.task : st.label) : ch.activity || st.label;
    const icon = ch.state === 'sit' || ch.state === 'cheer' ? st.icon : ch.activityIcon || st.icon;
    ch.label.userData.draw(ch.c.name, icon, text, st.color, selected);
    ch.desk.screen.material.map = this.screens[ch.state === 'sit' ? ch.status : 'aguardando'] || this.screens.aguardando;
    ch.desk.screen.material.needsUpdate = true;
    ch.desk.glow.material.opacity = ch.state === 'sit' && ch.status !== 'aguardando' ? 0.22 : 0;
    ch.desk.glow.material.color.set(st.color);
  }
  place(ch, spot) {
    ch.pos.copy(spot.p);
    ch.facing = spot.face ?? ch.facing;
    if (spot.sit) this.sitDown(ch, spot.low);
    else this.stand(ch);
  }
  sitDown(ch, low) {
    ch.seated = true;
    ch.parts.legL.rotation.x = -Math.PI / 2;
    ch.parts.legR.rotation.x = -Math.PI / 2;
    ch.yOff = low ? -0.42 : -0.36;
  }
  stand(ch) {
    ch.seated = false;
    ch.parts.legL.rotation.x = 0;
    ch.parts.legR.rotation.x = 0;
    ch.yOff = 0;
  }
  free(list) {
    const opts = list.filter((s) => !this.occupied.has(s));
    return opts.length ? pick(opts) : null;
  }
  goTo(ch, spot, activity, icon, stay, then) {
    const from = ch.spot ? ch.spot.approach || [] : ch.desk.approach;
    const to = spot === 'desk' ? ch.desk.approach : spot.approach || [];
    const target = spot === 'desk' ? ch.desk.seat : spot;
    const back = [...from].reverse();
    const pts = [...back];
    const a = back[back.length - 1] || ch.pos;
    const b = to[0] || target.p;
    pts.push(v2(a.x, 0), v2(b.x, 0), ...to, target.p);
    if (ch.spot) this.occupied.delete(ch.spot);
    if (spot !== 'desk') this.occupied.add(spot);
    ch.spot = spot === 'desk' ? null : spot;
    this.stand(ch);
    ch.state = 'walk';
    ch.path = pts;
    ch.target = target;
    ch.activity = activity;
    ch.activityIcon = icon;
    ch.stay = stay;
    ch.after = then;
    this.refreshLabel(ch);
  }
  decide(ch) {
    const st = ch.status;
    const others = Object.values(this.chars).filter((o) => o !== ch && o.state === 'sit');
    const options = [];
    const w = (n, f) => { for (let i = 0; i < n; i++) options.push(f); };
    const coffee = () => { const s = this.free(this.coffeeSpots); return s && this.goTo(ch, s, 'Pausa para café', '☕', rnd(5, 9)); };
    const sofa = () => { const s = this.free(this.sofaSpots); return s && this.goTo(ch, s, 'Aguardando tarefas', '🛋️', rnd(12, 22)); };
    const cooler = () => { const s = this.free(this.coolerSpots); return s && this.goTo(ch, s, 'Pegando água', '💧', rnd(4, 7)); };
    const boardV = () => { const s = this.free(this.boardSpots); return s && this.goTo(ch, s, 'Vendo o quadro de tarefas', '📋', rnd(5, 10)); };
    const visit = () => {
      if (!others.length) return null;
      const o = pick(others);
      const s = { ...o.desk.visit };
      if (this.occupied.has(o.desk.visit)) return null;
      this.goTo(ch, o.desk.visit, `Conversando com ${o.c.name}`, '💬', rnd(5, 9));
      return s;
    };
    if (st === 'trabalhando') { w(2, boardV); w(2, coffee); w(2, visit); w(1, cooler); }
    else if (st === 'analisando') { w(4, boardV); w(2, visit); w(1, coffee); }
    else if (st === 'concluido') { w(3, sofa); w(2, coffee); w(1, visit); }
    else { w(3, coffee); w(3, sofa); w(2, visit); w(1, boardV); w(1, cooler); }
    for (let i = 0; i < 4; i++) if (pick(options)()) return true;
    return false;
  }
  sitTime(st) {
    return st === 'trabalhando' ? rnd(30, 70) : st === 'analisando' ? rnd(20, 45) : st === 'concluido' ? rnd(10, 20) : rnd(6, 14);
  }
  runMeeting() {
    const pool = Object.values(this.chars).filter((ch) => ch.state === 'sit');
    const n = Math.min(pool.length, 3 + Math.floor(Math.random() * 2));
    const seats = [...this.meetingSeats].filter((s) => !this.occupied.has(s));
    const picked = [];
    for (let i = 0; i < n && seats.length; i++) {
      const ch = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
      const seat = seats.splice(Math.floor(Math.random() * seats.length), 1)[0];
      this.goTo(ch, seat, 'Em reunião', '🤝', rnd(20, 30));
      picked.push(ch.c.name);
    }
    if (picked.length >= 2) this.cb.onEvent?.(`Reunião de alinhamento: ${picked.join(', ')}`);
  }

  update(dt) {
    this.t += dt;
    this.simMinutes += dt * 2; // 1 s real = 2 min no escritório (na velocidade 1x)
    this.screens.trabalhando.offset.y -= dt * 0.15;
    this.nextMeeting -= dt;
    if (this.nextMeeting <= 0) {
      this.nextMeeting = rnd(80, 140);
      this.runMeeting();
    }
    Object.values(this.chars).forEach((ch) => this.updateChar(ch, dt));
    // partículas
    this.particles = this.particles.filter((p) => {
      p.life -= dt;
      p.v.y -= 9 * dt;
      p.m.position.addScaledVector(p.v, dt);
      p.m.rotation.x += dt * 8;
      p.m.rotation.y += dt * 6;
      p.m.material.opacity = Math.max(0, Math.min(1, p.life));
      if (p.life <= 0 || p.m.position.y < 0) { this.scene.remove(p.m); p.m.geometry.dispose(); p.m.material.dispose(); return false; }
      return true;
    });
    this.floaters = this.floaters.filter((f) => {
      f.life -= dt;
      f.sp.position.y += dt * 0.8;
      f.sp.material.opacity = Math.min(1, f.life);
      if (f.life <= 0) { this.scene.remove(f.sp); f.sp.material.map.dispose(); f.sp.material.dispose(); return false; }
      return true;
    });
  }

  updateChar(ch, dt) {
    const P = ch.parts;
    ch.phase += dt;
    const t = ch.phase;
    if (ch.state === 'sit') {
      ch.timer -= dt;
      // animação na mesa conforme o status
      if (ch.status === 'trabalhando') {
        P.armL.rotation.x = -1.15 + Math.sin(t * 16) * 0.12;
        P.armR.rotation.x = -1.15 + Math.sin(t * 16 + 1.7) * 0.12;
        P.head.rotation.x = 0.12;
        P.head.rotation.y = Math.sin(t * 0.6) * 0.08;
        P.body.rotation.x = 0.06;
      } else if (ch.status === 'analisando') {
        P.armL.rotation.x = -1.1;
        P.armR.rotation.x = -2.3;
        P.armR.rotation.z = 0.35;
        P.head.rotation.x = 0.05;
        P.head.rotation.z = Math.sin(t * 0.8) * 0.12;
        P.body.rotation.x = 0.1;
      } else if (ch.status === 'concluido') {
        P.armL.rotation.x = -0.3;
        P.armR.rotation.x = -0.3;
        P.head.rotation.y = Math.sin(t * 0.5) * 0.3;
        P.body.rotation.x = -0.08;
      } else {
        P.armL.rotation.x = -0.25 + Math.sin(t * 1.2) * 0.05;
        P.armR.rotation.x = -0.25;
        P.armR.rotation.z = 0;
        P.head.rotation.y = Math.sin(t * 0.7) * 0.5;
        P.head.rotation.z = 0;
        P.body.rotation.x = -0.12;
      }
      if (ch.status !== 'analisando') P.armR.rotation.z = 0;
      if (ch.timer <= 0) {
        if (!this.decide(ch)) ch.timer = rnd(4, 8);
      }
    } else if (ch.state === 'cheer') {
      ch.timer -= dt;
      P.armL.rotation.x = -2.9 + Math.sin(t * 10) * 0.2;
      P.armR.rotation.x = -2.9 + Math.cos(t * 10) * 0.2;
      P.armL.rotation.z = -0.3;
      P.armR.rotation.z = 0.3;
      P.body.rotation.x = 0;
      ch.jump = Math.abs(Math.sin(t * 7)) * 0.25;
      if (ch.timer <= 0) {
        ch.jump = 0;
        P.armL.rotation.z = 0;
        P.armR.rotation.z = 0;
        this.sitDown(ch);
        ch.state = 'sit';
        ch.timer = this.sitTime(ch.status);
        this.refreshLabel(ch);
      }
    } else if (ch.state === 'walk') {
      const next = ch.path[0];
      if (!next) {
        ch.state = 'stay';
        this.place(ch, ch.target);
        ch.timer = ch.stay ?? 0;
        if (ch.target === ch.desk.seat) {
          ch.state = 'sit';
          ch.timer = this.sitTime(ch.status);
          this.refreshLabel(ch);
        }
      } else {
        const dx = next.x - ch.pos.x;
        const dz = next.y - ch.pos.y;
        const d = Math.hypot(dx, dz);
        const step = 2.2 * dt;
        if (d <= step) {
          ch.pos.set(next.x, next.y);
          ch.path.shift();
        } else {
          ch.pos.x += (dx / d) * step;
          ch.pos.y += (dz / d) * step;
          const want = Math.atan2(dx, dz);
          let diff = want - ch.facing;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          ch.facing += diff * Math.min(1, dt * 12);
        }
        const s = Math.sin(t * 9);
        P.legL.rotation.x = s * 0.55;
        P.legR.rotation.x = -s * 0.55;
        P.armL.rotation.x = -s * 0.45;
        P.armR.rotation.x = s * 0.45;
        P.armR.rotation.z = 0;
        P.head.rotation.set(0, 0, 0);
        P.body.rotation.x = 0.04;
        ch.jump = Math.abs(Math.cos(t * 9)) * 0.05;
      }
    } else if (ch.state === 'stay') {
      ch.timer -= dt;
      ch.jump = 0;
      if (ch.seated) {
        P.armL.rotation.x = -0.6;
        P.armR.rotation.x = -0.6 + Math.sin(t * 2) * 0.1;
        P.head.rotation.y = Math.sin(t * 0.9) * 0.35;
      } else {
        P.armL.rotation.x = -0.15;
        P.armR.rotation.x = ch.activityIcon === '☕' || ch.activityIcon === '💧' ? -1.6 : -0.2 + Math.sin(t * 3) * 0.25;
        P.head.rotation.y = Math.sin(t * 1.3) * 0.25;
        P.legL.rotation.x = 0;
        P.legR.rotation.x = 0;
      }
      if (ch.timer <= 0) this.goTo(ch, 'desk', 'Voltando para a mesa', '🚶', 0);
    }
    ch.group.position.set(ch.pos.x, (ch.yOff || 0) + (ch.jump || 0), ch.pos.y);
    ch.group.rotation.y = ch.facing;
    ch.label.position.y = ch.seated ? 3.25 : 2.95;
    if (this.selected === ch.c.key) {
      ch.ring.material.opacity = 0.65 + Math.sin(this.t * 5) * 0.3;
      ch.ring.position.y = 0.03 - (ch.yOff || 0);
    }
  }

  highlight(key, on) {
    const ch = this.chars[key];
    ch?.group.userData.mats?.forEach((m) => { m.emissive.set(on ? '#222' : '#000'); });
  }
  pickAt(e) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = this.raycaster.intersectObjects(this.pickables, false)[0];
    return hit ? hit.object.userData : null;
  }
  // Altura visível (em unidades do mundo) para caber o escritório todo, descontando a barra de cima e a de baixo.
  viewDir() {
    return new THREE.Vector3(0, Math.cos(this.tilt), Math.sin(this.tilt));
  }
  // Distância da câmera para caber o escritório todo, descontando a barra de cima e a de baixo.
  fitDist(w, h) {
    const a = w / h;
    const usable = Math.max(0.5, (h - 120) / h);
    const needH = (26.3 * Math.cos(this.tilt) + 4 * Math.sin(this.tilt) + 2) / usable;
    const needW = 50 / a;
    const t = Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2);
    return (Math.max(needH, needW) / 2 / t) * 1.04;
  }
  zoomBy(f) {
    // Anima até o novo zoom mantendo o centro atual (não briga com outras animações de câmera).
    const base = this.focusTarget ? this.focusZoom : this.zoom();
    this.focusZoom = Math.min(3.2, Math.max(0.7, base * f));
    if (!this.focusTarget) this.focusTarget = this.controls.target.clone();
  }
  zoom() {
    return this.dist0 / Math.max(0.01, this.camera.position.distanceTo(this.controls.target));
  }
  setZoom(z) {
    const t = this.controls.target;
    const dir = this.camera.position.clone().sub(t).normalize();
    this.camera.position.copy(t).add(dir.multiplyScalar(this.dist0 / z));
  }
  // Não deixa arrastar o escritório para fora da tela.
  clampPan() {
    const t = this.controls.target;
    const z = this.zoom();
    const mx = Math.max(0, 24 * (1 - 1 / z)) + 0.5;
    const mz = Math.max(0, 13 * (1 - 1 / z)) + 0.5;
    const cx = Math.min(this.home.x + mx, Math.max(this.home.x - mx, t.x));
    const cz = Math.min(this.home.z + mz, Math.max(this.home.z - mz, t.z));
    const d = new THREE.Vector3(cx - t.x, -t.y, cz - t.z);
    if (d.lengthSq() > 1e-8) { t.add(d); this.camera.position.add(d); }
  }
  resize() {
    const w = this.el.clientWidth;
    const h = this.el.clientHeight;
    if (!w || !h) return;
    const a = w / h;
    const z = this.zoom();
    this.camera.aspect = a;
    this.camera.updateProjectionMatrix();
    this.dist0 = this.fitDist(w, h);
    this.controls.minDistance = this.dist0 / 3.2;
    this.controls.maxDistance = this.dist0 / 0.7;
    this.setZoom(z);
    this.renderer.setSize(w, h);
  }
  loop() {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    if (this.speed > 0) this.update(dt * this.speed);
    if (this.focusTarget) {
      const before = this.controls.target.clone();
      this.controls.target.lerp(this.focusTarget, Math.min(1, dt * 4));
      this.camera.position.add(this.controls.target.clone().sub(before));
      const z = this.zoom();
      this.setZoom(z + (this.focusZoom - z) * Math.min(1, dt * 3));
      if (!this.straighten && this.controls.target.distanceTo(this.focusTarget) < 0.05 && Math.abs(this.zoom() - this.focusZoom) < 0.01) this.focusTarget = null;
    }
    if (this.straighten) {
      // volta a câmera para a vista reta, de frente, girando em volta do centro (sem encurtar a distância)
      const t = this.controls.target;
      const cur = this.camera.position.clone().sub(t);
      const d = cur.length();
      const dir = cur.normalize().lerp(this.viewDir(), Math.min(1, dt * 4)).normalize();
      this.camera.position.copy(t).add(dir.multiplyScalar(d));
      if (dir.distanceTo(this.viewDir()) < 0.002) this.straighten = false;
    }
    this.controls.update();
    this.clampPan();
    this.renderer.render(this.scene, this.camera);
    this.cb.onTick?.(this.simMinutes);
  }
  dispose() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.el.removeEventListener('wheel', this.onWheelGate, { capture: true });
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onDown);
    dom.removeEventListener('pointerup', this.onUp);
    dom.removeEventListener('pointermove', this.onMove);
    this.controls.dispose();
    this.scene.traverse((o) => {
      o.geometry?.dispose();
      const m = o.material;
      (Array.isArray(m) ? m : m ? [m] : []).forEach((x) => { x.map?.dispose(); x.dispose(); });
    });
    this.renderer.dispose();
    dom.remove();
  }
}

const STATUS_MAP = Object.fromEntries(STATUS.map((s) => [s.key, s]));
