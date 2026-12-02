import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

/* ------------------------------------------------------------------ */
/*  DATA                                                               */
/* ------------------------------------------------------------------ */

const REGIONS = [
  {
    key: "reasoning",
    name: "Кора рассуждений",
    tag: "REASONING CORTEX",
    pos: [0.28, 0.38, 0.3],
    color: "#3fe2ff",
    desc: "Планирование, декомпозиция задач и проверка логических цепочек. Ответ собирается здесь — задолго до первого слова.",
    metrics: [
      ["латентность", "11 мс"],
      ["слоёв", "48"],
      ["режим", "active"],
    ],
  },
  {
    key: "memory",
    name: "Гиппокамп памяти",
    tag: "MEMORY VAULT",
    pos: [-0.12, 0.04, -0.26],
    color: "#a78bfa",
    desc: "Контекст сессии, эпизоды и извлечение фактов. Ассоциативный поиск по векторному пространству на миллионы связей.",
    metrics: [
      ["ёмкость", "128k"],
      ["точность", "94.2%"],
      ["режим", "recall"],
    ],
  },
  {
    key: "language",
    name: "Языковое ядро",
    tag: "LANGUAGE CORE",
    pos: [0.44, 0.02, 0.6],
    color: "#ff6ad5",
    desc: "Синтез текста, стиль и перевод. Смысл превращается в речь с сохранением интонации и структуры.",
    metrics: [
      ["словарь", "312k"],
      ["скорость", "86 т/с"],
      ["режим", "stream"],
    ],
  },
  {
    key: "tools",
    name: "Узел инструментов",
    tag: "TOOL NEXUS",
    pos: [-0.62, 0.26, 0.06],
    color: "#7dffb0",
    desc: "Терминал, файлы, браузер и внешние API. Мысль становится действием с проверяемым результатом.",
    metrics: [
      ["инструментов", "24"],
      ["вызовов", "1 908"],
      ["режим", "ready"],
    ],
  },
  {
    key: "vision",
    name: "Визуальная кора",
    tag: "VISION LAYER",
    pos: [-0.08, 0.42, -0.7],
    color: "#5df5d2",
    desc: "Изображения, схемы и скриншоты интерфейсов. Взгляд на мир через сетку пикселей и слои признаков.",
    metrics: [
      ["разрешение", "4K"],
      ["сцен/с", "12"],
      ["режим", "idle"],
    ],
  },
  {
    key: "safety",
    name: "Ядро безопасности",
    tag: "SAFETY KERNEL",
    pos: [0.04, -0.34, 0.4],
    color: "#ffb057",
    desc: "Проверка намерений и границ. Фильтр срабатывает до действия, а не после него.",
    metrics: [
      ["проверок", "100%"],
      ["задержка", "3 мс"],
      ["режим", "guard"],
    ],
  },
  {
    key: "autonomy",
    name: "Петля автономии",
    tag: "AUTONOMY LOOP",
    pos: [-0.46, -0.22, -0.54],
    color: "#ff5c7a",
    desc: "Итерации, самопроверка и возврат к цели, пока задача не закрыта. Драйвер всей системы.",
    metrics: [
      ["итераций", "∞"],
      ["глубина", "8"],
      ["режим", "loop"],
    ],
  },
];

const HUB_LINKS = [
  [0, 2],
  [0, 1],
  [1, 3],
  [3, 6],
  [5, 0],
  [4, 1],
  [6, 2],
  [5, 6],
];

/* ------------------------------------------------------------------ */
/*  HELPERS                                                            */
/* ------------------------------------------------------------------ */

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rand = (a, b) => a + Math.random() * (b - a);
const gauss = () => {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v);
};

function fibonacciSphere(count) {
  const pts = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i += 1) {
    const y = 1 - (i / (count - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = golden * i;
    pts.push(new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r));
  }
  return pts;
}

function folds(x, y, z) {
  return (
    0.55 * Math.sin(6.3 * x + 2.1 * y) * Math.cos(5.7 * z - 1.3 * x) +
    0.3 * Math.sin(11.2 * z + 4.4 * y) +
    0.2 * Math.sin(15.1 * x - 8.3 * z + 3.7 * y)
  );
}

function glowTexture() {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.22, "rgba(255,255,255,0.9)");
  g.addColorStop(0.45, "rgba(160,235,255,0.32)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ------------------------------------------------------------------ */
/*  RENDERER / SCENE                                                   */
/* ------------------------------------------------------------------ */

const canvas = document.getElementById("scene");
let renderer;
try {
  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  });
} catch (err) {
  document.querySelector("#loader p").textContent = "webgl недоступен";
  document.querySelector("#loader small").textContent = "обновите браузер или включите аппаратное ускорение";
  throw err;
}

