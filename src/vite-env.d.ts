/// <reference types="vite/client" />

interface ThreeGameDiagnostics {
  frame: number;
  estado: string;
  modo: 'liga' | 'treino' | null;
  passada: number;
  velocidadeKmh: number;
  medidor: number;
  miraProgresso: number;
  ultimoGolpe: { zona: string | null; qualidade: number; razao: number; derrubou: boolean } | null;
  pontos: [number, number];
  derrubado: { jogador: boolean; oponente: boolean };
  jogadorMontado: boolean;
  alturaTroncoJogador: number;
  escalaTempo: number;
  moedas: number;
  vitrine: boolean;
  arena: { espectadores: number; setores: number; tema: import('./data/ambientes').ArenaTheme };
  residencia: { nivel: number; capacidade: number; expostos: number } | null;
  audio: { scene: string; state: string; voices: number; loops: number; buffers?: number; bytes?: number; pending?: number; missingCues: string[]; missing?: string[]; merchantVoice?: { active: boolean; buffers: number; pending: number } };
  renderer: {
    calls: number;
    triangles: number;
    geometries: number;
    textures: number;
  };
  canvas: {
    clientWidth: number;
    clientHeight: number;
    width: number;
    height: number;
    dpr: number;
  };
}

interface ThreeGameTestHooks {
  /** Re-seed the game RNG; all gameplay randomness must flow through it. */
  seed(value: number): void | Promise<void>;
  /** 'menu' | 'treino' | 'liga'. Throws for unknown states. */
  setState(name: string): { state: string } | Promise<{ state: string }>;
  setPausedForScreenshot(paused: boolean): void | Promise<void>;
  setReducedMotion(enabled: boolean): void | Promise<void>;
  hideDebugUi(hidden: boolean): void | Promise<void>;
  /** Injeta um toque (Espaço) na fila de entrada. */
  tocar(): void;
  /** Força a derrubada de um lado para testar o ragdoll. */
  derrubar(lado: 'jogador' | 'oponente'): void;
  cameraArena(posicao: [number, number, number], alvo: [number, number, number]): void;
  ambienteArena(tema: import('./data/ambientes').ArenaTheme): Promise<void>;
  alvosResidencia(): { liga: number; x: number; y: number; visivel: boolean }[];
  cameraFoto(offset: [number, number, number] | null, lado?: 'jogador' | 'oponente'): void;
}

interface Window {
  __THREE_GAME_DIAGNOSTICS__?: ThreeGameDiagnostics;
  __THREE_GAME_TEST_HOOKS__?: ThreeGameTestHooks;
}
