// Genera los modelos del visor OA 3D en src/assets/3d_glb/.
// Uso: npm run models:3d
//
// Contrato con VisualizerWindow.tsx:
//  - 8 nodos Bar_<hz>Hz: una sola malla, base en y=0 y altura 1. El visor los
//    escala en Y con el audio. Su color sale de la emisión del material.
//  - Los nodos estáticos deben empezar por "Floor" o no se dibujan.
//  - El material Mat_Floor recibe el color de piso/paredes elegido.
//  - extras (userData) opcionales:
//      tileUV: true      la textura se repite con la altura en vez de estirarse
//      spin: <rad/s>     el nodo gira mientras suena la música
//      warpRadius: <r>   disco de ese radio que puede balancearse al girar
//  - Logo_Anchor (nodo vacío): centro del logo OA y extras.scale opcional. Sin él
//    el logo va delante de las barras.
//  - Track_Label (nodo vacío, extras.radius): etiqueta con logo, pista y artista.
//  - Santa_Anchor (nodo vacío, extras.scale opcional): sitio de Papá Noel y el árbol
//    en fechas navideñas. Sin él van delante de las barras, a la izquierda.
//  - Tonearm_Pivot (nodo vacío, extras.length): eje del brazo opcional que dibuja
//    VinylTonearm.tsx, con la aguja a esa distancia. Avanza con la pista.
//  - Speaker_Anchor (nodo vacío, extras.spread): sitio de la caja hifi derecha y
//    cuánto se separa por cada multiplicación de las barras.
//  - Traffic_Lane_* (nodos vacíos, extras.direction 1/-1 y extras.speed): carriles
//    por los que pasan los vehículos opcionales de CityTraffic.tsx.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../src/assets/3d_glb');
const HZ = [40, 80, 160, 400, 1000, 2500, 6000, 12000];
const BAR_X = HZ.map((_, i) => -3.15 + i * 0.9);

// Aleatorio con semilla: el mismo script produce siempre los mismos archivos.
let seed = 1;
const rnd = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const range = (a, b) => a + rnd() * (b - a);

