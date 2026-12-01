import { CREDITOS_ASSETS, CREDITOS_TECNOLOGIA } from '../data/creditos';
import { fotoObjeto, retrato } from '../assets/Retratos';
import { Assets } from '../assets/Assets';
import { CABECAS, type CabecaId } from '../data/cabecas';
import { brasaoUrl, figurasDisponiveis } from '../assets/Brasao';
import { ELMOS_INICIAIS, ITENS, NOME_SLOT, item, type Item, type Slot, type Stats } from '../data/equipamentos';
import type { Heraldica, Oponente } from '../data/oponentes';
import { ehCampeao, estiloDe, infoLiga, nomeTrofeu, oponente, oponentesDaLiga, OPONENTES_POR_LIGA, TOTAL_LIGAS, CATEGORIAS, LIGAS_POR_CATEGORIA } from '../data/ligas';
import { montarTrofeu, descartarTrofeu, mostrarTrofeuGirando } from '../assets/Trofeus';
import * as THREE from 'three';
import {
  ALTURA,
  CASAS,
  DIVISOES,
  ESMALTES,
  LARGURA,
  LIMITE_CASA,
  LIMITE_LEMA,
  LIMITE_NOME,
  nomeCompleto,
  PERSONAGEM_PADRAO,
  type Personagem,
} from '../data/personagem';
import { BOCAS_LOJISTAS, LOCAIS, type IdLocal, type Local } from '../data/vila';
import { falaLojista, type ReacaoLojista } from '../data/falasLojistas';
import { EXPRESSOES_LOJISTAS } from '../data/expressoesLojistas';
import { isMerchant, MERCHANT_VOICES, type MerchantLine, type MerchantSpeech, type MerchantVoiceState } from '../audio/merchantCatalog';
import { MerchantSpeechPolicy } from './MerchantSpeechPolicy';
import type { Impulso } from '../game/rules';
import type { Enquadramento } from '../systems/CameraRig';
import type { Save } from '../systems/Save';
import { comparacaoHtml } from './Hud';
import { icone } from './icones';
import { svgVilaProvisoria } from './vilaProvisoria';
import type { AudioScene } from '../audio/catalog';

export const TITULO = "Knight's Heart";

/** O que o jogo deve mostrar em 3D por cima da pintura de fundo. */
export type PedidoPalco = {
  mostrarRosto?: boolean;
  equipado: Record<Slot, string>;
  personagem: Personagem | null;
  enquadramento: Enquadramento;
};

export type AcoesTelas = {
  ambienteAudio(scene: AudioScene): void;
  selecionar(): void;
  falarLojista(request: MerchantSpeech): void;
  pararFalaLojista(): void;
  ouvirVozLojista(handler: (state: MerchantVoiceState) => void): () => void;
  jogarLiga(liga: number, posicao: number, impulso: Impulso): void;
  treinar(): void;
  aoComprar(id: string): boolean;
  aoEquipar(id: string): void;
  /** Mostra o cavaleiro do jogador por cima da pintura (null = some e volta a arena). */
  palco(p: PedidoPalco | null): void;
  /** Nome/brasão/aparência mudaram (atualiza fotos de itens etc.). */
  aoMudarPersonagem(): void;
};

type AbaCriacao = 'nome' | 'brasao' | 'aparencia';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const base = import.meta.env.BASE_URL;
const clonar = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** Telas de menu em DOM. Uma tela visível por vez; a pintura de fundo fica atrás do canvas. */
export class Telas {
  private readonly raiz: HTMLElement;
  /** Camada ATRÁS do canvas: pintura da vila/loja (o cavaleiro 3D é desenhado por cima). */
  private readonly fundo: HTMLElement;
  private readonly aviso: HTMLElement;
  private slotLoja: Slot = 'cavalo';
  /** Categoria de liga (0 a 15) mostrada na loja. */
  private categoriaLoja = 0;
  private impulso: Impulso = 'nenhum';
  /** Itens que o jogador está experimentando na vitrine (ainda não equipados). */
  private provando: Partial<Record<Slot, string>> = {};
  private local: Local | null = null;
  private fala = '';
  private sequenciaFala = 0;
  private readonly politicaFalas = new MerchantSpeechPolicy();
  private falaId = 0;
  private linhaVoz: MerchantLine = 'saudacao';
  private falaFeliz = false;
  private expressao = 'neutro';
  private falaInicio = 0;
  private falaAte = 0;
  private sorrisoAte = 0;
  private vozAtiva = false;
  private bocaAberta = false;
  private animacaoFala = 0;
  private readonly desinscreverVoz: () => void;
  private readonly aoRedimensionar = () => { this.atualizarSetas(); this.posicionarBalao(); };
  // criação / edição do personagem
  private rascunho: Personagem = clonar(PERSONAGEM_PADRAO);
  private modoCriacao: 'novo' | 'editar' = 'novo';
  private abaCriacao: AbaCriacao = 'nome';
  private enquadramentoAparencia: Enquadramento = 'cabeca';
  private mostrarRostoCriacao = false;
  /** Elmo escolhido na criação (só é equipado ao confirmar). */
  private elmoRascunho = ELMOS_INICIAIS[0];
  private erroCriacao = '';
  private palcoPendente = 0;
  private fundoAtual = '';
  private avisoAte = 0;
  /** Liga mostrada na Arena (dá para olhar as anteriores e as próximas). */
  private ligaVista = -1;
  /** Troféu aberto no Salão (-1 = nenhum). */
  private trofeuAberto = -1;

