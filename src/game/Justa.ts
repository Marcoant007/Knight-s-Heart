import * as THREE from 'three';
import { cfg } from '../config/balanceamento';
import type { GameBus, Lado } from '../core/Events';
import type { Stats } from '../data/equipamentos';
import { QUINTAIN_STATS, type Oponente } from '../data/oponentes';
import { Cavaleiro, type VisualCavaleiro } from '../entities/Cavaleiro';
import { Quintain } from '../entities/Quintain';
import type { Input, Toque } from '../systems/Input';
import type { Physics } from '../systems/Physics';
import {
  aceleracaoDoMedidor,
  avaliarTravamento,
  bonusDeArrancada,
  clamp01,
  faixaDoMedidor,
  fatorArrancada,
  golpeDaIA,
  progressoMira,
  raioAlvoM,
  resolverGolpe,
  velocidadeMaxima,
  ZONAS,
  type AlvoTela,
  type FaixaMedidor,
  type Golpe,
  type Impulso,
  type Travamento,
  type Zona,
} from './rules';
import type { CanalDuelo, MsgJusta } from '../net/protocolo';

export type ModoJusta =
  | { tipo: 'liga'; oponente: Oponente; liga: number; posicao: number }
  | { tipo: 'treino' }
  /** Contra um amigo pela rede: o rival é controlado pelas mensagens dele. */
  | { tipo: 'duelo'; rival: { nome: string; stats: Stats }; canal: CanalDuelo };

export type ConfigCavaleiro = {
  stats: Stats;
  impulso: Impulso;
  visual: VisualCavaleiro;
  /** Peso da lança do jogador: mira com atraso e mais balanço. */
  pesoLanca?: number;
};

/** 'aguardando' e 'impacto' só existem no duelo: esperando o amigo começar a passada / mandar o golpe. */
export type EstadoJusta = 'aguardando' | 'intro' | 'preparar' | 'carga' | 'mira' | 'impacto' | 'apos' | 'resultadoPassada' | 'fim';

type GolpeRede = { zona: Zona | null; qualidade: number; bonusTarde: number; velocidade: number };

/** Envio da posição ao amigo (por segundo). */
const POSICOES_POR_SEG = 15;
/** O anfitrião espera o golpe do amigo até este tempo; depois conta como erro dele. */
const ESPERA_GOLPE_SEG = 6;

export type Projetor = {
  projetar(mundo: THREE.Vector3, out: { x: number; y: number }): boolean;
  raio(x: number, y: number, out: THREE.Ray): THREE.Ray;
  /** Quantos pixels de tela 1 metro ocupa naquela profundidade. */
  pixelsPorMetro(mundo: THREE.Vector3): number;
};

const VELOCIDADE_MINIMA = 2.0;
const AUTO_LARGADA_SEG = 2.5;
const CARENCIA_MIRA_SEG = 0.4;
/** Quanto tempo para trás o clique é comparado com os alvos desenhados. */
const JANELA_CLIQUE_SEG = 0.15;

const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _ray = new THREE.Ray();
const _plano = new THREE.Plane();

/**
 * Máquina de estados de uma partida (liga) ou de uma passada de treino.
 * Só emite eventos; câmera, VFX, áudio e UI reagem a eles.
 */
export class Justa {
  estado: EstadoJusta = 'intro';
  passada = 1;
  pontosJogador = 0;
  pontosOponente = 0;
  medidor = 0;
  faixa: FaixaMedidor = 'baixa';
  readonly jogador: Cavaleiro;
  readonly oponente: Cavaleiro | null;
  readonly quintain: Quintain | null;

  /** Dados da mira para o HUD. */
  readonly mira = {
    progresso: 0,
    alvos: [] as AlvoTela[],
    cursor: { x: 0, y: 0, visivel: false },
    travamento: null as Travamento | null,
  };

  ultimoGolpeJogador: Golpe | null = null;
  ultimoGolpeOponente: Golpe | null = null;
  reacaoJogador: number | null = null;
  queimou = false;
  derrubado: Record<Lado, boolean> = { jogador: false, oponente: false };
  resultado: { vitoria: boolean; empate: boolean; texto: string } | null = null;
  /** Golpes do jogador nesta partida: no elmo / que acertaram algo (renome). */
  golpesNoElmo = 0;
  acertos = 0;

  private tempoEstado = 0;
  private tempoReal = 0;
  private tempoJogo = 0;
  private sinalEm = 0;
  private tempoDesdeSinal = 0;
  private jogadorLargou = false;
  private oponenteLargou = false;
  private iaReacao = 0;
  private golpeIA: { zona: Zona | null; qualidade: number; bonusTarde: number } = { zona: null, qualidade: 0, bonusTarde: 0 };
  private readonly alvoLancaJogador = new THREE.Vector3();
  private readonly deslocTravado = new THREE.Vector3();
  private travadoEmZona: Zona | null = null;
  /** Quadros da mira desenhados recentemente (compensação de atraso do clique). */
  private readonly historicoMira: { t: number; bx: number; by: number; cx: number; cy: number; alvos: AlvoTela[] }[] = [];
  private readonly balancoAtual = { x: 0, y: 0 };
  /** Mira que segue o mouse com atraso (lança pesada). */
  private readonly miraSuave = { x: 0, y: 0, ok: false };
  private readonly impulsoOponente: Impulso;
  private readonly fatorArrancadaJogador: number;
  private fatorArrancadaOponente = 1;
  private impactou = false;
  private readonly vMaxJogador: number;
  private readonly vMaxOponente: number;
  /** Estado da rede no duelo (zerado a cada passada). */
  private rede = {
    /** Anfitrião: última passada para a qual o convidado está pronto. */
    convidadoPronto: 0,
    remoto: null as { z: number; v: number; em: number } | null,
    miraRival: null as Zona | null,
    meuGolpe: null as GolpeRede | null,
    golpeRemoto: null as GolpeRede | null,
    resultado: null as { meu: Golpe; rival: Golpe } | null,
    proximoEnvio: 0,
    reenvio: 0,
  };

