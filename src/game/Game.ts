import * as THREE from 'three';
import { carregarBalanceamento, cfg } from '../config/balanceamento';
import { EventBus, type GameEvents } from '../core/Events';
import { Loop } from '../core/Loop';
import { createRenderer, resizeRenderer } from '../core/Renderer';
import { cavaloGlb, CORPO_JOGADOR, HERALDICA_JOGADOR, item, ITENS, type ModeloRef, type Slot } from '../data/equipamentos';
import type { Personagem } from '../data/personagem';
import { carregarFiguras } from '../assets/Brasao';
import { definirHeraldicaRetratos } from '../assets/Retratos';
import { infoLiga, oponente as oponenteDaLiga, OPONENTES_POR_LIGA } from '../data/ligas';
import { Cavaleiro, type VisualCavaleiro } from '../entities/Cavaleiro';
import { precarregar, reterCenario } from '../assets/Assets';
import { CORPOS } from '../data/corpos';
import { CABECAS } from '../data/cabecas';
import { ARMADURAS } from '../data/armaduras';
import { MALHA } from '../data/malha';
import { precarregarDetalhesMalha } from '../assets/MalhaArmadura';
import { ambienteDaLiga, ARENA_PROFILES, type ArenaProfile } from '../data/ambientes';
import { assetsDoAmbiente } from '../data/arena';
import { ResidenceEnvironment } from '../world/environments/ResidenceEnvironment';
import type { DadosSave } from '../systems/Save';
import { AudioSystem } from '../systems/AudioSystem';
import { CameraRig, type ModoCamera } from '../systems/CameraRig';
import { DebugTools } from '../systems/DebugTools';
import { Detritos } from '../systems/Detritos';
import { Input } from '../systems/Input';
import { iniciarRapier, Physics } from '../systems/Physics';
import { Save, SEM_RESULTADO, type ResultadoLiga } from '../systems/Save';
import { Hud } from '../ui/Hud';
import { AudioControls } from '../ui/AudioControls';
import { Abertura, deveMostrarAbertura } from '../ui/Abertura';
import { Telas, type PedidoPalco, type PedidoPalcoDuelo } from '../ui/Telas';
import { createSeededRandom } from '../utils/random';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Arena, BARREIRA } from '../world/Arena';
import { Justa, type ConfigCavaleiro, type ModoJusta, type Projetor } from './Justa';
import type { Impulso } from './rules';
import { normalizarCodigo, SalaDuelo, type InicioDuelo } from '../net/SalaDuelo';

/** Onde o cavaleiro da vitrine (vila, lojas, criação) fica. A arena some nesse modo. */
const VITRINE = { x: 3.2, z: -49, rotY: 0.35 };
const COMPRIMENTO_PISTA = 100;
/**
 * Sala do duelo: cada cavaleiro a `distancia` m do meio da pista; a câmera fica de lado,
 * `lado` m para fora da faixa do jogador, na altura `altura`, olhando o meio (`olhar`).
 */
const PALCO_DUELO = { distancia: 5.6, lado: 9.5, altura: 3.6, olhar: 1.5, fov: 48 };

const _foco = new THREE.Vector3();
const _fotoPos = new THREE.Vector3();
const refCorpo = (id: string): ModeloRef => ({ tipo: 'glb', caminho: CORPOS[id].caminho });
const _fotoAlvo = new THREE.Vector3();
const _ndc = new THREE.Vector3();
const _rc = new THREE.Raycaster();
const _xy = new THREE.Vector2();

export class Game {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(50, 1, 0.1, 600);
  private readonly bus = new EventBus<GameEvents>();
  private readonly loop = new Loop((d) => this.update(d), () => this.render());
  private readonly physics: Physics;
  private readonly arena: Arena;
  private readonly detritos: Detritos;
  private readonly audio: AudioSystem;
  private readonly audioControls: AudioControls;
  private abertura: Abertura | null = null;
  private readonly cameraRig: CameraRig;
  private readonly input: Input;
  private readonly telas: Telas;
  private readonly hud: Hud;
  private readonly debug: DebugTools;
  private justa: Justa | null = null;
  /** Liga e oponente da partida em andamento. */
  private partidaLiga = { liga: 0, posicao: 0 };
  private ultimaLiga: ResultadoLiga = SEM_RESULTADO;
  private rng = createSeededRandom(Date.now() & 0xffff);
  private hitstop = 0;
  private lenta = 0;
  private resultadoEm = -1;
  private frame = 0;
  private pausado = false;
  private cameraFoto: { offset: [number, number, number]; lado: 'jogador' | 'oponente' } | null = null;
  private readonly projetor: Projetor;
  private vitrine: { cavaleiro: Cavaleiro; chave: string } | null = null;
  /** Os dois cavaleiros da sala do duelo (antes da justa). */
  private palcoDuelo: { eu: Cavaleiro; rival: Cavaleiro; chave: string } | null = null;
  private tempoPalcoDuelo = 0;
  /** Sombra do cavaleiro sobre a pintura (o chão da arena fica escondido no palco). */
  private readonly sombraPalco: THREE.Mesh;
  private emPalco = false;
  private transicao = 0;
  private residencia: ResidenceEnvironment | null = null;
  private chaveResidencia = '';
  private interfaceIlustrada = false;
  /** Duelo com um amigo pela rede (sala, conexão e a justa em andamento). */
  private readonly sala = new SalaDuelo();
  /** Duelo em andamento: aposta ainda na mesa, saldo da última justa e as mensagens de vitória. */
  private duelo = { aposta: 0, ultimaAposta: 0, saldo: 0, provocacao: '', provocacaoRival: '' };

