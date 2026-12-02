// Rebuild provenance after preparing the arena assets; never reads credentials.
import fs from 'node:fs';
import crypto from 'node:crypto';

const arquivos = {
  plebeus: ['plateia_plebeu.glb'],
  camponesa: ['plateia_camponesa.glb'],
  'corte-real': ['../armaduras/plateia_rainha.glb'], rei: ['../armaduras/plateia_rei2.glb'], vila: ['vila.glb'], 'vila-lod': ['vila.glb'],
  tenda: ['medieval_fayre_-_free_game_assets.glb'], carroca: ['medieval_fayre_-_free_game_assets.glb'], barril: ['medieval_fayre_-_free_game_assets.glb'],
  guarda: ['../armaduras/crimson_death_knight_-_dual_falchions.glb', 'models/cavaleiros/crimson.glb'],
};

function jsonGlb(file) {
  const fd = fs.openSync(file, 'r');
  try {
    const h = Buffer.alloc(20); fs.readSync(fd, h, 0, 20, 0);
    const j = Buffer.alloc(h.readUInt32LE(12)); fs.readSync(fd, j, 0, j.length, 20);
    return JSON.parse(j.toString('utf8'));
  } finally { fs.closeSync(fd); }
}

const assets = Object.entries(arquivos).map(([id, [raw, destino]]) => {
  const source = `assets-raw/models/more/${raw}`;
  const file = destino ?? `models/arena/${id}.glb`;
  const bytes = fs.readFileSync(`public/${file}`);
  const j = jsonGlb(`public/${file}`), original = jsonGlb(source).asset;
  return {
    id, file, bytes: bytes.length, sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
    triangles: j.meshes.reduce((n, m) => n + m.primitives.reduce((t, p) => t + j.accessors[p.indices ?? p.attributes.POSITION].count / 3, 0), 0),
    source, attribution: original.extras?.author ?? 'Gerado com Tripo AI e fornecido pelo autor do jogo',
    license: original.extras?.license ?? 'Termos do plano Tripo da conta de origem; licença não especificada no GLB',
    sourceUrl: original.extras?.source ?? 'https://www.tripo3d.ai',
    modifications: j.extras?.crowdPreparation
      ? 'Preparação com erro de normais e UV; texturas sem perda na resolução original; malha detalhada mantida em todas as distâncias; variações de cor apenas nas roupas'
      : 'Malha e texturas otimizadas; modelos instanciados e com níveis de detalhe na arena',
    preparation: j.extras?.crowdPreparation,
    role: id === 'corte-real' ? 'Rainha identificada por inspeção visual do arquivo fornecido' : id,
  };
});
assets.push({
  id: 'pedra', file: 'textures/arena/pedra.webp', bytes: fs.statSync('public/textures/arena/pedra.webp').size,
  source: 'Textura Ground do Medieval Fayre', attribution: 'Andy Woodhead', license: 'CC-BY-4.0',
  sourceUrl: 'https://sketchfab.com/3d-models/medieval-fayre-free-game-assets-595624e5bd7543fe968bd8b2e3280196',
  modifications: 'Recorte (340,170), 150x130, redimensionado para 512x512 e convertido em WebP',
});
fs.writeFileSync('public/models/arena/manifest.json', JSON.stringify({
  assets,
  notes: ['Torcida 3D instanciada, geometria e materiais compartilhados entre setores. Sem troca de malhas por distância; todos os espectadores são carregados antes do início.', 'Dois modelos civis de origem com oito acabamentos de roupa; rei e rainha em modelos distintos. Não são dez corpos diferentes.', 'O pack_plateia_medieval foi avaliado e não foi incorporado, conforme escolha do autor do jogo.'],
}, null, 2) + '\n');
console.log(`${assets.length} assets registrados`);
