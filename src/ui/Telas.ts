import { CREDITOS_ASSETS, CREDITOS_TECNOLOGIA } from '../data/creditos';
import { retrato } from '../assets/Retratos';
import { ITENS, NOME_SLOT, SLOTS, item, type Item, type Slot, type Stats } from '../data/equipamentos';
import { LIGA, type Oponente } from '../data/oponentes';
import type { Impulso } from '../game/rules';
import type { Save } from '../systems/Save';
import { comparacaoHtml } from './Hud';
import { icone } from './icones';

export const TITULO = 'Justa de Ferro';

export type AcoesTelas = {
  jogarLiga(indice: number, impulso: Impulso): void;
  treinar(): void;
  aoComprar(id: string): void;
  aoEquipar(id: string): void;
  /** Mostra o cavaleiro do jogador com estes itens (loja) ou some com ele (null). */
  vitrine(equipado: Record<Slot, string> | null): void;
};

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Telas de menu em DOM. Uma tela visível por vez. */
export class Telas {
  private readonly raiz: HTMLElement;
  private slotLoja: Slot = 'cavalo';
  private impulso: Impulso = 'nenhum';
  /** Itens que o jogador está experimentando na vitrine (ainda não equipados). */
  private provando: Partial<Record<Slot, string>> = {};

  constructor(
    container: HTMLElement,
    private readonly save: Save,
    private readonly acoes: AcoesTelas,
  ) {
    this.raiz = document.createElement('section');
    this.raiz.id = 'telas';
    container.appendChild(this.raiz);
    this.raiz.addEventListener('click', (e) => this.aoClicar(e));
    this.raiz.addEventListener('pointerdown', (e) => e.stopPropagation());
  }

  esconder(): void {
    this.provando = {};
    this.acoes.vitrine(null);
    this.raiz.innerHTML = '';
    this.raiz.hidden = true;
  }

  menu(): void {
    const d = this.save.dados;
    const proximo = LIGA[Math.min(d.liga, LIGA.length - 1)];
    this.render(`
      <div class="painel menu">
        <p class="sobretitulo">título provisório</p>
        <h1>${TITULO}</h1>
        ${this.moedas()}
        <nav class="lista-botoes">
          <button class="botao principal" data-acao="liga">Liga ${d.liga >= LIGA.length ? '(campeão!)' : `· próximo: ${esc(proximo.nome)}`}</button>
          <button class="botao" data-acao="treino">Treino no quintain</button>
          <button class="botao" data-acao="loja">Estábulo e armaria</button>
          <button class="botao secundario" data-acao="creditos">Créditos</button>
        </nav>
        <p class="rodape">Vitórias ${d.vitorias} · Derrotas ${d.derrotas}</p>
      </div>`);
  }

  liga(): void {
    const d = this.save.dados;
    this.render(`
      <div class="painel largo">
        <header class="painel-topo"><button class="botao voltar" data-acao="menu">Voltar</button><h2>Liga</h2>${this.moedas()}</header>
        <ol class="liga">
          ${LIGA.map((op, i) => {
            const travado = i > d.liga;
            const vencido = i < d.liga;
            return `<li class="${travado ? 'travado' : ''} ${vencido ? 'vencido' : ''}">
              <span class="brasao" style="--a:${op.heraldica.primaria};--b:${op.heraldica.secundaria}"></span>
              <div class="liga-nome"><strong>${esc(op.nome)}</strong><span>${esc(op.titulo)}</span></div>
              <div class="liga-stats">${statsCurtos(op.stats)}</div>
              ${travado ? `<span class="tag">${icone('cadeado')}</span>` : `<button class="botao pequeno" data-acao="prejusta" data-i="${i}">${vencido ? 'Revanche' : 'Desafiar'}</button>`}
            </li>`;
          }).join('')}
        </ol>
      </div>`);
  }