const DPR = Math.min(window.devicePixelRatio || 1, 1.7);
renderer.setPixelRatio(DPR);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(0x04060f, 1);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x04060f);

const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.05, 60);
camera.fov = window.innerWidth / window.innerHeight < 0.85 ? 66 : 42;
camera.updateProjectionMatrix();
camera.position.set(0.4, 2.2, 6.2);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.055;
controls.enablePan = false;
controls.minDistance = 1.9;
controls.maxDistance = 7.2;
controls.rotateSpeed = 0.62;
controls.zoomSpeed = 0.75;
controls.autoRotate = true;
controls.autoRotateSpeed = 0.42;
controls.target.set(0, 0.02, 0);
controls.enabled = false;

const composer = new EffectComposer(renderer);
composer.setPixelRatio(DPR);
composer.setSize(window.innerWidth, window.innerHeight);
composer.addPass(new RenderPass(scene, camera));

const bloom = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.55,
  0.5,
  0.32
);
composer.addPass(bloom);
composer.addPass(new OutputPass());

const brainGroup = new THREE.Group();
brainGroup.position.y = 0.02;
brainGroup.scale.setScalar(1.1);
scene.add(brainGroup);

const texture = glowTexture();

/* ------------------------------------------------------------------ */
/*  NEBULA + STARS                                                     */
/* ------------------------------------------------------------------ */