// ── Textura PNG (fila 0 = v 0) ───────────────────────────────────────────────
function png(size, pixel, height = size) {
  const raw = Buffer.alloc(height * (size * 4 + 1));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < size; x++) {
      const [r, g, b, a = 1] = pixel((x + 0.5) / size, (y + 0.5) / height);
      const o = y * (size * 4 + 1) + 1 + x * 4;
      [r, g, b, a].forEach((c, k) => { raw[o + k] = Math.round(Math.min(1, Math.max(0, c)) * 255); });
    }
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(zlib.crc32 ? zlib.crc32(body) : crc32(body), body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]);
}
function crc32(buf) {
  let c = ~0;
  for (const byte of buf) {
    c ^= byte;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return ~c >>> 0;
}
const gray = (fn) => (u, v) => { const g = fn(u, v); return [g, g, g]; };

// ── Escritor GLB mínimo ──────────────────────────────────────────────────────
class Glb {
  constructor() {
    this.chunks = [];
    this.size = 0;
    this.json = {
      asset: { version: '2.0', generator: 'OA Player generate-visualizer-models' },
      scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], materials: [],
      accessors: [], bufferViews: [], buffers: [],
      extensionsUsed: ['KHR_materials_emissive_strength'],
    };
  }
  view(buffer, target) {
    const data = Buffer.concat([buffer, Buffer.alloc((4 - (buffer.length % 4)) % 4)]);
    this.json.bufferViews.push({ buffer: 0, byteOffset: this.size, byteLength: buffer.length, ...(target && { target }) });
    this.chunks.push(data);
    this.size += data.length;
    return this.json.bufferViews.length - 1;
  }
  texture(buffer) {
    const j = this.json;
    j.images ??= []; j.textures ??= [];
    j.samplers ??= [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }];
    j.images.push({ mimeType: 'image/png', bufferView: this.view(buffer) });
    j.textures.push({ source: j.images.length - 1, sampler: 0 });
    return { index: j.textures.length - 1 };
  }
  material(name, { color = [0.05, 0.05, 0.05, 1], emissive = [0, 0, 0], strength = 1, metal = 0, rough = 0.5, map, emissiveMap, blend } = {}) {
    this.json.materials.push({
      name, doubleSided: true, emissiveFactor: emissive,
      pbrMetallicRoughness: { baseColorFactor: color, metallicFactor: metal, roughnessFactor: rough, ...(map && { baseColorTexture: map }) },
      ...(emissiveMap && { emissiveTexture: emissiveMap }),
      ...(blend && { alphaMode: 'BLEND' }),
      extensions: { KHR_materials_emissive_strength: { emissiveStrength: strength } },
    });
    return this.json.materials.length - 1;
  }
  mesh(name, geometry, material, { position, rotationY, scale, extras, mode } = {}) {
    const attributes = {};
    for (const [key, attr, type] of [['POSITION', 'position', 'VEC3'], ['NORMAL', 'normal', 'VEC3'], ['TEXCOORD_0', 'uv', 'VEC2']]) {
      const src = geometry.getAttribute(attr);
      if (!src) continue;
      const array = Float32Array.from(src.array);
      const accessor = { bufferView: this.view(Buffer.from(array.buffer), 34962), componentType: 5126, count: src.count, type };
      if (attr === 'position') {
        const box = new THREE.Box3().setFromBufferAttribute(new THREE.BufferAttribute(array, 3));
        accessor.min = box.min.toArray(); accessor.max = box.max.toArray();
      }
      attributes[key] = this.json.accessors.push(accessor) - 1;
    }
    const primitive = { attributes, material, ...(mode != null && { mode }) };
    if (geometry.index) {
      const index = Uint32Array.from(geometry.index.array);
      primitive.indices = this.json.accessors.push({
        bufferView: this.view(Buffer.from(index.buffer), 34963), componentType: 5125, count: index.length, type: 'SCALAR',
      }) - 1;
    }
    this.json.meshes.push({ name, primitives: [primitive] });
    this.node({
      name, mesh: this.json.meshes.length - 1,
      ...(position && { translation: position }), ...(scale && { scale }), ...(extras && { extras }),
      ...(rotationY && { rotation: [0, Math.sin(rotationY / 2), 0, Math.cos(rotationY / 2)] }),
    });
  }
  node(node) {
    this.json.scenes[0].nodes.push(this.json.nodes.push(node) - 1);
  }
  save(file) {
    this.json.buffers = [{ byteLength: this.size }];
    const text = Buffer.from(JSON.stringify(this.json));
    const json = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
    const bin = Buffer.concat(this.chunks);
    const head = (length, type) => { const b = Buffer.alloc(8); b.writeUInt32LE(length, 0); b.writeUInt32LE(type, 4); return b; };
    const top = Buffer.alloc(12);
    top.writeUInt32LE(0x46546c67, 0); top.writeUInt32LE(2, 4); top.writeUInt32LE(28 + json.length + bin.length, 8);
    fs.writeFileSync(path.join(OUT, file), Buffer.concat([top, head(json.length, 0x4e4f534a), json, head(bin.length, 0x004e4942), bin]));
    console.log(file, `${Math.round((28 + json.length + bin.length) / 1024)} KB`);
  }
}

// ── Piezas comunes ───────────────────────────────────────────────────────────
const plane = (w, d, x = 0, y = 0, z = 0) => new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, y, z);

// Mismo cuarto que default.glb: piso de 150 y cuatro paredes.
function room(floorY = 0) {
  const parts = [plane(150, 150, 0, floorY)];
  for (let i = 0; i < 4; i++) parts.push(new THREE.PlaneGeometry(150, 75).translate(0, 36, -74).rotateY((i * Math.PI) / 2));
  return mergeGeometries(parts);
}

function bars(glb, geometryAt, colors, options) {
  HZ.forEach((hz, i) => {
    const material = glb.material(`Mat_${hz}Hz`, { emissive: colors[i], strength: 2, ...options.material });
    glb.mesh(`Bar_${hz}Hz`, geometryAt(i), material, options.node(i));
  });
}

