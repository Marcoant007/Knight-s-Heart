import * as THREE from 'three';
import { montarTrofeu, descartarTrofeu } from '../../assets/Trofeus';
import { ARENA_PROFILES, residenciaDaLiga } from '../../data/ambientes';
import { HERALDICA_JOGADOR } from '../../data/equipamentos';
import type { DadosSave } from '../../systems/Save';
import { EnvironmentKit } from './EnvironmentKit';

/** Troféu voando da estante até o centro da tela (ida) ou de volta (volta). */
type Voo = { model: THREE.Group; slot: THREE.Vector3; t: number; ida: boolean; giro: number };

const ESCALA_ESTANTE = 0.76;
/** Altura do troféu em foco, em fração da altura da tela. */
const ALTURA_FOCO = 0.42;
const DURACAO_VOO = 0.75;
const SATURACAO = 1.6;

/** Halo dourado (gradiente radial) atrás do troféu em foco. */
function texturaHalo(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d')!, r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,236,170,0.95)'); r.addColorStop(0.35, 'rgba(255,205,90,0.45)'); r.addColorStop(1, 'rgba(255,190,60,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/**
 * Cópia dos materiais do troféu com mais saturação e mais reflexo do ambiente
 * (os GLBs do pacote ficam acinzentados na luz quente da residência).
 * Só as cópias da estante mudam; o cache de GLBs fica intacto.
 */
function realcarTrofeu(model: THREE.Object3D, materiais: THREE.Material[]): void {
  const copias = new Map<THREE.Material, THREE.Material>();
  const realcar = (m: THREE.Material): THREE.Material => {
    let c = copias.get(m);
    if (c) return c;
    c = m.clone();
    const std = c as THREE.MeshStandardMaterial;
    if ('envMapIntensity' in std) std.envMapIntensity = (std.envMapIntensity ?? 1) * 3;
    if ('roughness' in std) std.roughness = Math.max(0.18, std.roughness * 0.8);
    c.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        diffuseColor.rgb = max(mix(vec3(dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114))), diffuseColor.rgb, ${SATURACAO.toFixed(2)}), 0.0);`,
      );
    };
    c.customProgramCacheKey = () => `trofeu-realce-${SATURACAO}`;
    copias.set(m, c); materiais.push(c);
    return c;
  };
  model.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(realcar) : realcar(mesh.material);
  });
}

const suave = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** Real display cabinets and original GLBs over the supplied residence painting.
 * The room camera matches the painting; rotation/zoom belongs to the trophy inspector. */
export class ResidenceEnvironment {
  readonly root = new THREE.Group();
  readonly ready: Promise<void>;
  readonly level: number;
  readonly capacity: number;
  readonly kit: EnvironmentKit;
  readonly trophies: THREE.Group[] = [];
  readonly slots = new Map<number, THREE.Vector3>();
  private readonly ray = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private readonly down = new THREE.Vector2();
  private readonly marker: THREE.Mesh;
  private readonly shelfWidth: number;
  private readonly shelfHeight: number;
  private viewport = '';
  private disposed = false;
  /** Troféus em voo (o em foco e os que estão voltando para a estante). */
  private readonly voos: Voo[] = [];
  private focado: Voo | null = null;
  private readonly materiaisRealcados: THREE.Material[] = [];
  private readonly halo: THREE.Sprite;
  private readonly luzFoco: THREE.PointLight;
  private readonly veu: THREE.Mesh;
  private relogio = 0;
  private arrastando = false;
  private ultimoX = 0;
  private velocidadeGiro = 0;
  private readonly _dir = new THREE.Vector3();
  private readonly _alvo = new THREE.Vector3();
  private readonly pointerDown = (e: PointerEvent) => {
    this.down.set(e.clientX, e.clientY);
    this.arrastando = !!this.focado; this.ultimoX = e.clientX;
  };
  /** Arrastar com o troféu em foco gira ele. */
  private readonly pointerMove = (e: PointerEvent) => {
    if (!this.arrastando || !this.focado || !(e.buttons & 1)) return;
    const dx = e.clientX - this.ultimoX; this.ultimoX = e.clientX;
    this.focado.giro += dx * 0.012; this.velocidadeGiro = dx * 0.6;
  };
  private readonly teclaEsc = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && this.focado) { this.select(-1); this.onSelect(-1); }
  };
  private readonly pointerUp = (e: PointerEvent) => {
    this.arrastando = false;
    if (this.down.distanceTo(new THREE.Vector2(e.clientX, e.clientY)) > 6) return;
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.set((e.clientX - rect.left) / rect.width * 2 - 1, -(e.clientY - rect.top) / rect.height * 2 + 1);
    this.ray.setFromCamera(this.pointer, this.camera);
    const hit = this.ray.intersectObjects(this.trophies, true)[0];
    let object: THREE.Object3D | null = hit?.object ?? null;
    while (object && object.userData.liga === undefined) object = object.parent;
    if (object) { this.select(object.userData.liga); this.onSelect(object.userData.liga); }
    // Clique fora do troféu em foco: devolve à estante.
    else if (this.focado) { this.select(-1); this.onSelect(-1); }
  };

  constructor(readonly data: DadosSave, private readonly camera: THREE.PerspectiveCamera, private readonly canvas: HTMLCanvasElement, private readonly onSelect: (liga: number) => void) {
    this.level = residenciaDaLiga(data.liga).nivel;
    this.capacity = [5, 20, 35, 55, 75, 80][this.level];
    const crest = data.personagem?.brasao ?? HERALDICA_JOGADOR;
    this.kit = new EnvironmentKit({ ...ARENA_PROFILES.ROYAL, tecido: crest.primaria, destaque: crest.secundaria });
    this.root.name = `ResidenceEnvironment:${this.level}`;
    this.root.position.set(300, 0, 0); this.root.add(this.kit.root);
    const k = this.kit, columns = Math.min(10, this.capacity), rows = Math.max(3, Math.ceil(this.capacity / columns));
    const modules = Math.ceil(columns / 5), moduleWidth = 5 * 1.12 + 0.4, gap = 0.18;
    this.shelfWidth = moduleWidth * modules + gap * (modules - 1);
    this.shelfHeight = rows * 1.02 + 0.55;
    const wood = k.material('wood', '#85522d'), frame = k.material('wood', '#4d2c19');
    const backing = k.material('wood', '#664329'), bronze = k.material('metal', '#af884c');
    const painted = k.material('cloth', crest.primaria), accent = k.material('metal', crest.secundaria);
    for (let module = 0; module < modules; module++) {
      const center = (module - (modules - 1) / 2) * (moduleWidth + gap), height = this.shelfHeight;
      // Beveled timber, recessed backing, cornice, bronze fittings and carved feet.
      k.box(moduleWidth - 0.16, height - 0.25, 0.12, center, height / 2, -0.42, backing);
      for (const side of [-1, 1]) {
        const x = center + side * (moduleWidth / 2 - 0.1);
        k.box(0.2, height, 0.86, x, height / 2, 0, frame);
        k.box(0.32, 0.23, 0.98, x, 0.12, 0.02, frame);
        k.box(0.26, 0.09, 0.9, x, height - 0.35, 0.02, bronze);
        for (const y of [0.3, height - 0.2]) {
          const peg = k.mesh(new THREE.SphereGeometry(0.045, 8, 6), bronze);
          peg.position.set(x, y, 0.46); peg.scale.z = 0.3;
        }
      }
      for (let row = 0; row <= rows; row++) {
        const y = 0.27 + row * 1.02;
        k.box(moduleWidth, 0.12, 0.96, center, y, 0, wood);
        k.box(moduleWidth - 0.2, 0.055, 0.04, center, y - 0.035, 0.5, bronze);
      }
      k.box(moduleWidth + 0.24, 0.18, 1.06, center, height - 0.08, 0, frame);
      k.box(moduleWidth - 0.3, 0.16, 0.04, center, height - 0.22, 0.5, painted);
      k.box(moduleWidth - 0.3, 0.025, 0.05, center, height - 0.12, 0.51, accent);
    }
    for (let liga = 0; liga < this.capacity; liga++) {
      const row = Math.floor(liga / columns), col = liga % columns;
      const module = Math.floor(col / 5), center = (module - (modules - 1) / 2) * (moduleWidth + gap);
      this.slots.set(liga, new THREE.Vector3(center + (col % 5 - 2) * 1.12, 0.34 + row * 1.02, 0.08));
    }
    this.marker = k.mesh(new THREE.TorusGeometry(0.4, 0.025, 6, 32), accent);
    this.marker.rotation.x = -Math.PI / 2; this.marker.userData.dynamic = true; this.marker.visible = false;
    k.finish();
    // Lighting follows the left-hand window in the supplied painting.
    const warm = new THREE.PointLight('#ffe3ba', 35, 30, 2); warm.position.set(-5, this.shelfHeight * 0.8, 5);
    const fill = new THREE.PointLight('#fff0d8', 15, 30, 2); fill.position.set(5, this.shelfHeight * 0.6, 4);
    this.root.add(warm, fill); this.update();
    // Foco: véu escuro atrás do troféu, halo dourado e uma luz quente na frente.
    this.veu = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#0d0804', transparent: true, opacity: 0, depthWrite: false }));
    this.veu.visible = false; this.veu.renderOrder = 5;
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: texturaHalo(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.halo.visible = false; this.halo.renderOrder = 6;
    this.luzFoco = new THREE.PointLight('#ffe2a8', 0, 6, 2);
    this.root.add(this.veu, this.halo, this.luzFoco);
    canvas.addEventListener('pointerdown', this.pointerDown); canvas.addEventListener('pointerup', this.pointerUp);
    canvas.addEventListener('pointermove', this.pointerMove); window.addEventListener('keydown', this.teclaEsc);
    this.ready = Promise.all(data.trofeus.map(async earned => {
      const slot = this.slots.get(earned.liga); if (!slot) return;
      const model = await montarTrofeu(earned.liga);
      if (this.disposed) { descartarTrofeu(model); return; }
      model.position.copy(slot); model.scale.setScalar(ESCALA_ESTANTE);
      model.traverse(o => { o.castShadow = false; });
      realcarTrofeu(model, this.materiaisRealcados);
      this.root.add(model); this.trophies.push(model);
    })).then(() => { this.root.updateMatrixWorld(true); });
  }

  /** Troféu em foco: voa da estante para o centro da tela. -1 devolve à estante. */
  select(liga: number): void {
    if (this.focado?.model.userData.liga === liga) return;
    if (this.focado) {
      // Volta pelo caminho mais curto (sem desenrolar várias voltas).
      const g = this.focado.giro % (Math.PI * 2);
      this.focado.giro = g > Math.PI ? g - Math.PI * 2 : g < -Math.PI ? g + Math.PI * 2 : g;
      this.focado.ida = false; this.focado = null;
    }
    const pos = this.slots.get(liga);
    this.marker.visible = !!pos;
    if (pos) this.marker.position.copy(pos).add(new THREE.Vector3(0, 0.02, 0));
    const model = this.trophies.find((m) => m.userData.liga === liga);
    if (!model || !pos) return;
    let voo = this.voos.find((v) => v.model === model);
    if (!voo) { voo = { model, slot: pos.clone(), t: 0, ida: true, giro: 0 }; this.voos.push(voo); }
    voo.ida = true; this.focado = voo; this.velocidadeGiro = 0;
  }

  /** Anima os voos, o giro e o brilho. Chamado a cada quadro pelo Game. */
  animar(dt: number): void {
    this.relogio += dt;
    // Ponto no centro da tela, a uma distância que deixa o troféu com ALTURA_FOCO da altura da tela.
    const escalaFoco = 1;
    const distancia = escalaFoco / (ALTURA_FOCO * 2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)));
    this.ray.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    this._dir.copy(this.ray.ray.direction);
    // Em coordenadas do root (a residência fica deslocada no mundo).
    this._alvo.copy(this.ray.ray.origin).addScaledVector(this._dir, distancia);
    this.root.worldToLocal(this._alvo);
    this._alvo.y -= escalaFoco * 0.5;
    let foco = 0;
    for (let i = this.voos.length - 1; i >= 0; i--) {
      const v = this.voos[i];
      v.t = THREE.MathUtils.clamp(v.t + (v.ida ? dt : -dt) / DURACAO_VOO, 0, 1);
      const e = suave(v.t);
      if (v.ida) {
        if (!this.arrastando) { v.giro += dt * (0.9 + this.velocidadeGiro); this.velocidadeGiro *= Math.exp(-3 * dt); }
      }
      v.model.position.lerpVectors(v.slot, this._alvo, e);
      v.model.position.y += Math.sin(Math.PI * e) * 0.35 + (v.ida ? Math.sin(this.relogio * 1.6) * 0.03 * e : 0);
      v.model.scale.setScalar(THREE.MathUtils.lerp(ESCALA_ESTANTE, escalaFoco, e));
      v.model.rotation.y = v.giro * e;
      if (v === this.focado) foco = e;
      if (!v.ida && v.t === 0) { v.model.position.copy(v.slot); v.model.rotation.y = 0; this.voos.splice(i, 1); }
    }
    // Brilho do foco
    const pulso = 0.85 + 0.15 * Math.sin(this.relogio * 2.4);
    this.halo.visible = this.veu.visible = foco > 0.001;
    this.luzFoco.intensity = 7 * foco;
    if (this.focado) {
      const m = this.focado.model;
      this.halo.position.copy(m.position).add(new THREE.Vector3(0, escalaFoco * 0.55, -0.35));
      this.halo.scale.setScalar(1.9 * pulso);
      (this.halo.material as THREE.SpriteMaterial).opacity = 0.75 * foco * pulso;
      // A luz gira em volta do troféu: o reflexo passeia pelo metal (o "brilhozinho").
      const a = this.relogio * 1.3;
      this.luzFoco.position.copy(m.position).add(new THREE.Vector3(Math.cos(a) * 1.1, escalaFoco * (0.7 + 0.25 * Math.sin(a * 0.7)), 0.6 + Math.sin(a) * 0.6));
      // Véu: plano grande logo atrás do troféu, de frente para a câmera.
      this.veu.position.copy(m.position).add(new THREE.Vector3(0, escalaFoco * 0.5, -0.6));
      this.veu.quaternion.copy(this.camera.quaternion);
      this.veu.scale.set(60, 60, 1);
      (this.veu.material as THREE.MeshBasicMaterial).opacity = 0.55 * foco;
    }
  }

  update(): void {
    const width = Math.max(1, this.canvas.clientWidth), height = Math.max(1, this.canvas.clientHeight);
    const viewport = `${width}:${height}`; if (this.viewport === viewport) return; this.viewport = viewport;
    // Match CSS background-size:cover, anchoring the cabinets to the painted floor.
    const scale = Math.max(width / 1672, height / 941), imageWidth = 1672 * scale, imageHeight = 941 * scale;
    const left = (width - imageWidth) / 2, top = (height - imageHeight) / 2;
    const targetWidth = Math.min(imageWidth * 0.49, width * 0.65), targetHeight = imageHeight * 0.49;
    this.camera.clearViewOffset(); this.camera.fov = 35; this.camera.aspect = width / height;
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const distance = Math.max(this.shelfHeight * height / (2 * tan * targetHeight), this.shelfWidth * width / (2 * tan * this.camera.aspect * targetWidth)) * 1.04;
    const projectedHeight = this.shelfHeight / (2 * distance * tan) * height;
    const centerX = left + imageWidth * 0.475, centerY = top + imageHeight * 0.755 - projectedHeight / 2;
    this.camera.position.set(300, this.shelfHeight / 2, distance);
    this.camera.lookAt(300, this.shelfHeight / 2, 0);
    this.camera.setViewOffset(width, height, width / 2 - centerX, height / 2 - centerY, width, height);
    this.camera.updateProjectionMatrix(); this.camera.updateMatrixWorld(true);
  }

  dispose(): void {
    if (this.disposed) return; this.disposed = true;
    this.camera.clearViewOffset();
    this.canvas.removeEventListener('pointerdown', this.pointerDown); this.canvas.removeEventListener('pointerup', this.pointerUp);
    this.canvas.removeEventListener('pointermove', this.pointerMove); window.removeEventListener('keydown', this.teclaEsc);
    for (const model of this.trophies) descartarTrofeu(model);
    for (const m of this.materiaisRealcados) m.dispose();
    (this.halo.material as THREE.SpriteMaterial).map?.dispose(); this.halo.material.dispose();
    this.veu.geometry.dispose(); (this.veu.material as THREE.Material).dispose();
    this.kit.dispose(); this.root.removeFromParent();
  }
}
