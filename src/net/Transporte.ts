import type { DataConnection, Peer as TipoPeer } from 'peerjs';

/**
 * Tubo de mensagens entre dois navegadores. A sala de duelo não sabe se é
 * WebRTC (PeerJS, entre computadores) ou BroadcastChannel (duas abas do mesmo
 * navegador, para testar sem internet: `?dueloLocal`).
 */
export interface Transporte {
  enviar(dados: unknown): void;
  aoReceber(f: (dados: unknown) => void): void;
  aoFechar(f: () => void): void;
  fechar(): void;
}

export interface Anfitriao {
  /** Fecha a sala (para de aceitar o amigo). */
  cancelar(): void;
}

export type ErroRede = 'codigo-em-uso' | 'sala-nao-encontrada' | 'sem-rede' | 'tempo-esgotado';

export class FalhaRede extends Error {
  constructor(readonly tipo: ErroRede, detalhe = '') {
    super(`${tipo}${detalhe ? `: ${detalhe}` : ''}`);
  }
}

const PREFIXO = 'knights-heart-duelo-';
const ESPERA_CONEXAO_MS = 20000;

export function usarCanalLocal(): boolean {
  return new URLSearchParams(location.search).has('dueloLocal');
}

/** Abre a sala `codigo` e chama `aoConectar` quando o amigo entrar (um só). */
export function hospedar(codigo: string, aoConectar: (t: Transporte) => void): Promise<Anfitriao> {
  return usarCanalLocal() ? hospedarLocal(codigo, aoConectar) : hospedarPeer(codigo, aoConectar);
}

/** Entra na sala `codigo` de um amigo. */
export function conectar(codigo: string): Promise<Transporte> {
  return usarCanalLocal() ? conectarLocal(codigo) : conectarPeer(codigo);
}

// ------------------------------------------------------------------ PeerJS (WebRTC)

async function criarPeer(id?: string): Promise<TipoPeer> {
  // Carregado só quando alguém abre o duelo: não pesa no início do jogo.
  const { Peer } = await import('peerjs');
  return id ? new Peer(id, { debug: 0 }) : new Peer({ debug: 0 });
}

function embrulhar(conn: DataConnection, peer: TipoPeer): Transporte {
  let fechado = false;
  const aoFechar: Array<() => void> = [];
  const fechar = () => {
    if (fechado) return;
    fechado = true;
    for (const f of aoFechar) f();
  };
  conn.on('close', fechar);
  conn.on('error', fechar);
  return {
    enviar: (dados) => {
      if (!fechado && conn.open) void conn.send(dados);
    },
    aoReceber: (f) => conn.on('data', f),
    aoFechar: (f) => aoFechar.push(f),
    fechar: () => {
      try { conn.close(); } catch { /* já fechada */ }
      peer.destroy();
      fechar();
    },
  };
}

async function hospedarPeer(codigo: string, aoConectar: (t: Transporte) => void): Promise<Anfitriao> {
  const peer = await criarPeer(PREFIXO + codigo);
  let ocupado = false;
  await new Promise<void>((ok, falha) => {
    const tempo = setTimeout(() => falha(new FalhaRede('tempo-esgotado')), ESPERA_CONEXAO_MS);
    peer.on('open', () => { clearTimeout(tempo); ok(); });
    peer.on('error', (e) => {
      clearTimeout(tempo);
      falha(new FalhaRede(e.type === 'unavailable-id' ? 'codigo-em-uso' : 'sem-rede', e.type));
    });
  });
  peer.on('connection', (conn) => {
    if (ocupado) { conn.close(); return; }
    ocupado = true;
    conn.on('open', () => aoConectar(embrulhar(conn, peer)));
  });
  return { cancelar: () => { if (!ocupado) peer.destroy(); } };
}

async function conectarPeer(codigo: string): Promise<Transporte> {
  const peer = await criarPeer();
  return new Promise<Transporte>((ok, falha) => {
    const desistir = (erro: FalhaRede) => { clearTimeout(tempo); peer.destroy(); falha(erro); };
    const tempo = setTimeout(() => desistir(new FalhaRede('tempo-esgotado')), ESPERA_CONEXAO_MS);
    peer.on('error', (e) => desistir(new FalhaRede(e.type === 'peer-unavailable' ? 'sala-nao-encontrada' : 'sem-rede', e.type)));
    peer.on('open', () => {
      const conn = peer.connect(PREFIXO + codigo, { reliable: true, serialization: 'json' });
      conn.on('open', () => { clearTimeout(tempo); ok(embrulhar(conn, peer)); });
    });
  });
}

// ------------------------------------------------------------------ BroadcastChannel (teste local)

type Envelope = { de: string; para?: string; tipo: 'ola' | 'aceito' | 'dados' | 'tchau'; dados?: unknown };

function transporteLocal(canal: BroadcastChannel, eu: string, outro: string): Transporte {
  let fechado = false;
  const receber: Array<(d: unknown) => void> = [];
  const aoFechar: Array<() => void> = [];
  const encerrar = () => {
    if (fechado) return;
    fechado = true;
    for (const f of aoFechar) f();
    canal.close();
  };
  canal.addEventListener('message', (e: MessageEvent<Envelope>) => {
    const env = e.data;
    if (fechado || env.de !== outro || (env.para && env.para !== eu)) return;
    if (env.tipo === 'dados') for (const f of receber) f(env.dados);
    else if (env.tipo === 'tchau') encerrar();
  });
  return {
    enviar: (dados) => { if (!fechado) canal.postMessage({ de: eu, para: outro, tipo: 'dados', dados } satisfies Envelope); },
    aoReceber: (f) => receber.push(f),
    aoFechar: (f) => aoFechar.push(f),
    fechar: () => {
      if (!fechado) canal.postMessage({ de: eu, para: outro, tipo: 'tchau' } satisfies Envelope);
      encerrar();
    },
  };
}

async function hospedarLocal(codigo: string, aoConectar: (t: Transporte) => void): Promise<Anfitriao> {
  const canal = new BroadcastChannel(PREFIXO + codigo);
  const eu = `anfitriao-${Math.random().toString(36).slice(2)}`;
  let ocupado = false;
  canal.addEventListener('message', (e: MessageEvent<Envelope>) => {
    if (ocupado || e.data.tipo !== 'ola') return;
    ocupado = true;
    canal.postMessage({ de: eu, para: e.data.de, tipo: 'aceito' } satisfies Envelope);
    aoConectar(transporteLocal(canal, eu, e.data.de));
  });
  return { cancelar: () => { if (!ocupado) canal.close(); } };
}

function conectarLocal(codigo: string): Promise<Transporte> {
  const canal = new BroadcastChannel(PREFIXO + codigo);
  const eu = `convidado-${Math.random().toString(36).slice(2)}`;
  return new Promise((ok, falha) => {
    const tempo = setTimeout(() => { canal.close(); falha(new FalhaRede('sala-nao-encontrada')); }, 4000);
    canal.addEventListener('message', (e: MessageEvent<Envelope>) => {
      if (e.data.tipo !== 'aceito' || e.data.para !== eu) return;
      clearTimeout(tempo);
      ok(transporteLocal(canal, eu, e.data.de));
    });
    canal.postMessage({ de: eu, tipo: 'ola' } satisfies Envelope);
  });
}
