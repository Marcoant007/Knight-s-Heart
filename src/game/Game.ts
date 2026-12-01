import * as THREE from 'three';
import { carregarBalanceamento, cfg } from '../config/balanceamento';
import { EventBus, type GameEvents } from '../core/Events';
import { Loop } from '../core/Loop';
import { createRenderer, resizeRenderer } from '../core/Renderer';
import { cavaloGlb, CORPO_JOGADOR, ELMO_DO_CORPO, HERALDICA_JOGADOR, item, ITENS, type ModeloRef, type Slot } from '../data/equipamentos';
import { LIGA } from '../data/oponentes';
import { Cavaleiro, type VisualCavaleiro } from '../entities/Cavaleiro';
import { Assets, carregarGlb, precarregar } from '../assets/Assets';
import { ESTATUAS } from '../data/cenario';
import { CORPOS } from '../data/corpos';
import { AudioSystem } from '../systems/AudioSystem';
import { CameraRig, type ModoCamera } from '../systems/CameraRig';
import { DebugTools } from '../systems/DebugTools';
import { Detritos } from '../systems/Detritos';
import { Input } from '../systems/Input';
import { iniciarRapier, Physics } from '../systems/Physics';
import { Save } from '../systems/Save';
import { Hud } from '../ui/Hud';
import { Telas } from '../ui/Telas';
import { createSeededRandom } from '../utils/random';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Arena, BARREIRA } from '../world/Arena';
import { Justa, type ConfigCavaleiro, type ModoJusta, type Projetor } from './Justa';
import type { Impulso } from './rules';