const nebulaColors = [0x17346e, 0x2b1650, 0x0d3c53];
const nebulaPos = [
  [-3.4, 1.4, -4.6],
  [3.6, -1.2, -5.2],
  [0.4, 2.4, -6.4],
];
nebulaColors.forEach((color, i) => {
  const mat = new THREE.SpriteMaterial({
    map: texture,
    color,
    transparent: true,
    opacity: 0.36,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.position.set(...nebulaPos[i]);
  sprite.scale.setScalar(7 + i * 1.5);
  sprite.renderOrder = -2;
  scene.add(sprite);
});

const starGeometry = new THREE.BufferGeometry();
const starCount = 650;
const starPositions = new Float32Array(starCount * 3);
for (let i = 0; i < starCount; i += 1) {
  const r = rand(7, 17);
  const theta = rand(0, TAU);
  const phi = Math.acos(rand(-1, 1));
  starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
  starPositions[i * 3 + 1] = r * Math.cos(phi);
  starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
}
starGeometry.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
const stars = new THREE.Points(
  starGeometry,
  new THREE.PointsMaterial({
    map: texture,
    color: 0x9fc6ff,
    size: 0.045,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
);
scene.add(stars);

/* ------------------------------------------------------------------ */
/*  BRAIN GEOMETRY                                                     */
/* ------------------------------------------------------------------ */

const pointPositions = [];
const pointColors = [];
const pointSizes = [];
const pointRegions = [];

const regionCenters = REGIONS.map((r) => new THREE.Vector3(...r.pos));
const regionColors = REGIONS.map((r) => new THREE.Color(r.color));
const cerebellumCenter = new THREE.Vector3(0, -0.44, -0.68);

const deepBlue = new THREE.Color("#1740ff");
const iceBlue = new THREE.Color("#36d9ff");

function pushPoint(p, color, size, region) {
  pointPositions.push(p.x, p.y, p.z);
  pointColors.push(color.r, color.g, color.b);
  pointSizes.push(size);
  pointRegions.push(region);
}

function nearestRegion(p) {
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < regionCenters.length; i += 1) {
    const d = p.distanceToSquared(regionCenters[i]);
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return { index: best, dist: Math.sqrt(bestDist) };
}

function brainSurface(dir, withGap = true) {
  const bump = 1 + 0.045 * folds(dir.x, dir.y, dir.z) + 0.018 * Math.sin(23 * dir.y + 17 * dir.z);
  const p = new THREE.Vector3(dir.x * 0.89 * bump, dir.y * 0.64 * bump, dir.z * 0.99 * bump);

  // temporal lobes
  const temporal = Math.exp(-Math.pow((p.y + 0.16) / 0.28, 2));
  p.x *= 1 + 0.13 * temporal;

  // frontal taper
  if (p.z > 0.42) p.x *= 1 - 0.2 * (p.z - 0.42);

  // occipital tuck
  if (p.z < -0.55) p.x *= 1 - 0.09 * (-p.z - 0.55);

  // parietal crown
  p.y *= 1 + 0.05 * Math.exp(-Math.pow((p.z + 0.1) / 0.45, 2));

  // flatten the base
  if (p.y < -0.4) p.y = -0.4 + (p.y + 0.4) * 0.7;

  // interhemispheric gap
  if (withGap) p.x += (Math.sign(p.x) || 1) * 0.038;

  // longitudinal fissure
  p.y *= 1 - 0.09 * Math.exp(-Math.pow(p.x / 0.1, 2));

  return p;
}

/* --- cortex shell --- */
const SHELL_COUNT = 4200;
const dirs = fibonacciSphere(SHELL_COUNT);
const neuronIndices = [];
const shellPositions = [];

for (let i = 0; i < dirs.length; i += 1) {
  const p = brainSurface(dirs[i]);

  const shade = clamp((p.y + 0.6) / 1.2, 0, 1);
  const base = deepBlue.clone().lerp(iceBlue, 0.32 + shade * 0.62);
  const near = nearestRegion(p);
  if (near.dist < 0.5) {
    base.lerp(regionColors[near.index], 0.55 * Math.exp(-Math.pow(near.dist / 0.28, 2)));
  }
  base.multiplyScalar(rand(0.8, 1.22));

  let size = rand(1.05, 1.95);
  if (Math.random() < 0.026) {
    size = rand(3.1, 4.8);
    base.lerp(new THREE.Color("#eafdff"), 0.55);
    neuronIndices.push(pointPositions.length / 3);
  }

  pushPoint(p, base, size, near.dist < 0.42 ? near.index : 7);
  shellPositions.push(p);
}

/* --- cerebellum --- */
const CEREBELLUM_COUNT = 520;
const cerebellumColor = new THREE.Color("#7b63ff");
for (let i = 0; i < CEREBELLUM_COUNT; i += 1) {
  const d = dirs[i % dirs.length];
  const ripple = 1 + 0.07 * Math.sin(26 * d.x) * Math.sin(22 * d.z);
  const p = new THREE.Vector3(
    (d.x * 0.37 + cerebellumCenter.x) * ripple,
    d.y * 0.205 * ripple + cerebellumCenter.y,
    d.z * 0.29 * ripple + cerebellumCenter.z
  );
  const c = cerebellumColor.clone().lerp(new THREE.Color("#3a2bff"), Math.random() * 0.55);
  c.multiplyScalar(rand(0.7, 1.1));
  pushPoint(p, c, rand(0.95, 1.7), -1);
}

/* --- brain stem --- */
const STEM_COUNT = 140;
for (let i = 0; i < STEM_COUNT; i += 1) {
  const t = i / STEM_COUNT;
  const radius = 0.078 * (1 - t * 0.62);
  const angle = t * 26;
  const p = new THREE.Vector3(
    Math.cos(angle) * radius,
    -0.22 - t * 0.52,
    -0.34 + t * 0.12 + Math.sin(angle) * radius
  );
  const c = new THREE.Color("#2a64ff").multiplyScalar(rand(0.55, 0.95));
  pushPoint(p, c, rand(0.9, 1.5), -1);
}

/* --- region clusters --- */
const regionPointIndices = REGIONS.map(() => []);
REGIONS.forEach((region, index) => {
  const center = regionCenters[index];
  const color = regionColors[index];
  for (let i = 0; i < 82; i += 1) {
    const p = new THREE.Vector3(
      center.x + gauss() * 0.075,
      center.y + gauss() * 0.065,
      center.z + gauss() * 0.075
    );
    const c = color.clone().lerp(new THREE.Color("#ffffff"), rand(0, 0.22));
    c.multiplyScalar(rand(0.75, 1.1));
    pushPoint(p, c, rand(1.6, 3.1), index);
    regionPointIndices[index].push(pointPositions.length / 3 - 1);
  }
});

/* ------------------------------------------------------------------ */
/*  POINT SHADER                                                       */
/* ------------------------------------------------------------------ */

const pointVertexShader = /* glsl */ `
  uniform float uPixelRatio;
  uniform float uScale;
  uniform float uSelected;
  attribute float aSize;
  attribute vec3 aColor;
  attribute float aRegion;
  varying vec3 vColor;

  void main() {
    float boost = 1.0;
    if (uSelected > -0.5) {
      if (abs(aRegion - uSelected) < 0.5) {
        boost = 1.5;
      } else if (aRegion > 6.5) {
        boost = 0.52;
      } else if (aRegion < -0.5) {
        boost = 0.38;
      } else {
        boost = 0.28;
      }
    }
    vColor = aColor * boost;

    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float depth = smoothstep(2.0, 4.8, -mv.z);
    vColor *= mix(1.0, 0.38, depth);
    float perspective = 3.4 / max(0.15, -mv.z);
    gl_PointSize = aSize * uPixelRatio * uScale * perspective;
    if (uSelected > -0.5 && abs(aRegion - uSelected) < 0.5) {
      gl_PointSize *= 1.55;
    }
    gl_Position = projectionMatrix * mv;
  }
`;

const pointFragmentShader = /* glsl */ `
  varying vec3 vColor;

  void main() {
    vec2 coord = gl_PointCoord - 0.5;
    float d = length(coord);
    if (d > 0.5) discard;
    float alpha = smoothstep(0.5, 0.03, d);
    alpha = pow(alpha, 1.65);
    gl_FragColor = vec4(vColor, alpha);
  }
`;

const brainGeometry = new THREE.BufferGeometry();
brainGeometry.setAttribute("position", new THREE.Float32BufferAttribute(pointPositions, 3));
brainGeometry.setAttribute("aColor", new THREE.Float32BufferAttribute(pointColors, 3));
brainGeometry.setAttribute("aSize", new THREE.Float32BufferAttribute(pointSizes, 1));
brainGeometry.setAttribute("aRegion", new THREE.Float32BufferAttribute(pointRegions, 1));

const brainMaterial = new THREE.ShaderMaterial({
  uniforms: {
    uPixelRatio: { value: DPR },
    uScale: { value: 1.05 },
    uSelected: { value: -1 },
  },
  vertexShader: pointVertexShader,
  fragmentShader: pointFragmentShader,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
});

const brainPoints = new THREE.Points(brainGeometry, brainMaterial);
brainPoints.frustumCulled = false;
brainGroup.add(brainPoints);

/* ------------------------------------------------------------------ */
/*  SYNAPSES                                                           */
/* ------------------------------------------------------------------ */

const linePositions = [];
const lineColors = [];
const pulseEdges = [];

function addSegment(a, b, ca, cb) {
  linePositions.push(a.x, a.y, a.z, b.x, b.y, b.z);
  lineColors.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b);
}

function addEdgeRecord(a, b, color) {
  if (pulseEdges.length < 420) {
    pulseEdges.push({ a: a.clone(), b: b.clone(), color: color.clone() });
  }
}

/* neuron-neuron links */
const neuronPositions = neuronIndices.map((i) => shellPositions[i]);
const degrees = new Array(neuronPositions.length).fill(0);
const linkColor = new THREE.Color("#5fd8ff");

for (let i = 0; i < neuronPositions.length; i += 1) {
  if (degrees[i] >= 2) continue;
  for (let j = i + 1; j < neuronPositions.length; j += 1) {
    if (degrees[j] >= 2) continue;
    const a = neuronPositions[i];
    const b = neuronPositions[j];
    const dist = a.distanceTo(b);
    if (dist > 0.15 || dist < 0.05) continue;
    addSegment(a, b, linkColor.clone().multiplyScalar(0.2), linkColor.clone().multiplyScalar(0.38));
    addEdgeRecord(a, b, linkColor);
    degrees[i] += 1;
    degrees[j] += 1;
    if (degrees[i] >= 2) break;
  }
}

/* local dendrites inside each module */
REGIONS.forEach((region, index) => {
  const hub = regionCenters[index];
  const color = regionColors[index];
  const pts = regionPointIndices[index].map(
    (idx) => new THREE.Vector3(pointPositions[idx * 3], pointPositions[idx * 3 + 1], pointPositions[idx * 3 + 2])
  );

  const used = new Set();
  pts.forEach((p, i) => {
    if (used.has(i)) return;
    let best = -1;
    let bestDist = 0.11;
    for (let j = 0; j < pts.length; j += 1) {
      if (j === i || used.has(j)) continue;
      const d = p.distanceTo(pts[j]);
      if (d < bestDist) {
        bestDist = d;
        best = j;
      }
    }
    if (best >= 0) {
      used.add(i);
      used.add(best);
      addSegment(p, pts[best], color.clone().multiplyScalar(0.35), color.clone().multiplyScalar(0.55));
      addEdgeRecord(p, pts[best], color);
    }
  });

  pts.forEach((p, i) => {
    if (i % 11 !== 0) return;
    addSegment(hub, p, color.clone().multiplyScalar(0.28), color.clone().multiplyScalar(0.5));
  });
});

/* inter-module links */
HUB_LINKS.forEach(([a, b]) => {
  const pa = regionCenters[a];
  const pb = regionCenters[b];
  const ca = regionColors[a];
  const cb = regionColors[b];
  addSegment(pa, pb, ca.clone().multiplyScalar(0.55), cb.clone().multiplyScalar(0.55));
  addEdgeRecord(pa, pb, ca.clone().lerp(cb, 0.5));
});

const lineGeometry = new THREE.BufferGeometry();
lineGeometry.setAttribute("position", new THREE.Float32BufferAttribute(linePositions, 3));
lineGeometry.setAttribute("color", new THREE.Float32BufferAttribute(lineColors, 3));

const lineMaterial = new THREE.LineBasicMaterial({
  vertexColors: true,
  transparent: true,
  opacity: 0.5,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
});
const brainLines = new THREE.LineSegments(lineGeometry, lineMaterial);
brainGroup.add(brainLines);

/* ------------------------------------------------------------------ */
/*  PULSES                                                             */
/* ------------------------------------------------------------------ */

const PULSES = 190;
const pulsePositions = new Float32Array(PULSES * 3);
const pulseColors = new Float32Array(PULSES * 3);
const pulseData = [];

const pulseGeometry = new THREE.BufferGeometry();
pulseGeometry.setAttribute("position", new THREE.BufferAttribute(pulsePositions, 3));
pulseGeometry.setAttribute("color", new THREE.BufferAttribute(pulseColors, 3));

const pulseMaterial = new THREE.PointsMaterial({
  map: texture,
  size: 0.032,
  transparent: true,
  opacity: 0.95,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  vertexColors: true,
  sizeAttenuation: true,
});

const pulsePoints = new THREE.Points(pulseGeometry, pulseMaterial);
pulsePoints.frustumCulled = false;
brainGroup.add(pulsePoints);

function spawnPulse(pulse) {
  const edge = pulseEdges[Math.floor(Math.random() * pulseEdges.length)];
  pulse.edge = edge;
  pulse.t = Math.random();
  pulse.speed = rand(0.16, 0.46);
  const c = edge.color.clone().lerp(new THREE.Color("#ffffff"), 0.55);
  pulse.color = c;
}

for (let i = 0; i < PULSES; i += 1) {
  const pulse = { edge: null, t: 0, speed: 0.3, color: null };
  spawnPulse(pulse);
  pulseData.push(pulse);
}

/* ------------------------------------------------------------------ */
/*  CORE + HUBS                                                        */
/* ------------------------------------------------------------------ */

const coreGroup = new THREE.Group();
brainGroup.add(coreGroup);

const coreGlowOuter = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: texture,
    color: 0x2f6bff,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
);
coreGlowOuter.scale.setScalar(0.5);
coreGroup.add(coreGlowOuter);

const coreGlowInner = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: texture,
    color: 0x9ff4ff,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
);
coreGlowInner.scale.setScalar(0.24);
coreGroup.add(coreGlowInner);

const coreWire = new THREE.Mesh(
  new THREE.IcosahedronGeometry(0.3, 1),
  new THREE.MeshBasicMaterial({
    color: 0x5fd8ff,
    wireframe: true,
    transparent: true,
    opacity: 0.07,
    depthWrite: false,
  })
);
coreGroup.add(coreWire);
const hubs = [];

REGIONS.forEach((region, index) => {
  const color = new THREE.Color(region.color);
  const center = regionCenters[index];

  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: texture,
      color,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  glow.position.copy(center);
  glow.scale.setScalar(0.13);
  brainGroup.add(glow);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.045, 0.0018, 8, 64),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  ring.position.copy(center);
  ring.rotation.set(rand(0, TAU), rand(0, TAU), rand(0, TAU));
  brainGroup.add(ring);

  const hit = new THREE.Mesh(
    new THREE.SphereGeometry(0.17, 12, 12),
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
  );
  hit.position.copy(center);
  hit.userData.index = index;
  brainGroup.add(hit);

  hubs.push({
    region,
    index,
    color,
    center,
    glow,
    ring,
    hit,
    baseScale: 0.13,
    spin: new THREE.Vector3(rand(-0.2, 0.2), rand(-0.25, 0.25), rand(-0.2, 0.2)),
  });
});

