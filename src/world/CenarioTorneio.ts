import * as THREE from 'three';
import { Assets } from '../assets/Assets';
import { ASSETS_ARENA } from '../data/arena';
import { createSeededRandom } from '../utils/random';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ARENA_PROFILES, type ArenaProfile } from '../data/ambientes';

/** Static scenery stays outside the jousting lanes and has no physics colliders. */
export class CenarioTorneio {
  readonly raiz = new THREE.Group();
  readonly publico: THREE.Group[] = [];
  readonly rainha = new THREE.Object3D();
  readonly stats = { espectadores: 0, setores: 0 };
  private readonly recursos = new Set<THREE.BufferGeometry | THREE.Material | THREE.Texture>();
  private readonly rng = createSeededRandom(57);
  private readonly panos = new Map<string, THREE.MeshStandardMaterial>();
  private readonly geometriasPublico = new Map<string, THREE.BufferGeometry>();
  private readonly materiaisPublico = new Map<string, THREE.Material>();
  private readonly madeira = this.mat('#63442c', 0.9);
  private readonly madeiraClara = this.mat('#926f47', 0.92);
  private readonly pedra = this.mat('#b09b7b', 0.95);

  constructor(_comprimento: number, private readonly perfil: ArenaProfile = ARENA_PROFILES.ROYAL) {
    this.raiz.name = 'cenario_torneio';
    for (const [mat, tipo] of [[this.pedra, 'pedra'], [this.madeira, 'madeira'], [this.madeiraClara, 'madeira']] as const) {
      const tex = this.texturaEstrutural(tipo); mat.map = tex; mat.bumpMap = tex; mat.bumpScale = tipo === 'pedra' ? 0.045 : 0.018;
    }
    this.arquibancadas();
    if (perfil.realeza) this.camarote();
    this.mesclarEstruturas();
  }

  dispose(): void {
    this.raiz.traverse((o) => { if (o instanceof THREE.InstancedMesh) o.dispose(); });
    for (const recurso of this.recursos) recurso.dispose();
    this.recursos.clear(); this.geometriasPublico.clear(); this.materiaisPublico.clear();
    this.raiz.clear();
    this.raiz.removeFromParent();
  }

  private mat(cor: string, roughness: number, metalness = 0): THREE.MeshStandardMaterial {
    const mat = new THREE.MeshStandardMaterial({ color: cor, roughness, metalness });
    this.recursos.add(mat); return mat;
  }

  private mesh(geo: THREE.BufferGeometry, mat: THREE.Material, pai = this.raiz): THREE.Mesh {
    this.recursos.add(geo);
    const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = mesh.receiveShadow = true; pai.add(mesh); return mesh;
  }

  private caixa(w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material, pai = this.raiz): THREE.Mesh {
    const m = this.mesh(new THREE.BoxGeometry(w, h, d), mat, pai); m.position.set(x, y, z); return m;
  }

  private modelo(caminho: string, altura: number): THREE.Group {
    const modelo = Assets.estatua(caminho);
    modelo.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(modelo);
    const s = altura / (box.max.y - box.min.y);
    const g = new THREE.Group();
    modelo.scale.multiplyScalar(s);
    modelo.position.set(-(box.min.x + box.max.x) / 2 * s, -box.min.y * s, -(box.min.z + box.max.z) / 2 * s);
    g.add(modelo); return g;
  }

