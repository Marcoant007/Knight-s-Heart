import { EQUIPAMENTO_INICIAL, fichaDoEquipamento, item, SLOTS, type Slot, type Stats } from '../data/equipamentos';
import { TOTAL_LIGAS } from '../data/ligas';
import { PERSONAGEM_PADRAO, validarPersonagem } from '../data/personagem';
import { IMPULSOS, type Impulso } from '../game/rules';
import { PROVOCACAO_MAX, VERSAO_PROTOCOLO, type CanalDuelo, type MsgJusta, type MsgSala, type PerfilDuelo } from './protocolo';
import { conectar, FalhaRede, hospedar, type Anfitriao, type Transporte } from './Transporte';

export type EstadoSala = 'ocioso' | 'criando' | 'aguardando' | 'conectando' | 'conectado';

/** O rival já validado: atributos recalculados aqui a partir dos itens dele. */
export type Rival = PerfilDuelo & { nome: string; stats: Stats; pesoLanca: number };

export type InicioDuelo = {
  rival: Rival;
  impulso: Impulso;
  impulsoRival: Impulso;
  canal: CanalDuelo;
  /** Moedas que cada um põe na justa (0 = na brotheragem). */
  aposta: number;
  /** Mensagens de vitória desta justa (vazias = nenhuma). */
  provocacao: string;
  provocacaoRival: string;
};

/** Valores de aposta oferecidos ao anfitrião (além de "tudo"). */
export const VALORES_APOSTA = [50, 100, 250, 500, 1000];

/** Sem uma mensagem por este tempo, o amigo caiu (o WebRTC às vezes demora a avisar). */
const SILENCIO_MAX_MS = 10000;
const PING_MS = 2000;
const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

const MENSAGENS_ERRO: Record<string, string> = {
  'codigo-em-uso': 'Esse código já está em uso. Tente criar a sala de novo.',
  'sala-nao-encontrada': 'Sala não encontrada. Confira o código com seu amigo.',
  'sem-rede': 'Não foi possível falar com o servidor de duelos. Verifique a internet.',
  'tempo-esgotado': 'A conexão demorou demais. Tente de novo.',
  versao: 'Vocês estão em versões diferentes do jogo. Os dois precisam recarregar a página.',
};

export function novoCodigo(): string {
  let s = '';
  for (let i = 0; i < 5; i += 1) s += LETRAS[Math.floor(Math.random() * LETRAS.length)];
  return s;
}

export function normalizarCodigo(bruto: string): string {
  return bruto.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
}

/**
 * Sala de duelo entre dois amigos: conexão, perfil de cada um, escolha de
 * impulso e "pronto". Quando os dois estão prontos, chama `aoComecar` dos dois
 * lados; durante a justa, repassa as mensagens dela (`CanalDuelo`).
 */
export class SalaDuelo implements CanalDuelo {
  estado: EstadoSala = 'ocioso';
  codigo = '';
  anfitriao = false;
  erro = '';
  rival: Rival | null = null;
  /** Impulso escolhido por cada um quando está pronto (null = ainda escolhendo). */
  meuPronto: Impulso | null = null;
  rivalPronto: Impulso | null = null;
  /** Placar dos duelos desta sala (para a revanche). */
  placar = { eu: 0, rival: 0 };
  emJusta = false;
  /** Quanto vale a próxima justa (o anfitrião escolhe; 0 = na brotheragem). */
  aposta = 0;
  /** Mensagem de vitória que o amigo mandou com o "pronto" dele. */
  provocacaoRival = '';
  /** Moedas na minha bolsa agora (o jogo liga isto ao save). */
  minhasMoedas: () => number = () => this.perfil?.moedas ?? 0;

  aoComecar: ((inicio: InicioDuelo) => void) | null = null;
  /** O amigo saiu ou a conexão caiu. desistiu = ele largou a justa no meio (perde a aposta). */
  aoPerder: ((motivo: string, desistiu: boolean) => void) | null = null;

