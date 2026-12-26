// The sign-in page's 3D scene: a crystal floating over podium steps that climb like a bar chart, with coins, clouds
// and dust. Decoration only: if it fails to start, the page works without it. Served before signing in, so nothing
// private belongs here.
import * as T from "./three.min.js";

const light = document.documentElement.dataset.theme === "light";
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const C = light
  ? { fog: 0xe9e5d6, stone: 0xfaf4e6, foot: 0xb4cde0, cloud: 0xffffff, edge: 0xffffff, gem: [0x2589d8, 0x8ccbf6, 0x4aa5ea, 0x1467b4, 0xe2f2ff, 0x2f93e0, 0xff9a66], shine: 0xffffff,
      glow: 0x9fd4ff, sky: 0xffffff, ground: 0x9cc4e4, sun: 0xfff1d8, rim: 0x3f9fe6, warm: 0xff783d, coins: [0xff783d, 0x2589d8, 0xf0b840], dust: 0x2589d8 }
  : { fog: 0x05031a, stone: 0x6a5f9e, foot: 0x0a0624, cloud: 0x8f86c4, edge: 0xe4dcff, gem: [0x6331fb, 0xb59cff, 0x7a48ff, 0x3f16e0, 0xd9ccff, 0x5a28f5, 0x88f9cd], shine: 0xffffff,
      glow: 0x8a5cff, sky: 0x8d84c8, ground: 0x120a30, sun: 0xe9e4ff, rim: 0x7a4dff, warm: 0x88f9cd, coins: [0x88f9cd, 0x8b62ff, 0xf5cf7a], dust: 0xbcaeff };

const canvas = document.getElementById("scene"), card = document.querySelector("main");
const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = light ? 1.3 : 1.2;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
const scene = new T.Scene(), camera = new T.PerspectiveCamera(30, 1, 1, 80);
scene.fog = new T.Fog(C.fog, 17, 34);

// ---- light ----
const add = (parent, object, x = 0, y = 0, z = 0) => { object.position.set(x, y, z); parent.add(object); return object; };
{ // a dark room with a few coloured lamps, for the reflections in the crystal and the coins
  const room = new T.Scene(), box = new T.BoxGeometry();
  const lamp = (color, power, x, y, z, w, h, d) => {
    const m = add(room, new T.Mesh(box, new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power) })), x, y, z);
    m.scale.set(w, h, d);
  };
  const walls = add(room, new T.Mesh(box, new T.MeshBasicMaterial({ color: light ? 0xb9c6cf : 0x120a3a, side: T.BackSide })));
  walls.scale.setScalar(20);
  lamp(0xffffff, light ? 5 : 7, -5, 8, 4, 5, .2, 4);
  lamp(C.rim, 9, -9, 1, 0, .2, 8, 5);
  lamp(C.warm, light ? 3 : 4, 9, -1, 2, .2, 5, 4);
  lamp(0xffffff, 3, 3, 3, 9, 1.2, 6, .2);
  const maker = new T.PMREMGenerator(renderer);
  scene.environment = maker.fromScene(room, .03).texture;
  scene.environmentIntensity = light ? .55 : .5;
}
scene.add(new T.HemisphereLight(C.sky, C.ground, light ? 1.7 : .55));
const sun = add(scene, new T.DirectionalLight(C.sun, light ? 2.3 : 1.15), -6, 10, 8);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.radius = 6;
sun.shadow.bias = -.0008;
sun.shadow.normalBias = .08;
Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 30 });
const gemLight = add(scene, new T.PointLight(C.glow, 1, 12, 1.7), .7, .7, .3);
add(scene, new T.DirectionalLight(C.rim, light ? 1 : 3), 8, 2, -5);

// ---- podium: rises from below, one block after another ----
const stone = new T.MeshStandardMaterial({ vertexColors: true, roughness: .55, envMapIntensity: light ? 1 : .55 });
const solid = (geometry, material = stone) => {
  const m = new T.Mesh(geometry, material);
  m.castShadow = m.receiveShadow = true;
  return m;
};
const DEEP = 40, risers = [];
const shade = (geometry) => {   // the stone fades into the page's colour toward its foot
  const top = new T.Color(C.stone), foot = new T.Color(C.foot), mix = new T.Color(), spots = geometry.attributes.position, colors = [];
  for (let i = 0; i < spots.count; i++) {
    mix.copy(top).lerp(foot, Math.min(1, (DEEP / 2 - spots.getY(i)) / 5));
    colors.push(mix.r, mix.g, mix.b);
  }
  geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  return geometry;
};
const block = (x, top, z, w, d) => risers.push(add(scene, solid(shade(new T.BoxGeometry(w, DEEP, d, 1, 40, 1))), x, top - DEEP / 2, z));
block(-3.6, -3.5, .5, 1.12, 1.5);
block(-2.45, -2.75, .5, 1.12, 1.5);
block(-1.3, -1.9, .5, 1.12, 1.5);
block(-1.0, -3.3, 2.0, 1.7, 1.3);
block(.75, -4.1, 2.35, 1.8, 1.1);
risers.push(add(scene, solid(shade(new T.CylinderGeometry(1.55, 1.55, DEEP, 96, 40))), .7, -DEEP / 2 - .6, 0));
block(2.75, -1.35, -.5, 1.25, 1.6);
const homes = risers.map((m) => m.position.y);

