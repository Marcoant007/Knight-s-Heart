import * as THREE from 'three';
import type { Ragdoll } from '../entities/Ragdoll';

const PERFIS = [
  [0.36, 0.36, 'redondo'], [0.43, 0.59, 'pipa'], [0.46, 0.57, 'heater'], [0.45, 0.60, 'pipa'],
  [0.48, 0.57, 'justa'], [0.48, 0.57, 'tarja'], [0.43, 0.51, 'redondo'], [0.48, 0.62, 'heater'],
  [0.46, 0.59, 'heater'], [0.46, 0.74, 'paves'], [0.47, 0.61, 'heater'], [0.44, 0.59, 'pipa'],
  [0.48, 0.62, 'heater'], [0.50, 0.70, 'paves'], [0.49, 0.65, 'heater'], [0.47, 0.62, 'justa'],
] as const;

/** Original code-built models; all dimensions are in metres in shield space (+Z front). */
export function criarEscudoMedieval(forma: number, brasao: THREE.Texture, acabamento: string): THREE.Group {
  const id = Math.max(0, Math.min(15, forma));
  const [w, h, perfil] = PERFIS[id];
  const grupo = new THREE.Group();
  grupo.name = `escudo_medieval_${id}`;
  const metal = new THREE.MeshStandardMaterial({ color: acabamento, roughness: 0.46, metalness: 0.78 });
  const couro = new THREE.MeshStandardMaterial({ color: '#473021', roughness: 0.95 });
  const madeira = new THREE.MeshStandardMaterial({ color: '#94704a', map: texturaMadeira(), roughness: 0.92 });
  const pintura = new THREE.MeshStandardMaterial({ map: brasao, roughness: 0.82, metalness: id >= 8 ? 0.16 : 0 });
  for (const mat of [metal, couro, madeira, pintura]) mat.userData.propria = true;
  const forma2D = contorno(perfil, w, h);
  const curva = (geo: THREE.BufferGeometry) => {
    const pos = geo.getAttribute('position');
    const originais = geo.getAttribute('normal').clone();
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i);
      pos.setZ(i, pos.getZ(i) + 0.035 * Math.max(0, 1 - (x / (w / 2)) ** 2));
      uv[i * 2] = x / w + 0.5; uv[i * 2 + 1] = y / h + 0.5;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.computeVertexNormals();
    // Smooth the wooden/painted face across triangulation seams.
    const normais = geo.getAttribute('normal');
    const normal = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      const sinal = originais.getZ(i);
      if (Math.abs(sinal) < 0.9) continue;
      normal.set(0.07 * pos.getX(i) / ((w / 2) ** 2), 0, 1).normalize().multiplyScalar(Math.sign(sinal));
      normais.setXYZ(i, normal.x, normal.y, normal.z);
    }
    return geo;
  };
  const adicionar = (nome: string, geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[]) => {
    geo.userData.propria = true;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = nome;
    mesh.castShadow = mesh.receiveShadow = true;
    grupo.add(mesh);
    return mesh;
  };
  adicionar('tabuas_e_frente', curva(new THREE.ExtrudeGeometry(forma2D, { depth: 0.036, steps: 1, bevelEnabled: false, curveSegments: 32 })), [id === 1 ? madeira : pintura, madeira]);
  const verso = adicionar('verso_de_madeira', curva(new THREE.ShapeGeometry(forma2D, 32)), madeira);
  verso.position.z = -0.002;
  verso.material = madeira;
  madeira.side = THREE.DoubleSide;
  const aro = contorno(perfil, w + 0.027, h + 0.027);
  aro.holes.push(new THREE.Path(forma2D.getPoints(32)));
  adicionar('aro', curva(new THREE.ExtrudeGeometry(aro, { depth: 0.044, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 1, curveSegments: 20 })), id === 1 ? couro : metal);
  const pontos = forma2D.getSpacedPoints(id === 0 ? 12 : 16);
  for (const p of pontos.slice(0, -1)) {
    const rebite = adicionar('rebite', new THREE.SphereGeometry(0.006, 8, 6), metal);
    rebite.position.set(p.x * 0.96, p.y * 0.96, 0.048 + 0.035 * Math.max(0, 1 - (p.x / (w / 2)) ** 2));
    rebite.scale.z = 0.5;
  }
  if ([0, 6, 8, 13, 15].includes(id)) {
    const bossa = adicionar('bossa', new THREE.SphereGeometry(0.054, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), metal);
    bossa.rotation.x = Math.PI / 2;
    bossa.position.z = 0.07;
    bossa.scale.y = 0.72;
  }
  if ([3, 7, 10, 11, 13, 14, 15].includes(id)) {
    const nervura = adicionar('reforco_central', new THREE.BoxGeometry(0.014, h * 0.76, 0.012), metal);
    nervura.position.z = 0.078;
  }
  // Two leather enarmes sit on the rear; the arm passes through their loops.
  for (const x of [-0.075, 0.075]) {
    const tira = adicionar('correia_traseira', new THREE.TorusGeometry(0.055, 0.009, 6, 16), couro);
    tira.rotation.y = Math.PI / 2;
    tira.position.set(x, 0.025, -0.023);
  }
  // Materials unused by this particular design must not linger outside ownership traversal.
  const usados = new Set<THREE.Material>();
  grupo.traverse((o) => { if (o instanceof THREE.Mesh) for (const m of Array.isArray(o.material) ? o.material : [o.material]) usados.add(m); });
  for (const mat of [metal, couro, madeira, pintura]) if (!usados.has(mat)) mat.dispose();
  return grupo;
}