  preJusta(indice: number): void {
    const op = LIGA[indice];
    const voce = this.save.stats;
    const opcoes: Array<[Impulso, string, string]> = [
      ['nenhum', 'Nenhum', 'Sem bônus'],
      ['defesa', 'Defesa', 'Escudo firme: +defesa'],
      ['velocidade', 'Velocidade', 'Cavalo descansado: +velocidade máxima'],
      ['forca', 'Força', 'Braço forte: +ataque'],
    ];
    this.render(`
      <div class="painel">
        <header class="painel-topo"><button class="botao voltar" data-acao="liga">Voltar</button><h2>${esc(op.nome)} <small>${esc(op.titulo)}</small></h2></header>
        <div class="comparacao grande">${comparacaoHtml(voce, op.stats, esc(op.nome))}</div>
        <h3>Escolha um impulso</h3>
        <div class="impulsos">
          ${opcoes.map(([id, nome, desc]) => `<button class="impulso ${this.impulso === id ? 'ativo' : ''}" data-acao="impulso" data-id="${id}"><strong>${nome}</strong><span>${desc}</span></button>`).join('')}
        </div>
        <button class="botao principal largo" data-acao="justar" data-i="${indice}">Justar!</button>
      </div>`);
  }

  loja(): void {
    const d = this.save.dados;
    const itens = ITENS.filter((i) => i.slot === this.slotLoja);
    const vitrine = { ...d.equipado, ...this.provando } as Record<Slot, string>;
    this.render(
      `
      <div class="painel largo loja">
        <header class="painel-topo"><button class="botao voltar" data-acao="menu">Voltar</button><h2>Estábulo e armaria</h2>${this.moedas()}</header>
        <div class="abas">${SLOTS.map((s) => `<button class="aba ${s === this.slotLoja ? 'ativa' : ''}" data-acao="aba" data-slot="${s}">${NOME_SLOT[s]}</button>`).join('')}</div>
        <div class="seus-stats">Seus atributos: ${statsCurtos(this.save.stats)}</div>
        <p class="dica-loja">Toque num item para ver no seu cavaleiro.</p>
        <ul class="itens">
          ${itens.map((it) => this.cartaoItem(it, d.equipado[it.slot] === it.id, this.provando[it.slot] === it.id)).join('')}
        </ul>
      </div>`,
      vitrine,
    );
    // Fotos dos itens (geradas uma vez, com o mesmo modelo da justa).
    for (const img of this.raiz.querySelectorAll<HTMLImageElement>('img[data-retrato]')) {
      void retrato(item(img.dataset.retrato!)).then((url) => {
        img.src = url;
        img.classList.add('pronto');
      });
    }
  }

  resultado(r: { vitoria: boolean; empate: boolean; moedas: number; texto: string; pontos: [number, number]; treino: boolean; indice: number }): void {
    const classe = r.empate ? '' : r.vitoria ? 'vitoria' : 'derrota';
    this.render(`
      <div class="painel resultado ${classe}">
        <h1>${esc(r.texto)}</h1>
        ${r.treino ? '' : `<p class="placar-final">${r.pontos[0]} × ${r.pontos[1]}</p><p class="ganho">${icone('moeda')} +${r.moedas} moedas</p>`}
        <nav class="lista-botoes">
          ${r.treino ? '<button class="botao principal" data-acao="treino">Treinar de novo</button>' : `<button class="botao principal" data-acao="prejusta" data-i="${r.vitoria && r.indice + 1 < LIGA.length ? r.indice + 1 : r.indice}">${r.vitoria && r.indice + 1 < LIGA.length ? 'Próximo oponente' : 'Revanche'}</button>`}
          ${r.treino ? '' : '<button class="botao" data-acao="loja">Estábulo e armaria</button>'}
          <button class="botao secundario" data-acao="menu">Menu</button>
        </nav>
      </div>`);
  }

  creditos(): void {
    this.render(`
      <div class="painel">
        <header class="painel-topo"><button class="botao voltar" data-acao="menu">Voltar</button><h2>Créditos</h2></header>
        <h3>Modelos 3D</h3>
        ${
          CREDITOS_ASSETS.length
            ? `<ul class="creditos">${CREDITOS_ASSETS.map((c) => `<li><strong>${esc(c.obra)}</strong> — ${esc(c.autor)} · ${esc(c.licenca)} · <a href="${esc(c.link)}" target="_blank" rel="noopener">fonte</a><br><span>${esc(c.uso)}</span></li>`).join('')}</ul>`
            : '<p>Por enquanto, todos os modelos são provisórios, feitos de formas simples.</p>'
        }
        <h3>Tecnologia</h3>
        <ul class="creditos">${CREDITOS_TECNOLOGIA.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
      </div>`);
  }