  private transporte: Transporte | null = null;
  private salaAberta: Anfitriao | null = null;
  private perfil: PerfilDuelo | null = null;
  private filaJusta: MsgJusta[] = [];
  private readonly ouvintes = new Set<() => void>();
  private ultimaMensagem = 0;
  private relogio = 0;
  private tentativa = 0;
  private duelos = 0;
  private minhaProvocacao = '';
  /** Aposta da justa em andamento. */
  private apostaJusta = 0;

  /** Avisa quando algo da sala muda (a tela redesenha). */
  ouvir(f: () => void): () => void {
    this.ouvintes.add(f);
    return () => this.ouvintes.delete(f);
  }

  async criar(perfil: PerfilDuelo): Promise<void> {
    this.sair(false);
    const tentativa = ++this.tentativa;
    this.perfil = perfil;
    this.anfitriao = true;
    this.mudar('criando');
    for (let i = 0; i < 3; i += 1) {
      const codigo = novoCodigo();
      try {
        const sala = await hospedar(codigo, (t) => this.ligar(t));
        if (tentativa !== this.tentativa) { sala.cancelar(); return; }
        this.salaAberta = sala;
        this.codigo = codigo;
        if (this.estado === 'criando') this.mudar('aguardando');
        return;
      } catch (e) {
        if (tentativa !== this.tentativa) return;
        if (e instanceof FalhaRede && e.tipo === 'codigo-em-uso') continue;
        return this.falhar(e);
      }
    }
    this.falhar(new FalhaRede('codigo-em-uso'));
  }

  async entrar(codigo: string, perfil: PerfilDuelo): Promise<void> {
    this.sair(false);
    const tentativa = ++this.tentativa;
    this.perfil = perfil;
    this.anfitriao = false;
    this.codigo = normalizarCodigo(codigo);
    this.mudar('conectando');
    try {
      const t = await conectar(this.codigo);
      if (tentativa !== this.tentativa) { t.fechar(); return; }
      this.ligar(t);
    } catch (e) {
      if (tentativa === this.tentativa) this.falhar(e);
    }
  }

  /**
   * Marca pronto com este impulso (null = voltei a escolher). `provocacao` = a
   * mensagem que o amigo vê se eu vencer. Sem moedas para a aposta, não fica pronto.
   */
  pronto(impulso: Impulso | null, provocacao = this.minhaProvocacao): void {
    if (this.estado !== 'conectado' || this.emJusta) return;
    if (impulso !== null && this.minhasMoedas() < this.aposta) return;
    this.meuPronto = impulso;
    this.minhaProvocacao = limparProvocacao(provocacao);
    this.mandar({ t: 'pronto', impulso, aposta: this.aposta, provocacao: this.minhaProvocacao });
    this.avisar();
    this.talvezComecar();
  }

  /** O mais alto que dá para apostar: o que o mais pobre dos dois tem. */
  get apostaMaxima(): number {
    return Math.max(0, Math.min(this.minhasMoedas(), this.rival?.moedas ?? 0));
  }

  /** Anfitrião: muda quanto vale a próxima justa (0 = na brotheragem). Os dois voltam a confirmar. */
  definirAposta(valor: number): void {
    if (!this.anfitriao || this.estado !== 'conectado' || this.emJusta) return;
    const novo = Math.min(this.apostaMaxima, Math.max(0, Math.floor(valor) || 0));
    if (novo === this.aposta) return;
    this.aposta = novo;
    this.meuPronto = null;
    this.rivalPronto = null;
    this.mandar({ t: 'aposta', valor: novo });
    this.avisar();
  }

  /** Largo a justa no meio: o amigo leva a aposta. */
  desistir(): void {
    if (this.emJusta) this.mandar({ t: 'desisto' });
    this.sair(false);
  }

  /** Sai da sala e avisa o amigo. `avisar` = redesenhar a tela. */
  sair(avisar = true): void {
    this.tentativa += 1;
    this.mandar({ t: 'tchau' });
    this.desligar();
    this.estado = 'ocioso';
    this.erro = '';
    this.codigo = '';
    this.placar = { eu: 0, rival: 0 };
    if (avisar) this.avisar();
  }

