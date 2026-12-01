import type { Heraldica } from '../data/oponentes';
import { FIGURAS } from '../data/personagem';

/**
 * Desenho do brasão em canvas 2D. O MESMO desenho vira a prévia da tela de
 * criação (imagem em forma de escudo), a textura do escudo e a manta do cavalo.
 *
 * Figuras "desenhadas" são caminhos em uma caixa 100×100; figuras "imagem"
 * vêm de public/heraldica/<id>.webp (silhueta preta, fundo transparente) e são
 * tingidas com a cor escolhida.
 */

type Desenho = (g: CanvasRenderingContext2D) => void;

const caminho = (d: string): Desenho => {
  const p = new Path2D(d);
  return (g) => g.fill(p);
};

function estrela(pontas: number, externo: number, interno: number): string {
  let d = '';
  for (let i = 0; i < pontas * 2; i += 1) {
    const r = i % 2 === 0 ? externo : interno;
    const a = -Math.PI / 2 + (i * Math.PI) / pontas;
    d += `${i === 0 ? 'M' : 'L'}${(50 + Math.cos(a) * r).toFixed(1)},${(52 + Math.sin(a) * r).toFixed(1)}`;
  }
  return `${d}Z`;
}

const FIGURAS_DESENHADAS: Record<string, Desenho> = {
  estrela: caminho(estrela(5, 44, 18)),
  cruzeta: caminho('M40,8 L60,8 L60,38 L90,38 L90,58 L60,58 L60,92 L40,92 L40,58 L10,58 L10,38 L40,38 Z'),
  lua: (g) => {
    g.beginPath();
    g.arc(50, 54, 38, 0, Math.PI * 2);
    g.fill();
    g.globalCompositeOperation = 'destination-out';
    g.beginPath();
    g.arc(50, 38, 33, 0, Math.PI * 2);
    g.fill();
    g.globalCompositeOperation = 'source-over';
  },
  torre: (g) => {
    g.fill(new Path2D('M26,20 L36,20 L36,30 L45,30 L45,20 L55,20 L55,30 L64,30 L64,20 L74,20 L74,40 L68,40 L68,90 L32,90 L32,40 L26,40 Z'));
    g.globalCompositeOperation = 'destination-out';
    g.fill(new Path2D('M43,90 L43,72 A7,7 0 0 1 57,72 L57,90 Z M47,48 L53,48 L53,60 L47,60 Z'));
    g.globalCompositeOperation = 'source-over';
  },
  coroa: (g) => {
    g.fill(new Path2D('M18,70 L14,30 L34,50 L50,22 L66,50 L86,30 L82,70 Z M18,74 L82,74 L82,86 L18,86 Z'));
    for (const [x, y] of [[14, 28], [50, 19], [86, 28]]) {
      g.beginPath();
      g.arc(x, y, 6, 0, Math.PI * 2);
      g.fill();
    }
  },
  flor: caminho(
    'M50,6 C63,22 64,44 50,62 C36,44 37,22 50,6 Z ' +
      'M45,60 C30,63 10,52 12,34 C14,22 30,21 33,31 C25,33 25,45 36,47 C41,49 45,53 45,60 Z ' +
      'M55,60 C70,63 90,52 88,34 C86,22 70,21 67,31 C75,33 75,45 64,47 C59,49 55,53 55,60 Z ' +
      'M28,60 L72,60 L72,69 L28,69 Z M45,69 L40,92 C46,87 54,87 60,92 L55,69 Z',
  ),
  espada: (g) => {
    g.fill(new Path2D('M50,4 L56,14 L56,66 L44,66 L44,14 Z M28,64 L72,64 L72,71 L28,71 Z M46,71 L54,71 L54,86 L46,86 Z'));
    g.beginPath();
    g.arc(50, 91, 6, 0, Math.PI * 2);
    g.fill();
  },
  sol: (g) => {
    g.beginPath();
    g.arc(50, 50, 20, 0, Math.PI * 2);
    g.fill();
    for (let i = 0; i < 12; i += 1) {
      const a = (i * Math.PI) / 6;
      const r1 = 24;
      const r2 = i % 2 === 0 ? 46 : 38;
      const l = 0.17;
      g.beginPath();
      g.moveTo(50 + Math.cos(a - l) * r1, 50 + Math.sin(a - l) * r1);
      g.lineTo(50 + Math.cos(a) * r2, 50 + Math.sin(a) * r2);
      g.lineTo(50 + Math.cos(a + l) * r1, 50 + Math.sin(a + l) * r1);
      g.fill();
    }
  },
};

// ------------------------------------------------------------- figuras em imagem

