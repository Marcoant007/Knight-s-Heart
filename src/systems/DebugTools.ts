import GUI from 'lil-gui';
import { cfg } from '../config/balanceamento';

export type AcoesDebug = {
  derrubarJogador(): void;
  derrubarOponente(): void;
  treino(): void;
};

/**
 * Painel ?debug: todos os valores de balanceamento ao vivo + botões para
 * testar a queda. "Copiar JSON" gera o conteúdo pronto para colar em
 * public/config/balanceamento.json.
 */
export class DebugTools {
  private gui: GUI | null = null;

  constructor(acoes: AcoesDebug) {
    if (!new URLSearchParams(window.location.search).has('debug')) return;
    this.gui = new GUI({ title: 'Balanceamento (ao vivo)' });
    const testes = this.gui.addFolder('Testar queda');
    testes.add(acoes, 'derrubarJogador').name('Derrubar jogador');
    testes.add(acoes, 'derrubarOponente').name('Derrubar oponente');
    testes.add(acoes, 'treino').name('Ir para o treino');

    const config = cfg() as unknown as Record<string, Record<string, number>>;
    for (const [secao, valores] of Object.entries(config)) {
      const pasta = this.gui.addFolder(secao);
      pasta.close();
      for (const chave of Object.keys(valores)) {
        const v = valores[chave];
        const max = v === 0 ? 1 : Math.abs(v) * 3;
        pasta.add(valores, chave, Math.min(0, v), max);
      }
    }
    this.gui.add({ copiar: () => void navigator.clipboard?.writeText(JSON.stringify(cfg(), null, 2)) }, 'copiar').name('Copiar JSON');
  }

  setHidden(hidden: boolean): void {
    if (!this.gui) return;
    if (hidden) this.gui.hide();
    else this.gui.show();
  }

  dispose(): void {
    this.gui?.destroy();
    this.gui = null;
  }
}
