/**
 * Simula uma campanha inteira com o Save de verdade (moedas, renome, espólios,
 * loja com desconto, peso e carga): um jogador modelo luta, compra o que acha
 * melhor e avança. Mede quantas lutas leva por categoria e com que equipamento
 * chega lá. Sem navegador; usado no teste de balanceamento.
 */
import { cfg } from '../config/balanceamento';
import { fichaDoEquipamento, ITENS, item, SLOTS, type Item, type Slot } from '../data/equipamentos';
import { ehCampeao, LIGAS_POR_CATEGORIA, oponente, TOTAL_LIGAS } from '../data/ligas';
import { Save } from '../systems/Save';
import { createSeededRandom } from '../utils/random';
import { IMPULSOS, type Impulso } from './rules';
import { simularPartida } from './simulacao';

export type RelatorioCategoria = {
  categoria: number;
  lutas: number;
  vitorias: number;
  derrotas: number;
  /** Vitórias / lutas contra o próximo oponente (sem contar revanches). */
  taxaVitoria: number;
  /** Vitórias / tentativas contra o campeão da liga. */
  taxaCampeao: number;
  moedasGanhas: number;
  compras: number;
  renomeFinal: number;
  /** Força do equipamento ao terminar a categoria. */
  stats: { ataque: number; defesa: number; velocidade: number; arrancada: number };
};

function armazenamentoNaMemoria(): Storage {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } as unknown as Storage;
}

/** "Valor" de um equipamento para o comprador modelo (o que ele quer melhorar). */
function valor(equipado: Record<Slot, string>): number {
  const f = fichaDoEquipamento(equipado);
  const s = f.stats;
  return s.ataque * 1.0 + s.defesa * 1.0 + s.velocidade * 0.5 + s.arrancada * 0.5 - Math.max(0, f.pesoLanca - cfg().equipamentos.pesoBaseLanca) * 1.5;
}

/** Compra a melhor troca por moeda gasta enquanto der (guardando uma reserva pequena). */
function comprarMelhor(save: Save): number {
  let compras = 0;
  for (let guarda = 0; guarda < 10; guarda++) {
    const atual = valor(save.dados.equipado);
    let melhor: { it: Item; ganho: number } | null = null;
    for (const it of ITENS) {
      if (save.possui(it.id) || !save.desbloqueado(it.id)) continue;
      const preco = save.preco(it.id);
      if (preco > save.dados.moedas) continue;
      const ganho = (valor({ ...save.dados.equipado, [it.slot]: it.id }) - atual) / preco;
      if (ganho > 0 && (!melhor || ganho > melhor.ganho)) melhor = { it, ganho };
    }
    if (!melhor) break;
    save.comprar(melhor.it.id);
    compras++;
  }
  // Itens ganhos de espólio: equipa se forem melhores.
  for (const slot of SLOTS) {
    for (const id of save.dados.possui) {
      if (item(id).slot !== slot) continue;
      if (valor({ ...save.dados.equipado, [slot]: id }) > valor(save.dados.equipado)) save.equipar(id);
    }
  }
  return compras;
}

/**
 * Joga até terminar `categorias` categorias (ou estourar `maxLutas`).
 * Depois de 3 derrotas seguidas, faz uma revanche (luta mais fácil) para juntar moedas.
 */
export function simularCampanha(habilidade: number, categorias: number, semente = 1, maxLutas = 4000): RelatorioCategoria[] {
  const save = new Save(armazenamentoNaMemoria());
  const rng = createSeededRandom(semente);
  const relatorio: RelatorioCategoria[] = [];
  let atual: RelatorioCategoria | null = null;
  let derrotasSeguidas = 0;
  let lutas = 0;
  const novo = (cat: number): RelatorioCategoria => ({ categoria: cat, lutas: 0, vitorias: 0, derrotas: 0, taxaVitoria: 0, taxaCampeao: 0, moedasGanhas: 0, compras: 0, renomeFinal: 0, stats: { ataque: 0, defesa: 0, velocidade: 0, arrancada: 0 } });
  let tentativas = 0;
  let vitoriasNoProximo = 0;
  let tentCamp = 0;
  let vitCamp = 0;
  while (lutas < maxLutas && save.dados.liga < Math.min(TOTAL_LIGAS, categorias * LIGAS_POR_CATEGORIA)) {
    const cat = Math.floor(save.dados.liga / LIGAS_POR_CATEGORIA);
    if (!atual || atual.categoria !== cat) {
      if (atual) relatorio.push(fechar(atual, save, tentativas, vitoriasNoProximo, tentCamp, vitCamp));
      atual = novo(cat);
      tentativas = 0;
      vitoriasNoProximo = 0;
      tentCamp = 0;
      vitCamp = 0;
    }
    const revanche = derrotasSeguidas >= 3 && (save.dados.posicao > 0 || save.dados.liga > 0);
    const liga = revanche ? (save.dados.posicao > 0 ? save.dados.liga : save.dados.liga - 1) : save.dados.liga;
    const posicao = revanche ? (save.dados.posicao > 0 ? save.dados.posicao - 1 : 6) : save.dados.posicao;
    const op = oponente(liga, posicao);
    // Guarda os impulsos para campeões (e usa o que tiver mais).
    let impulso: Impulso = 'nenhum';
    if (ehCampeao(posicao) && !revanche) {
      const melhor = [...IMPULSOS].sort((a, b) => save.dados.impulsos[b] - save.dados.impulsos[a])[0];
      if (save.dados.impulsos[melhor] > 0 && save.gastarImpulso(melhor)) impulso = melhor;
    }
    const ficha = save.ficha;
    const r = simularPartida(cfg(), { stats: ficha.stats, impulso, habilidade, pesoLanca: ficha.pesoLanca }, op, rng);
    const res = save.registrarPartida(r, liga, posicao);
    lutas++;
    atual.lutas++;
    atual.moedasGanhas += res.moedas;
    if (!revanche) {
      tentativas++;
      if (r.vitoria) vitoriasNoProximo++;
      if (ehCampeao(posicao)) {
        tentCamp++;
        if (r.vitoria) vitCamp++;
      }
    }
    if (r.vitoria) {
      atual.vitorias++;
      derrotasSeguidas = revanche ? derrotasSeguidas - 1 : 0;
    } else {
      atual.derrotas++;
      if (!revanche) derrotasSeguidas++;
    }
    atual.compras += comprarMelhor(save);
  }
  if (atual) relatorio.push(fechar(atual, save, tentativas, vitoriasNoProximo, tentCamp, vitCamp));
  return relatorio;
}

function fechar(r: RelatorioCategoria, save: Save, tentativas: number, vitorias: number, tentCamp: number, vitCamp: number): RelatorioCategoria {
  r.taxaVitoria = tentativas ? vitorias / tentativas : 0;
  r.taxaCampeao = tentCamp ? vitCamp / tentCamp : 0;
  r.renomeFinal = save.dados.renome;
  r.stats = { ...save.ficha.stats };
  return r;
}