// ── 1. Cristal ───────────────────────────────────────────────────────────────
function crystal() {
  seed = 11;
  const glb = new Glb();
  const facets = [1, 0.42, 0.7, 0.3, 0.85, 0.5];
  const facetMap = glb.texture(png(256, gray((u, v) => {
    if (v > 0.9) return 0.3 + 0.35 * facets[Math.floor(u * 6)];
    const f = (u * 6) % 1;
    const edge = Math.max(0, 1 - Math.min(f, 1 - f) / 0.06);
    return Math.max(edge * 0.6, facets[Math.floor(u * 6)] * (0.32 + 0.45 * (v / 0.9)));
  })));
  // Prisma hexagonal con punta tallada, cada cara con su propio brillo.
  const prism = (radius, tip) => {
    const pos = [], uv = [], shoulder = 1 - tip;
    for (let k = 0; k < 6; k++) {
      const p = (n, y) => [Math.sin((n * Math.PI) / 3) * radius, y, Math.cos((n * Math.PI) / 3) * radius];
      const u0 = (k + 0.01) / 6, u1 = (k + 0.99) / 6;
      pos.push(...p(k, 0), ...p(k + 1, 0), ...p(k + 1, shoulder), ...p(k, 0), ...p(k + 1, shoulder), ...p(k, shoulder));
      uv.push(u0, 0.01, u1, 0.01, u1, 0.89, u0, 0.01, u1, 0.89, u0, 0.89);
      pos.push(...p(k, shoulder), ...p(k + 1, shoulder), 0, 1, 0);
      uv.push(u0, 0.95, u1, 0.95, (u0 + u1) / 2, 0.95);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    return g;
  };
  const colors = [[1, 0.05, 0.35], [1, 0.25, 0.1], [1, 0.6, 0.05], [0.15, 1, 0.35], [0, 0.85, 1], [0.1, 0.35, 1], [0.5, 0.1, 1], [1, 0.1, 0.9]];
  bars(glb, () => prism(0.38, 0.14), colors, {
    material: { emissiveMap: facetMap, rough: 0.08, metal: 0.1, color: [0.12, 0.14, 0.18, 0.86], blend: true },
    node: (i) => ({ position: [BAR_X[i], 0, 0] }),
  });

  // Losas hexagonales con juntas finas y luz al 50 %, para que el piso se vea liso.
  const R = 1.05, tiles = [], glow = glb.material('Mat_HexGlow', { color: [0.05, 0.05, 0.05, 0.5], emissive: [0.08, 0.5, 0.9], strength: 0.8, blend: true });
  for (let q = -22; q <= 22; q++) {
    for (let r = -22; r <= 22; r++) {
      const x = R * Math.sqrt(3) * (q + r / 2), z = R * 1.5 * r;
      if (Math.hypot(x, z) < 27) tiles.push(new THREE.CircleGeometry(R * 0.978, 6, Math.PI / 6).rotateX(-Math.PI / 2).translate(x, 0, z));
    }
  }
  const stone = glb.material('Mat_Floor', { rough: 0.35 });
  glb.mesh('Floor_Hex', mergeGeometries(tiles), stone);
  glb.mesh('Floor_Glow', new THREE.CircleGeometry(27, 64).rotateX(-Math.PI / 2).translate(0, -0.03, 0), glow);
  glb.mesh('Floor_Room', room(-0.06), stone);

  // Racimos de cristales alrededor.
  const clusters = [];
  for (let c = 0; c < 14; c++) {
    const a = (c / 14) * Math.PI * 2 + 0.22, d = range(18, 24);
    for (let k = 0; k < 5; k++) {
      const h = range(1, 4.5) * (k ? 0.6 : 1);
      clusters.push(prism(range(0.25, 0.55), 0.2).scale(1, h, 1)
        .rotateZ(k ? range(-0.45, 0.45) : 0).rotateX(k ? range(-0.45, 0.45) : 0)
        .translate(Math.cos(a) * d + range(-1, 1), -0.02, Math.sin(a) * d + range(-1, 1)));
    }
  }
  glb.mesh('Floor_Clusters', mergeGeometries(clusters), glb.material('Mat_Cluster', {
    emissive: [0.2, 0.55, 0.9], strength: 1.3, emissiveMap: facetMap, rough: 0.1, color: [0.1, 0.2, 0.3, 1],
  }));
  glb.save('crystal.glb');
}

// ── 2. Arena Vinilo ──────────────────────────────────────────────────────────
function vinylArena() {
  seed = 22;
  const glb = new Glb();
  // Un LP da 33⅓ vueltas por minuto (aquí, en rad/s).
  const RPM_33 = (100 / 3) * Math.PI * 2 / 60;
  const DISC = 2.9, LABEL = 1.42, CENTER_Z = 1.1, BARS_Z = -2.8;
  const fade = glb.texture(png(64, gray((u, v) => 0.18 + 0.6 * v * v)));
  const bar = () => {
    const g = new THREE.BoxGeometry(0.56, 1, 0.4).translate(0, 0.5, 0);
    const p = g.getAttribute('position'), uv = g.getAttribute('uv');
    for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5, p.getY(i) * 0.96 + 0.02);
    return g;
  };
  const colors = [[1, 0.06, 0.1], [1, 0.22, 0], [1, 0.5, 0], [1, 0.8, 0.1], [0.3, 1, 0.3], [0, 0.85, 0.8], [0.1, 0.45, 1], [0.6, 0.15, 1]];
  // Barras en línea recta, al fondo del disco.
  bars(glb, bar, colors, {
    material: { emissiveMap: fade, rough: 0.3 },
    node: (i) => ({ position: [BAR_X[i], 0, BARS_Z] }),
  });

  // Textura polar (u = ángulo, v = radio): permite surcos muy finos con pocos KB.
  // Los dos reflejos en cuña hacen visible el giro del disco.
  const GROOVES = 150, tone = Array.from({ length: GROOVES + 1 }, () => range(0.65, 1));
  const vinyl = glb.texture(png(64, gray((u, v) => {
    const gap = [0.3, 0.56, 0.8].some((g) => Math.abs(v - g) < 0.007) || v > 0.975 || v < 0.03;
    const f = (v * GROOVES) % 1;
    const groove = gap ? 0.22 : (0.32 + 0.68 * Math.exp(-(((f - 0.5) / 0.16) ** 2))) * tone[Math.floor(v * GROOVES)];
    const sheen = Math.abs(Math.cos((u - 0.1) * Math.PI * 2)) ** 14;
    return groove * (0.09 + 0.62 * sheen);
  }), 2048));
  const disc = new THREE.RingGeometry(LABEL - 0.05, DISC, 192);
  const dp = disc.getAttribute('position'), duv = disc.getAttribute('uv');
  for (let i = 0; i < dp.count; i++) {
    const r = Math.hypot(dp.getX(i), dp.getY(i));
    duv.setXY(i, (i % 193) / 192, (r - LABEL + 0.05) / (DISC - LABEL + 0.05));
  }
  glb.mesh('Floor_Disc', disc.rotateX(-Math.PI / 2),
    glb.material('Mat_Vinyl', { color: [0.01, 0.01, 0.012, 1], rough: 0.4, emissive: [0.55, 0.55, 0.62], emissiveMap: vinyl }),
    { position: [0, 0.012, CENTER_Z], extras: { spin: -RPM_33, warpRadius: DISC } });
  // Poste metálico del plato: fijo y recto, asoma por el agujero de la etiqueta.
  glb.mesh('Floor_Spindle', mergeGeometries([
    new THREE.CylinderGeometry(0.05, 0.05, 0.34, 24).translate(0, 0.17, 0),
    new THREE.SphereGeometry(0.05, 24, 12).translate(0, 0.34, 0),
  ]), glb.material('Mat_Spindle', { color: [0.8, 0.82, 0.86, 1], metal: 0.4, rough: 0.2, emissive: [0.6, 0.63, 0.68], strength: 0.35 }), { position: [0, 0, CENTER_Z] });
  // La etiqueta (logo, pista y artista) la dibuja VinylTrackLabel.tsx.
  glb.node({ name: 'Track_Label', translation: [0, 0.02, CENTER_Z], extras: { radius: LABEL } });

  const neon = glb.material('Mat_Rim', { emissive: [1, 0.28, 0.01], strength: 1.1 });
  const ring = (r, w) => new THREE.RingGeometry(r, r + w, 128).rotateX(-Math.PI / 2);
  glb.mesh('Floor_Rim', mergeGeometries([ring(DISC + 0.03, 0.035), ring(DISC + 0.36, 0.05)]), neon, { position: [0, 0.012, CENTER_Z] });
  // Marcas estroboscópicas como las del plato de un tocadiscos.
  const dots = [];
  for (let k = 0; k < 96; k++) dots.push(plane(0.08, 0.08, 0, 0, DISC + 0.21).rotateY((k / 96) * Math.PI * 2));
  glb.mesh('Floor_Strobe', mergeGeometries(dots), glb.material('Mat_Strobe', { color: [0.7, 0.7, 0.72, 1], metal: 0.6, rough: 0.3, emissive: [0.5, 0.5, 0.55], strength: 0.5 }),
    { position: [0, 0.012, CENTER_Z], extras: { spin: -0.25 } });
  glb.mesh('Floor_Room', room(), glb.material('Mat_Floor', { rough: 0.35 }));
  glb.node({ name: 'Santa_Anchor', translation: [-4.6, 0.02, 0.9], extras: { scale: 0.85 } });
  // Cajas hifi junto a la última barra; con x2/x3 las barras ocupan 3.6 más por lado.
  glb.node({ name: 'Speaker_Anchor', translation: [4.6, 0, BARS_Z], extras: { spread: 3.6 } });
  // Brazo: eje fuera del plato, atrás a la derecha.
  glb.node({ name: 'Tonearm_Pivot', translation: [3.55, 0.012, -1.45], extras: { length: 3.9 } });
  // Al lado del plato, para no tapar la etiqueta.
  glb.node({ name: 'Logo_Anchor', translation: [5.05, 0.03, 0.2], extras: { scale: 0.75 } });
  glb.save('vinyl_arena.glb');
}