// ---- the crystal ----
const gem = new T.Group();
{
  const sides = 7, levels = [[1.72, .34], [1.12, .80], [-.62, .90], [-1.32, .50], [-1.72, .13]];
  const wobble = [.0, .09, -.07, .06, -.1, .08, -.04];   // uneven on purpose, like a grown crystal
  const ring = levels.map(([y, r], k) => Array.from({ length: sides }, (_, i) => {
    const a = (i + wobble[(i + k) % sides] * 2) / sides * Math.PI * 2, far = r * (1 + wobble[(i * 3 + k) % sides]);
    return new T.Vector3(Math.cos(a) * far, y + wobble[(i * 2 + k) % sides] * 1.6, Math.sin(a) * far);
  }));
  const points = [], colors = [], paint = new T.Color(), mix = new T.Color(), shine = new T.Color(C.shine);
  const face = (n, ...corners) => {
    paint.setHex(C.gem[n % C.gem.length]);
    for (const p of corners) {
      points.push(p.x, p.y, p.z);
      mix.copy(paint).lerp(shine, (light ? .55 : .8) * Math.pow(Math.max(0, -p.y - .1) / 1.8, 1.4));   // lit from the glow below
      colors.push(mix.r, mix.g, mix.b);
    }
  };
  const tip = new T.Vector3(.08, 1.88, 0), foot = new T.Vector3(0, -1.92, 0);
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    face(i, ring[0][j], ring[0][i], tip);
    for (let k = 0; k < levels.length - 1; k++) {
      const n = i * 2 + k * 5;
      face(n, ring[k][i], ring[k][j], ring[k + 1][i]);
      face(k < 3 ? n : n + 1, ring[k][j], ring[k + 1][j], ring[k + 1][i]);
    }
    face(i + 2, ring[4][i], ring[4][j], foot);
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  shape.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  shape.computeVertexNormals();   // no shared corners, so every facet stays flat
  // In layers: the far facets glowing through, the near ones as tinted glass, sharp reflections on top, lit edges
  const glass = (side, opacity) => new T.MeshBasicMaterial({ vertexColors: true, side, transparent: true, opacity, depthWrite: false, fog: false, toneMapped: false });
  const gloss = new T.MeshPhysicalMaterial({ color: 0x000000, transparent: true, opacity: light ? .22 : 1, blending: T.AdditiveBlending, depthWrite: false, fog: false,
    roughness: .05, clearcoat: 1, clearcoatRoughness: .02, envMapIntensity: light ? .4 : 2.6, iridescence: .5, iridescenceIOR: 1.6 });
  const edges = new T.LineBasicMaterial({ color: C.edge, transparent: true, opacity: light ? .6 : .5, depthWrite: false, fog: false, toneMapped: false });
  [new T.Mesh(shape, glass(T.BackSide, 1)), new T.Mesh(shape, glass(T.FrontSide, .5)), new T.Mesh(shape, gloss),
    new T.LineSegments(new T.EdgesGeometry(shape, 4), edges)].forEach((layer, i) => { layer.renderOrder = 3 + i; gem.add(layer); });
}
add(scene, gem, .7, 2.05, 0);

// ---- soft glow, drawn as a blurred dot ----
const drawing = (size, paint) => {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  paint(c.getContext("2d"), size);
  const t = new T.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
};
const dot = drawing(128, (g, s) => {
  const fade = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  fade.addColorStop(0, "rgba(255,255,255,1)"); fade.addColorStop(.25, "rgba(255,255,255,.45)"); fade.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = fade; g.fillRect(0, 0, s, s);
});
const glow = (color, opacity, w, h, x, y, z) => {
  const s = add(scene, new T.Sprite(new T.SpriteMaterial({ map: dot, color, opacity, transparent: true, depthWrite: false, fog: false,
    blending: light ? T.NormalBlending : T.AdditiveBlending })), x, y, z);
  s.scale.set(w, h, 1);
  return s;
};
const halo = glow(C.glow, 1, 8, 8.5, .7, 1.7, -1.6);
const pool = glow(C.glow, 1, 4.6, 2.0, .7, -.1, .4);
pool.material.depthTest = false;   // it spills over the pillar's edge like real glare
pool.renderOrder = 1;
const spark = glow(0xffffff, 1, 1.9, 1.7, .7, .28, 1);
const HALO = light ? .55 : .5, POOL = light ? .7 : .75, LAMP = light ? 5 : 34;