/* ------------------------------------------------------------------ */
/*  LABELS                                                             */
/* ------------------------------------------------------------------ */

const labelsLayer = document.getElementById("labels");
const labelEls = REGIONS.map((region) => {
  const el = document.createElement("span");
  el.className = "node-label";
  el.style.color = region.color;
  el.innerHTML = `<i></i>${region.name}`;
  labelsLayer.appendChild(el);
  return el;
});

/* ------------------------------------------------------------------ */
/*  UI                                                                 */
/* ------------------------------------------------------------------ */

const moduleList = document.getElementById("moduleList");
const detail = document.getElementById("detail");
const detailTag = document.getElementById("detailTag");
const detailName = document.getElementById("detailName");
const detailDesc = document.getElementById("detailDesc");
const detailMetrics = document.getElementById("detailMetrics");
const tooltip = document.getElementById("tooltip");

const moduleItems = REGIONS.map((region, index) => {
  const li = document.createElement("li");
  li.className = "module-item";
  li.style.color = region.color;
  li.tabIndex = 0;
  li.setAttribute("role", "button");
  li.setAttribute("aria-label", `${region.name} — открыть карточку модуля`);
  li.innerHTML = `
    <i class="module-dot"></i>
    <span class="module-name" style="color:inherit">${region.name}</span>
    <span class="module-tag">0${index + 1}</span>
  `;
  li.querySelector(".module-name").style.color = "";
  li.addEventListener("click", () => select(selected === index ? -1 : index));
  li.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      select(selected === index ? -1 : index);
    }
  });
  moduleList.appendChild(li);
  return li;
});