  /** Carrega config e física antes de montar o jogo. */
  static async criar(canvas: HTMLCanvasElement, ui: HTMLElement): Promise<Game> {
    await Promise.all([carregarBalanceamento(), iniciarRapier()]);
    const save = new Save(), profile = ambienteDaLiga(save.dados.liga);
    // Itens da loja + corpo do jogador antes de abrir; corpos dos oponentes
    // continuam baixando em segundo plano (e são esperados ao entrar na justa).
    // (elmos recortados de outros corpos precisam desses corpos já na abertura)
    const corposDeElmo = ITENS.flatMap((i) => (i.elmoDeCorpo ? [refCorpo(i.elmoDeCorpo)] : []));
    corposDeElmo.push(...[...new Set(ARMADURAS.map((a) => a.corpo))].map(refCorpo));
    corposDeElmo.push(refCorpo('humano'));
    corposDeElmo.push(...[MALHA.camisa,MALHA.partes].map(caminho=>({tipo:'glb' as const,caminho})));
    corposDeElmo.push({ tipo: 'glb', caminho: 'models/cavaleiros/sentinel.glb' });
    const cabecas: ModeloRef[] = Object.values(CABECAS).map(({ caminho }) => ({ tipo: 'glb', caminho }));
    const [release] = await Promise.all([reterCenario(assetsDoAmbiente(profile)), precarregar([...ITENS.map((i) => i.modelo), refCorpo(CORPO_JOGADOR), ...corposDeElmo]), precarregar(cabecas).catch((e) => console.warn('[cabecas]', e)), carregarFiguras(),precarregarDetalhesMalha().catch(e=>console.warn('[malha]',e))]);
    void precarregar(Object.keys(CORPOS).map(refCorpo));
    return new Game(canvas, ui, save, profile, release);
  }

