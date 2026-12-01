// Junta várias imagens numa grade (para revisar um lote de uma vez).
// Uso: node scripts/folha-contato.mjs <saida.png> <img1> <img2> ...   (ou uma pasta)
// CORTE=x,y,largura,altura recorta cada imagem antes (zoom, ex.: na cabeça do cavaleiro).
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const [saida, ...entradas] = process.argv.slice(2);
const arquivos = entradas.flatMap((e) =>
  fs.statSync(e).isDirectory() ? fs.readdirSync(e).filter((f) => /\.(png|jpe?g|webp)$/i.test(f)).map((f) => path.join(e, f)) : [e],
);
const lado = 256;
const colunas = Math.min(5, arquivos.length);
const linhas = Math.ceil(arquivos.length / colunas);
const rotulo = 22;
const pecas = await Promise.all(
  arquivos.map(async (a, i) => {
    const nome = path.basename(a).replace(/\.[^.]+$/, '');
    const corte = process.env.CORTE?.split(',').map(Number);
    const base = corte ? sharp(a).extract({ left: corte[0], top: corte[1], width: corte[2], height: corte[3] }) : sharp(a);
    const img = await sharp(await base.toBuffer()).resize(lado, lado, { fit: 'contain', background: '#202020' }).png().toBuffer();
    const texto = Buffer.from(`<svg width="${lado}" height="${rotulo}"><rect width="100%" height="100%" fill="#111"/><text x="6" y="16" font-family="sans-serif" font-size="14" fill="#fff">${nome}</text></svg>`);
    const x = (i % colunas) * lado;
    const y = Math.floor(i / colunas) * (lado + rotulo);
    return [
      { input: img, left: x, top: y },
      { input: texto, left: x, top: y + lado },
    ];
  }),
);
await sharp({ create: { width: colunas * lado, height: linhas * (lado + rotulo), channels: 3, background: '#000' } })
  .composite(pecas.flat())
  .png()
  .toFile(saida);
console.log(`${saida}: ${arquivos.length} imagens`);