  private arquibancadas(): void {
    const setorComprimento = 6.5;
    for (const lado of [-1, 1]) for (let setor = -7; setor <= 7; setor++) {
      if (this.perfil && !this.perfil.setores.includes(setor)) continue;
      const z = setor * setorComprimento;
      if (lado === -1 && Math.abs(z) < 7 && (!this.perfil || this.perfil.realeza)) continue;
      const grupo = new THREE.Group(); grupo.position.set(lado * (10.3 + (this.perfil?.recuo ?? 0)), 0, z); this.raiz.add(grupo);
      const lugares: { x: number; y: number; z: number; escala: number; mulher: boolean; rot: number; roupa: number }[] = [];
      for (let fila = 0; fila < (this.perfil?.filas ?? 4); fila++) {
        const x = lado * fila * 1.25, y = 0.20 + fila * 0.66;
        this.caixa(1.25, y, 6.25, x, y / 2, 0, this.madeira, grupo);
        this.caixa(0.34, 0.09, 6.2, x + lado * 0.15, y + 0.57, 0, this.madeiraClara, grupo);
        for (let i = 0; i < 5; i++) {
          if (this.rng() < 0.10) continue;
          lugares.push({ x, y, z: -2.52 + i * 1.26 + (this.rng() - 0.5) * 0.08, escala: 1.24 + this.rng() * 0.17, mulher: this.rng() < 0.48, rot: -lado * Math.PI / 2 + (this.rng() - 0.5) * 0.22, roupa: Math.floor(this.rng() * 8) });
        }
      }
      const montar = () => {
        const nivel = new THREE.Group();
        for (const mulher of [false, true]) {
          const caminho = mulher ? ASSETS_ARENA.camponesa : ASSETS_ARENA.plebeus;
          const modelo = Assets.estatua(caminho); modelo.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(modelo);
          const pessoas = lugares.filter((l) => l.mulher === mulher);
          let malha = 0;
          modelo.traverse((o) => {
            if (!(o instanceof THREE.Mesh) || !pessoas.length) return;
            const numeroMalha = malha++;
            const chave = `${caminho}:${o.geometry.uuid}`;
            let geo = this.geometriasPublico.get(chave);
            if (!geo) {
              const nova = o.geometry.clone() as THREE.BufferGeometry; nova.applyMatrix4(o.matrixWorld);
              // Garment regions only: faces, hair, hands and cream sleeves retain their source color.
              const pos = nova.getAttribute('position'), mascara = new Float32Array(pos.count);
              const faixa = (y: number, a: number, b: number, c: number, d: number) => THREE.MathUtils.smoothstep(y, a, b) * (1 - THREE.MathUtils.smoothstep(y, c, d));
              for (let i = 0; i < pos.count; i++) {
                const y = (pos.getY(i) - box.min.y) / (box.max.y - box.min.y);
                mascara[i] = Math.max(faixa(y, 0.61, 0.63, 0.75, 0.78), mulher ? faixa(y, 0.12, 0.16, 0.42, 0.46) : faixa(y, 0.17, 0.20, 0.33, 0.36));
              }
              nova.setAttribute('clothMask', new THREE.BufferAttribute(mascara, 1));
              this.recursos.add(nova); this.geometriasPublico.set(chave, nova); geo = nova;
            }
            const prepararMaterial = (origem: THREE.Material, indice = 0) => {
              const chaveMaterial = `${mulher}:${numeroMalha}:${indice}`;
              const pronto = this.materiaisPublico.get(chaveMaterial); if (pronto) return pronto;
              const mat = origem.clone();
              mat.onBeforeCompile = (shader) => {
                shader.vertexShader = 'attribute float clothMask; varying float vClothMask;\n' + shader.vertexShader;
                shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
                  #include <begin_vertex>
                  vClothMask = clothMask;
                `);
                shader.fragmentShader = 'varying float vClothMask;\n' + shader.fragmentShader;
                shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
                  #ifdef USE_COLOR
                  vec3 lumaWeights = vec3(0.2126, 0.7152, 0.0722);
                  float luma = dot(diffuseColor.rgb, lumaWeights);
                  float mask = vClothMask * (1.0 - smoothstep(0.30, 0.52, max(max(diffuseColor.r, diffuseColor.g), diffuseColor.b)));
                  mask *= step(0.01, distance(vColor.rgb, vec3(1.0)));
                  vec3 dye = vColor.rgb / max(dot(vColor.rgb, lumaWeights), 0.05);
                  diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, luma * dye, 0.85), mask);
                  #endif
                `);
              };
              mat.customProgramCacheKey = () => 'torcida-roupas-2';
              this.recursos.add(mat); this.materiaisPublico.set(chaveMaterial, mat); return mat;
            };
            const materiais = Array.isArray(o.material) ? o.material.map(prepararMaterial) : prepararMaterial(o.material);
            const instancias = new THREE.InstancedMesh(geo, materiais, pessoas.length);
            instancias.name = 'torcida_detalhada';
            const obj = new THREE.Object3D();
            for (let i = 0; i < pessoas.length; i++) {
              const p = pessoas[i], s = p.escala / (box.max.y - box.min.y);
              obj.scale.setScalar(s); obj.rotation.set(0, p.rot, 0);
              const centro = new THREE.Vector3((box.min.x + box.max.x) / 2, box.min.y, (box.min.z + box.max.z) / 2).multiplyScalar(s).applyAxisAngle(new THREE.Vector3(0, 1, 0), p.rot);
              obj.position.set(p.x - centro.x, p.y - centro.y, p.z - centro.z);
              obj.updateMatrix(); instancias.setMatrixAt(i, obj.matrix);
              const paleta = ['#ffffff', '#416b95', '#8d3536', '#42654c', '#99713a', '#67507c', '#394454', '#9b5943'];
              instancias.setColorAt(i, new THREE.Color(paleta[p.roupa]));
            }
            instancias.receiveShadow = true; instancias.castShadow = false;
            // Bounds include every instance, so normal frustum culling cannot hide a visible seat.
            instancias.computeBoundingBox(); instancias.computeBoundingSphere(); nivel.add(instancias);
          });
        }
        return nivel;
      };
      // Keep the same geometry/material at every distance. Switching a whole stand
      // at once made its spectators visibly change while the rider approached.
      const publico = montar(); publico.name = `publico_${lado}_${setor}`;
      grupo.add(publico); this.publico.push(publico);
      this.stats.espectadores += lugares.length; this.stats.setores++;
      // Timber frame, braces, linen roof and valance around each stand section.
      for (const dx of [-0.42, 4.4]) for (const dz of [-3.1, 3.1]) {
        this.caixa(0.16, 5.2, 0.16, lado * dx, 2.6, dz, this.madeira, grupo);
      }
      this.caixa(5.2, 0.16, 0.18, lado * 2, 5.05, -3.1, this.madeira, grupo);
      this.caixa(5.2, 0.16, 0.18, lado * 2, 5.05, 3.1, this.madeira, grupo);
      const pano = this.tecido(this.perfil?.tecido ?? (lado < 0 ? '#833e35' : '#3d5968'));
      const teto = this.mesh(new THREE.PlaneGeometry(5.4, 6.4, 8, 8), pano, grupo);
      teto.rotation.x = -Math.PI / 2; teto.rotation.y = lado * 0.12; teto.position.set(lado * 2, 5.15, 0);
      this.mesh(new THREE.PlaneGeometry(6.4, 0.45), pano, grupo).position.set(lado * -0.65, 4.75, 0);
      const saia = grupo.children.at(-1)!; saia.rotation.y = -lado * Math.PI / 2;
      // Decorative apron faces the track, concealing the square risers.
      const frente = this.mesh(new THREE.PlaneGeometry(6.25, 0.7), pano, grupo);
      frente.position.set(-lado * 0.56, 0.43, 0); frente.rotation.y = -lado * Math.PI / 2;
    }
  }

  private camarote(): void {
    const g = new THREE.Group(); g.name = 'camarote_real';
    g.position.set(-11.3, 0, 0); g.rotation.y = Math.PI / 2; this.raiz.add(g);
    this.caixa(9, 1.35, 4.8, 0, 0.675, 0, this.pedra, g);
    for (const x of [-4.15, 4.15]) for (const z of [-1.9, 1.9]) {
      this.caixa(0.23, 4.7, 0.23, x, 3.5, z, this.madeira, g);
    }
    const veludo = this.mat(this.perfil?.tecido ?? '#743137', 0.95), ouro = this.mat(this.perfil?.destaque ?? '#b89a53', 0.48, 0.7);
    this.caixa(8.8, 0.3, 4.9, 0, 5.8, 0, this.madeira, g);
    const telhado = this.mesh(new THREE.ConeGeometry(5.2, 1.5, 4), veludo, g);
    telhado.rotation.y = Math.PI / 4; telhado.scale.z = 0.58; telhado.position.y = 6.6;
    for (const x of [-1.0, 1.0]) {
      this.caixa(0.9, 0.22, 0.85, x, 1.95, -0.15, ouro, g);
      this.caixa(0.95, 1.65, 0.15, x, 2.55, -0.5, this.madeira, g);
      this.caixa(0.75, 1.35, 0.06, x, 2.55, -0.39, veludo, g);
    }
    const rainha = this.modelo(ASSETS_ARENA.rainha, 1.6);
    rainha.position.set(1, 1.4, 0); this.rainha.add(rainha); g.add(this.rainha);
    const rei = this.modelo(ASSETS_ARENA.rei, 1.6);
    rei.position.set(-1, 1.4, 0); g.add(rei);
    for (const x of [-3.1, 3.1]) {
      const guarda = this.modelo(ASSETS_ARENA.guarda, 2);
      guarda.position.set(x, 1.4, 0.4); g.add(guarda);
    }
    this.caixa(8.7, 0.14, 0.16, 0, 2.45, 2.25, ouro, g);
    for (let x = -4.2; x <= 4.2; x += 0.6) this.caixa(0.075, 1, 0.075, x, 1.9, 2.25, this.madeira, g);
    const tape = this.mesh(new THREE.PlaneGeometry(8.8, 1.0), this.tecido('#743137'), g);
    tape.position.set(0, 1.35, 2.34);
    // Approach stairs stand behind the platform, clear of the racing lanes.
    for (let i = 0; i < 5; i++) this.caixa(2.5, 0.27 * (i + 1), 0.5, 0, 0.135 * (i + 1), -4.5 + i * 0.5, this.madeira, g);
  }


  private tecido(cor: string): THREE.MeshStandardMaterial {
    const pronto = this.panos.get(cor); if (pronto) return pronto;
    const c = document.createElement('canvas'); c.width = 128; c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#d9c8a2'; ctx.fillRect(0, 0, 128, 256);
    ctx.fillStyle = cor; ctx.fillRect(0, 0, 64, 256);
    for (let y = 0; y < 256; y += 3) { ctx.fillStyle = '#3324120b'; ctx.fillRect(0, y, 128, 1); }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(5, 1);
    this.recursos.add(tex);
    const mat = this.mat('#ffffff', 0.96); mat.map = tex; mat.side = THREE.DoubleSide; this.panos.set(cor, mat); return mat;
  }

  private mesclarEstruturas(): void {
    this.raiz.updateMatrixWorld(true);
    const grupos = new Map<THREE.Material, THREE.BufferGeometry[]>();
    const remover: THREE.Mesh[] = [];
    this.raiz.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh || !this.recursos.has(o.geometry) || Array.isArray(o.material)) return;
      // Crowd geometries are owned too, but their instance meshes must retain LOD culling.
      const geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld);
      if (o.material === this.pedra || o.material === this.madeira || o.material === this.madeiraClara) {
        const pos = geo.getAttribute('position'), norm = geo.getAttribute('normal');
        const uv = new Float32Array(pos.count * 2);
        for (let i = 0; i < pos.count; i++) {
          uv[i * 2] = (Math.abs(norm.getX(i)) > 0.5 ? pos.getZ(i) : pos.getX(i)) * 0.25;
          uv[i * 2 + 1] = (Math.abs(norm.getY(i)) > 0.5 ? pos.getZ(i) : pos.getY(i)) * 0.25;
        }
        geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      }
      const lista = grupos.get(o.material) ?? []; lista.push(geo); grupos.set(o.material, lista); remover.push(o);
    });
    for (const o of remover) { this.recursos.delete(o.geometry); o.geometry.dispose(); o.removeFromParent(); }
    for (const [mat, geos] of grupos) {
      const geo = mergeGeometries(geos); for (const g of geos) g.dispose();
      if (geo) { const m = this.mesh(geo, mat); m.name = 'estrutura_torneio'; }
    }
  }

  private texturaEstrutural(tipo: string): THREE.Texture {
    if (tipo === 'pedra') {
      const tex = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}textures/arena/pedra.webp`);
      tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 4;
      this.recursos.add(tex); return tex;
    }
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = tipo === 'pedra' ? '#6d6659' : '#9e8262'; ctx.fillRect(0, 0, 512, 512);
    if (tipo === 'pedra') {
      for (let y = 0; y < 512; y += 64) for (let x = -64; x < 512; x += 128) {
        const n = 155 + Math.floor(this.rng() * 60);
        ctx.fillStyle = `rgb(${n},${n - 5},${n - 15})`;
        ctx.fillRect(x + ((y / 64) % 2) * 64 + 3, y + 3, 122, 58);
      }
    } else {
      for (let i = 0; i < 450; i++) {
        ctx.strokeStyle = `rgba(51,32,16,${0.08 + this.rng() * 0.15})`;
        const y = this.rng() * 512; ctx.beginPath(); ctx.moveTo(0, y);
        for (let x = 0; x <= 512; x += 16) ctx.lineTo(x, y + Math.sin(x * 0.025 + i) * 3);
        ctx.stroke();
      }
    }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 4; this.recursos.add(tex); return tex;
  }
}