  constructor(
    physics: Physics,
    cena: THREE.Scene,
    private readonly bus: GameBus,
    private readonly rng: () => number,
    private readonly input: Input,
    private readonly projetor: Projetor,
    readonly modo: ModoJusta,
    private readonly cfgJogador: ConfigCavaleiro,
    cfgOponente: ConfigCavaleiro | null,
  ) {
    const c = cfg();
    const x = c.pista.afastamentoDaBarreira;
    const passada = () => cfg().cavalo.passadaMetros;
    this.jogador = new Cavaleiro(physics, cena, cfgJogador.visual, 'jogador', x, passada, c.pista.comprimentoLanca, c.pista.empunhaduraLanca);
    this.vMaxJogador = velocidadeMax(cfgJogador);
    this.fatorArrancadaJogador = fatorArrancada(c, cfgJogador.stats, cfgJogador.impulso);
    this.impulsoOponente = cfgOponente?.impulso ?? 'nenhum';
    if (cfgOponente) this.fatorArrancadaOponente = fatorArrancada(c, cfgOponente.stats, cfgOponente.impulso);

    if (modo.tipo !== 'treino' && cfgOponente) {
      this.oponente = new Cavaleiro(physics, cena, cfgOponente.visual, 'oponente', -x, passada, c.pista.comprimentoLanca, c.pista.empunhaduraLanca);
      this.vMaxOponente = velocidadeMax(cfgOponente) * (modo.tipo === 'liga' ? 0.85 + 0.15 * modo.oponente.ritmo : 1);
      this.quintain = null;
    } else {
      this.oponente = null;
      this.quintain = new Quintain(cena, -x - 0.85, 0);
      this.vMaxOponente = 0;
    }
    this.iniciarPassada();
  }

  get totalPassadas(): number {
    return this.modo.tipo === 'treino' ? 1 : cfg().partida.passadas;
  }

  get velocidadeKmh(): number {
    return this.jogador.velocidade * 3.6;
  }

  /** Velocidade para o som dos cascos (0 se o jogador caiu). */
  montadoVelocidade(): number {
    return this.jogador.montado ? this.jogador.velocidade : 0;
  }

  get velocidadeMaxKmh(): number {
    return this.vMaxJogador * 3.6;
  }

  get impulsos(): { jogador: Impulso; oponente: Impulso } {
    return { jogador: this.cfgJogador.impulso, oponente: this.impulsoOponente };
  }

  get stats(): { jogador: Stats; oponente: Stats } {
    return {
      jogador: this.cfgJogador.stats,
      oponente: this.modo.tipo === 'liga' ? this.modo.oponente.stats : this.modo.tipo === 'duelo' ? this.modo.rival.stats : QUINTAIN_STATS,
    };
  }

  /** Nome do rival (liga ou duelo). */
  get nomeRival(): string {
    return this.modo.tipo === 'liga' ? this.modo.oponente.nome : this.modo.tipo === 'duelo' ? this.modo.rival.nome : 'Quintain';
  }

  /** Câmera lenta pedida pela própria justa (mira). Hitstop/queda ficam no Game. */
  escalaDesejada(): number {
    // Duelo: tudo parado no instante do impacto até chegar o golpe do amigo.
    if (this.estado === 'impacto') return 0;
    if (this.estado !== 'mira') return 1;
    const c = cfg();
    return c.mira.camaraLentaMira * (this.modo.tipo === 'treino' ? c.treino.camaraLentaMiraExtra : 1);
  }

  /** Ponto que a câmera deve enquadrar. */
  foco(out: THREE.Vector3): THREE.Vector3 {
    if (this.derrubado.oponente && this.oponente) return this.oponente.ragdoll.posicaoParte('tronco', out);
    if (this.derrubado.jogador) return this.jogador.ragdoll.posicaoParte('tronco', out);
    if (this.oponente) return this.oponente.posicaoZona('peito', out);
    return this.quintain!.posicaoAlvo(out);
  }

  atualizar(dtJogo: number, dtReal: number): void {
    this.tempoEstado += dtJogo;
    this.tempoReal += dtReal;
    this.tempoJogo += dtJogo;
    const toques = this.input.consumir();
    if (this.modo.tipo === 'duelo') this.atualizarRede(dtReal);

    switch (this.estado) {
      case 'aguardando':
        this.aguardarPassada(dtReal);
        break;
      case 'impacto':
        this.aguardarGolpe();
        break;
      case 'intro':
        if (this.tempoReal > 1.3) this.irPara('preparar');
        break;
      case 'preparar':
        if (toques.length > 0) this.queimarLargada();
        if (this.tempoEstado >= this.sinalEm) {
          this.bus.emit('sinal_largada', {});
          this.tempoDesdeSinal = 0;
          this.irPara('carga');
        }
        break;
      case 'carga':
        this.atualizarCarga(dtJogo, toques.length);
        break;
      case 'mira':
        this.atualizarMira(dtJogo, toques, dtReal);
        break;
      case 'apos':
        this.atualizarApos(dtJogo);
        if (this.tempoReal > (this.derrubado.jogador || this.derrubado.oponente ? 4.2 : 2.4)) this.encerrarPassada();
        break;
      case 'resultadoPassada':
        this.atualizarApos(dtJogo);
        if (this.tempoReal > 1.8) this.proximaPassada();
        break;
      case 'fim':
        this.atualizarApos(dtJogo);
        break;
    }

    this.jogador.atualizar(dtJogo);
    this.oponente?.atualizar(dtJogo);
    this.quintain?.atualizar(dtJogo);
  }