const imagens = new Map<string, HTMLImageElement>();
const ouvintes = new Set<() => void>();

/**
 * Tenta carregar as figuras em imagem (as que não existem são ignoradas).
 * Resolve com os ids disponíveis. Seguro chamar várias vezes.
 */
let carregando: Promise<string[]> | null = null;
export function carregarFiguras(): Promise<string[]> {
  carregando ??= Promise.all(
    FIGURAS.filter((f) => f.tipo === 'imagem').map(
      (f) =>
        new Promise<string | null>((ok) => {
          const img = new Image();
          img.onload = () => {
            imagens.set(f.id, img);
            ok(f.id);
          };
          img.onerror = () => ok(null);
          img.src = `${import.meta.env.BASE_URL}heraldica/${f.id}.webp`;
        }),
    ),
  ).then((ids) => {
    cacheUrls.clear();
    ouvintes.forEach((fn) => fn());
    return ids.filter((x): x is string => !!x);
  });
  return carregando;
}

/** Figuras que podem ser escolhidas agora (desenhadas + imagens que existem). */
export function figurasDisponiveis(): typeof FIGURAS {
  return FIGURAS.filter((f) => f.tipo === 'desenhada' || imagens.has(f.id));
}

export function aoCarregarFiguras(fn: () => void): void {
  ouvintes.add(fn);
}

// ------------------------------------------------------------- desenho

let rascunho: HTMLCanvasElement | null = null;

/** Desenha a figura tingida, centrada em (cx, cy), cabendo num quadrado de `tam`. */
function desenharFigura(g: CanvasRenderingContext2D, id: string, cor: string, cx: number, cy: number, tam: number, giro = 0): void {
  const desenho = FIGURAS_DESENHADAS[id];
  const img = imagens.get(id);
  if (!desenho && !img) return;
  const n = Math.max(32, Math.ceil(tam));
  rascunho ??= document.createElement('canvas');
  rascunho.width = n;
  rascunho.height = n;
  const r = rascunho.getContext('2d')!;
  r.clearRect(0, 0, n, n);
  r.save();
  if (desenho) {
    r.scale(n / 100, n / 100);
    r.fillStyle = '#000';
    desenho(r);
  } else if (img) {
    const k = Math.min(n / img.width, n / img.height);
    r.drawImage(img, (n - img.width * k) / 2, (n - img.height * k) / 2, img.width * k, img.height * k);
  }
  r.restore();
  // contorno escuro (como nos brasões pintados) + figura na cor escolhida
  r.globalCompositeOperation = 'source-in';
  r.fillStyle = 'rgba(20,16,14,0.85)';
  r.fillRect(0, 0, n, n);
  r.globalCompositeOperation = 'source-over';
  g.save();
  g.translate(cx, cy);
  g.rotate(giro);
  const borda = Math.max(1, tam * 0.018);
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-0.7, -0.7], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7]]) {
    g.drawImage(rascunho, -tam / 2 + dx * borda, -tam / 2 + dy * borda, tam, tam);
  }
  r.globalCompositeOperation = 'source-in';
  r.fillStyle = cor;
  r.fillRect(0, 0, n, n);
  r.globalCompositeOperation = 'source-over';
  g.drawImage(rascunho, -tam / 2, -tam / 2, tam, tam);
  g.restore();
}

/** Campo + divisão + borda, num retângulo w×h. */
function desenharCampo(g: CanvasRenderingContext2D, h: Heraldica, w: number, alt: number, borda: boolean): void {
  g.fillStyle = h.primaria;
  g.fillRect(0, 0, w, alt);
  g.fillStyle = h.secundaria;
  const m = Math.min(w, alt);
  switch (h.padrao) {
    case 'partido':
      g.fillRect(w / 2, 0, w / 2, alt);
      break;
    case 'cortado':
      g.fillRect(0, alt / 2, w, alt / 2);
      break;
    case 'esquartelado':
      g.fillRect(w / 2, 0, w / 2, alt / 2);
      g.fillRect(0, alt / 2, w / 2, alt / 2);
      break;
    case 'faixa':
      g.save();
      g.translate(w / 2, alt / 2);
      g.rotate(-Math.PI / 4);
      g.fillRect(-w * 2, -m * 0.13, w * 4, m * 0.26);
      g.restore();
      break;
    case 'pala':
      g.fillRect(w / 3, 0, w / 3, alt);
      break;
    case 'chefe':
      g.fillRect(0, 0, w, alt * 0.3);
      break;
    case 'divisa': {
      const e = m * 0.14;
      g.beginPath();
      g.moveTo(0, alt * 0.85);
      g.lineTo(w / 2, alt * 0.32);
      g.lineTo(w, alt * 0.85);
      g.lineTo(w, alt * 0.85 + e * 1.4);
      g.lineTo(w / 2, alt * 0.32 + e * 1.4);
      g.lineTo(0, alt * 0.85 + e * 1.4);
      g.closePath();
      g.fill();
      break;
    }
    case 'cruz':
      g.fillRect(w / 2 - m * 0.095, 0, m * 0.19, alt);
      g.fillRect(0, alt / 2 - m * 0.095, w, m * 0.19);
      break;
    case 'aspa':
      g.save();
      g.translate(w / 2, alt / 2);
      for (const a of [Math.PI / 4, -Math.PI / 4]) {
        g.save();
        g.rotate(a);
        g.fillRect(-w * 2, -m * 0.09, w * 4, m * 0.18);
        g.restore();
      }
      g.restore();
      break;
    case 'liso':
      break;
  }
  if (borda) {
    g.strokeStyle = h.secundaria;
    g.lineWidth = m * 0.0625;
    g.strokeRect(m * 0.03, m * 0.03, w - m * 0.06, alt - m * 0.06);
  }
}

