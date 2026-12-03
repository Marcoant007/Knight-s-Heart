// Extrai peças de um .glb bruto (por nome de material ou de nó), centraliza,
// reduz texturas e comprime com meshopt para public/models/.
//
// Uso:
//   node scripts/extrair-peca.mjs <entrada.glb> <saida.glb> --materiais "helmet|hair" [--textura 1024] [--simplificar 0.5]
//   node scripts/extrair-peca.mjs <entrada.glb> <saida.glb> --nos "chest_low"
//   --sem-centralizar mantém as coordenadas originais (útil para o corpo inteiro).
//   --erro 0.01 deixa o simplificador mexer mais na forma (escaneamentos de milhões de triângulos).
//   --altura 1 redimensiona para essa altura em metros (elmos da loja: 1 m).
//
// O pivô vai para o centro da caixa da peça. Escala/posição finais no
// cavaleiro ficam na tabela de equipamentos (src/data/equipamentos.ts).
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, flatten, getBounds, join, prune, simplify, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const [entrada, saida, ...resto] = process.argv.slice(2);
if (!entrada || !saida) {
  console.error('uso: node scripts/extrair-peca.mjs <entrada.glb> <saida.glb> --materiais "a|b" | --nos "x|y" [--textura 1024] [--simplificar 0.5]');
  process.exit(1);
}
const opt = (nome, padrao) => {
  const i = resto.indexOf(`--${nome}`);
  return i >= 0 ? resto[i + 1] : padrao;
};
const reMateriais = opt('materiais') ? new RegExp(opt('materiais'), 'i') : null;
const reNos = opt('nos') ? new RegExp(opt('nos'), 'i') : null;
const tamanhoTextura = Number(opt('textura', '1024'));
const simplificar = Number(opt('simplificar', '1'));

await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(entrada);
const root = doc.getRoot();

await doc.transform(flatten());

// Remove primitivas/nós que não batem com o filtro.
for (const no of root.listNodes()) {
  const malha = no.getMesh();
  if (!malha) continue;
  const manterNo = reNos ? reNos.test(no.getName()) : true;
  for (const prim of malha.listPrimitives()) {
    const mat = prim.getMaterial()?.getName() ?? '';
    const manter = manterNo && (reMateriais ? reMateriais.test(mat) : true);
    if (!manter) prim.dispose();
  }
  if (malha.listPrimitives().length === 0) no.setMesh(null);
}
await doc.transform(prune());

// --limpar [fração]: apaga pedacinhos soltos (lascas que o gerador 3D deixa
// flutuando). Um pedaço = triângulos que se tocam pela POSIÇÃO dos vértices
// (costuras de UV não separam). Some todo pedaço com menos que a fração do
// total de triângulos da primitiva (padrão 1%). Antes de centralizar, para a
// lasca não entortar a caixa.
if (resto.includes('--limpar')) {
  const valor = Number(opt('limpar', ''));
  const fracao = Number.isFinite(valor) && valor > 0 ? valor : 0.01;
  let removidos = 0;
  for (const malha of root.listMeshes()) {
    for (const prim of malha.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      if (!pos) continue;
      const idx = prim.getIndices();
      const nTri = (idx ? idx.getCount() : pos.getCount()) / 3;
      const v = (t) => (idx ? idx.getScalar(t) : t);
      // vértice -> chave de posição -> conjunto (union-find)
      const chaveDe = new Map();
      const pai = [];
      const raiz = (a) => {
        while (pai[a] !== a) a = pai[a] = pai[pai[a]];
        return a;
      };
      const elem = [0, 0, 0];
      const no = (i) => {
        pos.getElement(i, elem);
        const k = `${Math.round(elem[0] * 1e5)},${Math.round(elem[1] * 1e5)},${Math.round(elem[2] * 1e5)}`;
        let id = chaveDe.get(k);
        if (id === undefined) {
          id = pai.length;
          pai.push(id);
          chaveDe.set(k, id);
        }
        return id;
      };
      const triNo = new Int32Array(nTri);
      for (let t = 0; t < nTri; t++) {
        const a = no(v(t * 3));
        const b = raiz(no(v(t * 3 + 1)));
        const c = raiz(no(v(t * 3 + 2)));
        const ra = raiz(a);
        pai[b] = ra;
        pai[c] = ra;
        triNo[t] = a;
      }
      const tamanho = new Map();
      for (let t = 0; t < nTri; t++) {
        const r = raiz(triNo[t]);
        tamanho.set(r, (tamanho.get(r) ?? 0) + 1);
      }
      const minimo = nTri * fracao;
      const manter = [];
      for (let t = 0; t < nTri; t++) {
        if (tamanho.get(raiz(triNo[t])) >= minimo) manter.push(v(t * 3), v(t * 3 + 1), v(t * 3 + 2));
        else removidos++;
      }
      if (manter.length / 3 === nTri) continue;
      const nova = doc.createAccessor().setType('SCALAR').setArray(pos.getCount() > 65535 ? new Uint32Array(manter) : new Uint16Array(manter));
      if (idx?.getBuffer()) nova.setBuffer(idx.getBuffer());
      prim.setIndices(nova);
    }
  }
  console.log(`limpar: ${removidos} triângulos soltos removidos`);
  await doc.transform(prune());
}

// Centraliza no meio da caixa.
const cena = root.listScenes()[0];
const b = getBounds(cena);
const centro = resto.includes('--sem-centralizar') ? [0, 0, 0] : b.min.map((v, i) => (v + b.max[i]) / 2);
// --altura 1: redimensiona a peça para essa altura (os elmos da loja vêm com 1 m).
const escalaAltura = opt('altura') ? Number(opt('altura')) / (b.max[1] - b.min[1]) : 1;
const pivo = doc.createNode('pivo').setTranslation(centro.map((v) => -v * escalaAltura)).setScale([escalaAltura, escalaAltura, escalaAltura]);
for (const filho of cena.listChildren()) {
  cena.removeChild(filho);
  pivo.addChild(filho);
}
cena.addChild(pivo);
await doc.transform(flatten(), join(), weld(), dedup());

if (simplificar < 1) {
  await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: simplificar, error: Number(opt('erro', '0.001')) }));
}

await doc.transform(
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [tamanhoTextura, tamanhoTextura], quality: 85 }),
  prune(),
  dedup(),
);
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });

fs.mkdirSync(path.dirname(saida), { recursive: true });
await io.write(saida, doc);

const nb = getBounds(root.listScenes()[0]);
const tris = root.listMeshes().reduce((s, m) => s + m.listPrimitives().reduce((t, p) => t + (p.getIndices()?.getCount() ?? 0) / 3, 0), 0);
const tam = nb.max.map((v, i) => (v - nb.min[i]).toFixed(3));
console.log(`${saida}: ${(fs.statSync(saida).size / 1e6).toFixed(2)} MB, ${Math.round(tris)} triângulos, tamanho ${tam.join(' × ')} m (era centro ${centro.map((v) => v.toFixed(3)).join(', ')})`);