  /** Depois do passo físico. */
  aposFisica(): void {
    this.jogador.aposFisica();
    this.oponente?.aposFisica();
  }

  /** Debug/teste: derruba alguém agora para validar a queda. */
  forcarDerrubada(lado: Lado): void {
    const alvo = lado === 'jogador' ? this.jogador : this.oponente;
    if (!alvo || !alvo.montado) return;
    alvo.ragdoll.posicaoParte('tronco', _v);
    _v2.set(0.15, 0.35, -alvo.sentido).normalize().multiplyScalar(cfg().impacto.impulsoRagdoll);
    alvo.derrubar(_v2, _v, 'peito');
    this.derrubado[lado] = true;
    this.bus.emit('unhorse', { lado, ponto: vec(_v), direcao: vec(_v2.clone().normalize()), impulso: cfg().impacto.impulsoRagdoll, zona: 'peito' });
  }

  dispose(): void {
    this.jogador.dispose();
    this.oponente?.dispose();
    this.quintain?.visual.raiz.removeFromParent();
  }

  // ------------------------------------------------------------------ fases

  private iniciarPassada(): void {
    const c = cfg();
    this.medidor = 0;
    this.faixa = 'baixa';
    this.jogadorLargou = false;
    this.oponenteLargou = false;
    this.queimou = false;
    this.reacaoJogador = null;
    this.impactou = false;
    this.travadoEmZona = null;
    this.mira.travamento = null;
    this.mira.alvos = [];
    this.historicoMira.length = 0;
    this.mira.progresso = 0;
    this.mira.cursor.visivel = false;
    this.miraSuave.ok = false;
    this.ultimoGolpeJogador = null;
    this.ultimoGolpeOponente = null;
    this.derrubado = { jogador: false, oponente: false };
    const d = c.pista.distanciaLargada;
    this.jogador.reiniciar(d);
    this.oponente?.reiniciar(-d);
    this.quintain?.reiniciar();
    this.sinalEm = this.sortearSinal();
    if (this.modo.tipo === 'liga') {
      const r = this.modo.oponente.reacao;
      this.iaReacao = Math.max(0.12, r * (0.75 + 0.5 * this.rng()));
    }
    this.input.limpar();
    if (this.modo.tipo === 'duelo') {
      // Os dois só começam juntos: o anfitrião sorteia o sinal quando o amigo estiver pronto.
      this.rede = { ...this.rede, remoto: null, miraRival: null, meuGolpe: null, golpeRemoto: null, resultado: null, reenvio: 0 };
      this.irPara('aguardando');
      if (!this.modo.canal.anfitriao) this.modo.canal.enviar({ k: 'prontoPassada', n: this.passada });
      return;
    }
    this.comecarPassada();
  }

  private sortearSinal(): number {
    const c = cfg();
    return c.largada.atrasoSinalMin + (c.largada.atrasoSinalMax - c.largada.atrasoSinalMin) * this.rng();
  }

  private comecarPassada(): void {
    this.irPara('intro');
    this.bus.emit('passada_intro', { numero: this.passada, total: this.totalPassadas });
  }

  // ------------------------------------------------------------------ duelo (rede)

  /** Lê as mensagens do amigo e manda a minha posição. */
  private atualizarRede(dtReal: number): void {
    // Justa acabada não lê mais: as mensagens já podem ser da revanche.
    if (this.modo.tipo !== 'duelo' || this.estado === 'fim') return;
    const canal = this.modo.canal;
    for (const m of canal.receber()) this.aoMensagem(m);
    if (this.estado === 'carga' || this.estado === 'mira') {
      this.rede.proximoEnvio -= dtReal;
      if (this.rede.proximoEnvio <= 0) {
        this.rede.proximoEnvio = 1 / POSICOES_POR_SEG;
        canal.enviar({ k: 'pos', n: this.passada, z: this.jogador.z, v: this.jogador.velocidade });
      }
    }
  }

  private aoMensagem(m: MsgJusta): void {
    if (this.modo.tipo !== 'duelo') return;
    const n = this.passada;
    switch (m.k) {
      case 'prontoPassada':
        if (this.modo.canal.anfitriao) this.rede.convidadoPronto = Math.max(this.rede.convidadoPronto, numero(m.n));
        return;
      case 'passada':
        if (!this.modo.canal.anfitriao && m.n === n && this.estado === 'aguardando') {
          this.sinalEm = limitar(numero(m.sinalEm), 0, 10);
          this.comecarPassada();
        }
        return;
      case 'largada':
        if (m.n !== n || this.oponenteLargou || !this.oponente) return;
        this.oponenteLargou = true;
        this.bus.emit('charge_start', { lado: 'oponente', reacao: numero(m.reacao), bonus: 0 });
        return;
      case 'pos':
        if (m.n === n) this.rede.remoto = { z: numero(m.z), v: limitar(numero(m.v), 0, this.vMaxOponente * 1.05 + 0.5), em: performance.now() };
        return;
      case 'mira':
        if (m.n === n) this.rede.miraRival = zonaValida(m.zona);
        return;
      case 'golpe':
        if (m.n === n) this.rede.golpeRemoto = golpeValido(m);
        return;
      case 'resultado':
        if (!this.modo.canal.anfitriao && m.n === n) this.rede.resultado = { meu: m.convidado, rival: m.anfitriao };
        return;
    }
  }