let selected = -1;
let hovered = -1;
let fly = null;

function select(index) {
  selected = index;
  brainMaterial.uniforms.uSelected.value = index;
  controls.autoRotate = false;
  setHover(-1);
  tooltip.classList.remove("show");

  if (index >= 0) {
    const hubWorld = regionCenters[index]
      .clone()
      .multiplyScalar(1.1)
      .add(new THREE.Vector3(0, 0.02, 0));
    const offset = camera.position.clone().sub(hubWorld);
    const toCamera = hubWorld.clone().add(offset.setLength(3.0));
    fly = {
      fromCam: camera.position.clone(),
      toCam: toCamera,
      fromTarget: controls.target.clone(),
      toTarget: hubWorld.clone(),
      start: performance.now(),
      duration: 950,
    };
    controls.enabled = false;
  } else if (started && controls.target.lengthSq() > 0.002) {
    fly = {
      fromCam: camera.position.clone(),
      toCam: camera.position.clone().setLength(3.7),
      fromTarget: controls.target.clone(),
      toTarget: new THREE.Vector3(0, 0.02, 0),
      start: performance.now(),
      duration: 950,
    };
    controls.enabled = false;
  }

  moduleItems.forEach((el, i) => el.classList.toggle("active", i === index));
  labelsLayer.classList.toggle("has-selection", index >= 0);
  labelEls.forEach((el, i) => el.classList.toggle("active", i === index));

  if (index < 0) {
    detail.classList.remove("open");
    return;
  }

  const region = REGIONS[index];
  detailTag.textContent = `${region.tag} / 0${index + 1}`;
  detailName.textContent = region.name;
  detailDesc.textContent = region.desc;
  detailMetrics.innerHTML = region.metrics
    .map(
      ([key, value]) =>
        `<div><dt>${key}</dt><dd style="color:${region.color}">${value}</dd></div>`
    )
    .join("");
  detail.classList.add("open");
}

