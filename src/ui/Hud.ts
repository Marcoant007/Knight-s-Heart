import { cfg } from '../config/balanceamento';
import type { GameBus } from '../core/Events';
import type { Stats } from '../data/equipamentos';
import type { Justa } from '../game/Justa';
import { NOME_ZONA, statsComImpulso, type Impulso } from '../game/rules';
import { icone } from './icones';
import { aplicarDesignSystem } from './design-system';

const COR_ZONA = { cabeca: '#ffd166', peito: '#ef476f', escudo: '#8ecae6' } as const;

/** HUD da justa. Lê o estado da Justa por frame e reage a eventos para banners. */
export class Hud {
  readonly audioContainer: HTMLElement;
  private readonly raiz: HTMLElement;
  private readonly el: Record<string, HTMLElement> = {};
  private readonly svg: SVGSVGElement;
  private readonly circulos = new Map<string, SVGGElement>();
  private readonly cursor: SVGGElement;
  private bannerAte = 0;
  private relogio = 0;
  private readonly desinscrever: Array<() => void> = [];
  onSair: () => void = () => {};

  constructor(container: HTMLElement, bus: GameBus) {
    this.raiz = document.createElement('section');
    this.raiz.id = 'hud';
    this.raiz.hidden = true;
    this.raiz.innerHTML = `
      <div class="hud-topo">
        <div class="placar" data-el="placar">
          <div class="placar-lado"><span data-el="nomeJogador">Você</span><strong data-el="ptsJogador">0</strong></div>
          <div class="placar-meio"><span data-el="passada">Passada 1/3</span></div>
          <div class="placar-lado direita"><strong data-el="ptsOponente">0</strong><span data-el="nomeOponente">Rival</span></div>
        </div>
        <div class="comparacao" data-el="comparacao"></div>
        <div class="hud-acoes"><div data-hud-audio></div><button class="botao-sair" type="button" data-el="sair" aria-label="Sair da justa">${icone('sair')}</button></div>
      </div>
      <div class="banner" data-el="banner" aria-live="assertive"></div>
      <div class="dica" data-el="dica" hidden></div>
      <div class="velocimetro" data-el="velocimetro">
        <strong data-el="kmh">0</strong><span>km/h</span>
        <div class="vel-barra"><i data-el="velBarra"></i></div>
      </div>
      <div class="medidor" data-el="medidor" aria-label="Medidor de ritmo">
        <span class="medidor-titulo">Ritmo</span>
        <div class="medidor-trilho">
          <div class="medidor-vermelha" data-el="zonaVermelha"></div>
          <div class="medidor-verde" data-el="faixaVerde"></div>
          <div class="medidor-ponteiro" data-el="ponteiro"></div>
        </div>
      </div>
      <div class="toque-hint" data-el="toqueHint">Toque!</div>
    `;
    aplicarDesignSystem(this.raiz);
    this.audioContainer = this.raiz.querySelector('[data-hud-audio]')!;
    container.appendChild(this.raiz);
    this.raiz.querySelectorAll<HTMLElement>('[data-el]').forEach((e) => (this.el[e.dataset.el!] = e));
    this.el.sair.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onSair();
    });

    this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.svg.classList.add('mira');
    this.raiz.appendChild(this.svg);
    this.cursor = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    this.cursor.innerHTML = `<circle r="9" class="cursor-anel"/><line x1="-16" x2="-5" class="cursor-linha"/><line x1="5" x2="16" class="cursor-linha"/><line y1="-16" y2="-5" class="cursor-linha"/><line y1="5" y2="16" class="cursor-linha"/>`;
    this.svg.appendChild(this.cursor);

    const on = bus.on.bind(bus);
    this.desinscrever.push(
      on('passada_intro', (e) => this.banner(`Passada ${e.numero}${e.numero > e.total ? ' (desempate)' : ''}`, 1.2)),
      on('preparar', () => this.banner('Preparar…', 5)),
      on('sinal_largada', () => this.banner('JÁ!', 0.7, 'grande')),
      on('largada_queimada', () => this.banner('Queimou a largada!', 1.2, 'ruim')),
      on('charge_start', (e) => {
        if (e.lado !== 'jogador' || e.bonus <= 0) return;
        const r = e.reacao;
        this.banner(r < 0.3 ? `Arrancada perfeita! ${(r * 1000).toFixed(0)} ms` : `Reação ${(r * 1000).toFixed(0)} ms`, 0.9, r < 0.3 ? 'bom' : '');
      }),
      on('aim_start', () => this.banner('Mire!', 0.6)),
      on('aim_lock', (e) => {
        if (!e.zona) this.banner('Fora do alvo', 0.8, 'ruim');
        else this.banner(`${NOME_ZONA[e.zona]} · ${(e.qualidade * 100).toFixed(0)}%`, 0.8, 'bom');
      }),
      on('lance_break', (e) => e.atacante === 'jogador' && this.banner('Lança quebrada!', 1, 'bom')),
      on('unhorse', (e) => this.banner(e.lado === 'oponente' ? 'DERRUBOU!' : 'Você caiu!', 1.5, e.lado === 'oponente' ? 'grande' : 'ruim')),
      on('passada_fim', (e) => this.banner(e.texto, e.textoRival ? 2.4 : 1.8, '', e.textoRival)),
    );
  }

  mostrar(justa: Justa | null, nomeOponente: string, nomeJogador = 'Você'): void {
    this.raiz.hidden = !justa;
    if (!justa) return;
    this.el.nomeOponente.textContent = nomeOponente;
    this.el.nomeJogador.textContent = nomeJogador;
    this.raiz.classList.toggle('treino', justa.modo.tipo === 'treino');
    this.el.comparacao.innerHTML = comparacaoHtml(justa.stats.jogador, justa.stats.oponente, nomeOponente, justa.impulsos.jogador, justa.impulsos.oponente);
    const c = cfg().aceleracao;
    this.el.faixaVerde.style.bottom = `${c.faixaVerdeInicio * 100}%`;
    this.el.faixaVerde.style.height = `${(c.faixaVerdeFim - c.faixaVerdeInicio) * 100}%`;
    this.el.zonaVermelha.style.bottom = `${c.zonaVermelhaInicio * 100}%`;
    this.el.zonaVermelha.style.height = `${(1 - c.zonaVermelhaInicio) * 100}%`;
    this.limparMira();
  }

  atualizar(dtReal: number, justa: Justa): void {
    this.relogio += dtReal;
    const e = justa.estado;
    this.el.kmh.textContent = justa.velocidadeKmh.toFixed(0);
    this.el.velBarra.style.width = `${Math.min(100, (justa.velocidadeKmh / Math.max(1, justa.velocidadeMaxKmh)) * 100)}%`;
    this.el.ptsJogador.textContent = String(justa.pontosJogador);
    this.el.ptsOponente.textContent = String(justa.pontosOponente);
    this.el.passada.textContent = justa.modo.tipo === 'treino' ? 'Treino' : `Passada ${justa.passada}/${justa.totalPassadas}`;

    const mostrarMedidor = e === 'preparar' || e === 'carga';
    this.el.medidor.classList.toggle('visivel', mostrarMedidor);
    this.el.medidor.dataset.faixa = justa.faixa;
    this.el.ponteiro.style.bottom = `${justa.medidor * 100}%`;
    this.el.toqueHint.classList.toggle('visivel', e === 'carga' && justa.faixa === 'baixa');

    if (this.bannerAte > 0 && this.relogio > this.bannerAte) {
      this.el.banner.classList.remove('visivel');
      this.bannerAte = 0;
    }

    document.body.classList.toggle('mirando', e === 'mira');
    this.atualizarDica(justa);
    if (e === 'mira') this.desenharMira(justa);
    else this.limparMira();
  }

  esconder(): void {
    document.body.classList.remove('mirando');
    this.raiz.hidden = true;
  }

  dispose(): void {
    for (const d of this.desinscrever) d();
    this.raiz.remove();
  }

  private banner(texto: string, duracao: number, estilo = '', linhaRival?: string): void {
    const b = this.el.banner;
    b.textContent = texto;
    if (linhaRival) {
      const rival = document.createElement('small');
      rival.className = 'banner-rival';
      rival.textContent = linhaRival;
      b.appendChild(rival);
    }
    b.className = `banner visivel ${estilo}`;
    // reinicia a animação
    void b.offsetWidth;
    this.bannerAte = this.relogio + duracao;
  }

  private atualizarDica(justa: Justa): void {
    const d = this.el.dica;
    if (justa.modo.tipo !== 'treino') {
      const t = justa.estado === 'mira' && !justa.mira.travamento ? 'Leve a mira (⌖) até um alvo e clique uma vez'
        : justa.estado === 'aguardando' ? `Esperando ${justa.nomeRival}…`
        : justa.estado === 'impacto' ? `Esperando o golpe de ${justa.nomeRival}…` : '';
      d.hidden = !t;
      d.textContent = t;
      return;
    }
    const textos: Partial<Record<typeof justa.estado, string>> = {
      intro: 'Treino contra o quintain. Siga as dicas.',
      preparar: 'Espere o "JÁ!" e toque na hora: Espaço, clique ou toque na tela. Antes do sinal, você queima a largada.',
      carga: 'Toque no ritmo para manter o ponteiro na faixa VERDE. Na vermelha o cavalo freia.',
      mira: 'Não precisa arrastar: mova o mouse para levar a mira (⌖) até o escudo e dê UM clique. No celular, toque no alvo. Quanto mais tarde (alvo menor), mais forte.',
    };
    const t = textos[justa.estado];
    d.hidden = !t;
    if (t) d.textContent = t;
  }

  private desenharMira(justa: Justa): void {
    const vistos = new Set<string>();
    for (const alvo of justa.mira.alvos) {
      vistos.add(alvo.zona);
      let g = this.circulos.get(alvo.zona);
      if (!g) {
        g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        g.innerHTML = `<circle class="alvo-anel"/><circle class="alvo-centro" r="3"/><text class="alvo-rotulo" text-anchor="middle"></text>`;
        g.style.setProperty('--cor', COR_ZONA[alvo.zona]);
        g.dataset.zona = alvo.zona;
        this.svg.insertBefore(g, this.cursor);
        this.circulos.set(alvo.zona, g);
      }
      g.setAttribute('transform', `translate(${alvo.x.toFixed(1)} ${alvo.y.toFixed(1)})`);
      const anel = g.firstElementChild as SVGCircleElement;
      anel.setAttribute('r', alvo.raio.toFixed(1));
      const rotulo = g.lastElementChild as SVGTextElement;
      rotulo.setAttribute('y', (-alvo.raio - 6).toFixed(1));
      rotulo.textContent = NOME_ZONA[alvo.zona];
      const travada = justa.mira.travamento?.zona;
      const cur = justa.mira.cursor;
      const sob = Math.hypot(cur.x - alvo.x, cur.y - alvo.y) <= alvo.raio;
      rotulo.style.display = travada === alvo.zona || (!justa.mira.travamento && sob) ? '' : 'none';
      g.classList.toggle('travado', travada === alvo.zona);
      g.classList.toggle('apagado', Boolean(justa.mira.travamento) && travada !== alvo.zona);
      g.style.display = '';
    }
    for (const [zona, g] of this.circulos) if (!vistos.has(zona)) g.style.display = 'none';
    const c = justa.mira.cursor;
    this.cursor.style.display = c.visivel || justa.mira.travamento ? '' : 'none';
    this.cursor.classList.toggle('travado', Boolean(justa.mira.travamento));
    this.cursor.setAttribute('transform', `translate(${c.x.toFixed(1)} ${c.y.toFixed(1)})`);
  }

  private limparMira(): void {
    for (const g of this.circulos.values()) g.style.display = 'none';
    this.cursor.style.display = 'none';
  }
}