  /** Esperando a passada começar (o anfitrião dá a largada quando o amigo estiver pronto). */
  private aguardarPassada(dtReal: number): void {
    if (this.modo.tipo !== 'duelo') return;
    const canal = this.modo.canal;
    if (canal.anfitriao) {
      if (this.rede.convidadoPronto < this.passada) return;
      this.sinalEm = this.sortearSinal();
      canal.enviar({ k: 'passada', n: this.passada, sinalEm: this.sinalEm });
      this.comecarPassada();
      return;
    }
    // Convidado: repete o "pronto" de vez em quando (o anfitrião pode ter chegado depois).
    this.rede.reenvio += dtReal;
    if (this.rede.reenvio > 1) {
      this.rede.reenvio = 0;
      canal.enviar({ k: 'prontoPassada', n: this.passada });
    }
  }

  /**
   * Rival da rede: a velocidade vem do amigo; na carga a posição é puxada para a
   * dele (no MEU referencial: z dele com o sinal trocado). Na mira, nada de
   * puxões: a câmera lenta de cada um é diferente.
   */
  private moverRival(dt: number, corrigir: boolean): void {
    const r = this.rede.remoto;
    if (!r || !this.oponente) return;
    this.oponente.velocidade = r.v;
    if (!corrigir) return;
    const idade = Math.min(0.25, (performance.now() - r.em) / 1000);
    const alvo = -r.z + this.oponente.sentido * r.v * idade;
    this.oponente.z += (alvo - this.oponente.z) * (1 - Math.exp(-5 * dt));
  }

  /** Impacto no duelo: manda meu golpe e espera; o anfitrião resolve os dois. */
  private resolverDuelo(t: Travamento): void {
    if (this.modo.tipo !== 'duelo') return;
    const meu: GolpeRede = { zona: t.zona, qualidade: t.qualidade, bonusTarde: t.bonusTarde, velocidade: this.jogador.velocidade };
    this.rede.meuGolpe = meu;
    this.modo.canal.enviar({ k: 'golpe', n: this.passada, ...meu });
    this.irPara('impacto');
    this.aguardarGolpe();
  }

  private aguardarGolpe(): void {
    if (this.modo.tipo !== 'duelo' || !this.oponente) return;
    const canal = this.modo.canal;
    const meu = this.rede.meuGolpe;
    if (!meu) return;
    if (!canal.anfitriao) {
      const r = this.rede.resultado;
      if (r) this.aplicarResultado(r.meu, r.rival);
      return;
    }
    const outro = this.rede.golpeRemoto ?? (this.tempoReal > ESPERA_GOLPE_SEG ? { zona: null, qualidade: 0, bonusTarde: 0, velocidade: this.oponente.velocidade } : null);
    if (!outro) return;
    const c = cfg();
    const statsJ = this.cfgJogador.stats;
    const statsO = this.modo.rival.stats;
    // Golpes simultâneos: ninguém leva vantagem por ser o anfitrião.
    const golpeJ = resolverGolpe(c, {
      zona: meu.zona, qualidade: meu.qualidade, bonusTarde: meu.bonusTarde, ataque: statsJ.ataque, velocidadeMs: meu.velocidade,
      impulsoAtacante: this.cfgJogador.impulso, defesaAlvo: statsO.defesa, impulsoAlvo: this.impulsoOponente,
      alvoErrou: !outro.zona || outro.qualidade <= 0, atacanteCaiu: false, sorteio: this.rng(),
    });
    const golpeO = resolverGolpe(c, {
      zona: outro.zona, qualidade: outro.qualidade, bonusTarde: outro.bonusTarde, ataque: statsO.ataque, velocidadeMs: outro.velocidade,
      impulsoAtacante: this.impulsoOponente, defesaAlvo: statsJ.defesa, impulsoAlvo: this.cfgJogador.impulso,
      alvoErrou: !meu.zona || meu.qualidade <= 0, atacanteCaiu: false, sorteio: this.rng(),
    });
    canal.enviar({ k: 'resultado', n: this.passada, anfitriao: golpeJ, convidado: golpeO });
    this.aplicarResultado(golpeJ, golpeO);
  }

  private aplicarResultado(golpeJ: Golpe, golpeO: Golpe): void {
    if (!this.oponente) return;
    this.ultimoGolpeJogador = golpeJ;
    this.ultimoGolpeOponente = golpeO;
    this.aplicarGolpe('jogador', this.jogador, this.oponente, golpeJ);
    this.aplicarGolpe('oponente', this.oponente, this.jogador, golpeO);
    this.pontosJogador += golpeJ.pontos;
    this.pontosOponente += golpeO.pontos;
    if (golpeJ.acertou) this.acertos += 1;
    if (golpeJ.zona === 'cabeca') this.golpesNoElmo += 1;
    this.irPara('apos');
  }

  private irPara(estado: EstadoJusta): void {
    this.estado = estado;
    this.tempoEstado = 0;
    this.tempoReal = 0;
    if (estado === 'preparar') this.bus.emit('preparar', {});
  }

  private queimarLargada(): void {
    if (this.queimou) return;
    this.queimou = true;
    this.bus.emit('largada_queimada', { lado: 'jogador' });
  }