  /** Fim de uma justa: os dois voltam a escolher impulso (revanche). */
  terminarJusta(vitoria: boolean, empate: boolean): void {
    this.emJusta = false;
    this.filaJusta = [];
    this.meuPronto = null;
    this.rivalPronto = null;
    if (!empate) {
      if (vitoria) this.placar.eu += 1;
      else this.placar.rival += 1;
      // A bolsa do amigo muda igual à minha, ao contrário (para o limite da próxima aposta).
      if (this.rival) this.rival.moedas = Math.max(0, this.rival.moedas + (vitoria ? -this.apostaJusta : this.apostaJusta));
    }
    this.apostaJusta = 0;
    // Se a bolsa de alguém não cobre mais a aposta, o anfitrião baixa para o que dá.
    if (this.anfitriao && this.aposta > this.apostaMaxima) {
      this.aposta = this.apostaMaxima;
      this.mandar({ t: 'aposta', valor: this.aposta });
    }
  }

  /** Chamado a cada quadro pelo jogo: mantém a conexão viva e detecta queda. */
  atualizar(dtReal: number): void {
    if (this.estado !== 'conectado') return;
    this.relogio += dtReal * 1000;
    if (this.relogio >= PING_MS) {
      this.relogio = 0;
      this.mandar({ t: 'ping' });
    }
    if (performance.now() - this.ultimaMensagem > SILENCIO_MAX_MS) this.perder('A conexão com seu amigo caiu.');
  }

  // ------------------------------------------------------------ CanalDuelo (a justa)

  enviar(m: MsgJusta): void {
    this.mandar({ t: 'justa', m });
  }

  receber(): MsgJusta[] {
    const fila = this.filaJusta;
    this.filaJusta = [];
    return fila;
  }

  // ------------------------------------------------------------ interno

  private ligar(t: Transporte): void {
    this.salaAberta = null;
    this.transporte = t;
    this.ultimaMensagem = performance.now();
    t.aoReceber((d) => this.aoMensagem(d));
    t.aoFechar(() => { if (this.transporte === t) this.perder('Seu amigo saiu do duelo.'); });
    this.mandar({ t: 'ola', versao: VERSAO_PROTOCOLO, perfil: { ...this.perfil!, moedas: this.minhasMoedas() } });
  }

  private aoMensagem(bruto: unknown): void {
    this.ultimaMensagem = performance.now();
    const m = bruto as MsgSala;
    if (!m || typeof m !== 'object' || typeof m.t !== 'string') return;
    switch (m.t) {
      case 'ola': {
        if (m.versao !== VERSAO_PROTOCOLO) {
          this.erro = MENSAGENS_ERRO.versao;
          this.desligar();
          this.mudar('ocioso');
          return;
        }
        this.rival = validarRival(m.perfil);
        this.meuPronto = null;
        this.rivalPronto = null;
        this.provocacaoRival = '';
        // A sala começa na brotheragem; o anfitrião confirma para o convidado.
        this.aposta = 0;
        if (this.anfitriao) this.mandar({ t: 'aposta', valor: 0 });
        this.mudar('conectado');
        return;
      }
      case 'pronto':
        // Um "pronto" para uma aposta que já mudou não vale: o amigo vai confirmar de novo.
        if (this.anfitriao && m.aposta !== this.aposta) return;
        this.rivalPronto = m.impulso === null ? null : impulsoValido(m.impulso);
        this.provocacaoRival = limparProvocacao(m.provocacao);
        this.avisar();
        this.talvezComecar();
        return;
      case 'aposta':
        if (this.anfitriao || this.emJusta) return;
        this.aposta = Math.max(0, Math.floor(Number(m.valor)) || 0);
        this.meuPronto = null;
        this.rivalPronto = null;
        this.avisar();
        return;
      case 'comecar':
        if (this.anfitriao) return;
        this.aposta = Math.max(0, Math.floor(Number(m.aposta)) || 0);
        this.comecar();
        return;
      case 'desisto':
        if (this.emJusta) this.perder('Seu amigo desistiu do duelo.', true);
        return;
      case 'tchau':
        this.perder('Seu amigo saiu do duelo.');
        return;
      case 'justa':
        if (this.emJusta && m.m && typeof m.m === 'object') this.filaJusta.push(m.m);
        return;
      case 'ping':
        return;
    }
  }