/** Desenho de escudo (quadrado): campo + figura no centro, levemente acima. */
export function desenharBrasao(g: CanvasRenderingContext2D, h: Heraldica, w: number, alt: number, borda = true): void {
  desenharCampo(g, h, w, alt, borda);
  if (h.figura && h.figura !== 'nenhuma') {
    const tam = Math.min(w, alt) * 0.56;
    desenharFigura(g, h.figura, h.corFigura ?? '#e9e6dc', w / 2, alt * 0.46, tam);
  }
}

/**
 * Manta do cavalo (arco de cilindro: u = em volta do lombo, v = ao longo do
 * cavalo). A figura aparece duas vezes, uma em cada flanco, com o "alto" da
 * figura apontando para o lombo.
 */
export function desenharManta(g: CanvasRenderingContext2D, h: Heraldica, w: number, alt: number): void {
  desenharCampo(g, h, w, alt, true);
  if (h.figura && h.figura !== 'nenhuma') {
    const tam = alt * 0.46;
    desenharFigura(g, h.figura, h.corFigura ?? '#e9e6dc', w * 0.19, alt * 0.5, tam, Math.PI / 2);
    desenharFigura(g, h.figura, h.corFigura ?? '#e9e6dc', w * 0.81, alt * 0.5, tam, -Math.PI / 2);
  }
}

export function chaveBrasao(h: Heraldica): string {
  return `${h.primaria}|${h.secundaria}|${h.padrao}|${h.figura ?? ''}|${h.corFigura ?? ''}`;
}

/** Forma clássica de escudo (largura 1 × altura 1,2) para recortar a prévia. */
function contornoEscudo(w: number, alt: number): Path2D {
  const p = new Path2D();
  p.moveTo(0, 0);
  p.lineTo(w, 0);
  p.lineTo(w, alt * 0.5);
  p.bezierCurveTo(w, alt * 0.8, w * 0.7, alt * 0.92, w / 2, alt);
  p.bezierCurveTo(w * 0.3, alt * 0.92, 0, alt * 0.8, 0, alt * 0.5);
  p.closePath();
  return p;
}

const cacheUrls = new Map<string, string>();

/** Imagem (data URL) do brasão em forma de escudo, para a interface. */
export function brasaoUrl(h: Heraldica, largura = 120): string {
  const chave = `${chaveBrasao(h)}@${largura}`;
  const pronto = cacheUrls.get(chave);
  if (pronto) return pronto;
  const alt = Math.round(largura * 1.2);
  const c = document.createElement('canvas');
  c.width = largura;
  c.height = alt;
  const g = c.getContext('2d')!;
  const forma = contornoEscudo(largura, alt);
  g.save();
  g.clip(forma);
  desenharBrasao(g, h, largura, alt, false);
  // brilho suave de cima
  const brilho = g.createLinearGradient(0, 0, largura, alt);
  brilho.addColorStop(0, 'rgba(255,255,255,0.18)');
  brilho.addColorStop(0.5, 'rgba(255,255,255,0)');
  brilho.addColorStop(1, 'rgba(0,0,0,0.18)');
  g.fillStyle = brilho;
  g.fillRect(0, 0, largura, alt);
  g.restore();
  g.lineWidth = Math.max(2, largura * 0.035);
  g.strokeStyle = '#2a2118';
  g.stroke(forma);
  const url = c.toDataURL('image/png');
  cacheUrls.set(chave, url);
  return url;
}