  private atualizarCarga(dt: number, toques: number): void {
    const c = cfg();
    this.tempoDesdeSinal += dt;

    // --- jogador
    const podeLargar = !this.queimou || this.tempoDesdeSinal >= c.largada.penalidadeQueimarSeg;
    if (!this.jogadorLargou && podeLargar && (toques > 0 || this.tempoDesdeSinal > AUTO_LARGADA_SEG)) {
      const reacao = this.tempoDesdeSinal;
      const bonus = toques > 0 ? bonusDeArrancada(c, reacao) * this.fatorArrancadaJogador : 0;
      this.jogadorLargou = true;
      this.reacaoJogador = reacao;
      this.jogador.velocidade = Math.max(VELOCIDADE_MINIMA, bonus);
      this.bus.emit('charge_start', { lado: 'jogador', reacao, bonus });
      if (this.modo.tipo === 'duelo') this.modo.canal.enviar({ k: 'largada', n: this.passada, reacao });
    }
    if (this.jogadorLargou) {
      for (let i = 0; i < toques; i += 1) {
        this.medidor = Math.min(1, this.medidor + c.aceleracao.ganhoPorToque);
        this.bus.emit('toque_galope', { medidor: this.medidor });
      }
      this.medidor = Math.max(0, this.medidor - c.aceleracao.quedaPorSegundo * dt);
      const faixa = faixaDoMedidor(c, this.medidor);
      if (faixa !== this.faixa) {
        this.faixa = faixa;
        this.bus.emit('faixa_medidor', { faixa });
      }
      const a0 = aceleracaoDoMedidor(c, this.medidor);
      // A arrancada do cavalo multiplica só a aceleração (o freio da faixa vermelha é igual para todos).
      const a = a0 > 0 ? a0 * this.fatorArrancadaJogador : a0;
      this.jogador.velocidade = THREE.MathUtils.clamp(this.jogador.velocidade + a * dt, VELOCIDADE_MINIMA, this.vMaxJogador);
    }

    // --- oponente (IA)
    if (this.oponente && this.modo.tipo === 'liga') {
      const op = this.modo.oponente;
      if (!this.oponenteLargou && this.tempoDesdeSinal >= this.iaReacao) {
        this.oponenteLargou = true;
        this.oponente.velocidade = Math.max(VELOCIDADE_MINIMA, bonusDeArrancada(c, this.iaReacao) * this.fatorArrancadaOponente);
        this.bus.emit('charge_start', { lado: 'oponente', reacao: this.iaReacao, bonus: 0 });
      }
      if (this.oponenteLargou) {
        const aceleracao = c.aceleracao.aceleracaoNaVerde * (0.5 + 0.5 * op.ritmo) * this.fatorArrancadaOponente;
        this.oponente.velocidade = Math.min(this.vMaxOponente, this.oponente.velocidade + aceleracao * dt);
      }
    } else if (this.modo.tipo === 'duelo') this.moverRival(dt, true);

    // --- lanças baixando conforme se aproximam
    const distancia = this.distanciaAoAlvo();
    const baixar = clamp01(1 - (distancia - c.pista.distanciaInicioMira) / 30);
    this.jogador.apontarLanca(dt, baixar, null, 4);
    this.oponente?.apontarLanca(dt, baixar, null, 4);

    if (distancia <= c.pista.distanciaInicioMira) {
      if (this.modo.tipo === 'liga') this.golpeIA = golpeDaIA(cfg(), this.modo.oponente.precisao, this.rng);
      this.irPara('mira');
      this.bus.emit('aim_start', {});
    }
  }

