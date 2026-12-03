import { Telas } from '../src/ui/Telas';
import { Save } from '../src/systems/Save';
import { SalaDuelo } from '../src/net/SalaDuelo';

/** Isolated presentation of existing result states; never awards prizes or writes progress. */
export function mostrarResultado(tipo: 'vitoria' | 'derrota' | 'campeao'): void {
  document.querySelectorAll('#telas, #menu-topo, #fundo, .aviso').forEach(el => el.remove());
  const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas')!;
  const telas = new Telas(document.getElementById('ui')!, new Save(), {
    ambienteAudio: () => {}, selecionar: () => {}, falarLojista: () => {}, pararFalaLojista: () => {},
    ouvirVozLojista: () => () => {}, jogarLiga: () => {}, treinar: () => {}, aoComprar: () => false,
    aoEquipar: () => {}, palco: () => {}, palcoDuelo: () => {}, residencia: async () => {}, aoMudarPersonagem: () => {}, sala: new SalaDuelo(),
    interfaceIlustrada: ativo => canvas.classList.toggle('somente-ui', ativo),
  });
  telas.resultado({ vitoria:tipo!=='derrota', empate:false, moedas:tipo==='derrota'?10:150,
    texto:tipo==='derrota'?'Derrota':'Vitória!', pontos:tipo==='derrota'?[1,3]:[3,1], treino:false,
    liga:2, posicao:tipo==='campeao'?7:0, campeao:tipo==='campeao', premio:500, espolios:null, itemGanho:null });
}
