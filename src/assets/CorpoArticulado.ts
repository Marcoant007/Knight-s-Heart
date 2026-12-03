import * as THREE from 'three';
import type { DefCorpo } from '../data/corpos';
import { PARTES, type DefParte, type ParteId, type Ragdoll } from '../entities/Ragdoll';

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
  if (def.partes) return def.partes;
  if (def.candidatas === 'geral') return TODAS;
  const lado = x >= 0 ? 'E' : 'D';
  if (/arms/i.test(material)) return ['tronco', `braco${lado}`, `antebraco${lado}`] as ParteId[];
  if (/legs/i.test(material)) return ['tronco', `coxa${lado}`, `canela${lado}`] as ParteId[];
  return ['tronco', 'cabeca'];
}

/** Cria as malhas com skinning e liga às partes visuais do ragdoll. */
export function vestirCorpo(
  base: THREE.Object3D,
  ragdoll: Ragdoll,
  def: DefCorpo,
  tintaArmadura: string,
  /** 'tirar' = sem a cabeça/elmo do modelo (o elmo da loja vai no lugar); 'so' = só a cabeça (elmo de outro modelo). */
  cabeca: 'manter' | 'tirar' | 'so' = 'manter',
): THREE.Object3D[] {
  // Altura: o modelo inteiro cresce junto com as cápsulas. Largura: cada
  // vértice se afasta do eixo do próprio osso (braço/perna/tronco mais grossos).
  const { altura, largura } = ragdoll.proporcao;
  const s = def.escala * altura;
  const defs = TODAS.map((id) => ragdoll.partes.get(id)!.def);
  const indice = new Map(TODAS.map((id, i) => [id, i]));
  const ossos = TODAS.map((id) => ragdoll.partes.get(id)!.visual) as unknown as THREE.Bone[];
  const fatores = def.padrao ? fatoresDoPadrao(def, defs, s) : null;
  const esqueleto = new THREE.Skeleton(
    ossos,
    defs.map((p) => inversaDoOsso(p, def, s, fatores?.get(p.id))),
  );

  const segmentos = new Map(
    TODAS.map((id) => {
      const a = def.articulacoes[id];
      const j = new THREE.Vector3().fromArray(a.junta).multiplyScalar(s);
      const f = a.fim ? new THREE.Vector3().fromArray(a.fim).multiplyScalar(s) : j.clone().add(new THREE.Vector3(0, 0.12, 0.04));
      return [id, new THREE.Line3(j, f)];
    }),
  );
  const raio = new Map(PARTES.map((p) => [p.id, def.candidatas === 'geral' ? p.raio * altura : 0]));
  const caixas = (def.remover ?? []).map(([a, b]) => new THREE.Box3(new THREE.Vector3(...a).multiplyScalar(s), new THREE.Vector3(...b).multiplyScalar(s)));
  const corte = (def.corte ?? Infinity) * s;

  const tinta = def.tingir ? new THREE.Color('#ffffff').lerp(new THREE.Color(tintaArmadura), 0.3) : new THREE.Color('#ffffff');
  const normalizar = new THREE.Matrix4();
  if (def.normalizar) normalizar.makeTranslation(0, def.normalizar.y, 0)
    .multiply(new THREE.Matrix4().makeRotationY(def.normalizar.rotY ?? 0))
    .multiply(new THREE.Matrix4().makeScale(def.normalizar.escala, def.normalizar.escala, def.normalizar.escala));

  const malhas: THREE.Object3D[] = [];
  base.updateMatrixWorld(true);
  base.traverse((o) => {
    const fonte = o as THREE.Mesh;
    if (!fonte.isMesh) return;
    const mat = (fonte.material as THREE.MeshStandardMaterial).clone();
    mat.color.copy(tinta).multiplyScalar(def.clarear);
    mat.envMapIntensity = def.reflexo;
    if (def.metal !== undefined) mat.metalness = def.metal;
    const geo = fonte.geometry.clone();
    geo.applyMatrix4(fonte.matrixWorld);
    geo.applyMatrix4(normalizar);
    geo.scale(s, s, s);

    const pos = geo.getAttribute('position');
    const n = pos.count;
    const indices = new Uint16Array(n * 4);
    const pesos = new Float32Array(n * 4);
    const distancia = new Float32Array(n);
    const v = new THREE.Vector3();
    const maisPerto = new THREE.Vector3();
    const pescoco = segmentos.get('cabeca')!.start;
    const iCabeca = indice.get('cabeca')!;
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(pos, i);
      if (cabeca === 'so') {
        // elmo de outro modelo: tudo acima do pescoço e perto do eixo da cabeça, rígido na cabeça
        // perto do pescoço o raio é estreito (corta gola, capa e ombreiras); mais acima, largo (chifres, crista)
        const raioElmo = (v.y < pescoco.y + 0.08 * s ? 0.11 : 0.26) * s;
        const dentro = v.y >= pescoco.y - 0.02 * s && Math.hypot(v.x - pescoco.x, v.z - pescoco.z) < raioElmo;
        indices[i * 4] = iCabeca;
        pesos[i * 4] = 1;
        distancia[i] = dentro ? 0 : Infinity;
        continue;
      }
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
      const originais = geo.getAttribute('_ragdoll_joints');
      const pesosOriginais = geo.getAttribute('_ragdoll_weights');
      if (def.pesosOriginais && originais && pesosOriginais) {
        let maior = 0;
        for (let k = 0; k < 4; k++) {
          indices[i * 4 + k] = originais.getComponent(i, k);
          pesos[i * 4 + k] = pesosOriginais.getComponent(i, k);
          if (pesos[i * 4 + k] > pesos[i * 4 + maior]) maior = k;
        }
        p1 = TODAS[indices[i * 4 + maior]];
      } else {
      const w2 = Number.isFinite(d2) ? Math.exp(-(d2 - d1) / MISTURA) * 0.5 : 0;
      indices[i * 4] = indice.get(p1)!;
      indices[i * 4 + 1] = indice.get(p2)!;
      pesos[i * 4] = 1 - w2;
      pesos[i * 4 + 1] = w2;
      }
      // vértice da cabeça = descartado (distância infinita) quando o elmo é trocado
      const ehCabeca = p1 === 'cabeca';
      const cortarCabeca = def.corteCabeca !== undefined
        ? v.y >= def.corteCabeca * s && Math.abs(v.x - pescoco.x) < 0.18 * s && v.z > pescoco.z + (def.corteCabecaTras ?? -0.12) * s
        : ehCabeca;
      distancia[i] = cabeca === 'tirar' && cortarCabeca ? Infinity : d1;
      if (largura !== 1 && p1 !== 'cabeca') {
        segmentos.get(p1)!.closestPointToPoint(v, true, maisPerto);
        v.sub(maisPerto).multiplyScalar(largura).add(maisPerto);
        pos.setXYZ(i, v.x, v.y, v.z);
      }
    }
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(indices, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(pesos, 4));
    if (caixas.length || Number.isFinite(corte) || cabeca !== 'manter') filtrarTriangulos(geo, caixas, corte, distancia);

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
/** Quanto cada parte estica: ao longo do osso (`comprimento`) e para os lados (`x`, `z`). */
type Fator = { comprimento: number; x: number; z: number };
const limitar = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/**
 * O PADRÃO de proporção: qualquer corpo baixado fica do tamanho do esqueleto do jogo.
 * Cada membro estica até o comprimento da própria cápsula (joelho e cotovelo caem na
 * junta certa) e o tronco alarga até a distância entre os ombros das cápsulas
 * (os braços não ficam soltos do peito). Membros engrossam junto com o tronco.
 */
function fatoresDoPadrao(def: DefCorpo, defs: DefParte[], escala: number): Map<ParteId, Fator> {
  const cap = new Map(defs.map((p) => [p.id, p]));
  const a = def.articulacoes;
  const ombrosModelo = Math.abs(a.bracoE.junta[0] - a.bracoD.junta[0]) * escala;
  const ombrosCapsula = Math.abs(cap.get('bracoE')!.junta[0] - cap.get('bracoD')!.junta[0]);
  const largura = limitar(ombrosCapsula / ombrosModelo, 0.85, 1.4) * (def.padrao!.largura ?? 1);
  const membros = 1 + (largura - 1) * 0.6;
  const fatores = new Map<ParteId, Fator>();
  for (const p of defs) {
    // A cabeça tem sua própria anatomia e encaixe. Alongar o crânio pelo
    // comprimento "pescoço–topo" de cada armadura produz cabeças gigantes.
    if (p.id === 'cabeca') continue;
    const art = a[p.id];
    if (!p.fim || !art.fim) continue;
    const lenModelo = new THREE.Vector3().fromArray(art.fim).sub(new THREE.Vector3().fromArray(art.junta)).length() * escala;
    const lenCapsula = new THREE.Vector3().fromArray(p.fim).sub(new THREE.Vector3().fromArray(p.junta)).length();
    const comprimento = limitar(lenCapsula / lenModelo, 0.75, 1.6);
    fatores.set(p.id, p.id === 'tronco'
      ? { comprimento, x: largura, z: Math.sqrt(largura) }
      : { comprimento, x: membros, z: membros });
  }
  return fatores;
}

function inversaDoOsso(p: DefParte, def: DefCorpo, escala: number, fator?: Fator): THREE.Matrix4 {
  const art = def.articulacoes[p.id];
  const jModelo = new THREE.Vector3().fromArray(art.junta).multiplyScalar(escala);
  const jCapsula = new THREE.Vector3().fromArray(p.junta);
  let centro: THREE.Vector3;
  const qCapsula = new THREE.Quaternion();
  const qDobra = new THREE.Quaternion();
  if (p.fim && art.fim) {
    const fim = new THREE.Vector3().fromArray(p.fim);
    centro = jCapsula.clone().add(fim).multiplyScalar(0.5);
    const dirCapsula = fim.clone().sub(jCapsula).normalize();
    qCapsula.setFromUnitVectors(Y, dirCapsula);
    const dirModelo = new THREE.Vector3().fromArray(art.fim).multiplyScalar(escala).sub(jModelo).normalize();
    qDobra.setFromUnitVectors(dirModelo, dirCapsula);
  } else {
    centro = new THREE.Vector3().fromArray(p.centro!);
  }
  const m = new THREE.Matrix4().makeTranslation(-jModelo.x, -jModelo.y, -jModelo.z);
  if (fator && art.fim) {
    // estica no referencial do osso: eixo do osso = Y, depois volta (sem torcer o membro)
    const dirModelo = new THREE.Vector3().fromArray(art.fim).multiplyScalar(escala).sub(jModelo).normalize();
    const paraY = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(dirModelo, Y));
    m.premultiply(paraY);
    m.premultiply(new THREE.Matrix4().makeScale(fator.x, fator.comprimento, fator.z));
    m.premultiply(paraY.clone().invert());
  }
  m.premultiply(new THREE.Matrix4().makeRotationFromQuaternion(qDobra));
  const desloc = jCapsula.clone().sub(centro);
  m.premultiply(new THREE.Matrix4().makeTranslation(desloc.x, desloc.y, desloc.z));
  m.premultiply(new THREE.Matrix4().makeRotationFromQuaternion(qCapsula.invert()));
  return m;
}