/** Onde o cavaleiro da vitrine (loja) fica: entre o fim da pista e a galeria. */
const VITRINE = { x: 3.2, z: -49, rotY: 0.35 };
const COMPRIMENTO_PISTA = 100;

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
  private readonly cameraRig: CameraRig;
  private readonly input: Input;
  private readonly save = new Save();
  private readonly telas: Telas;
  private readonly hud: Hud;
  private readonly debug: DebugTools;
  private justa: Justa | null = null;
  private indiceLiga = 0;
  private rng = createSeededRandom(Date.now() & 0xffff);
  private hitstop = 0;
  private lenta = 0;
  private resultadoEm = -1;
  private frame = 0;
  private pausado = false;
  private cameraFoto: { offset: [number, number, number]; lado: 'jogador' | 'oponente' } | null = null;
  private readonly projetor: Projetor;
  private vitrine: { cavaleiro: Cavaleiro; chave: string } | null = null;

  /** Carrega config e física antes de montar o jogo. */
  static async criar(canvas: HTMLCanvasElement, ui: HTMLElement): Promise<Game> {
    await Promise.all([carregarBalanceamento(), iniciarRapier()]);
    // Itens da loja + corpo do jogador antes de abrir; corpos dos oponentes
    // continuam baixando em segundo plano (e são esperados ao entrar na justa).
    await precarregar([...ITENS.map((i) => i.modelo), refCorpo(CORPO_JOGADOR)]);
    void precarregar(Object.keys(CORPOS).map(refCorpo));
    return new Game(canvas, ui);
  }

  private constructor(
    private readonly canvas: HTMLCanvasElement,
    ui: HTMLElement,
  ) {
    this.renderer = createRenderer(canvas);
    // Mapa de ambiente para o metal refletir algo (sem ele, aço fica preto).
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    pmrem.dispose();
    this.physics = new Physics(COMPRIMENTO_PISTA);
    this.physics.adicionarBarreira(BARREIRA.altura, BARREIRA.espessura, COMPRIMENTO_PISTA);
    this.arena = new Arena(this.scene, COMPRIMENTO_PISTA);
    // Estátuas da galeria chegam em segundo plano (o menu abre sem esperar por elas).
    ESTATUAS.forEach((e, i) => {
      carregarGlb(e.caminho)
        .then(() => this.arena.colocarEstatua(i, Assets.estatua(e.caminho)))
        .catch((erro) => console.warn('[galeria]', e.caminho, erro));
    });
    this.detritos = new Detritos(this.physics, this.scene, this.bus);
    this.audio = new AudioSystem(this.bus);
    this.cameraRig = new CameraRig(this.camera);
    this.input = new Input(canvas);
    this.hud = new Hud(ui, this.bus);
    this.hud.onSair = () => this.voltarAoMenu();
    this.telas = new Telas(ui, this.save, {
      jogarLiga: (i, impulso) => void this.iniciarLiga(i, impulso),
      treinar: () => this.iniciar({ tipo: 'treino' }, 'nenhum', -1),
      aoComprar: (id) => this.save.comprar(id, this.bus),
      aoEquipar: (id) => this.save.equipar(id, this.bus),
      vitrine: (eq) => this.mostrarVitrine(eq),
    });
    this.debug = new DebugTools({
      derrubarJogador: () => this.justa?.forcarDerrubada('jogador'),
      derrubarOponente: () => this.justa?.forcarDerrubada('oponente'),
      treino: () => this.iniciar({ tipo: 'treino' }, 'nenhum', -1),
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

    this.ligarFeedback();
    resizeRenderer(this.renderer, this.camera, 2);
    this.telas.menu();
    this.instalarGanchosDeTeste();
  }

  start(): void {
    this.loop.start();
  }

  dispose(): void {
    this.loop.stop();
    this.justa?.dispose();
    this.detritos.dispose();
    this.audio.dispose();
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
  private async iniciarLiga(i: number, impulso: Impulso): Promise<void> {
    const corpo = LIGA[i].corpo;
    if (corpo) await precarregar([refCorpo(corpo)]).catch((e) => console.warn('[corpo]', e));
    this.iniciar({ tipo: 'liga', oponente: LIGA[i], nivel: i }, impulso, i);
  }

  private iniciar(modo: ModoJusta, impulso: Impulso, indice: number): void {
    this.mostrarVitrine(null);
    this.justa?.dispose();
    this.detritos.limpar();
    this.hitstop = 0;
    this.lenta = 0;
    this.resultadoEm = -1;
    this.indiceLiga = indice;
    this.arena.aplicarAmbiente(modo.tipo === 'liga' ? modo.oponente.ambiente : 'dia');

    const jogador: ConfigCavaleiro = { stats: this.save.stats, impulso, visual: visualJogador(this.save.dados.equipado) };
    let oponente: ConfigCavaleiro | null = null;
    if (modo.tipo === 'liga') {
      const op = modo.oponente;
      const v = Math.min(3, Math.floor(modo.nivel / 1.5));
      const ph = (cor: string, detalhe: string): ModeloRef => ({ tipo: 'placeholder', cor, detalhe, variante: v });
      const visual: VisualCavaleiro = {
        corpo: op.corpo,
        cavalo: cavaloGlb(op.corCavalo),
        lanca: ph(op.heraldica.secundaria, op.heraldica.primaria),
        armadura: ph(v >= 2 ? '#b8bec4' : '#8f9499', op.heraldica.primaria),
        elmo: ph(v >= 2 ? '#c3c8cd' : '#8f9499', op.heraldica.secundaria),
        escudo: ph(op.heraldica.primaria, op.heraldica.secundaria),
        heraldica: op.heraldica,
      };
      oponente = { stats: op.stats, impulso: 'nenhum', visual };
    }
    this.justa = new Justa(this.physics, this.scene, this.bus, this.rng, this.input, this.projetor, modo, jogador, oponente);
    this.telas.esconder();
    this.hud.mostrar(this.justa, modo.tipo === 'liga' ? modo.oponente.nome : 'Quintain');
    this.cameraRig.definirModo('carga');
    this.cameraRig.cortar();
    this.canvas.focus({ preventScroll: true });
  }

  /**
   * Cavaleiro da loja: o do jogador, montado e parado diante da galeria, com
   * os itens equipados (ou o que está sendo provado). `null` some com ele.
   */
  private mostrarVitrine(eq: Record<Slot, string> | null): void {
    const chave = eq ? JSON.stringify(eq) : '';
    if (this.vitrine?.chave === chave) return;
    this.vitrine?.cavaleiro.dispose();
    this.vitrine = null;
    if (!eq) return;
    if (this.justa) {
      // Loja aberta pela tela de resultado: encerra a justa que acabou.
      this.justa.dispose();
      this.justa = null;
      this.detritos.limpar();
      this.hud.mostrar(null, '');
      this.arena.aplicarAmbiente('dia');
    }
    const c = cfg();
    const cavaleiro = new Cavaleiro(this.physics, this.scene, visualJogador(eq), 'jogador', VITRINE.x, () => c.cavalo.passadaMetros, c.pista.comprimentoLanca, c.pista.empunhaduraLanca);
    cavaleiro.conjunto.rotation.y = VITRINE.rotY;
    cavaleiro.reiniciar(VITRINE.z);
    this.vitrine = { cavaleiro, chave };
  }

  private voltarAoMenu(): void {
    this.justa?.dispose();
    this.justa = null;
    this.detritos.limpar();
    this.hud.mostrar(null, '');
    this.cameraRig.definirModo('menu');
    this.arena.aplicarAmbiente('dia');
    this.telas.menu();
  }

  /** Feedback de impacto: hitstop, tremor, FOV, câmera lenta. Só via eventos. */
  private ligarFeedback(): void {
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
      if (this.justa?.modo.tipo === 'liga') this.save.registrarPartida(e.vitoria, e.moedas, this.indiceLiga);
      this.resultadoEm = 1.4;
    });
  }

  // ------------------------------------------------------------- loop

  private update(dtReal: number): void {
    this.frame += 1;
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
    this.physics.step(dtJogo);
    if (j) j.aposFisica();
    this.vitrine?.cavaleiro.aposFisica();
    this.detritos.atualizar(dtJogo, dtReal);

    if (j) {
      j.foco(_foco);
      this.cameraRig.definirModo(this.modoCamera(j));
      this.cameraRig.atualizar(dtReal, j.jogador.conjunto, _foco);
      // Alvos da mira projetados com a câmera DESTE quadro (antes ficavam um quadro atrasados).
      this.camera.updateMatrixWorld();
      j.atualizarAlvosTela();
      this.arena.seguir(j.jogador.conjunto.position.clone().lerp(_foco, 0.5));
      this.hud.atualizar(dtReal, j);
      this.audio.atualizar(dtReal, j.montadoVelocidade(), true);
      if (this.resultadoEm > 0) {
        this.resultadoEm -= dtReal;
        if (this.resultadoEm <= 0 && j.resultado) {
          this.telas.resultado({
            ...j.resultado,
            pontos: [j.pontosJogador, j.pontosOponente],
            treino: j.modo.tipo === 'treino',
            indice: this.indiceLiga,
          });
          this.hud.esconder();
        }
      }
    } else if (this.vitrine) {
      this.cameraRig.definirModo('loja');
      this.vitrine.cavaleiro.ragdoll.posicaoParte('tronco', _foco);
      this.cameraRig.atualizar(dtReal, null, _foco);
      this.arena.seguir(_foco.clone().setY(0));
      this.audio.atualizar(dtReal, 0, false);
    } else {
      this.cameraRig.definirModo('menu');
      this.cameraRig.atualizar(dtReal, null, _foco.copy(this.arena.centroGaleria));
      this.arena.seguir(_foco.set(0, 0, this.arena.centroGaleria.z));
      this.audio.atualizar(dtReal, 0, false);
    }
    this.aplicarCameraFoto();
    this.renderer.toneMappingExposure = this.arena.exposicao;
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
        else if (nome === 'treino') this.iniciar({ tipo: 'treino' }, 'nenhum', -1);
        else if (nome.startsWith('liga')) {
          // 'liga' ou 'liga:3' (índice do oponente); devolve promessa até o corpo carregar
          return this.iniciarLiga(Number(nome.split(':')[1] ?? 0), 'nenhum').then(() => ({ state: nome }));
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
      pontos: [j?.pontosJogador ?? 0, j?.pontosOponente ?? 0],
      derrubado: j ? { ...j.derrubado } : { jogador: false, oponente: false },
      jogadorMontado: j?.jogador.montado ?? true,
      alturaTroncoJogador: j ? j.jogador.ragdoll.posicaoParte('tronco', new THREE.Vector3()).y : 0,
      escalaTempo: this.hitstop > 0 ? 0.04 : this.lenta > 0 ? cfg().camaraLenta.escala : (j?.escalaDesejada() ?? 1),
      moedas: this.save.dados.moedas,
      vitrine: this.vitrine !== null,
      renderer: {
        calls: info.render.calls,
        triangles: info.render.triangles,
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

/** Visual do cavaleiro do jogador a partir dos itens equipados. */
function visualJogador(eq: Record<Slot, string>): VisualCavaleiro {
  const ref = (s: Slot) => item(eq[s]).modelo;
  return {
    corpo: CORPO_JOGADOR,
    elmoDaLoja: eq.elmo !== ELMO_DO_CORPO,
    cavalo: ref('cavalo'),
    lanca: ref('lanca'),
    armadura: ref('armadura'),
    elmo: ref('elmo'),
    escudo: ref('escudo'),
    heraldica: HERALDICA_JOGADOR,
  };
}