  private atualizarMira(dt: number, toques: Toque[], dtReal: number): void {
    const c = cfg();
    const centro = this.pontoAlvoPrincipal(_v);
    this.jogador.pivoLanca(_v2);
    const gap = Math.abs(_v2.z - centro.z);
    const alcance = c.pista.comprimentoLanca - c.pista.empunhaduraLanca;
    const lateral = Math.hypot(_v2.x - centro.x, _v2.y - centro.y);
    const gapImpacto = Math.sqrt(Math.max(0.01, alcance * alcance - lateral * lateral));
    const progresso = progressoMira(c, gap, gapImpacto);
    this.mira.progresso = progresso;

    // Os alvos na tela são projetados em atualizarAlvosTela(), chamado pelo Game
    // DEPOIS de mover a câmera — assim o círculo desenhado bate com o quadro renderizado.

    // Cursor = ponteiro + balanço do galope (ou centro do peito sem mouse)
    // Lança pesada balança mais (e lança leve, menos) que a lança de peso médio.
    const pesoLanca = this.cfgJogador.pesoLanca ?? c.equipamentos.pesoBaseLanca;
    const fatorPeso = Math.max(0.5, 1 + (pesoLanca - c.equipamentos.pesoBaseLanca) * c.mira.balancoPorPesoLanca);
    const balanco =
      fatorPeso * c.mira.balancoMaxM * this.projetor.pixelsPorMetro(centro) * clamp01(this.jogador.velocidade / Math.max(1, this.vMaxJogador));
    const t = this.tempoJogo;
    const bx = balanco * (Math.sin(t * 7.1) * 0.7 + Math.sin(t * 12.3 + 1) * 0.3);
    const by = balanco * (Math.cos(t * 5.3) * 0.6 + Math.sin(t * 9.7 + 2) * 0.4);
    const ptr = this.input.ponteiro;
    let baseX: number;
    let baseY: number;
    if (ptr.ativo && !ptr.toqueTela) {
      // Lança pesada: a mira vai atrás do mouse com atraso (inércia em tempo real).
      const tau = Math.max(0, pesoLanca - 1) * c.mira.inerciaPorPesoLanca;
      const s = this.miraSuave;
      if (!s.ok || tau <= 0.001) {
        s.x = ptr.x;
        s.y = ptr.y;
        s.ok = true;
      } else {
        const k = 1 - Math.exp(-dtReal / tau);
        s.x += (ptr.x - s.x) * k;
        s.y += (ptr.y - s.y) * k;
      }
      baseX = s.x;
      baseY = s.y;
    } else {
      const peito = this.mira.alvos.find((a) => a.zona === (this.oponente ? 'peito' : 'escudo'));
      baseX = peito?.x ?? window.innerWidth / 2;
      baseY = peito?.y ?? window.innerHeight / 2;
    }
    this.mira.cursor.x = baseX + bx;
    this.mira.cursor.y = baseY + by;
    this.mira.cursor.visivel = !this.mira.travamento && !ptr.toqueTela;
    // Deslocamento da mira em relação ao ponteiro (atraso da lança + balanço): é o que o clique usa.
    const comMouse = ptr.ativo && !ptr.toqueTela;
    this.balancoAtual.x = comMouse ? this.mira.cursor.x - ptr.x : bx;
    this.balancoAtual.y = comMouse ? this.mira.cursor.y - ptr.y : by;

    // Travar o golpe
    // Carência: toques logo que a mira abre são o resto da carga (Espaço
    // martelado) e não devem travar o golpe sem querer.
    if (!this.mira.travamento && toques.length > 0 && this.tempoReal > CARENCIA_MIRA_SEG) {
      const toque = toques[0];
      // No toque na tela não há mira visível, então não aplica o balanço.
      const semBalanco = toque.origem === 'ponteiro' && ptr.toqueTela;
      // No toque, só a lança mais pesada que a média ainda puxa o golpe um pouco.
      const tremorToque = semBalanco ? clamp01((pesoLanca - c.equipamentos.pesoBaseLanca) / 6) : 1;
      // Compensação de atraso: o jogador clica no que VIU (quadros anteriores),
      // e o alvo anda rápido na tela perto do impacto. Avalia o clique contra
      // cada quadro desenhado nos últimos ~150 ms e fica com o melhor.
      let melhor: Travamento | null = null;
      let mx = 0;
      let my = 0;
      const quadros = this.historicoMira.length > 0 ? this.historicoMira : [{ t: 0, bx, by, cx: baseX + bx, cy: baseY + by, alvos: this.mira.alvos }];
      for (const q of quadros) {
        const x = toque.x === null ? q.cx : toque.x + q.bx * tremorToque;
        const y = toque.y === null ? q.cy : toque.y + q.by * tremorToque;
        const r = avaliarTravamento(c, x, y, q.alvos, progresso);
        if (!melhor || (r.zona && (!melhor.zona || r.qualidade > melhor.qualidade))) {
          melhor = r;
          mx = x;
          my = y;
        }
      }
      this.mira.cursor.x = mx;
      this.mira.cursor.y = my;
      this.mira.travamento = melhor!;
      this.travadoEmZona = this.mira.travamento.zona;
      // Para erros, guarda o ponto do mundo sob o cursor relativo ao alvo.
      this.pontoSobCursor(mx, my, centro.z, _v3);
      this.deslocTravado.copy(_v3).sub(centro);
      this.bus.emit('aim_lock', this.mira.travamento);
      if (this.modo.tipo === 'duelo') this.modo.canal.enviar({ k: 'mira', n: this.passada, zona: this.travadoEmZona });
    }

    // Lança do jogador segue o cursor; depois de travar, segue o alvo travado.
    if (this.mira.travamento) {
      if (this.travadoEmZona) this.posicaoZonaAlvo(this.travadoEmZona, this.alvoLancaJogador);
      else this.alvoLancaJogador.copy(this.pontoAlvoPrincipal(_v3)).add(this.deslocTravado);
    } else {
      this.pontoSobCursor(this.mira.cursor.x, this.mira.cursor.y, centro.z, this.alvoLancaJogador);
    }
    this.jogador.apontarLanca(dt, 1, this.alvoLancaJogador, this.mira.travamento ? 14 : 9);

    // Lança do rival: a IA já sabe onde vai bater; o amigo, só depois que trava a mira.
    if (this.oponente && this.modo.tipo === 'duelo') {
      this.moverRival(dt, false);
      this.jogador.posicaoZona(this.rede.miraRival ?? 'peito', _v3);
      this.oponente.apontarLanca(dt, 1, _v3, 10);
    } else if (this.oponente) {
      const zonaIA = this.golpeIA.zona ?? 'peito';
      this.jogador.posicaoZona(zonaIA, _v3);
      if (!this.golpeIA.zona) _v3.add(_v2.set(0.75, 0.45, 0));
      this.oponente.apontarLanca(dt, 1, _v3, 10);
    }

    if (gap <= gapImpacto + 0.05) this.resolverImpacto();
  }

  private resolverImpacto(): void {
    if (this.impactou) return;
    this.impactou = true;
    const c = cfg();
    const t = this.mira.travamento ?? { zona: null, qualidade: 0, bonusTarde: 0, progresso: 1 };
    if (!this.mira.travamento) this.bus.emit('aim_lock', t);

    if (!this.oponente) {
      this.resolverTreino(t);
      this.irPara('apos');
      return;
    }
    if (this.modo.tipo === 'duelo') return this.resolverDuelo(t);
    const op = this.modo.tipo === 'liga' ? this.modo.oponente : null;
    const statsOp = op!.stats;
    const statsJog = this.cfgJogador.stats;

    const golpeJ = resolverGolpe(c, {
      zona: t.zona,
      qualidade: t.qualidade,
      bonusTarde: t.bonusTarde,
      ataque: statsJog.ataque,
      velocidadeMs: this.jogador.velocidade,
      impulsoAtacante: this.cfgJogador.impulso,
      defesaAlvo: statsOp.defesa,
      impulsoAlvo: this.impulsoOponente,
      alvoErrou: !this.golpeIA.zona,
      atacanteCaiu: false,
      sorteio: this.rng(),
    });
    const golpeO = resolverGolpe(c, {
      zona: this.golpeIA.zona,
      qualidade: this.golpeIA.qualidade,
      bonusTarde: this.golpeIA.bonusTarde,
      ataque: statsOp.ataque,
      velocidadeMs: this.oponente.velocidade,
      impulsoAtacante: this.impulsoOponente,
      defesaAlvo: statsJog.defesa,
      impulsoAlvo: this.cfgJogador.impulso,
      alvoErrou: !golpeJ.acertou,
      atacanteCaiu: golpeJ.derrubou,
      sorteio: this.rng(),
    });
    this.ultimoGolpeJogador = golpeJ;
    this.ultimoGolpeOponente = golpeO;
    this.aplicarGolpe('jogador', this.jogador, this.oponente, golpeJ);
    this.aplicarGolpe('oponente', this.oponente, this.jogador, golpeO);
    this.pontosJogador += golpeJ.pontos;
    this.pontosOponente += golpeO.pontos;
    if (golpeJ.acertou) this.acertos += 1;
    if (golpeJ.zona === 'cabeca') this.golpesNoElmo += 1;
    this.irPara('apos');
  }

