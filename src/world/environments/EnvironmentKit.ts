import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Assets } from '../../assets/Assets';
import { texturaHeraldica } from '../../assets/Placeholders';
import type { Heraldica } from '../../data/oponentes';
import type { ArenaProfile } from '../../data/ambientes';
import { createSeededRandom } from '../../utils/random';

/** Scene-owned modular construction. Cached GLB resources are always borrowed. */
export class EnvironmentKit {
  readonly root = new THREE.Group();
  readonly modules: Record<string, number> = {};
  readonly moving: THREE.Object3D[] = [];
  private readonly resources = new Set<THREE.BufferGeometry | THREE.Material | THREE.Texture>();
  private readonly geometries = new Map<string, THREE.BufferGeometry>();
  private readonly materials = new Map<string, THREE.MeshStandardMaterial>();
  private readonly textures = new Map<string, THREE.Texture>();
  readonly random = createSeededRandom(741);
  constructor(readonly palette: Pick<ArenaProfile, 'pedra' | 'telhado' | 'tecido' | 'destaque' | 'grama'>) {}

  group(name: string, x: number, y: number, z: number, parent = this.root): THREE.Group {
    const group = new THREE.Group(); group.name = name; group.position.set(x, y, z); parent.add(group);
    this.modules[name] = (this.modules[name] ?? 0) + 1; return group;
  }
  material(kind: string, color: string): THREE.MeshStandardMaterial {
    const key = `${kind}:${color}`; const cached = this.materials.get(key); if (cached) return cached;
    const mat = new THREE.MeshStandardMaterial({ color, roughness: kind === 'metal' ? 0.38 : 0.88, metalness: kind === 'metal' ? 0.72 : 0 });
    if (['stone', 'wood', 'roof', 'plaster', 'hay', 'rock'].includes(kind)) {
      mat.map = this.texture(kind); mat.bumpMap = mat.map; mat.bumpScale = kind === 'stone' ? 0.06 : 0.025;
    }
    if (kind === 'cloth' || kind === 'leaf') mat.side = THREE.DoubleSide;
    this.resources.add(mat); this.materials.set(key, mat); return mat;
  }
  private geometry(key: string, create: () => THREE.BufferGeometry): THREE.BufferGeometry {
    let geo = this.geometries.get(key);
    if (!geo) { geo = create(); this.geometries.set(key, geo); this.resources.add(geo); }
    return geo;
  }
  mesh(geo: THREE.BufferGeometry, mat: THREE.Material, parent = this.root): THREE.Mesh {
    this.resources.add(geo);
    const mesh = new THREE.Mesh(geo, mat); mesh.receiveShadow = true; mesh.castShadow = true; parent.add(mesh); return mesh;
  }
  box(w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material, parent = this.root): THREE.Mesh {
    const geo = this.geometry(`box:${w}:${h}:${d}`, () => {
      const g = new RoundedBoxGeometry(w, h, d, 1, Math.min(0.045, w / 8, h / 8, d / 8));
      const pos = g.getAttribute('position'), normal = g.getAttribute('normal'), uv = g.getAttribute('uv');
      for (let i = 0; i < pos.count; i++) uv.setXY(i, (Math.abs(normal.getX(i)) > 0.5 ? pos.getZ(i) : pos.getX(i)) * 0.65, (Math.abs(normal.getY(i)) > 0.5 ? pos.getZ(i) : pos.getY(i)) * 0.65);
      return g;
    });
    const m = this.mesh(geo, mat, parent); m.position.set(x, y, z); return m;
  }
  cylinder(top: number, bottom: number, h: number, x: number, y: number, z: number, mat: THREE.Material, parent = this.root, sides = 24): THREE.Mesh {
    const geo = this.geometry(`cylinder:${top}:${bottom}:${h}:${sides}`, () => {
      const g = new THREE.CylinderGeometry(top, bottom, h, sides); const uv = g.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.PI * bottom * 1.2, uv.getY(i) * h * 0.65);
      return g;
    });
    const m = this.mesh(geo, mat, parent); m.position.set(x, y, z); return m;
  }
  beam(a: THREE.Vector3, b: THREE.Vector3, width: number, mat: THREE.Material, parent = this.root): THREE.Mesh {
    const m = this.box(width, a.distanceTo(b), width, ...a.clone().add(b).multiplyScalar(0.5).toArray() as [number, number, number], mat, parent);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); return m;
  }
  model(path: string, height: number, x: number, y: number, z: number, yaw = 0): THREE.Group {
    const object = Assets.estatua(path); object.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(object), scale = height / bounds.getSize(new THREE.Vector3()).y;
    const g = this.group('asset_glb', x, y, z); g.rotation.y = yaw;
    object.scale.multiplyScalar(scale); object.position.set(-(bounds.min.x + bounds.max.x) / 2 * scale, -bounds.min.y * scale, -(bounds.min.z + bounds.max.z) / 2 * scale);
    object.traverse(o => { o.castShadow = false; o.receiveShadow = true; }); g.add(object); return g;
  }

  wall(length: number, height: number, x: number, z: number, yaw = 0): THREE.Group {
    const g = this.group('muralha', x, 0, z); g.rotation.y = yaw;
    const stone = this.material('stone', this.palette.pedra), coping = this.material('stone', '#d5cbb3');
    this.box(length, height, 1.3, 0, height / 2, 0, stone, g);
    this.box(length + 0.18, 0.32, 1.65, 0, height - 0.25, 0, coping, g);
    this.box(length, 0.32, 1.5, 0, 0.4, 0, stone, g);
    for (let i = -length / 2 + 0.6; i < length / 2; i += 1.6) this.box(0.85, 1, 1.5, i, height + 0.35, 0, coping, g);
    for (let i = -length / 2 + 1; i < length / 2; i += 6) {
      this.box(0.7, height * 0.7, 0.6, i, height * 0.35, 0.9, stone, g);
      this.box(1.0, 0.3, 0.9, i, height * 0.7, 0.9, coping, g);
    }
    return g;
  }
  tower(x: number, z: number, h = 16, round = true, roof = false): THREE.Group {
    const g = this.group(round ? 'torre_cilindrica' : 'torre_quadrada', x, 0, z);
    const stone = this.material('stone', this.palette.pedra), edge = this.material('stone', '#ccc1a6');
    if (round) {
      this.cylinder(2.8, 3.25, h, 0, h / 2, 0, stone, g);
      for (const y of [0.45, h * 0.54, h - 0.7]) this.cylinder(3.1, 3.25, 0.4, 0, y, 0, edge, g);
      this.cylinder(3.5, 3.1, 0.8, 0, h - 0.2, 0, edge, g);
      for (let i = 0; i < 12; i++) {
        const a = i * Math.PI / 6, m = this.box(0.9, 1.15, 0.65, Math.sin(a) * 3.1, h + 0.65, Math.cos(a) * 3.1, edge, g); m.rotation.y = a;
      }
    } else {
      this.box(6.2, h, 6.2, 0, h / 2, 0, stone, g);
      this.box(6.8, 0.5, 6.8, 0, h - 0.25, 0, edge, g);
      for (const side of [-1, 1]) for (let i = -2.6; i <= 2.6; i += 1.3) {
        this.box(0.8, 1.2, 0.8, i, h + 0.6, side * 2.9, edge, g);
        this.box(0.8, 1.2, 0.8, side * 2.9, h + 0.6, i, edge, g);
      }
    }
    for (const y of [h * 0.35, h * 0.70]) {
      this.box(0.5, 1.65, 0.13, 0, y, 3.14, this.material('plain', '#283236'), g);
      this.box(0.7, 0.18, 0.4, 0, y - 0.85, 3.15, edge, g);
    }
    if (roof) {
      this.cylinder(0, 3.25, 5, 0, h + 2.4, 0, this.material('roof', this.palette.telhado), g, 16);
      this.cylinder(0.045, 0.045, 2.2, 0, h + 5.7, 0, this.material('metal', this.palette.destaque), g, 8);
    }
    return g;
  }
  arch(width: number, spring: number, thickness: number, depth: number, parent = this.root): THREE.Group {
    const g = this.group('arco', 0, 0, 0, parent), r = width / 2;
    const stone = this.material('stone', this.palette.pedra), trim = this.material('stone', '#d7cbb0');
    for (const side of [-1, 1]) {
      this.box(thickness, spring, depth, side * (r + thickness / 2), spring / 2, 0, stone, g);
      this.box(thickness + 0.2, 0.25, depth + 0.2, side * (r + thickness / 2), spring, 0, trim, g);
    }
    const key = `arch:${width}:${thickness}:${depth}`;
    const wedge = this.geometry(key, () => {
      const s = new THREE.Shape(), a = Math.PI / 14 - 0.006;
      s.moveTo(r, 0); s.lineTo(r + thickness, 0); s.absarc(0, 0, r + thickness, 0, a, false);
      s.lineTo(Math.cos(a) * r, Math.sin(a) * r); s.absarc(0, 0, r, a, 0, true); s.closePath();
      return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 2 }).translate(0, 0, -depth / 2);
    });
    for (let i = 0; i < 14; i++) { const m = this.mesh(wedge, trim, g); m.position.y = spring; m.rotation.z = i * Math.PI / 14; }
    return g;
  }
  gate(x: number, z: number, monumental = false): THREE.Group {
    const g = this.group('portao_medieval', x, 0, z), width = monumental ? 9 : 6, spring = monumental ? 8 : 4.5;
    const totalHeight = spring + width / 2 + 2.1;
    const body = this.geometry(`gatebody:${width}:${spring}`, () => {
      const half = width / 2, outer = half + 1.6, s = new THREE.Shape();
      s.moveTo(-outer, 0); s.lineTo(-outer, totalHeight); s.lineTo(outer, totalHeight); s.lineTo(outer, 0);
      s.lineTo(half, 0); s.lineTo(half, spring); s.absarc(0, spring, half, 0, Math.PI, false); s.lineTo(-half, 0); s.closePath();
      return new THREE.ExtrudeGeometry(s, { depth: 2.4, bevelEnabled: false, curveSegments: 18 }).translate(0, 0, -1.2);
    });
    this.mesh(body, this.material('stone', this.palette.pedra), g);
    this.arch(width, spring, 1.4, 2.6, g);
    const top = spring + width / 2 + 1.6;
    this.box(width + 3, 1.2, 3.2, 0, top, 0, this.material('stone', this.palette.pedra), g);
    for (let i = -width / 2; i <= width / 2; i += 0.75) {
      this.box(0.12, 3, 0.14, i, spring + 0.4, 0.4, this.material('metal', '#30383b'), g);
    }
    for (const y of [spring - 0.6, spring + 0.4, spring + 1.4]) this.box(width, 0.15, 0.18, 0, y, 0.4, this.material('metal', '#30383b'), g);
    for (const side of [-1, 1]) {
      const t = this.tower(x + side * (width / 2 + 5), z, monumental ? 21 : 13, true, monumental);
      t.name = 'torre_do_portao';
    }
    return g;
  }
  house(x: number, z: number, w = 7, d = 8, floors = 1, yaw = 0): THREE.Group {
    const g = this.group('casa_enxaimel', x, 0, z); g.rotation.y = yaw;
    const h = floors * 3.1 + 0.4, rise = w * 0.48;
    const wood = this.material('wood', '#60452f'), plaster = this.material('plaster', '#d1c19b');
    const roof = this.material('roof', this.palette.telhado), stone = this.material('stone', this.palette.pedra);
    this.box(w + 0.3, 0.5, d + 0.3, 0, 0.25, 0, stone, g);
    this.box(w, h - 0.5, d, 0, (h + 0.5) / 2, 0, plaster, g);
    const triangle = this.geometry(`gable:${w}:${rise}`, () => {
      const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, rise); s.closePath();
      return new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false });
    });
    for (const end of [-1, 1]) {
      const m = this.mesh(triangle, plaster, g); m.position.set(0, h, end * d / 2 - 0.06);
      for (const xx of [-w / 2, 0, w / 2]) this.box(0.17, h, 0.19, xx, h / 2, end * (d / 2 + 0.06), wood, g);
      for (let floor = 0; floor <= floors; floor++) this.box(w + 0.1, 0.22, 0.2, 0, 0.45 + floor * 3.0, end * (d / 2 + 0.08), wood, g);
      this.beam(new THREE.Vector3(-w / 2, h, end * d / 2), new THREE.Vector3(0, h + rise, end * d / 2), 0.2, wood, g);
      this.beam(new THREE.Vector3(w / 2, h, end * d / 2), new THREE.Vector3(0, h + rise, end * d / 2), 0.2, wood, g);
    }
    for (const side of [-1, 1]) {
      const m = this.box(Math.hypot(w / 2 + 0.4, rise), 0.2, d + 0.9, side * (w / 4 + 0.2), h + rise / 2, 0, roof, g); m.rotation.z = -side * Math.atan2(rise, w / 2 + 0.4);
      for (const zz of [-d / 2, d / 2]) this.box(0.22, h, 0.22, side * w / 2, h / 2, zz, wood, g);
      for (let zz = -d / 2 + 1; zz < d / 2; zz += 2.3) this.box(0.14, h, 0.16, side * (w / 2 + 0.05), h / 2, zz, wood, g);
      this.box(0.2, 0.22, d, side * (w / 2 + 0.05), 3.3, 0, wood, g);
      for (const zz of [-d * 0.27, d * 0.27]) {
        this.box(0.12, 1.15, 1.0, side * (w / 2 + 0.1), 2.0, zz, this.material('plain', '#263b3a'), g);
        for (const edge of [-1, 1]) this.box(0.2, 1.35, 0.11, side * (w / 2 + 0.16), 2.0, zz + edge * 0.54, wood, g);
        for (const y of [1.35, 2.0, 2.65]) this.box(0.24, 0.1, 1.2, side * (w / 2 + 0.16), y, zz, wood, g);
        this.beam(new THREE.Vector3(side * (w / 2 + 0.15), 0.6, zz - 0.8), new THREE.Vector3(side * (w / 2 + 0.15), 1.3, zz + 0.8), 0.12, wood, g);
      }
      for (let floor = 0; floor < floors; floor++) {
        const y = 2.1 + floor * 3;
        for (const xx of [-w * 0.28, w * 0.28]) {
          this.box(1.05, 1.2, 0.12, xx, y, side * (d / 2 + 0.13), this.material('plain', '#263b3a'), g);
          for (const edge of [-1, 1]) this.box(0.12, 1.4, 0.18, xx + edge * 0.57, y, side * (d / 2 + 0.17), wood, g);
          this.box(1.3, 0.13, 0.32, xx, y - 0.65, side * (d / 2 + 0.2), wood, g);
          this.box(0.07, 1.2, 0.18, xx, y, side * (d / 2 + 0.17), wood, g);
          this.box(1.1, 0.08, 0.18, xx, y, side * (d / 2 + 0.17), wood, g);
        }
      }
    }
    this.box(1.15, 2.1, 0.15, 0, 1.5, d / 2 + 0.2, this.material('wood', '#433125'), g);
    for (const xx of [-0.65, 0.65]) this.box(0.13, 2.3, 0.25, xx, 1.5, d / 2 + 0.24, wood, g);
    for (let i = 0; i < 3; i++) this.box(1.7, 0.16 * (i + 1), 0.35, 0, 0.08 * (i + 1), d / 2 + 1 - i * 0.3, stone, g);
    this.box(0.85, 2.6, 0.95, w * 0.3, h + rise * 0.7, -d * 0.25, stone, g);
    return g;
  }
  flag(x: number, y: number, z: number, height = 4, heraldry?: Heraldica): THREE.Group {
    const g = this.group('estandarte', x, y, z), wood = this.material('wood', '#58442c');
    this.cylinder(0.055, 0.09, height + 1, 0, (height + 1) / 2, 0, wood, g, 8);
    this.box(2.15, 0.09, 0.09, 0, height, 0, wood, g);
    const crest = heraldry ?? { primaria: this.palette.tecido, secundaria: this.palette.destaque, padrao: 'chefe' as const, figura: 'coroa', corFigura: this.palette.destaque };
    const key = `banner:${JSON.stringify(crest)}`;
    let mat = this.materials.get(key);
    if (!mat) {
      // The shared heraldry source also belongs to the player's shield and horse.
      mat = new THREE.MeshStandardMaterial({ map: texturaHeraldica(crest).clone(), roughness: 0.95, side: THREE.DoubleSide });
      this.resources.add(mat); if (mat.map) this.resources.add(mat.map); this.materials.set(key, mat);
    }
    const geo = this.geometry('flag', () => {
      const p = new THREE.PlaneGeometry(1.85, 2.8, 8, 10), a = p.getAttribute('position');
      for (let i = 0; i < a.count; i++) a.setZ(i, Math.sin(a.getX(i) * 3.2 + a.getY(i) * 1.5) * 0.1);
      p.computeVertexNormals(); return p;
    });
    const m = this.mesh(geo, mat, g); m.position.set(0, height - 1.5, 0.07); m.castShadow = false; return g;
  }
  fence(x: number, z: number, length: number, yaw = 0): THREE.Group {
    const g = this.group('cerca', x, 0, z); g.rotation.y = yaw; const wood = this.material('wood', '#806444');
    for (let i = -length / 2; i <= length / 2; i += 2.8) {
      this.box(0.16, 1.35, 0.16, i, 0.675, 0, wood, g);
      this.cylinder(0, 0.13, 0.2, i, 1.45, 0, wood, g, 4);
    }
    for (const y of [0.5, 1.08]) this.box(length, 0.13, 0.1, 0, y, 0, wood, g);
    return g;
  }
  bunting(a: THREE.Vector3, b: THREE.Vector3): void {
    const wood = this.material('wood', '#715737'), rope = this.material('plain', '#5f5440');
    this.beam(new THREE.Vector3(a.x, 0, a.z), a, 0.12, wood);
    this.beam(new THREE.Vector3(b.x, 0, b.z), b, 0.12, wood);
    const geo = this.geometry('bunting', () => {
      const shape = new THREE.Shape(); shape.moveTo(-0.38, 0); shape.lineTo(0.38, 0); shape.lineTo(0, -0.9); shape.closePath(); return new THREE.ShapeGeometry(shape);
    });
    const colors = [this.palette.tecido, this.palette.destaque, '#e3cf9c'];
    const point = (t: number) => a.clone().lerp(b, t).add(new THREE.Vector3(0, -Math.sin(t * Math.PI) * 0.65, 0));
    const count = Math.floor(a.distanceTo(b) / 1.4);
    for (let i = 0; i < count; i++) {
      this.beam(point(i / count), point((i + 1) / count), 0.025, rope).castShadow = false;
      const m = this.mesh(geo, this.material('cloth', colors[i % colors.length])); m.position.copy(point((i + 0.5) / count)); m.rotation.y = Math.sin(i) * 0.15; m.castShadow = false;
    }
  }
  tree(x: number, z: number, scale = 1, pine = false, y = 0): THREE.Group {
    const g = this.group(pine ? 'pinheiro' : 'arvore', x, y, z); g.scale.setScalar(scale);
    this.cylinder(0.11, 0.32, 4.3, 0, 2.15, 0, this.material('wood', '#66503a'), g, 8);
    const leaf = this.material('plain', pine ? '#365846' : ['#52763e', '#446936', '#6e8545'][Math.floor(this.random() * 3)]); leaf.flatShading = true;
    if (pine) {
      for (let i = 0; i < 4; i++) this.cylinder(0, 2.5 - i * 0.4, 3.5, 0, 3.2 + i * 1.1, 0, leaf, g, 9);
    } else {
      const geo = this.geometry('canopy', () => new THREE.IcosahedronGeometry(1, 1));
      for (let i = 0; i < 5; i++) {
        const end = new THREE.Vector3(Math.sin(i * 2.3) * 1.1, 3.7 + (i % 3) * 0.5, Math.cos(i * 2.3));
        this.beam(new THREE.Vector3(0, 2.5, 0), end, 0.14, this.material('wood', '#66503a'), g);
        const m = this.mesh(geo, leaf, g); m.position.copy(end); m.scale.set(1.7, 1.3, 1.6); m.rotation.y = i * 1.7;
      }
    }
    g.traverse(o => { o.castShadow = scale < 1.2; }); return g;
  }
  rock(x: number, y: number, z: number, scale: number): THREE.Mesh {
    const m = this.mesh(this.geometry('rock', () => new THREE.IcosahedronGeometry(1, 1)), this.material('rock', '#94958a'));
    m.position.set(x, y + (scale > 1 ? -scale * 0.25 : scale * 0.2), z); m.scale.set(scale, scale * 0.55, scale * 0.8); m.rotation.set(scale > 1 ? 0 : this.random(), this.random() * 6, scale > 1 ? 0 : this.random()); m.castShadow = false; return m;
  }
  grass(x: number, y: number, z: number, scale = 1): void {
    const geo = this.geometry('grass', () => {
      const shape = new THREE.Shape(); shape.moveTo(-0.06, 0); shape.quadraticCurveTo(-0.1, 0.3, 0.16, 0.6); shape.quadraticCurveTo(0.04, 0.24, 0.06, 0); shape.closePath(); return new THREE.ShapeGeometry(shape, 3);
    });
    const leaf = this.material('leaf', this.palette.grama);
    for (let i = 0; i < 4; i++) {
      const m = this.mesh(geo, leaf); m.position.set(x, y, z); m.rotation.y = i * 1.6 + this.random(); m.scale.setScalar(scale * (0.7 + this.random() * 0.5)); m.castShadow = false;
    }
  }
  hay(x: number, z: number): void {
    const g = this.group('feno', x, 0, z), mat = this.material('hay', '#b09b58');
    const m = this.cylinder(0.65, 0.65, 1.1, 0, 0.65, 0, mat, g, 18); m.rotation.z = Math.PI / 2;
    for (const xx of [-0.35, 0.35]) { const band = this.cylinder(0.665, 0.665, 0.04, xx, 0.65, 0, this.material('plain', '#625538'), g, 18); band.rotation.z = Math.PI / 2; }
  }
  crate(x: number, z: number, size = 1): void {
    const g = this.group('caixote', x, 0, z); g.scale.setScalar(size);
    const wood = this.material('wood', '#886641'), brace = this.material('wood', '#59452f');
    this.box(1, 0.85, 0.9, 0, 0.425, 0, wood, g);
    for (const end of [-1, 1]) {
      for (const y of [0.1, 0.75]) this.box(1.04, 0.12, 0.1, 0, y, end * 0.48, brace, g);
      this.beam(new THREE.Vector3(-0.43, 0.15, end * 0.48), new THREE.Vector3(0.43, 0.70, end * 0.48), 0.1, brace, g);
    }
  }
  statue(path: string, height: number, x: number, z: number): void {
    this.modules.estatua = (this.modules.estatua ?? 0) + 1;
    const stone = this.material('stone', this.palette.pedra);
    this.box(3.2, 0.22, 3.2, x, 0.11, z, stone);
    this.box(2.65, 0.85, 2.65, x, 0.65, z, stone);
    this.box(3.0, 0.22, 3.0, x, 1.18, z, stone);
    this.model(path, height, x, 1.3, z);
  }
  windmill(x: number, z: number): void {
    const g = this.group('moinho', x, 0, z), stone = this.material('stone', '#c4b394'), wood = this.material('wood', '#6a4c31');
    this.cylinder(1.65, 2.4, 9.5, 0, 4.75, 0, stone, g);
    this.cylinder(0, 2.5, 3, 0, 10.7, 0, this.material('roof', this.palette.telhado), g, 16);
    const blades = this.group('pas_do_moinho', 0, 7.7, 2.1, g); this.moving.push(blades);
    for (let i = 0; i < 4; i++) {
      const arm = this.group('pa', 0, 0, 0, blades); arm.rotation.z = i * Math.PI / 2;
      this.box(0.15, 5.4, 0.15, 0, 2.7, 0, wood, arm);
      this.box(1.1, 3.4, 0.08, 0.4, 3.4, 0.03, this.material('cloth', '#d9ccb0'), arm);
      for (let r = 1.9; r <= 4.9; r += 0.45) this.box(1.2, 0.07, 0.12, 0.4, r, 0.1, wood, arm);
    }
    blades.traverse(o => { o.userData.dynamic = true; o.castShadow = false; });
    this.box(1, 2.0, 0.15, 0, 1, 2.2, wood, g);
  }
  well(x: number, z: number): void {
    const g = this.group('poco', x, 0, z), stone = this.material('stone', this.palette.pedra), wood = this.material('wood', '#73563a');
    const ring = this.geometry('well', () => {
      const shape = new THREE.Shape(); shape.absarc(0, 0, 1.15, 0, Math.PI * 2, false);
      const hole = new THREE.Path(); hole.absarc(0, 0, 0.8, 0, Math.PI * 2, true); shape.holes.push(hole);
      return new THREE.ExtrudeGeometry(shape, { depth: 1.1, bevelEnabled: false, curveSegments: 16 }).rotateX(-Math.PI / 2);
    });
    this.mesh(ring, stone, g);
    for (const side of [-1, 1]) this.box(0.18, 3.5, 0.18, side * 1.25, 1.75, 0, wood, g);
    this.box(2.9, 0.15, 1.8, 0, 3.5, 0, this.material('roof', this.palette.telhado), g);
    this.cylinder(0.025, 0.025, 1.6, 0, 1.6, 0, wood, g, 6);
  }
  pillar(x: number, z: number, height = 8): void {
    const g = this.group('pilar', x, 0, z), stone = this.material('stone', this.palette.pedra);
    for (const y of [0.2, 0.5, height]) this.box(1.8, 0.3, 1.8, 0, y, 0, stone, g);
    this.cylinder(0.55, 0.7, height - 0.5, 0, height / 2 + 0.3, 0, stone, g, 20);
  }
  brazier(x: number, z: number): void {
    const g = this.group('braseiro', x, 0, z), metal = this.material('metal', '#54483a');
    this.cylinder(0.12, 0.3, 1.6, 0, 0.8, 0, metal, g, 10);
    this.cylinder(0.55, 0.2, 0.45, 0, 1.7, 0, metal, g, 12);
    const fire = this.material('plain', '#e99835'); fire.emissive.set('#e86816'); fire.emissiveIntensity = 1.3;
    for (let i = 0; i < 3; i++) this.cylinder(0, 0.16, 0.6 + i * 0.1, Math.sin(i * 2) * 0.2, 2.1, Math.cos(i * 2) * 0.2, fire, g, 7);
  }

  /** Static scenery is instanced by mesh/material in spatial chunks; GLBs and moving parts stay intact. */
  finish(): void {
    this.root.updateMatrixWorld(true);
    const inverse = this.root.matrixWorld.clone().invert();
    const localMatrix = (o: THREE.Object3D) => new THREE.Matrix4().multiplyMatrices(inverse, o.matrixWorld);
    const batches = new Map<string, THREE.Mesh[]>();
    this.root.traverse(o => {
      if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh || !this.resources.has(o.geometry) || o.userData.dynamic || Array.isArray(o.material)) return;
      const p = new THREE.Vector3().setFromMatrixPosition(localMatrix(o));
      const key = `${Math.floor(p.x / 32)}:${Math.floor(p.z / 32)}:${o.material.uuid}:${o.geometry.uuid}:${o.castShadow}`;
      const list = batches.get(key) ?? []; list.push(o); batches.set(key, list);
    });
    const singles = new Map<string, THREE.Mesh[]>();
    for (const list of batches.values()) {
      const first = list[0];
      if (list.length >= 4) {
        const m = new THREE.InstancedMesh(first.geometry, first.material, list.length);
        list.forEach((o, i) => { m.setMatrixAt(i, localMatrix(o)); o.removeFromParent(); });
        m.name = 'modulos_instanciados'; m.castShadow = first.castShadow; m.receiveShadow = true;
        m.computeBoundingBox(); m.computeBoundingSphere(); this.root.add(m);
      } else {
        const p = new THREE.Vector3().setFromMatrixPosition(localMatrix(first)), key = `${Math.floor(p.x / 32)}:${Math.floor(p.z / 32)}:${(first.material as THREE.Material).uuid}:${first.castShadow}`;
        const group = singles.get(key) ?? []; group.push(...list); singles.set(key, group);
      }
    }
    for (const list of singles.values()) {
      const geometries = list.map(o => { const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(localMatrix(o)); return g; });
      const merged = mergeGeometries(geometries); geometries.forEach(g => g.dispose());
      if (!merged) continue;
      this.resources.add(merged); const m = this.mesh(merged, list[0].material as THREE.Material); m.castShadow = list[0].castShadow;
      list.forEach(o => o.removeFromParent()); m.name = 'modulos_agrupados';
    }
  }
  update(seconds: number): void { for (const m of this.moving) m.rotation.z = seconds * 0.13; }
  dispose(): void {
    this.root.traverse(o => { if (o instanceof THREE.InstancedMesh) o.dispose(); });
    for (const resource of this.resources) resource.dispose(); this.root.removeFromParent();
    this.resources.clear(); this.geometries.clear(); this.materials.clear(); this.textures.clear(); this.root.clear();
  }
  private texture(kind: string): THREE.Texture {
    const old = this.textures.get(kind); if (old) return old;
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 512;
    const c = canvas.getContext('2d')!, rng = createSeededRandom(1783);
    c.fillStyle = '#c6c0b4'; c.fillRect(0, 0, 512, 512);
    if (kind === 'stone' || kind === 'roof') {
      const height = kind === 'stone' ? 48 : 32, width = kind === 'stone' ? 105 : 48;
      c.fillStyle = '#747167'; c.fillRect(0, 0, 512, 512);
      for (let y = 0; y < 512; y += height) for (let x = -width; x < 512; x += width) {
        const n = 183 + rng() * 30; c.fillStyle = `rgb(${n},${n * 0.97},${n * 0.91})`;
        c.fillRect(x + (y / height % 2) * width / 2 + 2, y + 2, width - 4, height - 4);
      }
    } else {
      for (let i = 0; i < 1600; i++) {
        const v = Math.floor(120 + rng() * 100); c.strokeStyle = `rgba(${v},${v},${v},0.26)`;
        const x = rng() * 512, y = rng() * 512; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (kind === 'wood' || kind === 'hay' ? 35 + rng() * 130 : 3), y + rng() * 3); c.stroke();
      }
    }
    const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 4;
    this.resources.add(tex); this.textures.set(kind, tex); return tex;
  }
}
