import * as THREE from 'three';
import { SELA_LOCAL, type Ragdoll } from '../entities/Ragdoll';

let trama: THREE.CanvasTexture | undefined;

/** A subtle woven arming garment. The cached weave belongs to the asset cache. */
function materialForro(): THREE.MeshStandardMaterial {
  if (!trama && typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#bebebe'; ctx.fillRect(0, 0, 64, 64);
      for (let y = 0; y < 64; y += 4) for (let x = 0; x < 64; x += 4) {
        ctx.fillStyle = ((x + y) / 4) % 2 ? '#c5c5c5' : '#b5b5b5';
        ctx.fillRect(x, y, 3, 1); ctx.fillRect(x + 1, y + 1, 1, 3);
      }
      trama = new THREE.CanvasTexture(canvas);
      trama.wrapS = trama.wrapT = THREE.RepeatWrapping;
      trama.repeat.set(32, 32); trama.anisotropy = 4;
      trama.colorSpace = THREE.SRGBColorSpace;
    }
  }
  const mat = new THREE.MeshStandardMaterial({
    color: '#42464b', map: trama, bumpMap: trama, bumpScale: 0.0008,
    roughness: 0.97, metalness: 0, side: THREE.DoubleSide,
  });
  mat.name = 'tecido_forro_cinza'; mat.userData.propria = true;
  return mat;
}

/** Keep the supplied human mesh and its original joint weights as a continuous garment. */
export function revestirCorpoHumano(mesh: THREE.SkinnedMesh, ragdoll: Ragdoll): void {
  const antigo = mesh.material as THREE.Material;
  if (antigo.userData.propria) antigo.dispose();
  mesh.material = materialForro();
  const geo = mesh.geometry, pos = geo.getAttribute('position');
  const ids = geo.getAttribute('skinIndex'), pesos = geo.getAttribute('skinWeight');
  const partes = [...ragdoll.partes.values()];
  const diretas = mesh.skeleton.boneInverses.map(m => m.clone().invert());
  const origem = new THREE.Vector3(), local = new THREE.Vector3(), ajustado = new THREE.Vector3();
  const remover = new Set<number>();
  for (let i = 0; i < pos.count; i++) {
    origem.fromBufferAttribute(pos, i); ajustado.set(0, 0, 0);
    let principal = 0;
    for (let k = 1; k < 4; k++) if (pesos.getComponent(i, k) > pesos.getComponent(i, principal)) principal = k;
    const ossoPrincipal = ids.getComponent(i, principal), parte = partes[ossoPrincipal];
    local.copy(origem).applyMatrix4(mesh.skeleton.boneInverses[ossoPrincipal]);
    if (parte.def.id === 'cabeca' && local.y > -0.10 * ragdoll.proporcao.altura) remover.add(i);
    if (/^(antebraco|canela)/.test(parte.def.id) && parte.def.fim) {
      const comprimento = new THREE.Vector3(...parte.def.fim).distanceTo(new THREE.Vector3(...parte.def.junta));
      // End sleeves inside the gauntlets/boots, with an overlap instead of a global X/Y cut.
      const sobreposicao = /^canela/.test(parte.def.id) ? -.065 : .005;
      if (local.y > comprimento / 2 + sobreposicao * ragdoll.proporcao.altura) remover.add(i);
    }
    for (let k = 0; k < 4; k++) {
      const peso = pesos.getComponent(i, k); if (!peso) continue;
      const osso = ids.getComponent(i, k), id = partes[osso].def.id;
      local.copy(origem).applyMatrix4(mesh.skeleton.boneInverses[osso]);
      // Blend the fit over all joint influences, avoiding a crease at the dominant-bone boundary.
      const folga = id === 'tronco' ? 0.76 : 0.84;
      local.x *= folga; local.z *= folga;
      // The source is a clothed civilian: loose cuffs and trouser hems must fit
      // inside armor rather than protrude through the vambraces and greaves.
      const ombros = id === 'tronco' ? THREE.MathUtils.smoothstep(local.y / ragdoll.proporcao.altura, .04, .20) : 0;
      const raio = partes[osso].def.raio * (id === 'tronco' ? THREE.MathUtils.lerp(.82, 1.28, ombros) : .86);
      const profundidade = raio * (id === 'tronco' ? .78 : .92);
      const limite = Math.hypot(local.x / raio, local.z / profundidade);
      const ajuste = Math.pow(1 + Math.pow(limite, 8), -1 / 8);
      local.x *= ajuste; local.z *= ajuste;
      if (/^(antebraco|canela)/.test(id)) {
        const def = partes[osso].def;
        const comprimento = new THREE.Vector3(...def.fim!).distanceTo(new THREE.Vector3(...def.junta));
        const sobreposicao = /^canela/.test(id) ? -.065 : .005;
        local.y = Math.min(local.y, comprimento / 2 + sobreposicao * ragdoll.proporcao.altura);
      }
      local.applyMatrix4(diretas[osso]); ajustado.addScaledVector(local, peso);
    }
    pos.setXYZ(i, ajustado.x, ajustado.y, ajustado.z);
  }
  const idx = geo.index!, manter: number[] = [];
  for (let i = 0; i < idx.count; i += 3) {
    const tri = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)];
    if (!tri.some(v => remover.has(v))) manter.push(...tri);
  }
  geo.setIndex(manter); suavizarCosturas(geo);
  mesh.userData.forro = true;
}