/**
 * Barras Você × rival. Com impulso, a barra mostra o atributo já com o bônus
 * (o pedaço ganho fica com brilho dourado) e o número vem com "+N".
 */
export function comparacaoHtml(base: Stats, baseB: Stats, nomeB: string, impulsoA: Impulso = 'nenhum', impulsoB: Impulso = 'nenhum'): string {
  const a = statsComImpulso(cfg(), base, impulsoA), b = statsComImpulso(cfg(), baseB, impulsoB);
  const linhas: Array<[keyof Stats, string, string]> = [
    ['defesa', 'escudo', 'Defesa'],
    ['velocidade', 'cavalo', 'Velocidade'],
    ['arrancada', 'arrancada', 'Arrancada'],
    ['ataque', 'forca', 'Ataque'],
  ];
  const max = Math.max(20, ...linhas.flatMap(([k]) => [a[k], b[k]]));
  const barra = (lado: 'esquerda' | 'direita', v: number, original: number, vence: boolean) => {
    const ganho = v - original;
    return `<div class="comp-barra ${lado} ${vence ? 'vence' : ''} ${ganho > 0 ? 'impulsionada' : ''}"><i style="width:${(v / max) * 100}%"></i>${
      ganho > 0 ? `<s style="width:${(ganho / max) * 100}%;${lado === 'esquerda' ? 'right' : 'left'}:${(original / max) * 100}%"></s>` : ''
    }<b>${v}${ganho > 0 ? ` <em>+${ganho}</em>` : ''}</b></div>`;
  };
  return `
    <div class="comp-cabecalho"><span>Você</span><span></span><span>${nomeB}</span></div>
    ${linhas
      .map(
        ([k, ic, nome]) => `
      <div class="comp-linha" title="${nome}">
        ${barra('esquerda', a[k], base[k], a[k] >= b[k])}
        <span class="comp-icone">${icone(ic)}</span>
        ${barra('direita', b[k], baseB[k], b[k] > a[k])}
      </div>`,
      )
      .join('')}`;
}