document.getElementById("detailClose").addEventListener("click", () => select(-1));

/* telemetry */
const statNeurons = document.getElementById("statNeurons");
const statSynapses = document.getElementById("statSynapses");
const statPulses = document.getElementById("statPulses");
const statFps = document.getElementById("statFps");
const loadVal = document.getElementById("loadVal");
const loadBar = document.getElementById("loadBar");
const memVal = document.getElementById("memVal");
const memBar = document.getElementById("memBar");

const totalPoints = pointPositions.length / 3;
const totalSynapses = linePositions.length / 6;

const format = (n) => n.toLocaleString("ru-RU").replace(/\u00a0/g, " ");
statNeurons.textContent = format(totalPoints);
statSynapses.textContent = format(totalSynapses);
statPulses.textContent = "0";

let load = 74;
let memory = 63;
let fps = 60;

function updateTelemetry() {
  load = clamp(load + rand(-5, 5), 58, 94);
  memory = clamp(memory + rand(-3, 4), 48, 86);
  loadVal.textContent = `${Math.round(load)}%`;
  memVal.textContent = `${Math.round(memory)}%`;
  loadBar.style.width = `${load}%`;
  memBar.style.width = `${memory}%`;
  statPulses.textContent = String(Math.round(rand(24, 52)));
  statFps.textContent = String(Math.round(fps));
  drawSpark();
}

/* sparkline */
const spark = document.getElementById("spark");
const sctx = spark.getContext("2d");
const sparkData = Array.from({ length: 64 }, () => rand(0.25, 0.8));

function drawSpark() {
  const w = spark.width;
  const h = spark.height;
  sctx.clearRect(0, 0, w, h);

  sparkData.shift();
  const prev = sparkData[sparkData.length - 1];
  sparkData.push(clamp(prev + rand(-0.18, 0.18), 0.08, 1));

  const pad = 8;
  const step = (w - pad * 2) / (sparkData.length - 1);
  const pointAt = (i) => [pad + i * step, h - pad - sparkData[i] * (h - pad * 2)];

  sctx.beginPath();
  sparkData.forEach((value, i) => {
    const [x, y] = pointAt(i);
    if (i === 0) sctx.moveTo(x, y);
    else sctx.lineTo(x, y);
  });
  sctx.lineTo(w - pad, h);
  sctx.lineTo(pad, h);
  sctx.closePath();
  const fill = sctx.createLinearGradient(0, 0, 0, h);
  fill.addColorStop(0, "rgba(63, 226, 255, 0.28)");
  fill.addColorStop(1, "rgba(63, 226, 255, 0)");
  sctx.fillStyle = fill;
  sctx.fill();

  sctx.beginPath();
  sparkData.forEach((value, i) => {
    const [x, y] = pointAt(i);
    if (i === 0) sctx.moveTo(x, y);
    else sctx.lineTo(x, y);
  });
  sctx.strokeStyle = "rgba(120, 240, 255, 0.9)";
  sctx.lineWidth = 1.6;
  sctx.shadowColor = "rgba(63, 226, 255, 0.8)";
  sctx.shadowBlur = 8;
  sctx.stroke();
  sctx.shadowBlur = 0;

  const [lx, ly] = pointAt(sparkData.length - 1);
  sctx.beginPath();
  sctx.arc(lx, ly, 1.8, 0, TAU);
  sctx.fillStyle = "#bdf6ff";
  sctx.fill();
}