  private aplicarGolpe(lado: Lado, atacante: Cavaleiro, alvo: Cavaleiro, golpe: Golpe): void {
    const c = cfg();
    if (!golpe.acertou || !golpe.zona) {
      this.bus.emit('lance_miss', { atacante: lado });
      return;
    }
    alvo.posicaoZona(golpe.zona, _v);
    atacante.direcaoDaLanca(_v2);
    const ponto = vec(_v);
    const direcao = vec(_v2);
    this.bus.emit('lance_hit', { atacante: lado, golpe, ponto, direcao });
    if (golpe.quebrouLanca) {
      atacante.quebrarLanca();
      this.bus.emit('lance_break', { atacante: lado, ponto, direcao, forca: golpe.razao });
    }
    const alvoLado: Lado = lado === 'jogador' ? 'oponente' : 'jogador';
    if (golpe.derrubou) {
      const impulso = c.impacto.impulsoRagdoll * (0.7 + 0.3 * Math.min(2, golpe.razao));
      _v3.copy(_v2).setY(_v2.y + 0.35).normalize().multiplyScalar(impulso);
      alvo.derrubar(_v3, _v, golpe.zona);
      this.derrubado[alvoLado] = true;
      this.bus.emit('unhorse', { lado: alvoLado, ponto, direcao, impulso, zona: golpe.zona });
    } else {
      _v3.copy(_v2).multiplyScalar(c.impacto.impulsoSemDerrubar * (0.5 + golpe.razao));
      alvo.sacudir(_v3, _v, golpe.zona);
    }
  }

  private resolverTreino(t: Travamento): void {
    const c = cfg();
    const golpe = resolverGolpe(c, {
      zona: t.zona,
      qualidade: t.qualidade,
      bonusTarde: t.bonusTarde,
      ataque: this.cfgJogador.stats.ataque,
      velocidadeMs: this.jogador.velocidade,
      impulsoAtacante: this.cfgJogador.impulso,
      defesaAlvo: QUINTAIN_STATS.defesa,
      impulsoAlvo: 'nenhum',
      alvoErrou: false,
      atacanteCaiu: false,
      sorteio: this.rng(),
    });
    this.ultimoGolpeJogador = golpe;
    this.pontosJogador += golpe.pontos;
    if (!golpe.acertou) {
      this.bus.emit('lance_miss', { atacante: 'jogador' });
      return;
    }
    const q = this.quintain!;
    q.posicaoAlvo(_v);
    this.jogador.direcaoDaLanca(_v2);
    this.bus.emit('lance_hit', { atacante: 'jogador', golpe, ponto: vec(_v), direcao: vec(_v2) });
    if (golpe.quebrouLanca) {
      this.jogador.quebrarLanca();
      this.bus.emit('lance_break', { atacante: 'jogador', ponto: vec(_v), direcao: vec(_v2), forca: golpe.razao });
    }
    if (golpe.razao >= c.treino.forcaMinimaParaGirar) {
      q.girar(c.treino.giroPorForca * golpe.razao);
      this.bus.emit('quintain_hit', { forca: golpe.razao });
    } else {
      q.girar(0.5);
      q.revidar(0.35, () => {
        if (!this.jogador.montado) return;
        this.jogador.ragdoll.posicaoParte('cabeca', _v);
        _v2.set(0.85, 0.25, 0.45).normalize().multiplyScalar(c.impacto.impulsoRagdoll * 0.8);
        this.jogador.derrubar(_v2, _v, 'cabeca');
        this.derrubado.jogador = true;
        this.bus.emit('quintain_golpe', {});
        this.bus.emit('unhorse', { lado: 'jogador', ponto: vec(_v), direcao: vec(_v2.clone().normalize()), impulso: _v2.length(), zona: 'cabeca' });
      });
    }
  }

  private atualizarApos(dt: number): void {
    const c = cfg();
    for (const cav of [this.jogador, this.oponente]) {
      if (!cav) continue;
      const fim = c.pista.distanciaLargada * 0.85;
      const passou = cav.sentido * cav.z > fim * 0.4;
      const desacel = !cav.montado ? 3.5 : passou ? 6 : 0.5;
      cav.velocidade = Math.max(0, cav.velocidade - desacel * dt);
      cav.apontarLanca(dt, 0, null, 2);
    }
  }

  private encerrarPassada(): void {
    const g = this.ultimoGolpeJogador;
    let texto: string;
    if (this.derrubado.oponente && !this.derrubado.jogador) texto = 'Você derrubou o rival!';
    else if (this.derrubado.jogador && !this.derrubado.oponente) texto = this.modo.tipo === 'treino' ? 'O saco de areia te derrubou!' : 'Você foi derrubado!';
    else if (this.derrubado.jogador && this.derrubado.oponente) texto = 'Os dois foram ao chão!';
    else if (g?.acertou) texto = `Acerto no ${g.zona === 'cabeca' ? 'elmo' : g.zona} · +${g.pontos}`;
    else texto = 'Errou o golpe';
    // O que o rival fez nesta passada também aparece (antes só o seu golpe era mostrado,
    // e um acerto dele no seu escudo passava despercebido).
    let textoRival: string | undefined;
    const o = this.ultimoGolpeOponente;
    if (this.modo.tipo !== 'treino' && o && !this.derrubado.jogador) {
      const nome = this.nomeRival;
      textoRival = o.acertou && o.zona ? `${nome} acertou seu ${o.zona === 'cabeca' ? 'elmo' : o.zona} · +${o.pontos}` : `${nome} errou o golpe`;
    }
    this.irPara('resultadoPassada');
    this.bus.emit('passada_fim', { pontosJogador: this.pontosJogador, pontosOponente: this.pontosOponente, texto, textoRival });
  }