// ---- coins ----
const coins = [["₿", C.coins[0], 1.0, -1.02, -2.02, 2.15, -.35], ["$", C.coins[1], .82, 2.8, -.38, -.2, .45], ["€", C.coins[2], .8, -2.45, -1.8, .5, .3]]
  .map(([mark, color, size, x, y, z, turn], i) => {
    const relief = (dark) => drawing(256, (g, s) => {   // white is raised: a rim and the sign
      g.fillStyle = dark; g.fillRect(0, 0, s, s);
      g.strokeStyle = g.fillStyle = "#fff"; g.lineWidth = 13;
      g.beginPath(); g.arc(s / 2, s / 2, s * .425, 0, 7); g.stroke();
      g.font = `700 ${s * .52}px Inter, "Segoe UI", system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "alphabetic";
      const m = g.measureText(mark);
      g.fillText(mark, s / 2, s / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    });
    const map = relief("#b9b9b9");
    map.colorSpace = T.SRGBColorSpace;
    const metal = { color, metalness: .35, roughness: .3, envMapIntensity: 1.5, emissive: color, emissiveIntensity: light ? .08 : .16 };
    const side = new T.MeshStandardMaterial(metal);
    const face = new T.MeshStandardMaterial({ ...metal, map, bumpMap: relief("#000"), bumpScale: 3 });
    const disc = solid(new T.CylinderGeometry(size * .78, size * .78, .2, 72), [side, face, face]);
    disc.rotation.set(Math.PI / 2, Math.PI / 2, 0);   // stood up, its face to the viewer and the sign upright
    const coin = add(scene, new T.Group(), x, y, z);
    coin.add(disc);
    return { coin, y, turn, i };
  });

// ---- clouds: a few overlapping balls each ----
const puffs = [[0, 0, 0, .62], [.62, -.1, .1, .48], [-.62, -.12, .05, .46], [.28, .32, -.05, .46], [-.3, .24, .1, .42], [1.05, -.22, 0, .3], [-1.04, -.24, 0, .28], [.1, -.16, .36, .42]];
const ball = new T.SphereGeometry(1, 32, 24);
const fluff = new T.MeshStandardMaterial({ color: C.cloud, roughness: 1, envMapIntensity: .6, emissive: C.cloud, emissiveIntensity: light ? .3 : .16 });
const clouds = [[-3.3, 1.7, -1.5, .82], [3.7, 3.1, -2.2, .8], [2.5, -2.3, 2.2, .7], [-4.3, -.9, -.8, .6], [-.9, 3.9, -3, .55]].map(([x, y, z, size], i) => {
  const cloud = add(scene, new T.InstancedMesh(ball, fluff, puffs.length), x, y, z), place = new T.Object3D();
  puffs.forEach(([px, py, pz, r], k) => {
    place.position.set(i % 2 ? -px : px, py, pz); place.scale.setScalar(r); place.updateMatrix(); cloud.setMatrixAt(k, place.matrix);
  });
  cloud.scale.setScalar(size);
  return { cloud, x, y, size, i };
});

// ---- dust ----
const DUST = 90, specks = Array.from({ length: DUST }, (_, i) => ({
  x: ((i * 37) % 97) / 97 * 12 - 6, y: ((i * 61) % 89) / 89 * 11, z: ((i * 23) % 71) / 71 * 7 - 4, speed: .12 + (i % 7) * .035 }));
const cloudOfDust = new T.BufferGeometry();
cloudOfDust.setAttribute("position", new T.Float32BufferAttribute(new Float32Array(DUST * 3), 3));
scene.add(new T.Points(cloudOfDust, new T.PointsMaterial({ map: dot, color: C.dust, size: .1, transparent: true, opacity: light ? .5 : .8, depthWrite: false,
  blending: light ? T.NormalBlending : T.AdditiveBlending })));

// ---- fitting the scene to the page: left of the card, or above it on a phone ----
const FAR = 17, WIDE = 9.4, HIGH = 9.2, MIDDLE = new T.Vector3(-.3, -.35, 0);
{ // seen from a little above and to the left; the view never moves
  const turn = -.06, tip = .20;
  camera.position.set(MIDDLE.x + Math.sin(turn) * Math.cos(tip) * FAR, MIDDLE.y + Math.sin(tip) * FAR, MIDDLE.z + Math.cos(turn) * Math.cos(tip) * FAR);
  camera.lookAt(MIDDLE);
}
let detail = 1;   // lowered when the device can't keep up
const fit = () => {
  const w = canvas.clientWidth, h = canvas.clientHeight, beside = matchMedia("(min-width: 861px)").matches;
  const at = card.getBoundingClientRect(), top = at.top + scrollY;
  const box = beside ? [0, h * .02, at.left + 10, h * 1.10] : [-20, 6, w + 20, top + 50];
  const scale = Math.min((box[2] - box[0]) / WIDE, (box[3] - box[1]) / HIGH);
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2, Math.sqrt(2.6e6 / (w * h))) * detail);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = Math.atan(h / scale / 2 / FAR) * 360 / Math.PI;
  // On the left; in a wide window the spare space is split between the edge and the gap to the card
  const x = beside ? WIDE * scale / 2 + (box[2] - WIDE * scale) * .35 : w / 2;
  document.documentElement.style.setProperty("--scene-x", `${x + scale}px`);   // the page's glow sits behind the crystal
  document.documentElement.style.setProperty("--card-x", `${at.left + at.width / 2}px`);
  camera.setViewOffset(w, h, w / 2 - x, h / 2 - (box[1] + box[3]) / 2, w, h);
};

// ---- motion ----
const ease = (t) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 4);
let spin = 0, hurry = 0, last = 0, slow = 0, counted = 0;
const frame = (t, step) => {   // t: seconds since the start
  risers.forEach((m, i) => { m.position.y = homes[i] - 7 * (1 - ease((t - i * .09) / 1.3)); });
  const land = ease((t - .55) / 1.5);
  spin += step * (.35 + hurry * 5);
  gem.position.y = 2.05 + (1 - land) * 5 + Math.sin(t * 1.1) * .13;
  gem.rotation.set(Math.sin(t * .7) * .05, spin + (1 - land) * 4, .1 + Math.sin(t * .9) * .04);
  const pulse = (.88 + .12 * Math.sin(t * 1.9)) * land * (1 + hurry * .6);
  gemLight.intensity = LAMP * pulse;
  halo.material.opacity = HALO * pulse;
  pool.material.opacity = POOL * pulse;
  spark.material.opacity = pulse;
  for (const { coin, y, turn, i } of coins) {
    const come = ease((t - .8 - i * .15) / 1.2);
    coin.position.y = y + (1 - come) * 4 + Math.abs(Math.sin(t * .8 + i * 2)) * .12;
    coin.scale.setScalar(Math.max(.001, come));
    coin.rotation.y = turn + (1 - come) * 7 + Math.sin(t * .6 + i * 2.1) * .4;
  }
  for (const { cloud, x, y, size, i } of clouds) {
    const come = ease((t - .4 - i * .12) / 1.6);
    cloud.position.x = x + Math.sin(t * .22 + i * 1.7) * .4 + (1 - come) * (x < 0 ? -3 : 3);
    cloud.position.y = y + Math.sin(t * .5 + i) * .1;
    cloud.scale.setScalar(size * Math.max(.001, come));
  }
  const spots = cloudOfDust.attributes.position;
  specks.forEach((d, i) => spots.setXYZ(i, d.x + Math.sin(t * .4 + i) * .2, (d.y + t * d.speed) % 11 - 5.5, d.z));
  spots.needsUpdate = true;
  renderer.render(scene, camera);
};

// After a wrong password, and with "reduce motion" on, the scene is already in place
const settled = document.querySelector(".msg") || still ? 6 : 0;
let clock = settled;
new ResizeObserver(() => { fit(); frame(clock, 0); }).observe(canvas);
fit();
frame(clock, 0);
canvas.classList.add("ready");
if (!still) {
  document.querySelector("form")?.addEventListener("submit", () => { hurry = 1; });   // the crystal spins up while signing in
  const run = (now) => {
    const step = Math.min(.05, (now - (last || now)) / 1000);   // a hidden tab picks up where it stopped
    last = now;
    clock += step;
    frame(clock, step);
    // Under about 40 frames a second over 45 frames: draw fewer pixels
    slow += step; if (++counted === 45) { if (slow > 45 / 40 && detail > .65) { detail -= .2; fit(); frame(clock, 0); } slow = counted = 0; }
    requestAnimationFrame(run);
  };
  requestAnimationFrame(run);
}
