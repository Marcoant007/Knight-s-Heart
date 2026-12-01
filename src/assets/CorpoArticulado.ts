import * as THREE from 'three';
import type { DefCorpo } from '../data/corpos';
import { PARTES, type ParteId, type Ragdoll } from '../entities/Ragdoll';

/**
 * Corpo GLB preso às cápsulas do ragdoll por skinning rígido. Cada cápsula vira
 * um "osso"; cada vértice segue a cápsula mais próxima, com mistura suave perto
 * das articulações. A mesma física que derruba as cápsulas derruba o corpo.
 *
 * O modelo está de pé; as medidas das articulações vêm de src/data/corpos.ts.
 * Na montagem, cada membro gira em torno da própria articulação até a direção
 * da cápsula correspondente (pose de montaria).
 */

/** Largura (m) da faixa de mistura entre duas cápsulas perto da junta. */
const MISTURA = 0.03;
const Y = new THREE.Vector3(0, 1, 0);
const TODAS = PARTES.map((p) => p.id);

/** Que cápsulas um vértice pode seguir. */
function candidatas(def: DefCorpo, material: string, x: number): readonly ParteId[] {
  if (def.candidatas === 'geral') return TODAS;
  const lado = x >= 0 ? 'E' : 'D';
  if (/arms/i.test(material)) return ['tronco', `braco${lado}`, `antebraco${lado}`] as ParteId[];
  if (/legs/i.test(material)) return ['tronco', `coxa${lado}`, `canela${lado}`] as ParteId[];
  return ['tronco', 'cabeca'];
}

/**
 * Cabeça sob o elmo (capuz de malha). Sem ela, elmos abertos de blocos
 * ficariam flutuando sobre o pescoço da armadura.
 */
export function criarCapuz(): THREE.Object3D {
  const malha = new THREE.Mesh(
    new THREE.SphereGeometry(0.095, 18, 14),
    new THREE.MeshStandardMaterial({ color: '#33363a', roughness: 0.6, metalness: 0.5 }),
  );
  malha.scale.set(1, 1.08, 1.05);
  malha.position.set(0, -0.035, -0.01);
  malha.castShadow = true;
  return malha;
}

/** Cria as malhas com skinning e liga às partes visuais do ragdoll. */
export function vestirCorpo(
  base: THREE.Object3D,
  ragdoll: Ragdoll,
  def: DefCorpo,
  tintaArmadura: string,
  /** Tira a cabeça/elmo do modelo (para pôr o elmo da loja no lugar). */
  semCabeca = false,
): THREE.Object3D[] {
  const s = def.escala;
  const indice = new Map(TODAS.map((id, i) => [id, i]));
  const ossos = TODAS.map((id) => ragdoll.partes.get(id)!.visual) as unknown as THREE.Bone[];
  const esqueleto = new THREE.Skeleton(
    ossos,
    PARTES.map((p) => inversaDoOsso(p, def)),
  );

  const segmentos = new Map(
    TODAS.map((id) => {
      const a = def.articulacoes[id];
      const j = new THREE.Vector3().fromArray(a.junta).multiplyScalar(s);
      const f = a.fim ? new THREE.Vector3().fromArray(a.fim).multiplyScalar(s) : j.clone().add(new THREE.Vector3(0, 0.12, 0.04));
      return [id, new THREE.Line3(j, f)];
    }),
  );
  const raio = new Map(PARTES.map((p) => [p.id, def.candidatas === 'geral' ? p.raio : 0]));
  const caixas = (def.remover ?? []).map(([a, b]) => new THREE.Box3(new THREE.Vector3(...a).multiplyScalar(s), new THREE.Vector3(...b).multiplyScalar(s)));
  const corte = (def.corte ?? Infinity) * s;

  const tinta = def.tingir ? new THREE.Color('#ffffff').lerp(new THREE.Color(tintaArmadura), 0.3) : new THREE.Color('#ffffff');
  const normalizar = new THREE.Matrix4();
  if (def.normalizar) normalizar.makeTranslation(0, def.normalizar.y, 0).multiply(new THREE.Matrix4().makeScale(def.normalizar.escala, def.normalizar.escala, def.normalizar.escala));

  const malhas: THREE.Object3D[] = [];
  base.updateMatrixWorld(true);
  base.traverse((o) => {
    const fonte = o as THREE.Mesh;
    if (!fonte.isMesh) return;
    const mat = (fonte.material as THREE.MeshStandardMaterial).clone();
    mat.color.copy(tinta).multiplyScalar(def.clarear);
    mat.envMapIntensity = def.reflexo;
    const geo = fonte.geometry.clone();
    geo.applyMatrix4(fonte.matrixWorld);
    geo.applyMatrix4(normalizar);
    geo.scale(s, s, s);

    const pos = geo.getAttribute('position');
    const n = pos.count;
    const indices = new Uint16Array(n * 4);
    const pesos = new Float32Array(n * 4);
    const distancia = new Float32Array(n);
    const cabeca = indice.get('cabeca')!;
    const v = new THREE.Vector3();
    const maisPerto = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(pos, i);
      let p1: ParteId = 'tronco';
      let d1 = Infinity;
      let p2: ParteId = 'tronco';
      let d2 = Infinity;
      for (const id of candidatas(def, mat.name, v.x / s)) {
        segmentos.get(id)!.closestPointToPoint(v, true, maisPerto);
        // distância até a SUPERFÍCIE da cápsula: o tronco é grosso, o antebraço fino
        const d = maisPerto.distanceTo(v) - raio.get(id)!;
        if (d < d1) {
          p2 = p1;
          d2 = d1;
          p1 = id;
          d1 = d;
        } else if (d < d2) {
          p2 = id;
          d2 = d;
        }
      }
      const w2 = Number.isFinite(d2) ? Math.exp(-(d2 - d1) / MISTURA) * 0.5 : 0;
      indices[i * 4] = indice.get(p1)!;
      indices[i * 4 + 1] = indice.get(p2)!;
      pesos[i * 4] = 1 - w2;
      pesos[i * 4 + 1] = w2;
      // vértice da cabeça = descartado (distância infinita) quando o elmo é trocado
      distancia[i] = semCabeca && indice.get(p1) === cabeca ? Infinity : d1;
    }
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(indices, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(pesos, 4));
    if (caixas.length || Number.isFinite(corte) || semCabeca) filtrarTriangulos(geo, caixas, corte, distancia);

    geo.userData.propria = true;
    mat.userData.propria = true;
    const malha = new THREE.SkinnedMesh(geo, mat);
    malha.name = `corpo_${mat.name}`;
    malha.castShadow = true;
    malha.receiveShadow = true;
    malha.frustumCulled = false;
    malha.bind(esqueleto, new THREE.Matrix4());
    ragdoll.raiz.add(malha);
    malhas.push(malha);
  });
  return malhas;
}

