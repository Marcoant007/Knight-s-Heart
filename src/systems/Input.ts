export type Toque = { x: number | null; y: number | null; origem: 'teclado' | 'ponteiro' };

/**
 * Entrada da justa: um único verbo "tocar" (Espaço, clique ou toque na tela)
 * e a posição do ponteiro para a mira. Toques são enfileirados e consumidos
 * uma vez por frame pela lógica da justa.
 */
export class Input {
  readonly ponteiro = { x: 0, y: 0, ativo: false, toqueTela: false };
  private fila: Toque[] = [];

  private readonly aoTeclar = (e: KeyboardEvent) => {
    if (e.repeat) return;
    // digitando nome/casa/lema: as teclas são do campo de texto
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyJ') {
      if (document.activeElement instanceof HTMLButtonElement && e.code !== 'KeyJ') return;
      e.preventDefault();
      this.fila.push({ x: null, y: null, origem: 'teclado' });
    }
  };

  private readonly aoMover = (e: PointerEvent) => {
    this.ponteiro.x = e.clientX;
    this.ponteiro.y = e.clientY;
    this.ponteiro.ativo = true;
    this.ponteiro.toqueTela = e.pointerType === 'touch';
  };

  private readonly aoTocar = (e: PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    this.aoMover(e);
    this.fila.push({ x: e.clientX, y: e.clientY, origem: 'ponteiro' });
  };

  constructor(private readonly alvo: HTMLElement) {
    window.addEventListener('keydown', this.aoTeclar);
    window.addEventListener('pointermove', this.aoMover);
    alvo.addEventListener('pointerdown', this.aoTocar);
  }

  consumir(): Toque[] {
    const t = this.fila;
    this.fila = [];
    return t;
  }

  limpar(): void {
    this.fila = [];
  }

  /** Para testes/bots: injeta um toque como se fosse do jogador. */
  injetar(toque: Toque): void {
    this.fila.push(toque);
  }

  dispose(): void {
    window.removeEventListener('keydown', this.aoTeclar);
    window.removeEventListener('pointermove', this.aoMover);
    this.alvo.removeEventListener('pointerdown', this.aoTocar);
  }
}
