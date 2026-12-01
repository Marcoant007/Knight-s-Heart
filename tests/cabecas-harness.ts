import * as THREE from 'three';
import { carregarGlb } from '../src/assets/Assets';
import { CABECAS, type CabecaId } from '../src/data/cabecas';
import { CORPOS } from '../src/data/corpos';
import { CORPO_JOGADOR, EQUIPAMENTO_INICIAL, HERALDICA_JOGADOR, item } from '../src/data/equipamentos';
import { Cavaleiro } from '../src/entities/Cavaleiro';
import { iniciarRapier, Physics } from '../src/systems/Physics';

export async function diagnosticar(id: CabecaId, aberto: boolean, elmoId?: string, armaduraId?: string) {
  await iniciarRapier();
  const base = await carregarGlb(CABECAS[id].caminho);
  await carregarGlb(CORPOS[CORPO_JOGADOR].caminho);
  const equipamento = item(elmoId ?? (aberto ? 'elmo-01-4' : 'elmo-01-5'));
  if (equipamento.elmoDeCorpo) await carregarGlb(CORPOS[equipamento.elmoDeCorpo].caminho);
  const physics = new Physics(100);
  const cena = new THREE.Scene();
  const cavaleiro = new Cavaleiro(physics, cena, {
    corpo: CORPO_JOGADOR, elmoDaLoja: true, cabeca: id,
    elmoDeCorpo: equipamento.elmoDeCorpo,
    proporcao: { altura: 1.08, largura: 1.25 },
    cavalo: item(EQUIPAMENTO_INICIAL.cavalo).modelo,
    lanca: item(EQUIPAMENTO_INICIAL.lanca).modelo,
    armadura: item(armaduraId ?? EQUIPAMENTO_INICIAL.armadura).modelo,
    escudo: item(EQUIPAMENTO_INICIAL.escudo).modelo,
    elmo: equipamento.modelo,
    heraldica: HERALDICA_JOGADOR,
  }, 'jogador', 0, () => 2, 3, 0.7);
  let geometriasDescartadas = 0;
  let materiaisDescartados = 0;
  let cacheDescartado = 0;
  const proprias = new Set<THREE.BufferGeometry>();
  const materiais = new Set<THREE.Material>();
  cavaleiro.ragdoll.raiz.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    if (o.geometry.userData.propria) proprias.add(o.geometry);
    for (const mat of Array.isArray(o.material) ? o.material : [o.material]) if (mat.userData.propria) materiais.add(mat);
  });
  for (const geo of proprias) geo.addEventListener('dispose', () => geometriasDescartadas++);
  for (const mat of materiais) mat.addEventListener('dispose', () => materiaisDescartados++);
  const compartilhadas = new Set<THREE.BufferGeometry>();
  base.traverse((o) => { if (o instanceof THREE.Mesh) compartilhadas.add(o.geometry); });
  const aoDescartarCache = () => cacheDescartado++;
  for (const geo of compartilhadas) geo.addEventListener('dispose', aoDescartarCache);
  let descartado = false;
  try {
    cavaleiro.reiniciar(0);
    cavaleiro.ragdoll.sincronizarVisual();
    cavaleiro.ragdoll.raiz.updateMatrixWorld(true);
    const socket = cavaleiro.ragdoll.sockets.get('socket_head')!;
    let capsulas = 0;
    cavaleiro.ragdoll.raiz.traverse((o) => { if (o.name.startsWith('acolchoado_')) capsulas++; });
    const corpoHumano = !!cavaleiro.ragdoll.raiz.getObjectByName('corpo_humano_completo');
    const humano = cavaleiro.ragdoll.raiz.getObjectByName('corpo_humano_completo') as THREE.SkinnedMesh | undefined;
    const pesosHumanosOriginais = !!humano?.geometry.getAttribute('_ragdoll_joints');
    const construcao = cavaleiro.ragdoll.partes.get('tronco')!.visual.children.find((o) => o.name.startsWith('construcao_armadura_'))?.name;
    const cabeca = socket.getObjectByName('cabeca_humana')!;
    let texturas = 0;
    cabeca.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      texturas += mats.filter((m) => {
        const imagem = (m as THREE.MeshStandardMaterial).map?.image as { width?: number } | undefined;
        return (imagem?.width ?? 0) > 0;
      }).length;
    });
    const raios = [[-0.025, -0.04], [0.025, -0.04], [0, -0.075]].map(([x, y]) => {
      const origem = socket.localToWorld(new THREE.Vector3(x, y, 0.4));
      const dir = new THREE.Vector3(0, 0, -1).transformDirection(socket.matrixWorld);
      return new THREE.Raycaster(origem, dir, 0, 0.6).intersectObject(cabeca, true).length;
    });
    const elmo = equipamento.elmoDeCorpo ? socket.getObjectByName(`elmo_extraido_${equipamento.elmoDeCorpo}`) : null;
    const metalNaFrente = elmo ? [-0.02, 0, 0.02].map((x) => {
      const origem = socket.localToWorld(new THREE.Vector3(x, -0.04, 0.4));
      const dir = new THREE.Vector3(0, 0, -1).transformDirection(socket.matrixWorld);
      return new THREE.Raycaster(origem, dir).intersectObject(elmo, true).length;
    }) : [];
    cavaleiro.ragdoll.derrubar(new THREE.Vector3(3, 2, 0), new THREE.Vector3(0, 1.7, 0), 'tronco');
    for (let i = 0; i < 30; i++) physics.step(1 / 60);
    cavaleiro.ragdoll.sincronizarVisual();
    cavaleiro.ragdoll.raiz.updateMatrixWorld(true);
    const preenchimento = socket.getObjectByName('corpo_interno_cabeca')!;
    const distanciaSocket = preenchimento.getWorldPosition(new THREE.Vector3()).distanceTo(socket.getWorldPosition(new THREE.Vector3()));
    cavaleiro.dispose();
    descartado = true;
    return { texturas, raios, metalNaFrente, construcao, corpoHumano, pesosHumanosOriginais, capsulas, distanciaSocket, geometriasDescartadas, materiaisDescartados, cacheDescartado, proprias: proprias.size, materiais: materiais.size };
  } finally {
    if (!descartado) cavaleiro.dispose();
    physics.dispose();
    for (const geo of compartilhadas) geo.removeEventListener('dispose', aoDescartarCache);
  }
}