updateTelemetry();
setInterval(updateTelemetry, 1600);

/* ------------------------------------------------------------------ */
/*  INTERACTION                                                        */
/* ------------------------------------------------------------------ */

const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const hitMeshes = hubs.map((hub) => hub.hit);

function updatePointer(event) {
  ndc.x = (event.clientX / window.innerWidth) * 2 - 1;
  ndc.y = -(event.clientY / window.innerHeight) * 2 + 1;
}

function pick() {
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects(hitMeshes, false);
  return hits.length ? hits[0].object.userData.index : -1;
}

function setHover(index, event) {
  if (hovered === index) {
    if (index >= 0 && event) positionTooltip(event);
    return;
  }
  if (hovered >= 0) {
    labelEls[hovered].classList.remove("hover");
    canvas.style.cursor = "grab";
  }
  hovered = index;
  if (index >= 0) {
    labelEls[index].classList.add("hover");
    canvas.style.cursor = "pointer";
    if (event) {
      tooltip.textContent = `${REGIONS[index].name} · открыть`;
      tooltip.classList.add("show");
      positionTooltip(event);
    }
  } else {
    tooltip.classList.remove("show");
  }
}

function positionTooltip(event) {
  tooltip.style.left = `${event.clientX}px`;
  tooltip.style.top = `${event.clientY}px`;
}

canvas.addEventListener("pointermove", (event) => {
  updatePointer(event);
  setHover(pick(), event);
});

canvas.addEventListener("pointerleave", () => {
  setHover(-1);
  tooltip.classList.remove("show");
});

let pointerDown = null;

canvas.addEventListener("pointerdown", (event) => {
  if (event.button !== 0 && event.pointerType === "mouse") return;
  pointerDown = { x: event.clientX, y: event.clientY, id: event.pointerId };
  controls.autoRotate = false;
});

canvas.addEventListener("pointerup", (event) => {
  if (!pointerDown || pointerDown.id !== event.pointerId) return;
  const moved = Math.hypot(event.clientX - pointerDown.x, event.clientY - pointerDown.y);
  pointerDown = null;
  if (moved < 8) {
    updatePointer(event);
    select(pick());
  }
  window.clearTimeout(resumeTimer);
  resumeTimer = window.setTimeout(() => {
    if (selected < 0) controls.autoRotate = true;
  }, 4200);
});

let resumeTimer = 0;
controls.addEventListener("start", () => {
  controls.autoRotate = false;
  window.clearTimeout(resumeTimer);
});

controls.addEventListener("end", () => {
  window.clearTimeout(resumeTimer);
  resumeTimer = window.setTimeout(() => {
    if (selected < 0) controls.autoRotate = true;
  }, 5000);
});

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape") select(-1);
});

/* ------------------------------------------------------------------ */
/*  ANIMATION                                                          */
/* ------------------------------------------------------------------ */

const clock = new THREE.Clock();
const labelVector = new THREE.Vector3();
const intro = {
  from: new THREE.Vector3(0.4, 2.2, 6.2),
  to: new THREE.Vector3(1.55, 0.7, 3.25),
  start: performance.now(),
  duration: 2800,
};

const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

let started = false;
let elapsed = 0;