/** Smooth duplicate UV-border vertices without welding or reducing the source mesh. */
function suavizarCosturas(geo: THREE.BufferGeometry): void {
  geo.computeVertexNormals();
  const pos=geo.getAttribute('position'),norm=geo.getAttribute('normal');
  const somas=new Map<string,THREE.Vector3>(),chaves:string[]=[],v=new THREE.Vector3();
  for(let i=0;i<pos.count;i++){
    const chave=[pos.getX(i),pos.getY(i),pos.getZ(i)].map(n=>Math.round(n*100000)).join(':');
    chaves.push(chave);const soma=somas.get(chave)??new THREE.Vector3();
    soma.add(v.fromBufferAttribute(norm,i));somas.set(chave,soma);
  }
  for(let i=0;i<pos.count;i++){
    v.copy(somas.get(chaves[i])!).normalize();norm.setXYZ(i,v.x,v.y,v.z);
  }
}

/** A shaped gorget sewn to the chest and neck; both bones carry it during motion/falls. */
export function criarGolaArticulada(ragdoll: Ragdoll): void {
  const { altura, largura } = ragdoll.proporcao;
  const partes = [...ragdoll.partes.values()], tronco = 0, cabeca = partes.findIndex(p => p.def.id === 'cabeca');
  const skeleton = new THREE.Skeleton(partes.map(p => p.visual) as THREE.Bone[], partes.map(p =>
    new THREE.Matrix4().compose(p.repousoPos, p.repousoQuat, new THREE.Vector3(1, 1, 1)).invert()));
  // y, radius across shoulders, depth, head influence. Units follow the mounted body's rest pose.
  const aneis = [
    [1.865, .105, .076, 0], [1.885, .104, .075, .02], [1.905, .097, .071, .13],
    [1.925, .083, .066, .40], [1.945, .071, .061, .65], [1.975, .064, .057, 1],
    [1.99, .063, .057, 1],
  ];
  const segmentos = 32, vertices: number[] = [], uv: number[] = [], ids: number[] = [], pesos: number[] = [], indices: number[] = [];
  for (let r = 0; r < aneis.length; r++) {
    const [y, rx, rz, w] = aneis[r], larguraAnel = THREE.MathUtils.lerp(largura, 1, w);
    for (let i = 0; i <= segmentos; i++) {
      const a = i / segmentos * Math.PI * 2, dobra = 1 + .018 * Math.cos(a * 8) * (1 - w);
      vertices.push(Math.cos(a) * rx * altura * larguraAnel * dobra,
        (y - SELA_LOCAL.y) * altura, (Math.sin(a) * rz * larguraAnel * dobra + .04) * altura);
      uv.push(i / segmentos * .25, r / (aneis.length - 1) * .14);
      ids.push(tronco, cabeca, 0, 0); pesos.push(1 - w, w, 0, 0);
      if (r && i) {
        const b = r * (segmentos + 1) + i;
        indices.push(b - 1, b, b - segmentos - 2, b, b - segmentos - 1, b - segmentos - 2);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(ids, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(pesos, 4));
  geo.setIndex(indices); geo.computeVertexNormals(); geo.userData.propria = true;
  const mesh = new THREE.SkinnedMesh(geo, materialForro());
  mesh.name = 'gola_forro_articulada'; mesh.userData.forro = true;
  mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
  mesh.bind(skeleton, new THREE.Matrix4()); ragdoll.raiz.add(mesh);
}