  private cartaoItem(it: Item, equipado: boolean, provando: boolean): string {
    const possui = this.save.possui(it.id);
    const podeComprar = this.save.dados.moedas >= it.preco;
    const acao = equipado
      ? `<span class="tag ok">${icone('check')} Equipado</span>`
      : possui
        ? `<button class="botao pequeno" data-acao="equipar" data-id="${it.id}">Equipar</button>`
        : `<button class="botao pequeno ${podeComprar ? 'principal' : ''}" data-acao="comprar" data-id="${it.id}" ${podeComprar ? '' : 'disabled'}>${icone('moeda')} ${it.preco}</button>`;
    const cor = it.modelo.tipo === 'placeholder' ? it.modelo.cor : (it.modelo.cor ?? '#888');
    const detalhe = it.modelo.tipo === 'placeholder' ? it.modelo.detalhe : '#444';
    return `<li class="item ${equipado ? 'equipado' : ''} ${provando ? 'provando' : ''}" data-acao="provar" data-id="${it.id}">
      <span class="amostra" style="--a:${cor};--b:${detalhe}"><img data-retrato="${it.id}" alt="${esc(it.nome)}" width="64" height="64"></span>
      <div class="item-info"><strong>${esc(it.nome)}${provando ? ' <em class="tag-provando">no cavaleiro</em>' : ''}</strong><span>${esc(it.descricao)}</span><span class="item-stats">${statsCurtos(it.stats, true)}</span></div>
      ${acao}
    </li>`;
  }

  private moedas(): string {
    return `<span class="moedas">${icone('moeda')} ${this.save.dados.moedas}</span>`;
  }

  private render(html: string, vitrine: Record<Slot, string> | null = null): void {
    if (!vitrine) this.provando = {};
    this.acoes.vitrine(vitrine);
    this.raiz.hidden = false;
    this.raiz.innerHTML = html;
    this.raiz.querySelector<HTMLButtonElement>('button.principal, button')?.focus({ preventScroll: true });
  }

  private aoClicar(e: MouseEvent): void {
    const alvo = (e.target as HTMLElement).closest<HTMLElement>('[data-acao]');
    if (!alvo || (alvo as HTMLButtonElement).disabled) return;
    const { acao, i, id, slot } = alvo.dataset;
    switch (acao) {
      case 'menu':
        return this.menu();
      case 'liga':
        return this.liga();
      case 'loja':
        return this.loja();
      case 'creditos':
        return this.creditos();
      case 'treino':
        return this.acoes.treinar();
      case 'prejusta':
        return this.preJusta(Number(i));
      case 'impulso':
        this.impulso = id as Impulso;
        return this.preJusta(Number(this.raiz.querySelector<HTMLElement>('[data-acao="justar"]')!.dataset.i));
      case 'justar':
        return this.acoes.jogarLiga(Number(i), this.impulso);
      case 'aba':
        this.slotLoja = slot as Slot;
        return this.loja();
      case 'provar': {
        const it = item(id!);
        if (this.save.dados.equipado[it.slot] === it.id) delete this.provando[it.slot];
        else this.provando[it.slot] = it.id;
        return this.loja();
      }
      case 'comprar':
        this.acoes.aoComprar(id!);
        delete this.provando[item(id!).slot];
        return this.loja();
      case 'equipar':
        this.acoes.aoEquipar(id!);
        delete this.provando[item(id!).slot];
        return this.loja();
    }
  }
}

function statsCurtos(s: Stats, sinal = false): string {
  const f = (v: number) => (sinal && v > 0 ? `+${v}` : String(v));
  const partes: string[] = [];
  if (!sinal || s.defesa) partes.push(`<span title="Defesa">${icone('escudo')}${f(s.defesa)}</span>`);
  if (!sinal || s.velocidade) partes.push(`<span title="Velocidade">${icone('cavalo')}${f(s.velocidade)}</span>`);
  if (!sinal || s.ataque) partes.push(`<span title="Ataque">${icone('forca')}${f(s.ataque)}</span>`);
  return partes.join(' ');
}

export function itemNome(id: string): string {
  return item(id).nome;
}

export type { Oponente };