function animate() {
  requestAnimationFrame(animate);

  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;

  /* intro camera */
  if (!started) {
    const t = clamp((performance.now() - intro.start) / intro.duration, 0, 1);
    const e = easeInOut(t);
    camera.position.lerpVectors(intro.from, intro.to, e);
    camera.lookAt(0, 0.02, 0);
    if (t >= 1) {
      started = true;
      controls.enabled = true;
      controls.update();
      document.getElementById("loader").classList.add("done");
      setTimeout(() => document.getElementById("loader").remove(), 1200);
    }
  } else if (fly) {
    const t = clamp((performance.now() - fly.start) / fly.duration, 0, 1);
    const e = easeInOut(t);
    camera.position.lerpVectors(fly.fromCam, fly.toCam, e);
    controls.target.lerpVectors(fly.fromTarget, fly.toTarget, e);
    camera.lookAt(controls.target);
    if (t >= 1) {
      fly = null;
      controls.enabled = true;
      controls.update();
    }
  } else {
    controls.update();
  }

  /* fps */
  if (dt > 0) fps = fps * 0.92 + (1 / dt) * 0.08;

  /* pulses */
  for (let i = 0; i < PULSES; i += 1) {
    const pulse = pulseData[i];
    pulse.t += dt * pulse.speed;
    if (pulse.t >= 1) spawnPulse(pulse);

    const { a, b, color } = pulse.edge;
    const j = i * 3;
    pulsePositions[j] = a.x + (b.x - a.x) * pulse.t;
    pulsePositions[j + 1] = a.y + (b.y - a.y) * pulse.t;
    pulsePositions[j + 2] = a.z + (b.z - a.z) * pulse.t;
    const glow = 0.55 + 0.45 * Math.sin(pulse.t * Math.PI);
    pulseColors[j] = color.r * glow;
    pulseColors[j + 1] = color.g * glow;
    pulseColors[j + 2] = color.b * glow;
  }
  pulseGeometry.attributes.position.needsUpdate = true;
  pulseGeometry.attributes.color.needsUpdate = true;

  /* core breathing */
  const breathe = 1 + Math.sin(elapsed * 1.25) * 0.06;
  coreGlowOuter.scale.setScalar(0.5 * breathe);
  coreGlowInner.scale.setScalar(0.24 * (2 - breathe));
  coreWire.rotation.y += dt * 0.12;
  coreWire.rotation.x += dt * 0.05;

  const focus = selected >= 0 ? 1 : 0;
  coreGlowOuter.material.opacity += ((0.5 - focus * 0.32) - coreGlowOuter.material.opacity) * 0.08;
  coreGlowInner.material.opacity += ((0.5 - focus * 0.22) - coreGlowInner.material.opacity) * 0.08;
  coreWire.material.opacity += ((0.07 - focus * 0.04) - coreWire.material.opacity) * 0.08;

  /* hub rings + selection pulse */
  hubs.forEach((hub, i) => {
    hub.ring.rotation.x += hub.spin.x * dt;
    hub.ring.rotation.y += hub.spin.y * dt;
    hub.ring.rotation.z += hub.spin.z * dt;

    let target = hub.baseScale;
    if (i === selected) target = hub.baseScale * 2.4 * (1 + Math.sin(elapsed * 3) * 0.12);
    else if (i === hovered) target = hub.baseScale * 1.6;
    else if (selected >= 0) target = hub.baseScale * 0.55;
    hub.glow.scale.lerp(new THREE.Vector3(target, target, target), 0.15);

    const glowOpacity = selected >= 0 ? (i === selected ? 1 : 0.12) : 0.6;
    hub.glow.material.opacity += (glowOpacity - hub.glow.material.opacity) * 0.12;
    hub.ring.material.opacity += ((i === selected ? 0.85 : 0.35) - hub.ring.material.opacity) * 0.1;
  });

  /* focus mode: dim the rest of the network */
  const lineTarget = selected >= 0 ? 0.14 : 0.5;
  lineMaterial.opacity += (lineTarget - lineMaterial.opacity) * 0.08;
  const pulseTarget = selected >= 0 ? 0.35 : 0.95;
  pulseMaterial.opacity += (pulseTarget - pulseMaterial.opacity) * 0.08;

  /* stars drift */
  stars.rotation.y += dt * 0.006;
  stars.rotation.x += dt * 0.002;

  /* labels */
  const w = window.innerWidth;
  const h = window.innerHeight;
  REGIONS.forEach((region, i) => {
    labelVector.set(region.pos[0] * 1.1, region.pos[1] * 1.1 + 0.24, region.pos[2] * 1.1);
    labelVector.project(camera);
    const x = (labelVector.x * 0.5 + 0.5) * w;
    const y = (-labelVector.y * 0.5 + 0.5) * h;
    const visible = labelVector.z < 1;
    const el = labelEls[i];
    el.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px)`;
    el.style.display = visible ? "" : "none";
  });

  composer.render();
}

/* ------------------------------------------------------------------ */
/*  RESIZE                                                             */
/* ------------------------------------------------------------------ */

function onResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.fov = w / h < 0.85 ? 66 : 42;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
  renderer.setSize(w, h);
  composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
  composer.setSize(w, h);
  bloom.setSize(w, h);
}

window.addEventListener("resize", onResize);

/* start */
drawSpark();
animate();

/* small debug handle (also useful for automated checks) */
window.__aibrain = {
  camera,
  hubs,
  select,
  get selected() {
    return selected;
  },
};