/** Remove triângulos com centro numa caixa ou longe demais de qualquer osso. */
function filtrarTriangulos(geo: THREE.BufferGeometry, caixas: THREE.Box3[], corte: number, distancia: Float32Array): void {
  const pos = geo.getAttribute('position');
  const idx = geo.getIndex() ?? new THREE.BufferAttribute(Uint32Array.from({ length: pos.count }, (_, i) => i), 1);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const manter: number[] = [];
  for (let t = 0; t < idx.count; t += 3) {
    const i0 = idx.getX(t);
    const i1 = idx.getX(t + 1);
    const i2 = idx.getX(t + 2);
    if (Math.min(distancia[i0], distancia[i1], distancia[i2]) > corte) continue;
    if (!Number.isFinite(Math.max(distancia[i0], distancia[i1], distancia[i2]))) continue;
    a.fromBufferAttribute(pos, i0);
    b.fromBufferAttribute(pos, i1);
    c.fromBufferAttribute(pos, i2);
    a.add(b).add(c).divideScalar(3);
    if (caixas.some((cx) => cx.containsPoint(a))) continue;
    manter.push(i0, i1, i2);
  }
  geo.setIndex(manter);
}

/**
 * Leva um ponto do modelo (de pé) para o espaço local da cápsula:
 * gira o membro em torno da própria articulação até a direção da cápsula,
 * encaixa a articulação na junta da cápsula e expressa no referencial dela.
 */
function inversaDoOsso(p: (typeof PARTES)[number], def: DefCorpo): THREE.Matrix4 {
  const art = def.articulacoes[p.id];
  const jModelo = new THREE.Vector3().fromArray(art.junta).multiplyScalar(def.escala);
  const jCapsula = new THREE.Vector3().fromArray(p.junta);
  let centro: THREE.Vector3;
  const qCapsula = new THREE.Quaternion();
  const qDobra = new THREE.Quaternion();
  if (p.fim && art.fim) {
    const fim = new THREE.Vector3().fromArray(p.fim);
    centro = jCapsula.clone().add(fim).multiplyScalar(0.5);
    const dirCapsula = fim.clone().sub(jCapsula).normalize();
    qCapsula.setFromUnitVectors(Y, dirCapsula);
    const dirModelo = new THREE.Vector3().fromArray(art.fim).multiplyScalar(def.escala).sub(jModelo).normalize();
    qDobra.setFromUnitVectors(dirModelo, dirCapsula);
  } else {
    centro = new THREE.Vector3().fromArray(p.centro!);
  }
  const m = new THREE.Matrix4().makeTranslation(-jModelo.x, -jModelo.y, -jModelo.z);
  m.premultiply(new THREE.Matrix4().makeRotationFromQuaternion(qDobra));
  const desloc = jCapsula.clone().sub(centro);
  m.premultiply(new THREE.Matrix4().makeTranslation(desloc.x, desloc.y, desloc.z));
  m.premultiply(new THREE.Matrix4().makeRotationFromQuaternion(qCapsula.invert()));
  return m;
}
