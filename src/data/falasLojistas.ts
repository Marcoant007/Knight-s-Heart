import type { Item, Slot } from './equipamentos';
import type { IdLocal } from './vila';
import { infoLiga } from './ligas';

export type ReacaoLojista = 'provar' | 'comprar' | 'equipar' | 'sem_moedas' | 'bloqueado' | 'aba' | 'categoria';
type Voz = { opiniao: string[]; liso: string[]; compra: string[]; equipado: string[] };
const VOZES: Partial<Record<IdLocal, Voz>> = {
  estabulo: {
    opiniao: ['A steady stride. Just do not bargain with him before breakfast.', 'Quick off the mark, with an appetite to match. The hay is your problem.', 'Look at that proud lad! He thinks he has won already.'],
    liso: ['Empty purse, rider? He accepts pats. I prefer coins.', 'Your purse is emptier than my barn after feeding time!', 'No coin? If the horse could pay, I would have sold him to himself.'],
    compra: ['Deal done! Treat him well and he will carry you far.', 'Sold! Did I mention he eats more than a bishop?', 'He is yours! Now persuade him to share the glory.'],
    equipado: ['Hold the reins and leave the posing to him.', 'Ready for the lists! The bath afterwards is your problem.', 'Well mounted. Now let us see if you can keep up!'],
  },
  armaria: {
    opiniao: ['Honest workmanship. Please do not test it with your forehead.', 'A snug fit. Your rival will have to hit harder.', 'It has presence. Looks like a winner even standing still.'],
    liso: ['Empty purse, my lord? That is what needs armour!', 'No coin? Only the wind gets credit here.', 'I know that pleading look. Charming, but it will not heat my forge.'],
    compra: ['Deal done! May it dent the other lance, not you.', 'Yours! If something comes back dented, let it be the steel.', 'Sold! Go give your rival a reason to visit his armourer.'],
    equipado: ['Fits well. The important part is keeping you inside it.', 'Protected, polished, and looking almost respectable.', 'If you fall, at least you will do it in style.'],
  },
  ferraria: {
    opiniao: ['Well-seasoned wood. It should break on your rival, not in your hand.', 'A comfortable grip. Your aim, sadly, is not included.', 'Balanced and firm. Your rival can almost smell the repair bill.'],
    liso: ['Short on coin? I can sell you sawdust, but you cannot joust with it!', 'The lance is wooden. My work does not grow on trees.', 'If sighs bought lances, you would own the whole rack.'],
    compra: ['Deal done! May it splinter on the right shield.', 'Yours! Tell me about the first good crack afterwards.', 'Sold! Go make your name in the arena. Not on my walls.'],
    equipado: ['A firm grip. Now you just need to hit something.', 'In the right hands, this does damage. Let us find out about yours.', 'Ready! If it breaks on your opponent, it has done its job.'],
  },
  escudaria: {
    opiniao: ['Your crest will turn heads. Hopefully not lances.', 'Good coverage. Elegance in front, good sense behind.', 'It takes a hit and still makes a handsome portrait.'],
    liso: ['Gold on your crest, but not a coin in your purse!', 'No money? I take coins, not promises of a portrait in your hall.', 'That empty purse needs a shield against shopping!'],
    compra: ['Deal done! Your crest has found a fine home.', 'Yours! Try not to bring it back signed by your rival.', 'Sold! May your crest survive its first outing.'],
    equipado: ['Now your colours can enter the tournament with you.', 'Worthy of a portrait. Preferably standing up at the end.', 'Ready! Let your rival admire it from a distance.'],
  },
};
const PRIMARIO = { cavalo: 'velocidade', lanca: 'ataque', armadura: 'defesa', elmo: 'defesa', escudo: 'defesa' } as const;
const ASSUNTO: Record<Slot, string> = { cavalo: 'horses', lanca: 'lances', armadura: 'armour', elmo: 'helmets', escudo: 'shields' };
const ATRIBUTO = { ataque: 'attack', defesa: 'defence', velocidade: 'speed' } as const;

/** Presentation-only dialogue: never changes prices, eligibility or the gameplay RNG. */
export function falaLojista(options: {
  loja: IdLocal; acao: ReacaoLojista; variante: number; moedas: number;
  it?: Item; atual?: Item; slot?: Slot; categoria?: string; possui?: boolean;
  /** Preço que o jogador paga (com desconto de renome); sem ele, o preço cheio. */
  preco?: number;
}): string {
  const { loja, acao, variante, moedas, it, atual } = options;
  const voz = VOZES[loja] ?? VOZES.armaria!;
  const escolher = (falas: string[]) => falas[variante % falas.length];
  const faltam = it ? Math.max(0, (options.preco ?? it.preco) - moedas) : 0;
  const saldo = faltam === 1 ? 'You need 1 more coin.' : `You need ${faltam} more coins.`;
  if (acao === 'sem_moedas') return `${escolher(voz.liso)} ${saldo}`;
  if (acao === 'bloqueado' && it) return `${it.nome}? Try it on, but I only sell it from ${infoLiga(it.ligaMinima).nome}. Earn your spurs first!`;
  if (acao === 'comprar' && it) return `${it.nome}: ${escolher(voz.compra)}`;
  if (acao === 'equipar' && it) return `${it.nome}: ${escolher(voz.equipado)}`;
  if (acao === 'aba') return `Let us look at ${ASSUNTO[options.slot ?? 'elmo']}. ${escolher(voz.opiniao)}`;
  if (acao === 'categoria') return `${options.categoria ?? 'This collection'}! ${escolher(voz.opiniao)} Browse and try anything you like.`;
  if (!it) return escolher(voz.opiniao);
  const atributo = PRIMARIO[it.slot];
  const diferenca = atual ? it.stats[atributo] - atual.stats[atributo] : 0;
  const largaMelhor = it.slot === 'cavalo' && atual && diferenca === 0 && it.stats.arrancada > atual.stats.arrancada;
  const comparacao = diferenca > 0 ? `It has more ${ATRIBUTO[atributo]} than your current one.` : diferenca < 0 ? `Your current one has more ${ATRIBUTO[atributo]}; think before switching.` : largaMelhor ? 'Same speed as yours, but it bolts off the line much faster.' : '';
  const aviso = !options.possui && faltam > 0 ? ` To take it home, ${saldo.charAt(0).toLowerCase()}${saldo.slice(1)}` : '';
  return `${it.nome}: ${escolher(voz.opiniao)} ${comparacao}${aviso}`.trim();
}