// ── 3. Synthwave ─────────────────────────────────────────────────────────────
function synthwave() {
  seed = 33;
  const glb = new Glb();
  const segments = glb.texture(png(64, gray((u, v) => {
    const f = (v * 4) % 1;
    return f < 0.16 ? 0.03 : 0.28 + 0.3 * Math.sin(((f - 0.16) / 0.84) * Math.PI);
  })));
  const tube = () => {
    const g = new THREE.CylinderGeometry(0.27, 0.27, 1, 32).translate(0, 0.5, 0);
    const p = g.getAttribute('position'), uv = g.getAttribute('uv'), n = g.getAttribute('normal');
    // La tapa toma un punto fijo de la textura (v = 0) para no parpadear al crecer.
    for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5, Math.abs(n.getY(i)) > 0.5 ? 0 : p.getY(i));
    return g;
  };
  const colors = [[1, 0.05, 0.45], [1, 0.1, 0.65], [0.95, 0.15, 0.9], [0.7, 0.2, 1], [0.4, 0.3, 1], [0.15, 0.5, 1], [0, 0.75, 1], [0, 1, 0.95]];
  bars(glb, tube, colors, {
    material: { emissiveMap: segments, rough: 0.2 },
    node: (i) => ({ position: [BAR_X[i], 0, 0], extras: { tileUV: true } }),
  });

  glb.mesh('Floor_Ground', plane(150, 150), glb.material('Mat_Floor', { rough: 0.35 }));
  const line = glb.texture(png(256, (u, v) => {
    const d = Math.min(u, 1 - u, v, 1 - v);
    return [1, 1, 1, d < 0.014 ? 1 : 0.45 * Math.max(0, 1 - (d - 0.014) / 0.07) ** 2];
  }));
  const grid = plane(150, 150, 0, 0.01);
  const guv = grid.getAttribute('uv');
  for (let i = 0; i < guv.count; i++) guv.setXY(i, guv.getX(i) * 100, guv.getY(i) * 100);
  glb.mesh('Floor_Grid', grid, glb.material('Mat_Grid', { color: [0, 0, 0, 1], map: line, emissive: [1, 0.04, 0.6], strength: 1.1, blend: true, rough: 1 }));

  // Sol en franjas: más huecos cuanto más cerca del horizonte.
  const sunR = 13, sunY = 5, strips = [];
  const strip = (y0, y1) => {
    const steps = Math.max(1, Math.ceil((y1 - y0) / 0.5));
    const pos = [], uv = [], idx = [];
    for (let s = 0; s <= steps; s++) {
      const y = y0 + ((y1 - y0) * s) / steps, w = Math.sqrt(Math.max(0, sunR * sunR - y * y));
      pos.push(-w, y + sunY, -62, w, y + sunY, -62);
      uv.push(0.5, (y / sunR + 1) / 2, 0.5, (y / sunR + 1) / 2);
      if (s) idx.push(2 * s - 2, 2 * s - 1, 2 * s, 2 * s, 2 * s - 1, 2 * s + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  let y = -sunY;
  for (let gap = 0.9; y < 4; gap -= 0.12) { strips.push(strip(y, y + 1.15)); y += 1.15 + Math.max(0.12, gap); }
  strips.push(strip(y, sunR));
  const sunMap = glb.texture(png(64, (u, v) => {
    const t = Math.min(1, Math.max(0, (v - 0.25) / 0.7));
    return [1, 0.08 + 0.75 * t, 0.55 * (1 - t) + 0.12 * t];
  }));
  glb.mesh('Floor_Sun', mergeGeometries(strips), glb.material('Mat_Sun', { color: [0, 0, 0, 1], emissive: [1, 1, 1], emissiveMap: sunMap, strength: 1.25, rough: 1 }));

  // Montañas facetadas en anillo, más bajas delante del sol.
  const N = 72, rows = [[42, 0], [47, 0.55], [52, 1], [60, 0.7]], pts = [];
  rows.forEach(([r, h]) => {
    for (let k = 0; k < N; k++) {
      const a = (k / N) * Math.PI * 2;
      const nearSun = Math.min(1, Math.abs(Math.atan2(Math.cos(a), -Math.sin(a))) / 0.55);
      pts.push(new THREE.Vector3(Math.cos(a) * r, h * range(3, 11) * (0.12 + 0.88 * nearSun), Math.sin(a) * r));
    }
  });
  const faces = [], edges = [];
  for (let j = 0; j < rows.length - 1; j++) {
    for (let k = 0; k < N; k++) {
      const n = (k + 1) % N, a = pts[j * N + k], b = pts[j * N + n], c = pts[(j + 1) * N + k], d = pts[(j + 1) * N + n];
      faces.push(a, c, b, b, c, d);
      edges.push(a, c, a, b, b, c);
    }
  }
  const hills = new THREE.BufferGeometry().setFromPoints(faces);
  hills.computeVertexNormals();
  glb.mesh('Floor_Mountains', hills, glb.material('Mat_Mountain', { color: [0.03, 0.01, 0.07, 1], emissive: [0.03, 0.005, 0.07], rough: 0.9 }));
  glb.mesh('Floor_MountainLines', new THREE.BufferGeometry().setFromPoints(edges).translate(0, 0.06, 0), glb.material('Mat_MountainLine', { color: [0.35, 0.05, 0.75, 1] }), { mode: 1 });
  glb.save('synthwave.glb');
}

// ── 4. Ciudad ────────────────────────────────────────────────────────────────
function city() {
  seed = 44;
  const glb = new Glb();
  const COLS = 4, ROWS = 6, lights = Array.from({ length: COLS * ROWS }, () => (rnd() < 0.25 ? 0.12 : range(0.55, 1)));
  // Las columnas de muro caen en u = 0, 1/4...: ahí apuntan las azoteas.
  const windows = glb.texture(png(256, gray((u, v) => {
    const x = (u * COLS) % 1, y = (v * ROWS) % 1;
    const lit = x > 0.2 && x < 0.8 && y > 0.24 && y < 0.8;
    return lit ? lights[Math.floor(v * ROWS) * COLS + Math.floor(u * COLS)] : 0.1;
  })));
  const tower = (shift, cols = 1, rows = 1) => {
    const g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const p = g.getAttribute('position'), n = g.getAttribute('normal'), uv = g.getAttribute('uv');
    for (let i = 0; i < p.count; i++) {
      if (Math.abs(n.getY(i)) > 0.5) uv.setXY(i, 0, 0);
      else uv.setXY(i, uv.getX(i) * cols + shift / COLS, p.getY(i) * rows);
    }
    return g;
  };
  const widths = [0.78, 0.62, 0.7, 0.54, 0.76, 0.58, 0.68, 0.52], depths = [0.7, 0.8, 0.55, 0.62, 0.72, 0.85, 0.6, 0.55];
  const colors = [[1, 0.12, 0.3], [1, 0.32, 0.08], [1, 0.62, 0.12], [0.45, 1, 0.35], [0.1, 0.9, 1], [0.2, 0.45, 1], [0.6, 0.25, 1], [1, 0.25, 0.9]];
  // Torres esbeltas: 40 % del ancho y fondo base, con dos columnas de ventanas.
  const SLIM = 0.4;
  bars(glb, (i) => tower(i, 0.5), colors, {
    material: { emissiveMap: windows, rough: 0.25, metal: 0.3 },
    node: (i) => ({ position: [BAR_X[i], 0, 0], scale: [widths[i] * SLIM, 1, depths[i] * SLIM], extras: { tileUV: true } }),
  });

  glb.mesh('Floor_Ground', plane(150, 150), glb.material('Mat_Floor', { rough: 0.35 }));
  const ROADS = [2.6, -2.6];
  glb.mesh('Floor_Road', mergeGeometries(ROADS.map((z) => plane(150, 3.2, 0, 0.01, z))), glb.material('Mat_Road', { color: [0.02, 0.02, 0.025, 1], rough: 0.6 }));
  const paint = [], kerb = [];
  ROADS.forEach((z) => {
    for (let x = -60; x <= 60; x += 1.6) paint.push(plane(0.8, 0.08, x, 0.02, z));
    kerb.push(plane(150, 0.06, 0, 0.02, z - 1.6), plane(150, 0.06, 0, 0.02, z + 1.6));
  });
  glb.mesh('Floor_Lanes', mergeGeometries(paint), glb.material('Mat_Lane', { color: [0.8, 0.7, 0.3, 1], emissive: [1, 0.72, 0.2], strength: 0.9 }));
  glb.mesh('Floor_Kerb', mergeGeometries(kerb), glb.material('Mat_Kerb', { emissive: [0.15, 0.7, 1], strength: 1.1 }));

  // En la acera entre las dos calzadas, delante de las barras.
  glb.node({ name: 'Santa_Anchor', translation: [-4.6, 0.02, 0.55], extras: { scale: 0.75 } });
  // Dos carriles por calzada, uno en cada sentido.
  [[3.4, 1, 3.2], [1.8, -1, 2.6], [-1.8, 1, 2.9], [-3.4, -1, 3.5]].forEach(([z, direction, speed], i) =>
    glb.node({ name: `Traffic_Lane_${i + 1}`, translation: [0, 0.02, z], extras: { direction, speed } }));

  // Horizonte de edificios, siempre más lejos que la cámara (máx. 35).
  const skyline = [];
  for (let k = 0; k < 150; k++) {
    const a = (k / 150) * Math.PI * 2, d = range(42, 62), w = range(2.2, 4.6), h = range(4, 11) + (rnd() < 0.18 ? range(5, 12) : 0);
    skyline.push(tower(k % COLS, Math.round(w / 1.6), h / 5).scale(w, h, range(2.2, 4.6)).rotateY(-a).translate(Math.cos(a) * d, 0, Math.sin(a) * d));
  }
  glb.mesh('Floor_Skyline', mergeGeometries(skyline), glb.material('Mat_Skyline', { color: [0.02, 0.025, 0.04, 1], emissive: [1, 0.68, 0.36], strength: 0.75, emissiveMap: windows, rough: 0.8 }));
  glb.save('city.glb');
}

crystal();
vinylArena();
synthwave();
city();