  private proximaPassada(): void {
    const c = cfg();
    const fimPorQueda = this.derrubado.jogador || this.derrubado.oponente;
    const total = this.totalPassadas;
    const empatado = this.pontosJogador === this.pontosOponente;
    const extrasUsadas = this.passada - total;
    const acabou =
      this.modo.tipo === 'treino' ||
      fimPorQueda ||
      (this.passada >= total && (!empatado || extrasUsadas >= c.partida.passadasExtrasMax));
    if (!acabou) {
      this.passada += 1;
      this.iniciarPassada();
      return;
    }
    this.finalizar();
  }

  private finalizar(): void {
    let vitoria: boolean;
    let empate = false;
    if (this.derrubado.oponente && !this.derrubado.jogador) vitoria = true;
    else if (this.derrubado.jogador && !this.derrubado.oponente) vitoria = false;
    else {
      vitoria = this.pontosJogador > this.pontosOponente;
      empate = this.pontosJogador === this.pontosOponente;
    }
    let texto: string;
    if (this.modo.tipo === 'treino') {
      const g = this.ultimoGolpeJogador;
      texto = this.derrubado.jogador
        ? 'Golpe fraco: o braço voltou e o saco te acertou. Vá mais rápido e mire no centro.'
        : g?.acertou
          ? `Bom golpe! Força ${(g.razao * 100).toFixed(0)}%. Tente travar mais tarde para mais força.`
          : 'Errou o escudo. Trave o golpe com o círculo bem em cima do alvo.';
      vitoria = !this.derrubado.jogador && Boolean(g?.acertou);
    } else {
      // Moedas, renome e espólios são calculados pelo Save (calcularEspolios), não aqui.
      texto = empate ? 'Empate' : vitoria ? 'Vitória!' : 'Derrota';
    }
    this.resultado = { vitoria, empate, texto };
    this.irPara('fim');
    this.bus.emit('partida_fim', { vitoria, empate, texto });
  }

  // ------------------------------------------------------------------ util

  private distanciaAoAlvo(): number {
    const alvoZ = this.oponente ? this.oponente.z : 0;
    return Math.abs(this.jogador.z - alvoZ);
  }

  private pontoAlvoPrincipal(out: THREE.Vector3): THREE.Vector3 {
    if (this.oponente) return this.oponente.posicaoZona('peito', out);
    return this.quintain!.posicaoAlvo(out);
  }

  private posicaoZonaAlvo(zona: Zona, out: THREE.Vector3): THREE.Vector3 {
    if (this.oponente) return this.oponente.posicaoZona(zona, out);
    return this.quintain!.posicaoAlvo(out);
  }

  /** Ponto no plano do alvo (z constante) sob uma posição de tela. */
  /**
   * Projeta os alvos da mira na tela. O Game chama isto depois da física e da
   * câmera do quadro, logo antes do HUD desenhar — o que o jogador vê é
   * exatamente o que o clique vai testar.
   */
  atualizarAlvosTela(): void {
    if (this.estado !== 'mira') return;
    const c = cfg();
    const progresso = this.mira.progresso;
    const alvos: AlvoTela[] = [];
    const zonas: Zona[] = this.oponente ? ZONAS : ['escudo'];
    const p = { x: 0, y: 0 };
    for (const zona of zonas) {
      this.posicaoZonaAlvo(zona, _v3);
      if (!this.projetor.projetar(_v3, p)) continue;
      const raio = Math.max(c.mira.raioMinimoPx, raioAlvoM(c, progresso, zona) * this.projetor.pixelsPorMetro(_v3));
      alvos.push({ zona, x: p.x, y: p.y, raio });
    }
    this.mira.alvos = alvos;
    const h = this.historicoMira;
    h.push({ t: this.tempoReal, bx: this.balancoAtual.x, by: this.balancoAtual.y, cx: this.mira.cursor.x, cy: this.mira.cursor.y, alvos });
    while (h.length > 1 && this.tempoReal - h[0].t > JANELA_CLIQUE_SEG) h.shift();
  }

  private pontoSobCursor(x: number, y: number, zPlano: number, out: THREE.Vector3): THREE.Vector3 {
    this.projetor.raio(x, y, _ray);
    _plano.set(new THREE.Vector3(0, 0, 1), -zPlano);
    if (!_ray.intersectPlane(_plano, out)) out.copy(_ray.origin).addScaledVector(_ray.direction, 20);
    return out;
  }
}

function velocidadeMax(c: ConfigCavaleiro): number {
  return velocidadeMaxima(cfg(), c.stats, c.impulso);
}

// ---- o que chega do amigo é conferido antes de usar
function numero(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

function limitar(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function zonaValida(z: unknown): Zona | null {
  return ZONAS.includes(z as Zona) ? (z as Zona) : null;
}

function golpeValido(m: { zona: unknown; qualidade: unknown; bonusTarde: unknown; velocidade: unknown }): GolpeRede {
  return {
    zona: zonaValida(m.zona),
    qualidade: limitar(numero(m.qualidade), 0, 1),
    bonusTarde: limitar(numero(m.bonusTarde), 0, cfg().mira.bonusTravarTardeMax),
    velocidade: limitar(numero(m.velocidade), 0, 40),
  };
}

function vec(v: THREE.Vector3): { x: number; y: number; z: number } {
  return { x: v.x, y: v.y, z: v.z };
}