  private constructor(
    private readonly canvas: HTMLCanvasElement,
    ui: HTMLElement,
    private readonly save: Save,
    profile: ArenaProfile,
    release: () => void,
  ) {
    this.renderer = createRenderer(canvas);
    // Mapa de ambiente para o metal refletir algo (sem ele, aço fica preto).
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    pmrem.dispose();
    this.physics = new Physics(COMPRIMENTO_PISTA);
    this.physics.adicionarBarreira(BARREIRA.altura, BARREIRA.espessura, COMPRIMENTO_PISTA);
    this.arena = new Arena(this.scene, COMPRIMENTO_PISTA, profile, release);
    this.sombraPalco = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), new THREE.ShadowMaterial({ opacity: 0.32 }));
    this.sombraPalco.rotation.x = -Math.PI / 2;
    this.sombraPalco.position.set(VITRINE.x, 0.002, VITRINE.z);
    this.sombraPalco.receiveShadow = true;
    this.sombraPalco.visible = false;
    this.scene.add(this.sombraPalco);
    this.detritos = new Detritos(this.physics, this.scene, this.bus);
    this.audio = new AudioSystem(this.bus);
    this.audioControls = new AudioControls(ui, this.audio);
    this.cameraRig = new CameraRig(this.camera);
    this.input = new Input(canvas);
    this.hud = new Hud(ui, this.bus);
    this.hud.onSair = () => this.voltarAoMenu();
    this.telas = new Telas(ui, this.save, {
      audioMenu: container => this.audioControls.montar(container),
      jogarLiga: (liga, posicao, impulso) => void this.iniciarLiga(liga, posicao, impulso),
      treinar: () => { void this.iniciarTreino(); },
      aoComprar: (id) => this.save.comprar(id, this.bus),
      aoEquipar: (id) => this.save.equipar(id, this.bus),
      palco: (p) => this.mostrarPalco(p),
      palcoDuelo: (p) => this.mostrarPalcoDuelo(p),
      residencia: (dados) => this.mostrarResidencia(dados),
      focarTrofeu: (liga) => this.residencia?.select(liga),
      interfaceIlustrada: ativo => {
        this.interfaceIlustrada = ativo;
        this.canvas.classList.toggle('somente-ui', ativo);
      },
      aoMudarPersonagem: () => definirHeraldicaRetratos(this.brasaoJogador()),
      ambienteAudio: (scene) => this.bus.emit('audio_scene', { scene }),
      selecionar: () => this.bus.emit('ui_select', {}),
      falarLojista: (request) => this.bus.emit('merchant_speech', request),
      pararFalaLojista: () => this.bus.emit('merchant_stop', {}),
      ouvirVozLojista: (handler) => this.bus.on('merchant_voice', handler),
      sala: this.sala,
    });
    this.sala.aoComecar = (inicio) => void this.iniciarDuelo(inicio);
    this.sala.minhasMoedas = () => this.save.dados.moedas;
    this.sala.aoPerder = (motivo, desistiu) => {
      const aposta = this.duelo.aposta;
      this.duelo.aposta = 0;
      if (aposta > 0) {
        // Ele largou a justa: eu levo a aposta. A conexão caiu: cada um recebe a sua de volta.
        this.save.ajustarMoedas(desistiu ? aposta * 2 : aposta);
        motivo += desistiu ? ` Você levou as ${aposta} moedas da aposta.` : ' Sua aposta foi devolvida.';
      }
      if (this.justa?.modo.tipo !== 'duelo') {
        if (aposta > 0) this.telas.avisar(motivo);
        return;
      }
      // O amigo caiu no meio da justa: encerra sem resultado e volta à sala.
      this.encerrarJusta();
      this.telas.duelo();
      this.telas.avisar(motivo);
    };
    this.debug = new DebugTools({
      derrubarJogador: () => this.justa?.forcarDerrubada('jogador'),
      derrubarOponente: () => this.justa?.forcarDerrubada('oponente'),
      treino: () => { void this.iniciarTreino(); },
    });

    this.projetor = {
      projetar: (mundo, out) => {
        _ndc.copy(mundo).project(this.camera);
        out.x = (_ndc.x * 0.5 + 0.5) * this.canvas.clientWidth;
        out.y = (-_ndc.y * 0.5 + 0.5) * this.canvas.clientHeight;
        return _ndc.z < 1;
      },
      pixelsPorMetro: (mundo) => {
        const d = Math.max(0.1, mundo.distanceTo(this.camera.position));
        const altura = this.canvas.clientHeight;
        return altura / (2 * d * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)));
      },
      raio: (x, y, out) => {
        _xy.set((x / this.canvas.clientWidth) * 2 - 1, -(y / this.canvas.clientHeight) * 2 + 1);
        _rc.setFromCamera(_xy, this.camera);
        return out.copy(_rc.ray);
      },
    };

    definirHeraldicaRetratos(this.brasaoJogador());
    this.ligarFeedback();
    resizeRenderer(this.renderer, this.camera, 2);
    this.telas.menu();
    // Cinematic opening: only on the first visit of the browser session.
    if (deveMostrarAbertura()) this.abertura = new Abertura(this.audio);
    this.instalarGanchosDeTeste();
    // Convite de duelo (link "?duelo=CÓDIGO"): entra direto na sala do amigo.
    const convite = normalizarCodigo(new URLSearchParams(location.search).get('duelo') ?? '');
    if (convite.length === 5) this.telas.duelo(convite);
  }

  start(): void {
    this.loop.start();
  }

  dispose(): void {
    this.transicao++;
    this.loop.stop();
    this.justa?.dispose();
    this.vitrine?.cavaleiro.dispose();
    this.mostrarPalcoDuelo(null);
    this.residencia?.dispose();
    this.arena.dispose();
    this.detritos.dispose();
    this.audio.dispose();
    this.audioControls.dispose();
    this.sala.sair(false);
    this.abertura?.dispose();
    this.telas.dispose();
    this.input.dispose();
    this.hud.dispose();
    this.debug.dispose();
    this.physics.dispose();
    this.renderer.dispose();
    this.bus.clear();
    window.__THREE_GAME_DIAGNOSTICS__ = undefined;
    window.__THREE_GAME_TEST_HOOKS__ = undefined;
  }

  // ------------------------------------------------------------- partidas

  /** Espera o corpo GLB do oponente (se ainda baixando) e começa a justa. */
  private async iniciarLiga(liga: number, posicao: number, impulso: Impulso): Promise<void> {
    const token = ++this.transicao;
    await this.mostrarResidencia(null);
    if (token !== this.transicao) return;
    const op = oponenteDaLiga(liga, posicao);
    await Promise.all([this.arena.definirTema(ambienteDaLiga(liga)), op.corpo ? precarregar([refCorpo(op.corpo)]).catch((e) => console.warn('[corpo]', e)) : Promise.resolve()]);
    if (token !== this.transicao) return;
    // O impulso sai da bolsa; sem estoque, a luta vai sem impulso.
    this.iniciar({ tipo: 'liga', oponente: op, liga, posicao }, this.save.gastarImpulso(impulso) ? impulso : 'nenhum');
  }

  private async iniciarTreino(): Promise<void> {
    const token = ++this.transicao;
    await this.mostrarResidencia(null);
    if (token !== this.transicao) return;
    await this.arena.definirTema(ARENA_PROFILES.RURAL);
    if (token === this.transicao) this.iniciar({ tipo: 'treino' }, 'nenhum');
  }

  /** Os dois amigos estão prontos: monta a justa com o cavaleiro dele do outro lado. */
  private async iniciarDuelo(inicio: InicioDuelo): Promise<void> {
    // A aposta sai da bolsa já na largada: quem fecha a aba no meio perde.
    this.duelo = { aposta: inicio.aposta, ultimaAposta: 0, saldo: 0, provocacao: inicio.provocacao, provocacaoRival: inicio.provocacaoRival };
    this.save.ajustarMoedas(-inicio.aposta);
    const token = ++this.transicao;
    await this.mostrarResidencia(null);
    if (token !== this.transicao) return;
    await this.arena.definirTema(ambienteDaLiga(this.save.dados.liga));
    if (token !== this.transicao || !this.sala.emJusta) return;
    const { rival } = inicio;
    const oponente: ConfigCavaleiro = {
      stats: rival.stats,
      impulso: inicio.impulsoRival,
      pesoLanca: rival.pesoLanca,
      visual: { ...visualJogador(rival.equipado, rival.personagem), interior: true },
    };
    this.iniciar({ tipo: 'duelo', rival: { nome: rival.nome, stats: rival.stats }, canal: inicio.canal }, inicio.impulso, oponente);
  }

  /** Fecha a justa em andamento (sem resultado). */
  private encerrarJusta(): void {
    this.transicao++;
    this.justa?.dispose();
    this.justa = null;
    this.resultadoEm = -1;
    this.detritos.limpar();
    this.hud.mostrar(null, '', '');
    this.cameraRig.definirModo('menu');
  }

  /**
   * Sala do duelo: os dois cavaleiros parados na pista, frente a frente, cada um
   * na sua faixa; a câmera de lado deixa o meu à esquerda e o do amigo à direita
   * do painel. `null` tira os dois.
   */
  private mostrarPalcoDuelo(p: PedidoPalcoDuelo | null): void {
    const chave = p ? JSON.stringify([p.eu.equipado, p.eu.personagem?.brasao, p.eu.personagem?.aparencia, p.rival.equipado, p.rival.personagem.brasao, p.rival.personagem.aparencia]) : '';
    if (this.palcoDuelo?.chave === chave) return;
    const tinha = !!this.palcoDuelo;
    this.palcoDuelo?.eu.dispose();
    this.palcoDuelo?.rival.dispose();
    this.palcoDuelo = null;
    if (!p) { if (tinha) this.cameraRig.cortar(); return; }
    if (this.justa) {
      // Revanche pela tela de resultado: a justa que acabou sai de cena.
      this.justa.dispose();
      this.justa = null;
      this.detritos.limpar();
      this.hud.mostrar(null, '', '');
    }
    const c = cfg();
    const x = c.pista.afastamentoDaBarreira;
    const passada = () => c.cavalo.passadaMetros;
    const eu = new Cavaleiro(this.physics, this.scene, visualJogador(p.eu.equipado, p.eu.personagem), 'jogador', x, passada, c.pista.comprimentoLanca, c.pista.empunhaduraLanca);
    const rival = new Cavaleiro(this.physics, this.scene, { ...visualJogador(p.rival.equipado, p.rival.personagem), interior: true }, 'oponente', -x, passada, c.pista.comprimentoLanca, c.pista.empunhaduraLanca);
    eu.reiniciar(PALCO_DUELO.distancia);
    rival.reiniciar(-PALCO_DUELO.distancia);
    this.palcoDuelo = { eu, rival, chave };
    this.cameraRig.cortar();
  }

  private iniciar(modo: ModoJusta, impulso: Impulso, oponenteDuelo?: ConfigCavaleiro): void {
    this.mostrarPalco(null);
    this.mostrarPalcoDuelo(null);
    this.justa?.dispose();
    this.detritos.limpar();
    this.hitstop = 0;
    this.lenta = 0;
    this.resultadoEm = -1;
    if (modo.tipo === 'liga') this.partidaLiga = { liga: modo.liga, posicao: modo.posicao };
    this.arena.aplicarAmbiente(modo.tipo === 'liga' ? modo.oponente.ambiente : 'dia');

    const ficha = this.save.ficha;
    const jogador: ConfigCavaleiro = { stats: ficha.stats, impulso, pesoLanca: ficha.pesoLanca, visual: visualJogador(this.save.dados.equipado, this.save.dados.personagem) };
    let oponente: ConfigCavaleiro | null = oponenteDuelo ?? null;
    if (modo.tipo === 'liga') {
      const op = modo.oponente;
      // equipamento do rival melhora com a categoria da liga (0 a 3)
      const v = Math.min(3, Math.floor(infoLiga(modo.liga).indiceCategoria / 4));
      const ph = (cor: string, detalhe: string): ModeloRef => ({ tipo: 'placeholder', cor, detalhe, variante: v });
      const visual: VisualCavaleiro = {
        corpo: op.corpo,
        cavalo: cavaloGlb(op.corCavalo),
        lanca: ph(op.heraldica.secundaria, op.heraldica.primaria),
        armadura: ph(v >= 2 ? '#b8bec4' : '#8f9499', op.heraldica.primaria),
        elmo: op.corpo && CORPOS[op.corpo]?.elmoProprio
          ? ph(v >= 2 ? '#c3c8cd' : '#8f9499', op.heraldica.secundaria)
          : item('elmo-01-5').modelo,
        escudo: ph(op.heraldica.primaria, op.heraldica.secundaria),
        heraldica: op.heraldica,
      };
      oponente = { stats: op.stats, impulso: op.impulso, visual };
    }
    this.justa = new Justa(this.physics, this.scene, this.bus, this.rng, this.input, this.projetor, modo, jogador, oponente);
    this.audioControls.montar(this.hud.audioContainer, true);
    this.telas.esconder();
    this.bus.emit('audio_scene', { scene: modo.tipo === 'treino' ? 'treino' : this.arena.perfil.audio });
    this.hud.mostrar(this.justa, this.justa.nomeRival, this.save.dados.personagem?.nome ?? 'Você');
    this.cameraRig.definirModo('carga');
    this.cameraRig.cortar();
    this.canvas.focus({ preventScroll: true });
  }

  private brasaoJogador() {
    return this.save.dados.personagem?.brasao ?? HERALDICA_JOGADOR;
  }

  /**
   * Palco: o cavaleiro do jogador, montado e parado, desenhado com fundo
   * transparente por cima de uma pintura (vila, loja, criação). A arena some.
   * `null` some com ele e devolve a arena.
   */
  private mostrarPalco(p: PedidoPalco | null): void {
    if (this.residencia && !p) return;
    this.definirModoPalco(!!p);
    if (p) this.cameraRig.enquadramento = p.enquadramento;
    const pers = p?.personagem;
    const chave = p ? JSON.stringify([p.equipado, pers?.brasao, pers?.aparencia, p.mostrarRosto]) : '';
    if (this.vitrine?.chave === chave) return;
    this.vitrine?.cavaleiro.dispose();
    this.vitrine = null;
    if (!p) return;
    if (this.justa) {
      // Vila/loja aberta pela tela de resultado: encerra a justa que acabou.
      this.justa.dispose();
      this.justa = null;
      this.detritos.limpar();
      this.hud.mostrar(null, '', '');
    }
    const c = cfg();
    const visual = visualJogador(p.equipado, pers ?? null);
    visual.semElmo = p.mostrarRosto;
    const cavaleiro = new Cavaleiro(this.physics, this.scene, visual, 'jogador', VITRINE.x, () => c.cavalo.passadaMetros, c.pista.comprimentoLanca, c.pista.empunhaduraLanca);
    cavaleiro.conjunto.rotation.y = VITRINE.rotY;
    cavaleiro.reiniciar(VITRINE.z);
    this.vitrine = { cavaleiro, chave };
  }

  private async mostrarResidencia(dados: DadosSave | null): Promise<void> {
    if (!dados) {
      if (!this.residencia) return;
      this.residencia.dispose(); this.residencia = null; this.chaveResidencia = '';
      this.cameraRig.cortar();
      await this.arena.definirTema(ambienteDaLiga(this.save.dados.liga));
      if (!this.residencia) {
        this.arena.raiz.visible = !this.emPalco;
        if (this.emPalco) { this.scene.background = null; this.scene.fog = null; }
      }
      return;
    }
    const chave = JSON.stringify([dados.liga, dados.personagem?.brasao, dados.trofeus]);
    if (this.residencia && this.chaveResidencia === chave) return this.residencia.ready;
    this.residencia?.dispose(); this.vitrine?.cavaleiro.dispose(); this.vitrine = null;
    this.justa?.dispose(); this.justa = null; this.detritos.limpar(); this.hud.esconder();
    this.arena.suspender(); this.emPalco = false; this.sombraPalco.visible = false; this.canvas.classList.remove('palco');
    this.scene.background = null; this.scene.fog = null; this.renderer.setClearColor(0x000000, 0);
    this.arena.sol.color.set('#fff1d6'); this.arena.sol.intensity = 0.8; this.arena.hemi.intensity = 0.7;
    this.residencia = new ResidenceEnvironment(dados, this.camera, this.canvas, liga => this.telas.selecionarTrofeuFisico(liga));
    this.scene.add(this.residencia.root); this.chaveResidencia = chave;
    this.arena.seguir(new THREE.Vector3(300, 2, 0));
    await this.residencia.ready;
  }

  /** Palco ligado: some a arena, o fundo do canvas fica transparente e a sombra aparece. */
  private definirModoPalco(ativo: boolean): void {
    if (this.emPalco === ativo) return;
    this.emPalco = ativo;
    this.arena.raiz.visible = !ativo;
    this.sombraPalco.visible = ativo;
    this.canvas.classList.toggle('palco', ativo);
    this.arena.aplicarAmbiente(ativo ? 'tarde' : 'dia');
    if (ativo) {
      this.scene.background = null;
      this.scene.fog = null;
      this.renderer.setClearColor(0x000000, 0);
    }
  }

  private voltarAoMenu(): void {
    // Sair no meio de um duelo avisa o amigo.
    if (this.justa?.modo.tipo === 'duelo') {
      this.duelo.aposta = 0; // desistiu no meio: a aposta fica com o amigo
      this.sala.desistir();
    }
    this.transicao++;
    void this.arena.definirTema(ambienteDaLiga(this.save.dados.liga));
    this.justa?.dispose();
    this.justa = null;
    this.detritos.limpar();
    this.hud.mostrar(null, '', '');
    this.mostrarPalco(null);
    this.cameraRig.definirModo('menu');
    this.arena.aplicarAmbiente('dia');
    this.telas.menu();
  }

  /** Feedback de impacto: hitstop, tremor, FOV, câmera lenta. Só via eventos. */
  private ligarFeedback(): void {
    this.bus.on('sinal_largada', () => this.audioControls.fechar());
    this.bus.on('charge_start', () => this.audioControls.fechar());
    const c = () => cfg().impacto;
    this.bus.on('lance_hit', (e) => {
      this.hitstop = Math.max(this.hitstop, c().hitstopMs / 1000);
      this.cameraRig.tremer(c().tremorCamera * Math.min(1.4, 0.5 + e.golpe.razao * 0.5) * (e.atacante === 'jogador' ? 1 : 0.8));
      this.cameraRig.socoFov(c().socoFov * Math.min(1, e.golpe.razao));
    });
    this.bus.on('unhorse', () => {
      this.lenta = cfg().camaraLenta.duracaoSeg;
      this.cameraRig.tremer(c().tremorDerrubada);
    });
    this.bus.on('quintain_golpe', () => this.cameraRig.tremer(c().tremorDerrubada));
    this.bus.on('passada_intro', () => this.cameraRig.cortar());
    this.bus.on('partida_fim', (e) => {
      if (this.justa?.modo.tipo === 'liga') {
        const { liga, posicao } = this.partidaLiga;
        const j = this.justa;
        this.ultimaLiga = this.save.registrarPartida(
          {
            vitoria: e.vitoria,
            empate: e.empate,
            pontosJogador: j.pontosJogador,
            pontosOponente: j.pontosOponente,
            derrubouOponente: j.derrubado.oponente,
            foiDerrubado: j.derrubado.jogador,
            golpesNoElmo: j.golpesNoElmo,
            acertos: j.acertos,
          },
          liga,
          posicao,
        );
      } else this.ultimaLiga = SEM_RESULTADO;
      // Duelo amistoso: não mexe em moedas, renome nem liga; só o placar da sala.
      if (this.justa?.modo.tipo === 'duelo') {
        // Aposta: quem vence leva as duas partes; no empate cada um pega a sua de volta.
        const a = this.duelo.aposta;
        this.save.ajustarMoedas(e.vitoria ? a * 2 : e.empate ? a : 0);
        this.duelo.saldo = e.empate ? 0 : e.vitoria ? a : -a;
        this.duelo.ultimaAposta = a;
        this.duelo.aposta = 0;
        this.sala.terminarJusta(e.vitoria, e.empate);
      }
      this.resultadoEm = 1.4;
    });
  }

  // ------------------------------------------------------------- loop

  private update(dtReal: number): void {
    this.frame += 1;
    this.sala.atualizar(dtReal);
    resizeRenderer(this.renderer, this.camera, 2);
    if (this.pausado) {
      this.aplicarCameraFoto();
      this.publicarDiagnostico();
      return;
    }

    let escala = 1;
    if (this.hitstop > 0) {
      this.hitstop -= dtReal;
      escala = 0.04;
    } else if (this.lenta > 0) {
      this.lenta -= dtReal;
      escala = cfg().camaraLenta.escala;
    }
    if (this.justa) escala = Math.min(escala, this.justa.escalaDesejada());
    const dtJogo = dtReal * escala;

    const j = this.justa;
    if (j) j.atualizar(dtJogo, dtReal);
    this.vitrine?.cavaleiro.atualizar(dtReal);
    this.palcoDuelo?.eu.atualizar(dtReal);
    this.palcoDuelo?.rival.atualizar(dtReal);
    this.physics.step(dtJogo);
    if (j) j.aposFisica();
    this.vitrine?.cavaleiro.aposFisica();
    this.palcoDuelo?.eu.aposFisica();
    this.palcoDuelo?.rival.aposFisica();
    this.detritos.atualizar(dtJogo, dtReal);

    if (this.residencia) {
      this.residencia.update(); this.residencia.animar(dtReal); this.audio.atualizar(dtReal, 0, false, { camera: this.camera });
    } else if (j) {
      j.foco(_foco);
      this.cameraRig.definirModo(this.modoCamera(j));
      this.cameraRig.atualizar(dtReal, j.jogador.conjunto, _foco);
      // Alvos da mira projetados com a câmera DESTE quadro (antes ficavam um quadro atrasados).
      this.camera.updateMatrixWorld();
      j.atualizarAlvosTela();
      this.arena.seguir(j.jogador.conjunto.position.clone().lerp(_foco, 0.5));
      this.hud.atualizar(dtReal, j);
      this.audio.atualizar(dtJogo, j.montadoVelocidade(), true, {
        camera: this.camera,
        jogador: { object: j.jogador.conjunto, speed: j.jogador.velocidade, contacts: j.jogador.cavalo.contatosCascos, mounted: j.jogador.montado },
        oponente: j.oponente ? { object: j.oponente.conjunto, speed: j.oponente.velocidade, contacts: j.oponente.cavalo.contatosCascos, mounted: j.oponente.montado } : undefined,
      });
      if (this.resultadoEm > 0) {
        this.resultadoEm -= dtReal;
        if (this.resultadoEm <= 0 && j.resultado && j.modo.tipo === 'duelo') {
          this.telas.resultadoDuelo({
            ...j.resultado, pontos: [j.pontosJogador, j.pontosOponente], rival: j.nomeRival,
            aposta: this.duelo.ultimaAposta, saldo: this.duelo.saldo, provocacao: this.duelo.provocacao, provocacaoRival: this.duelo.provocacaoRival,
          });
          this.hud.esconder();
        } else if (this.resultadoEm <= 0 && j.resultado) {
          this.telas.resultado({
            ...j.resultado,
            pontos: [j.pontosJogador, j.pontosOponente],
            treino: j.modo.tipo === 'treino',
            liga: this.partidaLiga.liga,
            posicao: this.partidaLiga.posicao,
            campeao: this.ultimaLiga.campeao,
            premio: this.ultimaLiga.premio,
            moedas: this.ultimaLiga.moedas,
            espolios: this.ultimaLiga.espolios,
            itemGanho: this.ultimaLiga.itemGanho,
          });
          this.hud.esconder();
        }
      }
    } else if (this.palcoDuelo) {
      // Câmera de lado, parada, com um balanço leve: eu à esquerda, o amigo à direita.
      const p = PALCO_DUELO;
      const x = cfg().pista.afastamentoDaBarreira + p.lado;
      this.tempoPalcoDuelo += dtReal;
      const balanco = Math.sin(this.tempoPalcoDuelo * 0.25) * 0.6;
      this.camera.position.set(x, p.altura, balanco);
      this.camera.lookAt(0, p.olhar, balanco * 0.3);
      if (this.camera.fov !== p.fov) { this.camera.fov = p.fov; this.camera.updateProjectionMatrix(); }
      this.arena.seguir(_foco.set(0, 0, 0));
      this.audio.atualizar(dtReal, 0, false, { camera: this.camera });
    } else if (this.vitrine) {
      this.cameraRig.definirModo('palco');
      this.vitrine.cavaleiro.ragdoll.posicaoParte(this.cameraRig.enquadramento === 'cabeca' ? 'cabeca' : 'tronco', _foco);
      this.cameraRig.atualizar(dtReal, this.vitrine.cavaleiro.conjunto, _foco);
      this.arena.seguir(_foco.clone().setY(0));
      this.audio.atualizar(dtReal, 0, false, { camera: this.camera });
    } else {
      this.cameraRig.definirModo('menu');
      this.cameraRig.alturaMenu = this.arena.perfil.id === 'COLOSSEUM' ? 27 : 13;
      this.cameraRig.atualizar(dtReal, null, _foco.set(0, 3, -10));
      this.arena.seguir(_foco.set(0, 0, -18));
      this.audio.atualizar(dtReal, 0, false, { camera: this.camera });
    }
    this.aplicarCameraFoto();
    this.scene.environmentIntensity = this.emPalco ? 0.55 : this.residencia ? 0.15 : 0.28;
    this.renderer.toneMappingExposure = this.residencia ? 0.8 : this.arena.exposicao;
    this.publicarDiagnostico();
  }

  /** Só para capturas de revisão: câmera fixa relativa ao cavaleiro do jogador. */
  private aplicarCameraFoto(): void {
    const j = this.justa;
    const alvo = this.cameraFoto?.lado === 'oponente' ? j?.oponente : j?.jogador;
    if (!this.cameraFoto || !alvo) return;
    const conjunto = alvo.conjunto;
    conjunto.updateMatrixWorld(true);
    this.camera.position.copy(conjunto.localToWorld(_fotoPos.fromArray(this.cameraFoto.offset)));
    alvo.ragdoll.posicaoParte('tronco', _fotoAlvo);
    this.camera.lookAt(_fotoAlvo);
    this.camera.fov = 30;
    this.camera.updateProjectionMatrix();
  }

  private modoCamera(j: Justa): ModoCamera {
    const caiu = j.derrubado.jogador || j.derrubado.oponente;
    if (caiu) return 'queda';
    switch (j.estado) {
      case 'mira':
        return 'mira';
      case 'apos':
      case 'resultadoPassada':
        return 'carga';
      case 'fim':
        return 'resultado';
      default:
        return 'carga';
    }
  }

  private render(): void {
    if (this.interfaceIlustrada) return;
    if (this.arena.raiz.visible) this.arena.atualizarCenario(performance.now() / 1000);
    this.renderer.render(this.scene, this.camera);
  }

  // ------------------------------------------------------------- testes

  private instalarGanchosDeTeste(): void {
    window.__THREE_GAME_TEST_HOOKS__ = {
      seed: (valor: number) => {
        this.rng = createSeededRandom(valor);
      },
      setState: (nome: string) => {
        if (nome === 'menu') this.voltarAoMenu();
        else if (nome === 'treino') return this.iniciarTreino().then(() => ({ state: nome }));
        else if (nome.startsWith('liga')) {
          // 'liga' = 1º oponente da liga 1; 'liga:N' = N-ésimo oponente contando todas as ligas
          // (liga N÷8, posição N%8); 'liga:L:P' = liga L, posição P. Promessa até o corpo carregar.
          const [, a = '0', b] = nome.split(':');
          const liga = b === undefined ? Math.floor(Number(a) / OPONENTES_POR_LIGA) : Number(a);
          const posicao = b === undefined ? Number(a) % OPONENTES_POR_LIGA : Number(b);
          return this.iniciarLiga(liga, posicao, 'nenhum').then(() => ({ state: nome }));
        }
        else throw new Error(`Estado de teste desconhecido: ${nome}`);
        this.render();
        this.publicarDiagnostico();
        return { state: nome };
      },
      setPausedForScreenshot: (p: boolean) => {
        this.pausado = p;
      },
      setReducedMotion: () => {},
      hideDebugUi: (h: boolean) => this.debug.setHidden(h),
      tocar: () => this.input.injetar({ x: null, y: null, origem: 'teclado' }),
      derrubar: (lado: 'jogador' | 'oponente') => this.justa?.forcarDerrubada(lado),
      cameraArena: (posicao, alvo) => {
        this.pausado = true;
        this.cameraFoto = null;
        this.camera.position.fromArray(posicao);
        this.camera.lookAt(new THREE.Vector3(...alvo));
        this.camera.fov = 48; this.camera.updateProjectionMatrix();
        this.arena.seguir(new THREE.Vector3(...alvo));
      },
      ambienteArena: async (tema) => {
        await this.arena.definirTema(ARENA_PROFILES[tema]);
        this.arena.aplicarAmbiente('dia'); this.renderer.toneMappingExposure = this.arena.exposicao;
        this.render(); this.publicarDiagnostico();
      },
      alvosResidencia: () => (this.residencia?.trophies ?? []).map(modelo => {
        const ponto = modelo.getWorldPosition(new THREE.Vector3()); ponto.y += 0.08; ponto.project(this.camera);
        return { liga: modelo.userData.liga as number, x: (ponto.x + 1) / 2 * this.canvas.clientWidth, y: (1 - ponto.y) / 2 * this.canvas.clientHeight, visivel: ponto.z < 1 && Math.abs(ponto.x) < 1 && Math.abs(ponto.y) < 1 };
      }),
      cameraFoto: (offset: [number, number, number] | null, lado: 'jogador' | 'oponente' = 'jogador') => {
        this.cameraFoto = offset ? { offset, lado } : null;
      },
    };
  }

  private publicarDiagnostico(): void {
    const info = this.renderer.info;
    const j = this.justa;
    window.__THREE_GAME_DIAGNOSTICS__ = {
      frame: this.frame,
      estado: j?.estado ?? 'menu',
      modo: j?.modo.tipo ?? null,
      passada: j?.passada ?? 0,
      velocidadeKmh: j?.velocidadeKmh ?? 0,
      medidor: j?.medidor ?? 0,
      miraProgresso: j?.mira.progresso ?? 0,
      ultimoGolpe: j?.ultimoGolpeJogador
        ? { zona: j.ultimoGolpeJogador.zona, qualidade: j.ultimoGolpeJogador.qualidade, razao: j.ultimoGolpeJogador.razao, derrubou: j.ultimoGolpeJogador.derrubou }
        : null,
      ultimoGolpeOponente: j?.ultimoGolpeOponente
        ? { zona: j.ultimoGolpeOponente.zona, qualidade: j.ultimoGolpeOponente.qualidade, razao: j.ultimoGolpeOponente.razao, derrubou: j.ultimoGolpeOponente.derrubou }
        : null,
      pontos: [j?.pontosJogador ?? 0, j?.pontosOponente ?? 0],
      derrubado: j ? { ...j.derrubado } : { jogador: false, oponente: false },
      jogadorMontado: j?.jogador.montado ?? true,
      alturaTroncoJogador: j ? j.jogador.ragdoll.posicaoParte('tronco', new THREE.Vector3()).y : 0,
      escalaTempo: this.hitstop > 0 ? 0.04 : this.lenta > 0 ? cfg().camaraLenta.escala : (j?.escalaDesejada() ?? 1),
      moedas: this.save.dados.moedas,
      vitrine: this.vitrine !== null,
      arena: { ...this.arena.estatisticas, tema: this.arena.perfil.id },
      residencia: this.residencia ? { nivel: this.residencia.level, capacidade: this.residencia.capacity, expostos: this.residencia.trophies.length } : null,
      audio: this.audio.diagnostico(),
      renderer: {
        calls: this.interfaceIlustrada ? 0 : info.render.calls,
        triangles: this.interfaceIlustrada ? 0 : info.render.triangles,
        geometries: info.memory.geometries,
        textures: info.memory.textures,
      },
      canvas: {
        clientWidth: this.canvas.clientWidth,
        clientHeight: this.canvas.clientHeight,
        width: this.canvas.width,
        height: this.canvas.height,
        dpr: Math.min(window.devicePixelRatio || 1, 2),
      },
    };
  }
}

/** Visual do cavaleiro do jogador: itens equipados + brasão e corpo do personagem. */
function visualJogador(eq: Record<Slot, string>, p: Personagem | null): VisualCavaleiro {
  const ref = (s: Slot) => item(eq[s]).modelo;
  return {
    corpo: CORPO_JOGADOR,
    cabeca: p?.aparencia.cabeca,
    elmoDaLoja: true,
    elmoDeCorpo: item(eq.elmo).elmoDeCorpo,
    proporcao: p ? { altura: p.aparencia.altura, largura: p.aparencia.largura } : undefined,
    cavalo: ref('cavalo'),
    lanca: ref('lanca'),
    armadura: ref('armadura'),
    elmo: ref('elmo'),
    escudo: ref('escudo'),
    heraldica: p?.brasao ?? HERALDICA_JOGADOR,
  };
}
