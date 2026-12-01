import * as THREE from 'three';
import { carregarGlb } from '../src/assets/Assets';
import { CORPOS } from '../src/data/corpos';
import { CORPO_JOGADOR, EQUIPAMENTO_INICIAL, HERALDICA_JOGADOR, item } from '../src/data/equipamentos';
import { Cavaleiro } from '../src/entities/Cavaleiro';
import { iniciarRapier, Physics } from '../src/systems/Physics';

export async function verificar(altura: number, largura: number, forma: number) {
  await iniciarRapier();
  await carregarGlb(CORPOS[CORPO_JOGADOR].caminho);
  const physics = new Physics(100);
  const cavaleiro = new Cavaleiro(physics, new THREE.Scene(), {
    corpo: CORPO_JOGADOR,
    proporcao: { altura, largura },
    heraldica: HERALDICA_JOGADOR,
    cavalo: item(EQUIPAMENTO_INICIAL.cavalo).modelo,
    lanca: item(EQUIPAMENTO_INICIAL.lanca).modelo,
    armadura: item(EQUIPAMENTO_INICIAL.armadura).modelo,
    elmo: item(EQUIPAMENTO_INICIAL.elmo).modelo,
    escudo: { tipo: 'placeholder', cor: '#aaa18b', detalhe: '#423526', variante: 0, formaEscudo: forma },
  }, 'jogador', 0, () => 2, 3, 0.7);
  try {
    cavaleiro.reiniciar(0);
    const escudo = cavaleiro.ragdoll.raiz.getObjectByName(`escudo_medieval_${forma}`)!;
    const indice = [...cavaleiro.ragdoll.partes.keys()].indexOf('antebracoE');
    const medir = () => {
      cavaleiro.ragdoll.sincronizarVisual();
      cavaleiro.ragdoll.raiz.updateMatrixWorld(true);
      let frente = -Infinity;
      const p = new THREE.Vector3();
      cavaleiro.ragdoll.raiz.traverse((o) => {
        if (!(o instanceof THREE.SkinnedMesh)) return;
        const geo = o.geometry, ossos = geo.getAttribute('skinIndex'), pesos = geo.getAttribute('skinWeight');
        for (const i of new Set<number>(geo.index ? Array.from(geo.index.array) : [])) {
          let peso = 0;
          for (let k = 0; k < 4; k++) if (ossos.getComponent(i, k) === indice) peso += pesos.getComponent(i, k);
          if (peso < 0.85) continue;
          o.getVertexPosition(i, p).applyMatrix4(o.matrixWorld);
          escudo.worldToLocal(p);
          if (Math.abs(p.x) < 0.2 && Math.abs(p.y) < 0.25) frente = Math.max(frente, p.z);
        }
      });
      return frente;
    };
    const parado = medir();
    cavaleiro.ragdoll.derrubar(new THREE.Vector3(3, 1, 0), new THREE.Vector3(0, 1.7, 0), 'tronco');
    for (let i = 0; i < 30; i++) physics.step(1 / 60);
    return { parado, queda: medir(), correias: escudo.children.filter((o) => o.name === 'correia_traseira').length };
  } finally { cavaleiro.dispose(); physics.dispose(); }
}