  private talvezComecar(): void {
    if (!this.anfitriao || this.emJusta || this.meuPronto === null || this.rivalPronto === null) return;
    this.mandar({ t: 'comecar', duelo: ++this.duelos, aposta: this.aposta });
    this.comecar();
  }

  private comecar(): void {
    if (!this.rival || this.meuPronto === null || this.rivalPronto === null) return;
    this.emJusta = true;
    this.filaJusta = [];
    this.apostaJusta = this.aposta;
    this.aoComecar?.({
      rival: this.rival, impulso: this.meuPronto, impulsoRival: this.rivalPronto, canal: this,
      aposta: this.aposta, provocacao: this.minhaProvocacao, provocacaoRival: this.provocacaoRival,
    });
    this.avisar();
  }

  private perder(motivo: string, desistiu = false): void {
    const estava = this.estado === 'conectado';
    this.desligar();
    this.estado = 'ocioso';
    this.erro = motivo;
    this.emJusta = false;
    this.avisar();
    if (estava) this.aoPerder?.(motivo, desistiu);
  }

  private falhar(e: unknown): void {
    console.warn('[duelo]', e);
    this.desligar();
    this.estado = 'ocioso';
    this.erro = e instanceof FalhaRede ? MENSAGENS_ERRO[e.tipo] : MENSAGENS_ERRO['sem-rede'];
    this.avisar();
  }

  private desligar(): void {
    this.salaAberta?.cancelar();
    this.salaAberta = null;
    const t = this.transporte;
    this.transporte = null;
    t?.fechar();
    this.rival = null;
    this.meuPronto = null;
    this.rivalPronto = null;
    this.aposta = 0;
    this.apostaJusta = 0;
    this.provocacaoRival = '';
    this.emJusta = false;
    this.filaJusta = [];
  }

  private mandar(m: MsgSala): void {
    this.transporte?.enviar(m);
  }

  private mudar(estado: EstadoSala): void {
    this.estado = estado;
    if (estado !== 'ocioso') this.erro = '';
    this.avisar();
  }

  private avisar(): void {
    for (const f of this.ouvintes) f();
  }
}

/** Texto livre do amigo: só uma linha curta (a tela ainda escapa o HTML). */
export function limparProvocacao(bruto: unknown): string {
  return typeof bruto === 'string' ? bruto.replace(/\s+/g, ' ').trim().slice(0, PROVOCACAO_MAX) : '';
}

function impulsoValido(i: unknown): Impulso {
  return IMPULSOS.includes(i as never) ? (i as Impulso) : 'nenhum';
}

function existe(id: unknown, slot: Slot): boolean {
  if (typeof id !== 'string') return false;
  try { return item(id).slot === slot; } catch { return false; }
}

/** Nada do que o amigo manda é usado sem conferir: itens desconhecidos viram os iniciais. */
export function validarRival(bruto: unknown): Rival {
  const p = (bruto ?? {}) as Partial<PerfilDuelo>;
  const personagem = validarPersonagem(p.personagem) ?? PERSONAGEM_PADRAO;
  const equipado = {} as Record<Slot, string>;
  for (const s of SLOTS) {
    const id = (p.equipado as Record<string, unknown> | undefined)?.[s];
    equipado[s] = existe(id, s) ? (id as string) : EQUIPAMENTO_INICIAL[s];
  }
  const ficha = fichaDoEquipamento(equipado);
  const moedas = Number.isFinite(p.moedas) ? Math.max(0, Math.floor(p.moedas!)) : 0;
  // Troféus: só ligas que existem, sem repetir.
  const trofeus = [...new Set((Array.isArray(p.trofeus) ? p.trofeus : [])
    .filter((l): l is number => Number.isInteger(l) && l >= 0 && l < TOTAL_LIGAS))].sort((a, b) => a - b);
  return { personagem, equipado, moedas, trofeus, nome: personagem.nome || 'Cavaleiro', stats: ficha.stats, pesoLanca: ficha.pesoLanca };
}
