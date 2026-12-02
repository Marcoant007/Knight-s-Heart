import './styles.css';
import './ui/telas-vila.css';
import './ui/design-system/game.css';
import { Game } from './game/Game';

const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas');
const ui = document.querySelector<HTMLElement>('#ui');
const carregando = document.querySelector<HTMLElement>('#carregando');

if (!canvas || !ui) throw new Error('Faltam #game-canvas ou #ui no index.html.');

let game: Game | null = null;

Game.criar(canvas, ui)
  .then((g) => {
    game = g;
    carregando?.remove();
    g.start();
  })
  .catch((erro: unknown) => {
    console.error(erro);
    if (carregando) carregando.textContent = `Erro ao carregar: ${String(erro)}`;
  });

if (import.meta.hot) {
  import.meta.hot.dispose(() => game?.dispose());
}