  constructor(
    container: HTMLElement,
    private readonly save: Save,
    private readonly acoes: AcoesTelas,
  ) {
    this.raiz = document.createElement('section');
    this.raiz.id = 'telas';
    container.appendChild(this.raiz);
    this.raiz.addEventListener('click', (e) => this.aoClicar(e));
    this.raiz.addEventListener('input', (e) => this.aoDigitar(e));
    this.raiz.addEventListener('pointerdown', (e) => e.stopPropagation());

    this.fundo = document.createElement('div');
    this.fundo.id = 'fundo';
    this.fundo.hidden = true;
    const app = container.parentElement ?? document.body;
    app.insertBefore(this.fundo, app.firstChild);
    this.fundo.addEventListener('click', (e) => {
      const alvo = (e.target as HTMLElement).closest<HTMLElement>('[data-local]');
      if (alvo) { this.acoes.selecionar(); this.abrirLocal(alvo.dataset.local as IdLocal); }
    });
    // roda do mouse rola a vila para os lados
    this.fundo.addEventListener(
      'wheel',
      (e) => {
        if (this.fundoAtual !== 'vila' || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
        this.fundo.scrollLeft += e.deltaY;
        e.preventDefault();
      },
      { passive: false },
    );
    window.addEventListener('resize', this.aoRedimensionar);
    this.fundo.addEventListener('scroll', () => this.atualizarSetas(), { passive: true });

    this.aviso = document.createElement('div');
    this.aviso.className = 'aviso';
    this.aviso.setAttribute('aria-live', 'polite');
    container.appendChild(this.aviso);
    this.desinscreverVoz = this.acoes.ouvirVozLojista((state) => {
      if (state.sequence !== this.falaId || state.loja !== this.local?.id) return;
      if (state.state === 'playing') {
        this.vozAtiva = true;
        this.bocaAberta = state.mouthOpen;
      } else if (this.vozAtiva) {
        this.vozAtiva = false;
        this.bocaAberta = false;
        this.falaAte = performance.now();
        if (this.falaFeliz) this.sorrisoAte = performance.now() + 1800;
      }
    });
  }

  esconder(): void {
    this.pararConversa();
    this.provando = {};
    this.acoes.palco(null);
    this.definirFundo('');
    this.raiz.innerHTML = '';
    this.raiz.className = '';
    this.raiz.hidden = true;
  }

  // ------------------------------------------------------------ título

  menu(confirmarNovo = false): void {
    const d = this.save.dados;
    const p = d.personagem;
    const temProgresso = d.vitorias + d.derrotas > 0 || d.possui.length > 5 || d.liga > 0 || d.posicao > 0;
    const botoes = confirmarNovo
      ? `<p class="alerta">Começar um cavaleiro novo apaga moedas, itens e o progresso na liga.</p>
         <button class="botao principal" data-acao="novo-confirmado">Sim, começar do zero</button>
         <button class="botao secundario" data-acao="menu">Cancelar</button>`
      : p
        ? `<button class="botao principal" data-acao="vila">Continuar</button>
           <button class="botao" data-acao="treino">Treino no quintain</button>
           <button class="botao secundario" data-acao="novo">Novo cavaleiro</button>
           <button class="botao secundario" data-acao="creditos">Créditos</button>`
        : `<button class="botao principal" data-acao="criar">Criar meu cavaleiro</button>
           <button class="botao" data-acao="treino">Treino no quintain</button>
           <button class="botao secundario" data-acao="creditos">Créditos</button>`;
    this.render(
      `
      <div class="painel menu">
        <p class="sobretitulo">Torneios da Coroa</p>
        <h1>${TITULO}</h1>
        ${p ? `<div class="ficha-menu"><img src="${brasaoUrl(p.brasao, 60)}" alt="" width="44" height="53"><div><strong>${esc(nomeCompleto(p))}</strong><span>${p.lema ? `“${esc(p.lema)}”` : esc(p.casa)}</span></div>${this.moedas()}</div>` : ''}
        ${!p && temProgresso ? '<p class="rodape">Seu progresso foi mantido. Falta só criar o seu cavaleiro.</p>' : ''}
        <nav class="lista-botoes">${botoes}</nav>
        ${p ? `<p class="rodape">Vitórias ${d.vitorias} · Derrotas ${d.derrotas}</p>` : ''}
      </div>`,
      null,
      '',
    );
  }

  // ------------------------------------------------------------ criação do cavaleiro

  criacao(modo: 'novo' | 'editar', aba: AbaCriacao = 'nome'): void {
    this.mostrarRostoCriacao = false;
    this.modoCriacao = modo;
    this.abaCriacao = aba;
    this.erroCriacao = '';
    this.enquadramentoAparencia = 'cabeca';
    this.elmoRascunho = this.save.dados.equipado.elmo;
    const atual = this.save.dados.personagem;
    if (modo === 'editar' && atual) this.rascunho = clonar(atual);
    else this.rascunho = clonar(PERSONAGEM_PADRAO);
    this.renderCriacao();
  }

  private renderCriacao(): void {
    const novo = this.modoCriacao === 'novo';
    const abas: Array<[AbaCriacao, string]> = [
      ['nome', 'Nome e casa'],
      ['brasao', 'Brasão'],
      ['aparencia', 'Elmo e porte'],
    ];
    const rolagem = this.raiz.querySelector('.painel')?.scrollTop ?? 0;
    const mesmaTela = !!this.raiz.querySelector('.painel.criacao');
    this.render(
      `
      <div class="painel lateral criacao">
        <header class="painel-topo">
          <button class="botao voltar" data-acao="${novo ? 'menu' : 'vila'}">Voltar</button>
          <h2>${novo ? 'Seu cavaleiro' : 'Seu solar'}</h2>
          <img class="brasao-mini" data-prev="brasao-mini" src="${brasaoUrl(this.rascunho.brasao, 60)}" alt="" width="36" height="43">
        </header>
        <div class="abas" role="tablist">${abas.map(([id, nome]) => `<button class="aba ${id === this.abaCriacao ? 'ativa' : ''}" role="tab" data-acao="aba-criacao" data-aba="${id}">${nome}</button>`).join('')}</div>
        <div class="corpo-criacao">${this.corpoCriacao()}</div>
        <footer class="rodape-criacao">
          <p class="conhecido">Você será conhecido como <strong data-prev="nome">${esc(this.nomeRascunho())}</strong></p>
          ${this.erroCriacao ? `<p class="alerta">${esc(this.erroCriacao)}</p>` : ''}
          <button class="botao principal largo" data-acao="confirmar-criacao">${novo ? 'Começar a jornada' : 'Salvar'}</button>
        </footer>
      </div>`,
      this.pedidoCriacao(),
      'tenda',
    );
    if (mesmaTela) {
      const painel = this.raiz.querySelector<HTMLElement>('.painel');
      if (painel) painel.scrollTop = rolagem;
    }
    this.carregarRetratos();
  }

  private nomeRascunho(): string {
    return this.rascunho.nome.trim() ? nomeCompleto(this.rascunho) : `(seu nome) ${nomeCompleto({ ...this.rascunho, nome: '' }).trim()}`;
  }

  private pedidoCriacao(): PedidoPalco {
    return {
      mostrarRosto: this.abaCriacao === 'aparencia' && this.mostrarRostoCriacao,
      equipado: { ...this.save.dados.equipado, elmo: this.elmoRascunho },
      personagem: this.rascunho,
      enquadramento: this.abaCriacao === 'aparencia' ? this.enquadramentoAparencia : 'lado',
    };
  }

  private corpoCriacao(): string {
    const r = this.rascunho;
    if (this.abaCriacao === 'nome') {
      const casaConhecida = CASAS.some((c) => c.nome === r.casa);
      return `
        <label class="campo"><span>Nome</span><input type="text" data-campo="nome" maxlength="${LIMITE_NOME}" value="${esc(r.nome)}" placeholder="Ex.: Afonso, Beatriz, Tristão…" autocomplete="off" spellcheck="false"></label>
        <h3>De qual casa nobre você vem?</h3>
        <div class="casas">
          ${CASAS.map(
            (c, i) => `<button class="casa ${c.nome === r.casa ? 'ativo' : ''}" data-acao="casa" data-i="${i}">
              <img src="${brasaoUrl(c.brasao, 60)}" alt="" width="34" height="41"><span><strong>${esc(c.nome)}</strong><em>“${esc(c.lema)}”</em></span></button>`,
          ).join('')}
        </div>
        <label class="campo"><span>Ou escreva sua própria casa</span><input type="text" data-campo="casa" maxlength="${LIMITE_CASA}" value="${casaConhecida ? '' : esc(r.casa)}" placeholder="Ex.: Casa de Monte Alvo" autocomplete="off"></label>
        <label class="campo"><span>Lema da família (opcional)</span><input type="text" data-campo="lema" maxlength="${LIMITE_LEMA}" value="${esc(r.lema)}" placeholder="Ex.: Nem um passo atrás." autocomplete="off"></label>
        <p class="dica-loja">Escolher uma casa também escolhe o brasão dela. Você pode mudar tudo na aba Brasão.</p>`;
    }
    if (this.abaCriacao === 'brasao') {
      const b = r.brasao;
      const varia = (mud: Partial<Heraldica>) => brasaoUrl({ ...b, ...mud }, 48);
      const cores = (k: 'primaria' | 'secundaria' | 'corFigura') =>
        `<div class="amostras">${ESMALTES.map((e) => `<button class="cor ${b[k] === e.cor ? 'ativo' : ''}" style="--c:${e.cor}" title="${e.nome}" aria-label="${e.nome}" data-acao="brasao" data-k="${k}" data-v="${e.cor}"></button>`).join('')}</div>`;
      return `
        <div class="brasao-grande"><img data-prev="brasao" src="${brasaoUrl(b, 160)}" alt="Prévia do brasão" width="140" height="168"></div>
        <h3>Divisão</h3>
        <div class="opcoes-brasao">${DIVISOES.map((d) => `<button class="opcao-brasao ${b.padrao === d.id ? 'ativo' : ''}" data-acao="brasao" data-k="padrao" data-v="${d.id}" title="${d.nome}"><img src="${varia({ padrao: d.id, figura: 'nenhuma' })}" alt="" width="34" height="41"><span>${d.nome}</span></button>`).join('')}</div>
        <h3>Cor principal</h3>${cores('primaria')}
        <h3>Segunda cor</h3>${cores('secundaria')}
        <h3>Figura</h3>
        <div class="opcoes-brasao">${figurasDisponiveis().map((f) => `<button class="opcao-brasao ${(b.figura ?? 'nenhuma') === f.id ? 'ativo' : ''}" data-acao="brasao" data-k="figura" data-v="${f.id}" title="${f.nome}"><img src="${varia({ figura: f.id })}" alt="" width="34" height="41"><span>${f.nome}</span></button>`).join('')}</div>
        ${b.figura && b.figura !== 'nenhuma' ? `<h3>Cor da figura</h3>${cores('corFigura')}` : ''}
        <p class="dica-loja">O brasão aparece no seu escudo e na manta do cavalo.</p>`;
    }
    const a = r.aparencia;
    // na criação: os 3 iniciais; no solar: qualquer elmo que você já tenha
    const elmos =
      this.modoCriacao === 'novo' ? ELMOS_INICIAIS : ITENS.filter((it) => it.slot === 'elmo' && this.save.possui(it.id)).map((it) => it.id);
    const deslizante = (k: 'altura' | 'largura', lim: { min: number; max: number }, rotulos: [string, string]) =>
      `<label class="deslizante"><span>${rotulos[0]}</span><input type="range" data-campo="${k}" min="${lim.min}" max="${lim.max}" step="0.01" value="${a[k]}"><span>${rotulos[1]}</span><output data-prev="${k}">${Math.round(a[k] * 100)}%</output></label>`;
    const cartao = (id: string) => {
      const it = item(id);
      const escolhido = id === this.elmoRascunho;
      const cor = it.modelo.tipo === 'placeholder' ? it.modelo.cor : '#888';
      return `<li class="item ${escolhido ? 'provando' : ''}" data-acao="elmo-inicial" data-id="${id}">
        <span class="amostra" style="--a:${cor}"><img data-retrato="${id}" alt="${esc(it.nome)}" width="64" height="64"></span>
        <div class="item-info"><strong>${esc(it.nome)}</strong><span>${esc(it.descricao)}</span></div>
        ${escolhido ? `<span class="tag ok">${icone('check')} Escolhido</span>` : ''}
      </li>`;
    };
    return `
      <h3>Rosto</h3>
      <div class="rostos-criacao" role="group" aria-label="Rosto do personagem">
        ${(Object.entries(CABECAS) as [CabecaId, typeof CABECAS[CabecaId]][]).map(([id, def]) => `<button class="rosto-opcao ${a.cabeca === id ? 'ativo' : ''}" data-acao="rosto" data-id="${id}" aria-pressed="${a.cabeca === id}"><img data-rosto="${id}" alt="" width="96" height="96"><span>${def.nome}</span></button>`).join('')}
      </div>
      <button class="botao pequeno" data-acao="ver-rosto" aria-pressed="${this.mostrarRostoCriacao}">${this.mostrarRostoCriacao ? 'Ver com elmo' : 'Ver rosto'}</button>
      <h3>${this.modoCriacao === 'novo' ? 'Escolha seu primeiro elmo' : 'Elmo'}</h3>
      <ul class="itens elmos-iniciais">${elmos.map(cartao).join('')}</ul>
      <h3>Altura</h3>${deslizante('altura', ALTURA, ['Baixo', 'Alto'])}
      <h3>Porte</h3>${deslizante('largura', LARGURA, ['Esguio', 'Robusto'])}
      <p class="dica-loja">Altura e porte mudam só o visual; os atributos vêm do equipamento. Outros elmos ficam à venda na Armaria.</p>`;
  }

  private confirmarCriacao(): void {
    const r = this.rascunho;
    r.nome = r.nome.trim();
    r.casa = r.casa.trim() || PERSONAGEM_PADRAO.casa;
    if (!r.nome) {
      this.erroCriacao = 'Escreva o nome do seu cavaleiro.';
      this.abaCriacao = 'nome';
      this.renderCriacao();
      this.raiz.querySelector<HTMLInputElement>('input[data-campo="nome"]')?.focus();
      return;
    }
    const era = this.modoCriacao;
    this.save.definirPersonagem(r);
    if (this.save.dados.equipado.elmo !== this.elmoRascunho) this.acoes.aoEquipar(this.elmoRascunho);
    this.acoes.aoMudarPersonagem();
    this.vila();
    this.mostrarAviso(era === 'novo' ? `Bem-vindo à vila, ${r.nome}!` : 'Seu cavaleiro foi atualizado.');
  }

  /** Campos de texto e deslizantes: atualizam sem redesenhar (o cursor não pula). */
  private aoDigitar(e: Event): void {
    const campo = (e.target as HTMLInputElement).dataset?.campo;
    if (!campo) return;
    const valor = (e.target as HTMLInputElement).value;
    const r = this.rascunho;
    if (campo === 'nome') r.nome = valor;
    if (campo === 'casa') {
      r.casa = valor.trim() ? valor : (CASAS.find((c) => c.nome === r.casa)?.nome ?? PERSONAGEM_PADRAO.casa);
      if (valor.trim()) this.raiz.querySelectorAll('.casa.ativo').forEach((el) => el.classList.remove('ativo'));
    }
    if (campo === 'lema') r.lema = valor;
    if (campo === 'altura' || campo === 'largura') {
      r.aparencia[campo] = Number(valor);
      const saida = this.raiz.querySelector(`[data-prev="${campo}"]`);
      if (saida) saida.textContent = `${Math.round(Number(valor) * 100)}%`;
      this.enquadramentoAparencia = 'lado';
      this.agendarPalco();
    }
    const nome = this.raiz.querySelector('[data-prev="nome"]');
    if (nome) nome.textContent = this.nomeRascunho();
  }

  /** Refazer o cavaleiro custa alguns ms: no máximo ~6 vezes por segundo enquanto arrasta. */
  private agendarPalco(): void {
    if (this.palcoPendente) return;
    this.palcoPendente = window.setTimeout(() => {
      this.palcoPendente = 0;
      if (this.raiz.querySelector('.painel.criacao')) this.acoes.palco(this.pedidoCriacao());
    }, 160);
  }

  // ------------------------------------------------------------ vila

  vila(): void {
    const d = this.save.dados;
    const p = d.personagem;
    if (!p) return this.criacao('novo');
    this.local = null;
    this.render(
      `
      <header class="vila-topo">
        <div class="ficha">
          <img src="${brasaoUrl(p.brasao, 72)}" alt="Seu brasão" width="46" height="55">
          <div><strong>${esc(nomeCompleto(p))}</strong><span>${esc(this.resumoLiga())} · ${icone('trofeu')} ${d.trofeus.length}</span></div>
        </div>
        ${this.moedas()}
        <button class="botao pequeno" data-acao="menu" aria-label="Voltar ao título">Menu</button>
      </header>
      <button class="seta-vila esquerda" data-acao="rolar" data-dir="-1" aria-label="Ver mais à esquerda">‹</button>
      <button class="seta-vila direita" data-acao="rolar" data-dir="1" aria-label="Ver mais à direita">›</button>
      <p class="dica-vila">Toque num prédio para entrar</p>`,
      { equipado: d.equipado, personagem: p, enquadramento: 'rua' },
      'vila',
      'vila',
    );
  }

  private abrirLocal(id: IdLocal): void {
    const local = LOCAIS.find((l) => l.id === id);
    if (!local) return;
    if (local.acao === 'liga') return this.liga(-1);
    if (local.acao === 'treino') return this.acoes.treinar();
    if (local.acao === 'solar') {
      this.trofeuAberto = -1;
      return this.solar();
    }
    this.loja(id);
  }

  // ------------------------------------------------------------ liga

  /** "Liga do Escudeiro II · oponente 3/8" (ou "Todas as ligas vencidas"). */
  private resumoLiga(): string {
    const d = this.save.dados;
    if (d.liga >= TOTAL_LIGAS) return 'Todas as ligas vencidas';
    return `${infoLiga(d.liga).nome} · ${d.posicao + 1}/${OPONENTES_POR_LIGA}`;
  }

  liga(vista = this.ligaVista): void {
    const d = this.save.dados;
    const atual = Math.min(d.liga, TOTAL_LIGAS - 1);
    const l = vista < 0 ? atual : Math.max(0, Math.min(TOTAL_LIGAS - 1, vista));
    this.ligaVista = l;
    const info = infoLiga(l);
    const futura = l > d.liga;
    const ganhou = this.save.temTrofeu(l);
    const estado = ganhou ? `${icone('trofeu')} Campeão desta liga` : futura ? `${icone('cadeado')} Vença a liga anterior para entrar` : `Oponente ${d.posicao + 1} de ${OPONENTES_POR_LIGA}`;
    this.render(`
      <div class="painel largo arena">
        <header class="painel-topo"><button class="botao voltar" data-acao="vila">Voltar</button><h2>Arena de Justas</h2>${this.moedas()}</header>
        <div class="liga-cabeca">
          <button class="botao pequeno seta-liga" data-acao="ver-liga" data-i="${l - 1}" ${l === 0 ? 'disabled' : ''} aria-label="Liga anterior">‹</button>
          <span class="liga-trofeu ${ganhou ? '' : 'sombra'}"><img data-trofeu="${l}" alt="${esc(nomeTrofeu(l))}" width="72" height="72"></span>
          <div class="liga-titulo">
            <strong>${esc(info.nome)}</strong>
            <span>${esc(info.torneio)} · liga ${l + 1} de ${TOTAL_LIGAS}</span>
            <span class="liga-estado ${ganhou ? 'ok' : ''}">${estado}</span>
          </div>
          <button class="botao pequeno seta-liga" data-acao="ver-liga" data-i="${l + 1}" ${l >= TOTAL_LIGAS - 1 ? 'disabled' : ''} aria-label="Próxima liga">›</button>
        </div>
        <ol class="liga">
          ${oponentesDaLiga(l)
            .map((op, p) => {
              const liberado = this.save.liberado(l, p);
              const vencido = this.save.vencido(l, p);
              const campeao = ehCampeao(p);
              return `<li class="${liberado ? '' : 'travado'} ${vencido ? 'vencido' : ''} ${campeao ? 'campeao' : ''}">
              <img class="brasao-img" src="${brasaoUrl(op.heraldica, 64)}" alt="" width="34" height="40">
              <div class="liga-nome"><strong>${esc(op.nome)}</strong><span>${esc(op.titulo)} · ${campeao ? `${icone('coroa')} Campeão da liga` : esc(estiloDe(l, p))}</span></div>
              <div class="liga-stats">${statsCurtos(op.stats)}</div>
              ${liberado ? `<button class="botao pequeno ${vencido ? '' : 'principal'}" data-acao="prejusta" data-l="${l}" data-p="${p}">${vencido ? 'Revanche' : 'Desafiar'}</button>` : `<span class="tag">${icone('cadeado')}</span>`}
            </li>`;
            })
            .join('')}
        </ol>
      </div>`);
    this.carregarTrofeus();
  }

  preJusta(liga: number, posicao: number): void {
    const op = oponente(liga, posicao);
    const voce = this.save.stats;
    const opcoes: Array<[Impulso, string, string]> = [
      ['nenhum', 'Nenhum', 'Sem bônus'],
      ['defesa', 'Defesa', 'Escudo firme: +defesa'],
      ['velocidade', 'Velocidade', 'Cavalo descansado: +velocidade máxima'],
      ['forca', 'Força', 'Braço forte: +ataque'],
    ];
    const campeao = ehCampeao(posicao);
    this.render(`
      <div class="painel">
        <header class="painel-topo"><button class="botao voltar" data-acao="liga">Voltar</button><h2>${esc(op.nome)} <small>${esc(op.titulo)}</small></h2></header>
        <p class="prejusta-liga">${campeao ? `${icone('coroa')} Campeão da ` : ''}${esc(infoLiga(liga).nome)}${campeao && !this.save.temTrofeu(liga) ? ' · vale o troféu!' : ''}</p>
        <div class="comparacao grande">${comparacaoHtml(voce, op.stats, esc(op.nome))}</div>
        <h3>Escolha um impulso</h3>
        <div class="impulsos">
          ${opcoes.map(([id, nome, desc]) => `<button class="impulso ${this.impulso === id ? 'ativo' : ''}" data-acao="impulso" data-id="${id}"><strong>${nome}</strong><span>${desc}</span></button>`).join('')}
        </div>
        <button class="botao principal largo" data-acao="justar" data-l="${liga}" data-p="${posicao}">Justar!</button>
      </div>`, null, '', '', 'arena');
  }

  // ------------------------------------------------------------ solar: salão de troféus

  solar(): void {
    const d = this.save.dados;
    const p = d.personagem;
    const aberto = this.trofeuAberto;
    const t = aberto >= 0 ? d.trofeus.find((x) => x.liga === aberto) : undefined;
    const grupos = CATEGORIAS.map((cat, c) => {
      const ligas = Array.from({ length: LIGAS_POR_CATEGORIA }, (_, k) => c * LIGAS_POR_CATEGORIA + k);
      const algum = ligas.some((l) => l <= d.liga);
      return `<section class="salao-categoria ${algum ? '' : 'distante'}">
        <h3>${esc(cat.nome)} <small>${esc(cat.titulo)}</small></h3>
        <div class="salao-fila">
          ${ligas
            .map((l) => {
              const ganho = this.save.temTrofeu(l);
              return `<button class="salao-trofeu ${ganho ? 'ganho' : 'sombra'}" ${ganho ? `data-acao="abrir-trofeu" data-i="${l}"` : 'disabled'} aria-label="${esc(nomeTrofeu(l))}${ganho ? '' : ' (ainda não conquistado)'}">
                <img data-trofeu="${l}" alt="" width="84" height="84"><span>${esc(infoLiga(l).nome.replace(cat.nome + ' ', ''))}</span>
              </button>`;
            })
            .join('')}
        </div>
      </section>`;
    }).join('');
    this.render(`
      <div class="painel largo salao">
        <header class="painel-topo"><button class="botao voltar" data-acao="vila">Vila</button><h2>Seu Solar</h2>${this.moedas()}</header>
        <div class="salao-topo">
          <p>${icone('trofeu')} <strong>${d.trofeus.length}</strong> de ${TOTAL_LIGAS} troféus${p ? ` · ${esc(nomeCompleto(p))}` : ''}</p>
          <button class="botao pequeno" data-acao="editar-cavaleiro">Editar cavaleiro e brasão</button>
        </div>
        ${
          t
            ? `<div class="trofeu-detalhe">
                <div class="trofeu-palco" data-palco-trofeu="${aberto}"></div>
                <div><strong>${esc(nomeTrofeu(aberto))}</strong><span>${esc(infoLiga(aberto).torneio)}</span>${t.data ? `<span>Conquistado em ${formatarData(t.data)}</span>` : ''}
                <button class="botao pequeno" data-acao="fechar-trofeu">Fechar</button></div>
              </div>`
            : ''
        }
        <div class="salao-lista">${grupos}</div>
      </div>`);
    const palco = this.raiz.querySelector<HTMLElement>('[data-palco-trofeu]');
    if (palco) mostrarTrofeuGirando(palco, aberto);
    this.carregarTrofeus();
  }

  /** Fotos dos troféus (uma vez cada; troféus não conquistados aparecem como sombra pelo CSS). */
  private carregarTrofeus(): void {
    const dir = new THREE.Vector3(0.35, 0.28, 1);
    for (const img of this.raiz.querySelectorAll<HTMLImageElement>('img[data-trofeu]')) {
      const l = Number(img.dataset.trofeu);
      void fotoObjeto(
        `trofeu:${l}`,
        () => {
          const objeto = montarTrofeu(l);
          return { objeto, descartar: () => descartarTrofeu(objeto) };
        },
        dir,
        168,
      ).then((url) => {
        img.src = url;
        img.classList.add('pronto');
      });
    }
  }

  // ------------------------------------------------------------ lojas

  loja(id: IdLocal = this.local?.id ?? 'estabulo'): void {
    const painelAnterior = this.raiz.querySelector<HTMLElement>('.loja-catalogo');
    const mesmaPagina = this.local?.id === id && painelAnterior?.dataset.slot === this.slotLoja && painelAnterior?.dataset.categoria === String(this.categoriaLoja);
    const rolagem = mesmaPagina ? painelAnterior!.scrollTop : 0;
    const local = LOCAIS.find((l) => l.id === id && l.acao === 'loja');
    if (!local?.slots) return this.vila();
    const entrando = this.local?.id !== id;
    if (entrando) {
      const falas = local.lojista?.falas ?? [];
      this.fala = falas[Math.floor(Math.random() * falas.length)] ?? '';
      if (isMerchant(id)) this.fala = `${MERCHANT_VOICES[id].lines.saudacao} ${this.fala}`;
      this.provando = {};
      if (!local.slots.includes(this.slotLoja)) this.slotLoja = local.slots[0];
      this.categoriaLoja = this.categoriaAtual();
    }
    this.local = local;
    const d = this.save.dados;
    const cat = this.categoriaLoja;
    // Página da categoria; os itens iniciais (grátis) aparecem na primeira.
    const itens = ITENS.filter((i) => i.slot === this.slotLoja && (i.categoria ?? 0) === cat);
    const ligaCat = cat * LIGAS_POR_CATEGORIA;
    const abertaCat = d.liga >= ligaCat;
    const navCategoria = `<div class="cat-loja">
          <button class="botao pequeno seta-liga" data-acao="cat-loja" data-i="${cat - 1}" ${cat === 0 ? 'disabled' : ''} aria-label="Categoria anterior">‹</button>
          <div><strong>${esc(CATEGORIAS[cat].nome)}</strong><span>${abertaCat ? 'Itens desta categoria liberados conforme você avança nas ligas.' : `${icone('cadeado')} Chegue à ${esc(infoLiga(ligaCat).nome)} para comprar. Dá para ver e provar.`}</span></div>
          <button class="botao pequeno seta-liga" data-acao="cat-loja" data-i="${cat + 1}" ${cat >= CATEGORIAS.length - 1 ? 'disabled' : ''} aria-label="Próxima categoria">›</button>
        </div>`;
    const vitrine = { ...d.equipado, ...this.provando } as Record<Slot, string>;
    const lojista = local.lojista;
    this.render(
      `
        ${
          lojista
            ? `<aside class="loja-mercador" aria-label="${esc(lojista.nome)}" data-expressao="${this.expressao}">
                ${isMerchant(local.id) ? `<div class="loja-rosto" aria-hidden="true"><img src="${base}ui/lojistas/expressoes/${EXPRESSOES_LOJISTAS[local.id].arquivo}" alt="" draggable="false"></div>` : ''}
                <svg class="loja-cauda" aria-hidden="true"><path></path></svg>
                <section class="loja-balao" aria-label="Conversa com ${esc(lojista.nome)}">
                  <header class="loja-balao-topo"><span>${esc(lojista.nome.split(',')[0])}</span><button class="loja-ouvir" data-acao="ouvir-lojista" aria-label="Ouvir o lojista novamente" title="Ouvir novamente">${icone('voz')}</button></header>
                  <p class="loja-balao-texto" role="status" aria-live="polite" aria-atomic="true">${esc(this.fala)}</p>
                  <div class="loja-balao-rodape" aria-hidden="true"><span class="loja-fala-status">À sua disposição</span><span class="loja-fala-pontos">•••</span></div>
                </section>
                <div class="loja-assinatura"><img src="${base}ui/lojistas/${local.id}.webp" alt="Retrato de ${esc(lojista.nome)}" width="48" height="48"><strong>${esc(lojista.nome)}</strong></div>
              </aside>`
            : ''
        }
      <div class="painel loja loja-catalogo" data-slot="${this.slotLoja}" data-categoria="${cat}">
        <header class="painel-topo"><button class="botao voltar" data-acao="vila">Vila</button><h2>${esc(local.nome)}</h2>${this.moedas()}</header>
        <nav class="abas abas-equipamento" aria-label="Categorias de equipamento">${local.slots.map((s) => `<button class="aba ${s === this.slotLoja ? 'ativa' : ''}" data-acao="aba" data-slot="${s}" aria-pressed="${s === this.slotLoja}">${icone(s)}<span>${NOME_SLOT[s]}</span></button>`).join('')}</nav>
        <div class="seus-stats">Seus atributos: ${statsCurtos(this.save.stats)}</div>
        ${navCategoria}
        <p class="dica-loja">Toque num item para ver no seu cavaleiro.</p>
        <ul class="itens">
          ${itens.map((it) => this.cartaoItem(it, d.equipado[it.slot] === it.id, this.provando[it.slot] === it.id)).join('')}
        </ul>
        ${local.id === 'escudaria' ? '<button class="botao largo" data-acao="repintar">Repintar meu brasão</button>' : ''}
      </div>`,
      { equipado: vitrine, personagem: d.personagem, enquadramento: 'oficina' },
      `loja:${local.id}`,
      'loja-cena',
    );
    this.raiz.querySelector<HTMLElement>('.loja-catalogo')!.scrollTop = rolagem;
    this.carregarRetratos();
    if (entrando) this.iniciarFala('saudacao', false);
  }

  private comentar(acao: ReacaoLojista, it?: Item): void {
    if (!this.local?.lojista) return;
    this.fala = falaLojista({
      loja: this.local.id, acao, it, variante: this.sequenciaFala++, moedas: this.save.dados.moedas,
      atual: it ? item(this.save.dados.equipado[it.slot]) : undefined,
      possui: it ? this.save.possui(it.id) : false,
      slot: this.slotLoja, categoria: CATEGORIAS[this.categoriaLoja].nome,
    });
    const balao = this.raiz.querySelector<HTMLElement>('.loja-balao-texto');
    if (balao) { balao.textContent = this.fala; this.posicionarBalao(); }
    if (acao === 'comprar') this.iniciarFala('compra', true);
    else if (acao === 'sem_moedas') this.iniciarFala('sem_moedas', false);
  }

  private iniciarFala(line: MerchantLine, feliz: boolean, manual = false): void {
    if (!this.local || !isMerchant(this.local.id)) return;
    this.linhaVoz = line;
    this.falaFeliz = feliz;
    const agora = performance.now();
    if (!manual && !this.politicaFalas.allow(this.local.id, line, agora)) {
      if (feliz) {
        this.falaFeliz = true;
        this.sorrisoAte = agora + 2200;
        cancelAnimationFrame(this.animacaoFala);
        this.animacaoFala = requestAnimationFrame(this.animarConversa);
      }
      return;
    }
    cancelAnimationFrame(this.animacaoFala);
    this.falaId += 1;
    this.vozAtiva = false;
    this.bocaAberta = false;
    this.falaInicio = performance.now();
    this.falaAte = this.falaInicio + Math.min(6000, Math.max(2200, this.fala.length * 26));
    this.sorrisoAte = feliz ? this.falaAte + 1800 : 0;
    this.animacaoFala = requestAnimationFrame(this.animarConversa);
    this.acoes.falarLojista({ loja: this.local.id, line, sequence: this.falaId });
  }

  private readonly animarConversa = (agora: number) => {
    const mercador = this.raiz.querySelector<HTMLElement>('.loja-mercador');
    if (!mercador) return;
    const falando = this.vozAtiva || agora < this.falaAte;
    const aberta = !matchMedia('(prefers-reduced-motion: reduce)').matches && (this.vozAtiva ? this.bocaAberta : falando && [true, false, true, true, false, true, false, false][Math.floor((agora - this.falaInicio) / 140) % 8]);
    this.expressao = aberta ? 'falando' : this.falaFeliz && (falando || agora < this.sorrisoAte) ? 'sorrindo' : 'neutro';
    mercador.dataset.expressao = this.expressao;
    mercador.dataset.falando = String(falando);
    const status = mercador.querySelector<HTMLElement>('.loja-fala-status');
    const texto = falando ? 'Conversando com você' : this.expressao === 'sorrindo' ? 'Boa compra!' : 'À sua disposição';
    if (status && status.textContent !== texto) status.textContent = texto;
    if (falando || agora < this.sorrisoAte) this.animacaoFala = requestAnimationFrame(this.animarConversa);
  };

  private pararConversa(): void {
    cancelAnimationFrame(this.animacaoFala);
    this.falaId += 1;
    this.vozAtiva = false;
    this.expressao = 'neutro';
    this.acoes.pararFalaLojista();
  }

  /** Match CSS background-size: cover, including the crop on ultrawide monitors. */
  private posicionarBalao(): void {
    const balao = this.raiz.querySelector<HTMLElement>('.loja-balao');
    const cauda = this.raiz.querySelector<SVGSVGElement>('.loja-cauda');
    const painel = this.raiz.querySelector<HTMLElement>('.loja-catalogo');
    if (!balao || !cauda || !painel || !this.local) return;
    const rect = this.fundo.getBoundingClientRect();
    const escala = Math.max(rect.width / 1536, rect.height / 1024);
    const [x, y] = BOCAS_LOJISTAS[this.local.id] ?? [0.18, 0.4];
    const bocaX = x * 1536 * escala - (1536 * escala - rect.width) / 2;
    const bocaY = y * 1024 * escala - (1024 * escala - rect.height) / 2;
    const limite = painel.getBoundingClientRect().left - rect.left - 24;
    const separacao = Math.max(100, 1536 * escala * 0.10);
    const largura = Math.max(220, Math.min(340, limite - bocaX - separacao));
    balao.style.width = `${largura}px`;
    const esquerda = Math.max(18, Math.min(bocaX + separacao, limite - largura));
    balao.style.left = `${esquerda}px`;
    balao.style.top = `${Math.max(18, bocaY - balao.offsetHeight - 100)}px`;
    const baixo = balao.offsetTop + balao.offsetHeight - 1;
    cauda.setAttribute('viewBox', `0 0 ${rect.width} ${rect.height}`);
    cauda.querySelector('path')!.setAttribute('d', `M ${esquerda + 18} ${baixo} Q ${esquerda - 8} ${baixo + 28} ${bocaX} ${bocaY} Q ${esquerda + 42} ${baixo + 25} ${esquerda + 52} ${baixo} Z`);
    const rosto = this.raiz.querySelector<HTMLElement>('.loja-rosto');
    if (rosto && isMerchant(this.local.id)) {
      const crop = EXPRESSOES_LOJISTAS[this.local.id];
      rosto.style.left = `${crop.x * escala - (1536 * escala - rect.width) / 2}px`;
      rosto.style.top = `${crop.y * escala - (1024 * escala - rect.height) / 2}px`;
      rosto.style.width = rosto.style.height = `${crop.tamanho * escala}px`;
    }
  }

  /** Categoria da liga em que o jogador está (a página que a loja abre). */
  private categoriaAtual(): number {
    return Math.min(CATEGORIAS.length - 1, Math.floor(this.save.dados.liga / LIGAS_POR_CATEGORIA));
  }

  /** Fotos dos itens (geradas uma vez, com o mesmo modelo da justa). */
  private carregarRetratos(): void {
    for (const img of this.raiz.querySelectorAll<HTMLImageElement>('img[data-rosto]')) {
      const id = img.dataset.rosto as CabecaId;
      void fotoObjeto(`rosto:${id}`, () => ({ objeto: Assets.cabeca(id), descartar() {} }), new THREE.Vector3(0.2, 0.05, 1), 192).then((url) => { img.src = url; });
    }
    for (const img of this.raiz.querySelectorAll<HTMLImageElement>('img[data-retrato]')) {
      void retrato(item(img.dataset.retrato!)).then((url) => {
        img.src = url;
        img.classList.add('pronto');
      });
    }
  }

  // ------------------------------------------------------------ fim de partida, créditos

  resultado(r: { vitoria: boolean; empate: boolean; moedas: number; texto: string; pontos: [number, number]; treino: boolean; liga: number; posicao: number; campeao: boolean; premio: number }): void {
    const temPersonagem = !!this.save.dados.personagem;
    if (r.campeao) return this.cerimonia(r);
    const classe = r.empate ? '' : r.vitoria ? 'vitoria' : 'derrota';
    const proximo = r.vitoria && !ehCampeao(r.posicao) && this.save.liberado(r.liga, r.posicao + 1);
    const botaoLiga = proximo
      ? `<button class="botao principal" data-acao="prejusta" data-l="${r.liga}" data-p="${r.posicao + 1}">Próximo oponente</button>`
      : `<button class="botao principal" data-acao="prejusta" data-l="${r.liga}" data-p="${r.posicao}">Revanche</button>`;
    this.render(`
      <div class="painel resultado ${classe}">
        <h1>${esc(r.texto)}</h1>
        ${r.treino ? '' : `<p class="placar-final">${r.pontos[0]} × ${r.pontos[1]}</p><p class="ganho">${icone('moeda')} +${r.moedas} moedas</p><p class="resultado-liga">${esc(this.resumoLiga())}</p>`}
        <nav class="lista-botoes">
          ${r.treino ? '<button class="botao principal" data-acao="treino">Treinar de novo</button>' : botaoLiga}
          ${r.treino ? '' : '<button class="botao" data-acao="liga">Ver a liga</button>'}
          ${temPersonagem ? '<button class="botao" data-acao="vila">Voltar à vila</button>' : ''}
          <button class="botao secundario" data-acao="menu">Menu</button>
        </nav>
      </div>`, null, '', '', r.treino ? 'treino' : 'arena');
  }

  /** Venceu o campeão pela primeira vez: troféu girando, prêmio e próxima liga. */
  private cerimonia(r: { moedas: number; pontos: [number, number]; liga: number; premio: number }): void {
    const info = infoLiga(r.liga);
    const fimDeCategoria = info.numero === LIGAS_POR_CATEGORIA;
    const acabou = r.liga >= TOTAL_LIGAS - 1;
    this.ligaVista = -1;
    this.render(`
      <div class="painel resultado vitoria cerimonia">
        <p class="cerimonia-sobre">${icone('coroa')} Campeão!</p>
        <h1>${esc(info.nome)}</h1>
        <div class="trofeu-palco grande" data-palco-trofeu="${r.liga}"></div>
        <p class="cerimonia-trofeu">${esc(nomeTrofeu(r.liga))}</p>
        ${fimDeCategoria ? `<p class="cerimonia-titulo">Novo título: <strong>${esc(info.categoria.titulo)}</strong></p>` : ''}
        <p class="placar-final">${r.pontos[0]} × ${r.pontos[1]}</p>
        <p class="ganho">${icone('moeda')} +${r.moedas} moedas · ${icone('trofeu')} prêmio de campeão +${r.premio}</p>
        <nav class="lista-botoes">
          ${acabou ? '' : `<button class="botao principal" data-acao="liga">Próxima liga: ${esc(infoLiga(r.liga + 1).nome)}</button>`}
          <button class="botao" data-acao="ver-salao" data-i="${r.liga}">Ver no Salão de Troféus</button>
          <button class="botao" data-acao="vila">Voltar à vila</button>
        </nav>
      </div>`);
    const palco = this.raiz.querySelector<HTMLElement>('[data-palco-trofeu]');
    if (palco) mostrarTrofeuGirando(palco, r.liga);
  }

  creditos(): void {
    this.render(`
      <div class="painel">
        <header class="painel-topo"><button class="botao voltar" data-acao="menu">Voltar</button><h2>Créditos</h2></header>
        <h3>Áudio</h3>
        <p>Efeitos originais gerados com ElevenLabs Sound Effects, sob direção sonora por prompts para Knight's Heart. <a href="${base}audio/manifest.json" target="_blank" rel="noopener">Arquivos, origem e licenças</a> · <a href="https://elevenlabs.io/creative-terms" target="_blank" rel="noopener">Termos ElevenLabs</a></p>
        <p>Vozes sintéticas dos lojistas geradas com ElevenLabs, com roteiro próprio em inglês. <a href="${base}audio/voices/manifest.json" target="_blank" rel="noopener">Roteiro, vozes e procedência</a></p>
        <h3>Ilustrações das lojas</h3>
        <p>Interiores e retratos de Gonçalo, Tadeu, Brites e Leonel criados com geração de imagens por IA para Knight's Heart. <a href="${base}ui/manifest-lojas.json" target="_blank" rel="noopener">Arquivos e procedência</a></p>
        <p><a href="${base}ui/lojistas/expressoes/manifest.json" target="_blank" rel="noopener">Expressões animadas e prompts</a></p>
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

  // ------------------------------------------------------------ peças

  private cartaoItem(it: Item, equipado: boolean, provando: boolean): string {
    const possui = this.save.possui(it.id);
    const bloqueado = !possui && !this.save.desbloqueado(it.id);
    const podeComprar = this.save.dados.moedas >= it.preco;
    const acao = equipado
      ? `<span class="tag ok">${icone('check')} Equipado</span>`
      : possui
        ? `<button class="botao pequeno" data-acao="equipar" data-id="${it.id}">Equipar</button>`
        : bloqueado
          ? `<span class="tag bloqueio" title="Liberado na ${esc(infoLiga(it.ligaMinima).nome)}">${icone('cadeado')} ${esc(infoLiga(it.ligaMinima).nome)}<small>${icone('moeda')} ${it.preco}</small></span>`
          : `<button class="botao pequeno ${podeComprar ? 'principal' : 'sem-moedas'}" data-acao="comprar" data-id="${it.id}" ${podeComprar ? '' : `title="Faltam ${it.preco - this.save.dados.moedas} moedas. Converse com o lojista."`}>${icone('moeda')} ${it.preco}</button>`;
    const cor = it.modelo.tipo === 'placeholder' ? it.modelo.cor : (it.modelo.cor ?? '#888');
    const detalhe = it.modelo.tipo === 'placeholder' ? it.modelo.detalhe : '#444';
    return `<li class="item ${equipado ? 'equipado' : ''} ${provando ? 'provando' : ''} ${bloqueado ? 'bloqueado' : ''}" data-acao="provar" data-id="${it.id}">
      <span class="amostra" style="--a:${cor};--b:${detalhe}"><img data-retrato="${it.id}" alt="${esc(it.nome)}" width="64" height="64"></span>
      <div class="item-info"><strong>${esc(it.nome)}${provando ? ' <em class="tag-provando">no cavaleiro</em>' : ''}</strong><span>${esc(it.descricao)}</span><span class="item-stats">${statsCurtos(it.stats, true)}</span></div>
      ${acao}
    </li>`;
  }

  private moedas(): string {
    return `<span class="moedas">${icone('moeda')} ${this.save.dados.moedas}</span>`;
  }

  private mostrarAviso(texto: string): void {
    this.aviso.textContent = texto;
    this.aviso.classList.add('visivel');
    const ate = (this.avisoAte = performance.now() + 2600);
    window.setTimeout(() => {
      if (this.avisoAte === ate) this.aviso.classList.remove('visivel');
    }, 2600);
  }

  /**
   * Pintura atrás do canvas. '' = nenhuma (arena 3D aparece). 'vila' = vila
   * rolável com prédios clicáveis. 'tenda' / 'loja:<id>' = pintura de interior
   * (public/ui/<...>.webp); sem ela, a vila desfocada fica no lugar.
   */
  private definirFundo(qual: string): void {
    if (qual === this.fundoAtual) return;
    const eraVila = this.fundoAtual === 'vila';
    this.fundoAtual = qual;
    document.getElementById('app')?.classList.toggle('com-fundo', !!qual);
    this.fundo.hidden = !qual;
    this.fundo.className = qual === 'vila' ? 'vila' : 'interior';
    this.fundo.classList.toggle('loja-interior', qual.startsWith('loja:'));
    if (!qual) {
      this.fundo.innerHTML = '';
      return;
    }
    if (qual === 'vila') {
      const debug = new URLSearchParams(location.search).has('debug');
      this.fundo.innerHTML = `
        <div class="vila-borda" aria-hidden="true">${svgVilaProvisoria()}<img src="${base}ui/vila.webp" alt="" onerror="this.remove()"></div>
        <div class="vila-cena ${debug ? 'debug-areas' : ''}">
          ${svgVilaProvisoria()}
          <img class="pintura" src="${base}ui/vila.webp" alt="" onerror="this.remove()">
          ${LOCAIS.map((l) => {
            const [x, y, w, h] = l.area;
            const px = ((l.placa[0] - x) / w) * 100;
            const py = ((l.placa[1] - y) / h) * 100;
            return `<button class="local" data-local="${l.id}" style="left:${x}%;top:${y}%;width:${w}%;height:${h}%" aria-label="${esc(l.nome)}"><span class="placa" style="left:${px}%;top:${py}%">${esc(l.nome)}</span></button>`;
          }).join('')}
        </div>`;
      // começa no meio da rua (onde o cavaleiro está)
      requestAnimationFrame(() => {
        if (!eraVila) this.fundo.scrollLeft = (this.fundo.scrollWidth - this.fundo.clientWidth) / 2;
        this.atualizarSetas();
      });
      return;
    }
    const arquivo = qual === 'tenda' ? 'tenda' : `lojas/${qual.split(':')[1]}`;
    this.fundo.innerHTML = `
      <div class="pintura-reserva"><img src="${base}ui/vila.webp" alt="" onerror="this.remove()">${svgVilaProvisoria()}</div>
      <div class="pintura-interior" style="background-image:url('${base}ui/${arquivo}.webp')"></div>`;
  }

  private atualizarSetas(): void {
    const sobra = this.fundo.scrollWidth - this.fundo.clientWidth;
    const esq = this.raiz.querySelector<HTMLElement>('.seta-vila.esquerda');
    const dir = this.raiz.querySelector<HTMLElement>('.seta-vila.direita');
    if (esq) esq.hidden = this.fundoAtual !== 'vila' || this.fundo.scrollLeft <= 2;
    if (dir) dir.hidden = this.fundoAtual !== 'vila' || this.fundo.scrollLeft >= sobra - 2;
  }

  private render(html: string, palco: PedidoPalco | null = null, fundo = '', classe = '', ambiente?: AudioScene): void {
    if (!fundo.startsWith('loja:')) this.pararConversa();
    if (!palco) this.provando = {};
    this.definirFundo(fundo);
    this.acoes.palco(palco);
    this.raiz.hidden = false;
    this.raiz.className = classe;
    this.raiz.innerHTML = html;
    this.posicionarBalao();
    // Audio follows the visible location, even when the 3D showcase is reused.
    const shop = fundo.startsWith('loja:') ? fundo.slice(5) : '';
    const scene: AudioScene = ambiente ?? (shop === 'estabulo' || shop === 'ferraria' || shop === 'armaria' || shop === 'escudaria'
      ? shop : fundo === 'vila' ? 'vila' : this.raiz.querySelector('.salao') ? 'solar'
      : this.raiz.querySelector('.arena') ? 'arena' : this.raiz.querySelector('.resultado') ? 'arena' : 'titulo');
    this.acoes.ambienteAudio(scene);
    this.atualizarSetas();
    if (!this.raiz.querySelector('input:focus')) this.raiz.querySelector<HTMLButtonElement>('button.principal, button')?.focus({ preventScroll: true });
  }

  private aoClicar(e: MouseEvent): void {
    const alvo = (e.target as HTMLElement).closest<HTMLElement>('[data-acao]');
    if (!alvo || (alvo as HTMLButtonElement).disabled) return;
    this.acoes.selecionar();
    const { acao, i, id, slot, k, v } = alvo.dataset;
    switch (acao) {
      case 'ouvir-lojista':
        return this.iniciarFala(this.linhaVoz, this.falaFeliz, true);
      case 'menu':
        return this.menu();
      case 'novo':
        return this.menu(true);
      case 'novo-confirmado':
        this.save.apagar();
        return this.criacao('novo');
      case 'criar':
        return this.criacao('novo');
      case 'vila':
        return this.vila();
      case 'rolar':
        this.fundo.scrollBy({ left: Number(alvo.dataset.dir) * this.fundo.clientWidth * 0.6, behavior: 'smooth' });
        return;
      case 'liga':
        return this.liga();
      case 'ver-liga':
        return this.liga(Number(i));
      case 'editar-cavaleiro':
        return this.criacao('editar', 'nome');
      case 'abrir-trofeu':
        this.trofeuAberto = Number(i);
        return this.solar();
      case 'fechar-trofeu':
        this.trofeuAberto = -1;
        return this.solar();
      case 'ver-salao':
        this.trofeuAberto = Number(i);
        return this.solar();
      case 'creditos':
        return this.creditos();
      case 'treino':
        return this.acoes.treinar();
      case 'prejusta':
        return this.preJusta(Number(alvo.dataset.l), Number(alvo.dataset.p));
      case 'impulso': {
        this.impulso = id as Impulso;
        const b = this.raiz.querySelector<HTMLElement>('[data-acao="justar"]')!.dataset;
        return this.preJusta(Number(b.l), Number(b.p));
      }
      case 'justar':
        return this.acoes.jogarLiga(Number(alvo.dataset.l), Number(alvo.dataset.p), this.impulso);
      case 'aba':
        this.slotLoja = slot as Slot;
        this.comentar('aba');
        return this.loja();
      case 'cat-loja':
        this.categoriaLoja = Math.max(0, Math.min(CATEGORIAS.length - 1, Number(i)));
        this.comentar('categoria');
        return this.loja();
      case 'provar': {
        const it = item(id!);
        if (this.save.dados.equipado[it.slot] === it.id) delete this.provando[it.slot];
        else this.provando[it.slot] = it.id;
        this.comentar(!this.save.possui(it.id) && !this.save.desbloqueado(it.id) ? 'bloqueado' : 'provar', it);
        return this.loja();
      }
      case 'comprar': {
        const it = item(id!);
        if (!this.save.desbloqueado(it.id)) { this.comentar('bloqueado', it); return; }
        if (this.save.dados.moedas < it.preco) { this.comentar('sem_moedas', it); return; }
        if (!this.acoes.aoComprar(it.id)) return;
        this.comentar('comprar', it);
        delete this.provando[it.slot];
        return this.loja();
      }
      case 'equipar':
        this.acoes.aoEquipar(id!);
        this.comentar('equipar', item(id!));
        delete this.provando[item(id!).slot];
        return this.loja();
      case 'repintar':
        return this.criacao('editar', 'brasao');
      // ---- criação
      case 'aba-criacao':
        this.abaCriacao = alvo.dataset.aba as AbaCriacao;
        this.enquadramentoAparencia = 'cabeca';
        return this.renderCriacao();
      case 'casa': {
        const casa = CASAS[Number(i)];
        this.rascunho.casa = casa.nome;
        this.rascunho.lema = casa.lema;
        this.rascunho.brasao = { ...casa.brasao };
        return this.renderCriacao();
      }
      case 'brasao':
        (this.rascunho.brasao as Record<string, string>)[k!] = v!;
        return this.renderCriacao();
      case 'elmo-inicial':
        this.mostrarRostoCriacao = false;
        this.elmoRascunho = id!;
        this.enquadramentoAparencia = 'cabeca';
        return this.renderCriacao();
      case 'rosto':
        if (id !== 'masculino' && id !== 'feminino') return;
        this.rascunho.aparencia.cabeca = id;
        this.mostrarRostoCriacao = true;
        this.enquadramentoAparencia = 'cabeca';
        return this.renderCriacao();
      case 'ver-rosto':
        this.mostrarRostoCriacao = !this.mostrarRostoCriacao;
        this.enquadramentoAparencia = 'cabeca';
        return this.renderCriacao();
      case 'confirmar-criacao':
        return this.confirmarCriacao();
    }
  }

  dispose(): void {
    this.pararConversa();
    this.desinscreverVoz();
    cancelAnimationFrame(this.animacaoFala);
    clearTimeout(this.palcoPendente);
    window.removeEventListener('resize', this.aoRedimensionar);
    this.raiz.remove(); this.fundo.remove(); this.aviso.remove();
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

function formatarData(iso: string): string {
  const [a, m, d] = iso.split('-');
  return a && m && d ? `${d}/${m}/${a}` : iso;
}

export function itemNome(id: string): string {
  return item(id).nome;
}

export type { Oponente };