function contorno(tipo: string, w: number, h: number): THREE.Shape {
  const s = new THREE.Shape();
  if (tipo === 'redondo') { s.absellipse(0, 0, w / 2, h / 2, 0, Math.PI * 2, false, 0); return s; }
  s.moveTo(-w / 2, h / 2);
  if (tipo === 'justa' || tipo === 'tarja') {
    s.lineTo(w * 0.16, h / 2); s.quadraticCurveTo(w * 0.08, h * 0.18, w * 0.36, h * 0.25); s.lineTo(w / 2, h * 0.36);
  } else { s.quadraticCurveTo(0, h * (tipo === 'paves' ? 0.62 : tipo === 'pipa' ? 0.60 : 0.5), w / 2, h / 2); }
  s.lineTo(w / 2, -h * 0.06);
  s.quadraticCurveTo(w * 0.45, -h * 0.33, tipo === 'paves' ? w * 0.33 : 0, -h / 2);
  if (tipo === 'paves') s.lineTo(-w * 0.33, -h / 2);
  s.quadraticCurveTo(-w * 0.45, -h * 0.33, -w / 2, -h * 0.06);
  s.closePath();
  return s;
}

let madeiraCache: THREE.CanvasTexture | undefined;
function texturaMadeira(): THREE.CanvasTexture {
  if (madeiraCache) return madeiraCache;
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#b89a70'; ctx.fillRect(0, 0, 512, 512);
  for (let x = 0; x < 512; x += 3) {
    ctx.strokeStyle = `rgba(45,24,10,${0.08 + (Math.sin(x * 7.1) + 1) * 0.06})`;
    ctx.beginPath(); ctx.moveTo(x, 0);
    for (let y = 0; y <= 512; y += 8) ctx.lineTo(x + Math.sin(y * 0.026 + x) * 2, y);
    ctx.stroke();
  }
  for (let x = 85; x < 512; x += 85) { ctx.fillStyle = '#63513b'; ctx.fillRect(x, 0, 2, 512); }
  madeiraCache = new THREE.CanvasTexture(c); madeiraCache.colorSpace = THREE.SRGBColorSpace;
  return madeiraCache;
}

/** Fit to the actual rendered gauntlet, including the character's height/build. */
export function montarEscudo(ragdoll: Ragdoll, escudo: THREE.Object3D): void {
  const socket = ragdoll.sockets.get('socket_left_arm')!;
  socket.updateMatrix();
  const inversaSocket = socket.matrix.clone().invert();
  const indice = [...ragdoll.partes.keys()].indexOf('antebracoE');
  const p = new THREE.Vector3();
  let frenteBraco = 0.065 * ragdoll.proporcao.altura;
  ragdoll.raiz.traverse((o) => {
    if (!(o instanceof THREE.SkinnedMesh)) return;
    const pos = o.geometry.getAttribute('position');
    const ossos = o.geometry.getAttribute('skinIndex'), pesos = o.geometry.getAttribute('skinWeight');
    if (!ossos || !pesos) return;
    const indices = o.geometry.index;
    for (let k = 0; k < (indices?.count ?? pos.count); k++) {
      const i = indices ? indices.getX(k) : k;
      let peso = 0;
      for (let j = 0; j < 4; j++) if (ossos.getComponent(i, j) === indice) peso += pesos.getComponent(i, j);
      if (peso < 0.65) continue;
      p.fromBufferAttribute(pos, i).applyMatrix4(o.skeleton.boneInverses[indice]).applyMatrix4(inversaSocket);
      if (Math.abs(p.x) < 0.3 && Math.abs(p.y) < 0.35) frenteBraco = Math.max(frenteBraco, p.z);
    }
  });
  escudo.scale.setScalar(ragdoll.proporcao.altura);
  escudo.position.z = frenteBraco + 0.035 * ragdoll.proporcao.altura;
  socket.add(escudo);
}
