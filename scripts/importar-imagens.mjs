// Converte as imagens geradas (ex.: pelo ChatGPT) para o formato do jogo.
// Uso: npm run imagens
//
// Coloque os PNG/JPG em assets-raw/ com estes nomes:
//   assets-raw/ambiente_final.png          → vila final (cópia fiel, sem conversão)
//   assets-raw/ui/residencia_nova.png      → residência (cópia fiel, sem conversão)
//   assets-raw/ui/vila.png                 → pintura da vila (3:2, ex. 1536×1024)
//   assets-raw/ui/tenda.png                → fundo da criação do cavaleiro (3:2)
//   assets-raw/ui/lojas/<id>.png           → interior: estabulo, ferraria, armaria, escudaria
//   assets-raw/ui/lojistas/<id>.png        → retrato do lojista (quadrado): mesmos ids
//   assets-raw/heraldica/<id>.png          → figura do brasão: leao, aguia, dragao, lobo, javali, cavalo, grifo, urso
//
// Saída em public/ (WebP). Figuras do brasão viram silhueta (só a forma importa;
// a cor é escolhida no jogo). Fundo branco também serve: o claro vira transparente.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const RAIZ = 'assets-raw';
const EXT = /\.(png|jpe?g|webp)$/i;

const regras = [
  { pasta: 'ui', saida: 'public/ui', largura: 2400, qualidade: 82, subpastas: false },
  { pasta: 'ui/lojas', saida: 'public/ui/lojas', largura: 1920, qualidade: 80 },
  { pasta: 'ui/lojistas', saida: 'public/ui/lojistas', largura: 384, qualidade: 82, quadrado: true },
  { pasta: 'heraldica', saida: 'public/heraldica', largura: 512, silhueta: true },
];

let total = 0;
const vilaFinal = path.join(RAIZ, 'ambiente_final.png');
if (fs.existsSync(vilaFinal)) {
  fs.mkdirSync('public/ui', { recursive: true });
  fs.copyFileSync(vilaFinal, 'public/ui/ambiente_final.png');
  console.log(`${vilaFinal} → public/ui/ambiente_final.png (original)`);
  total += 1;
}
for (const r of regras) {
  const origem = path.join(RAIZ, r.pasta);
  if (!fs.existsSync(origem)) continue;
  fs.mkdirSync(r.saida, { recursive: true });
  for (const nome of fs.readdirSync(origem)) {
    const arquivo = path.join(origem, nome);
    if (!EXT.test(nome) || fs.statSync(arquivo).isDirectory()) continue;
    if (r.pasta === 'ui' && nome === 'residencia_nova.png') {
      fs.copyFileSync(arquivo, path.join(r.saida, nome));
      console.log(`${arquivo} → ${path.join(r.saida, nome)} (original)`);
      total += 1;
      continue;
    }
    const destino = path.join(r.saida, nome.replace(EXT, '.webp').toLowerCase());
    let img = sharp(arquivo).rotate();
    if (r.quadrado) img = img.resize(r.largura, r.largura, { fit: 'cover', position: 'attention' });
    else img = img.resize({ width: r.largura, withoutEnlargement: true });
    if (r.silhueta) {
      const { data, info } = await img.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      // tem transparência de verdade? então usa o alfa; senão, escuro = forma, claro = fundo
      let transparentes = 0;
      for (let i = 3; i < data.length; i += 4) if (data[i] < 128) transparentes += 1;
      const usarAlfa = transparentes > (data.length / 4) * 0.05;
      for (let i = 0; i < data.length; i += 4) {
        const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        const a = usarAlfa ? data[i + 3] : Math.max(0, Math.min(255, (235 - lum) * 1.6));
        data[i] = data[i + 1] = data[i + 2] = 0;
        data[i + 3] = a;
      }
      img = sharp(data, { raw: info }).trim();
      await img.webp({ quality: 90, alphaQuality: 90 }).toFile(destino);
    } else {
      await img.webp({ quality: r.qualidade }).toFile(destino);
    }
    const kb = Math.round(fs.statSync(destino).size / 1024);
    console.log(`${arquivo} → ${destino} (${kb} KB)`);
    total += 1;
  }
}
console.log(total ? `${total} imagem(ns) convertida(s).` : 'Nenhuma imagem encontrada em assets-raw/ui ou assets-raw/heraldica.');
