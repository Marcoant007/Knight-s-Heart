// Diz qual id de item usa uma forma (para fotografar com foto-cavaleiro.mjs).
// Uso: node scripts/id-da-forma.mjs <slot> "<nome da forma>"   → primeiro id do catálogo com essa forma
const [slot, nome] = process.argv.slice(2);
const FORMAS = 16, CATS = 16, POR = slot === 'cavalo' ? 3 : 8;
const fonte = (await import('node:fs')).readFileSync('src/data/catalogo.ts', 'utf8');
const bloco = fonte.slice(fonte.indexOf(`  ${slot}: [`));
const nomes = [...bloco.slice(0, bloco.indexOf('\n  ],')).matchAll(/nome: '([^']+)'/g)].map((m) => m[1]);
const f = nomes.indexOf(nome);
if (f < 0) throw new Error(`forma não encontrada: ${nome}`);
for (let c = 0; c < CATS; c++) {
  const s = Math.round((c * (FORMAS - POR)) / (CATS - 1));
  const k = f - s;
  if (k >= 0 && k < POR) {
    console.log(`${slot}-${String(c + 1).padStart(2, '0')}-${k + 1}`);
    break;
  }
}
