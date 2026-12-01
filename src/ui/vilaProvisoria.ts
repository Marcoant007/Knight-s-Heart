import { LOCAIS, RUA_Y, type Local } from '../data/vila';

/**
 * Vila provisória em SVG (1500×1000 = proporção 3:2 da pintura). Usa as MESMAS
 * áreas de src/data/vila.ts, então os cliques batem com os prédios desenhados.
 * Quando existir public/ui/vila.webp, a pintura cobre este desenho.
 */
const W = 1500;
const H = 1000;
const px = (pct: number, total: number) => (pct / 100) * total;

function janelas(x: number, y: number, w: number, h: number, n: number): string {
  let s = '';
  const jw = Math.min(26, w / (n * 2));
  for (let i = 0; i < n; i += 1) {
    const jx = x + ((i + 0.5) * w) / n - jw / 2;
    s += `<rect x="${jx}" y="${y}" width="${jw}" height="${h}" rx="${jw / 2}" fill="#ffd27a" stroke="#3a2a1c" stroke-width="3"/>`;
  }
  return s;
}

function predio(l: Local): string {
  const [ax, ay, aw, ah] = l.area;
  const x = px(ax, W);
  const y = px(ay, H);
  const w = px(aw, W);
  const h = px(ah, H);
  const { parede, telhado } = l.provisorio;
  const tinta = 'stroke="#2b1f16" stroke-width="4" stroke-linejoin="round"';
  if (l.id === 'arena') {
    // arquibancadas de madeira com toldos e bandeirolas
    let s = '';
    for (let i = 0; i < 4; i += 1) {
      const yy = y + h * 0.35 + i * h * 0.13;
      s += `<rect x="${x + i * 10}" y="${yy}" width="${w - i * 20}" height="${h * 0.13}" fill="${i % 2 ? '#8a6a45' : '#a07c52'}" ${tinta}/>`;
    }
    for (let i = 0; i < 5; i += 1) {
      const tx = x + (i * w) / 5;
      const cor = i % 2 ? '#e9e6dc' : telhado;
      s += `<path d="M${tx},${y + h * 0.35} L${tx + w / 10},${y + h * 0.16} L${tx + w / 5},${y + h * 0.35} Z" fill="${cor}" ${tinta}/>`;
      s += `<line x1="${tx + w / 10}" y1="${y + h * 0.16}" x2="${tx + w / 10}" y2="${y + h * 0.04}" stroke="#2b1f16" stroke-width="4"/>`;
      s += `<path d="M${tx + w / 10},${y + h * 0.04} l28,9 l-28,9 Z" fill="${i % 2 ? '#e8c547' : '#2f5d8a'}"/>`;
    }
    s += `<rect x="${x}" y="${y + h * 0.87}" width="${w}" height="${h * 0.13}" fill="#6b4a2b" ${tinta}/>`;
    return s;
  }
  if (l.id === 'treino') {
    let s = `<rect x="${x}" y="${y + h * 0.55}" width="${w}" height="${h * 0.45}" fill="#7d8f4a"/>`;
    for (let i = 0; i <= 6; i += 1) s += `<rect x="${x + (i * w) / 6 - 5}" y="${y + h * 0.6}" width="10" height="${h * 0.3}" fill="#6b4a2b"/>`;
    s += `<rect x="${x}" y="${y + h * 0.65}" width="${w}" height="9" fill="#8a6a45"/>`;
    // quintain: poste, braço giratório, escudo e saco
    const qx = x + w * 0.55;
    s += `<rect x="${qx - 7}" y="${y + h * 0.05}" width="14" height="${h * 0.6}" fill="#5e3b22" ${tinta}/>`;
    s += `<rect x="${qx - w * 0.28}" y="${y + h * 0.12}" width="${w * 0.56}" height="12" fill="#6b4a2b" ${tinta}/>`;
    s += `<path d="M${qx - w * 0.3},${y + h * 0.16} h56 v50 q-28,30 -56,0 Z" fill="#b3262e" ${tinta}/>`;
    s += `<ellipse cx="${qx + w * 0.26}" cy="${y + h * 0.3}" rx="22" ry="34" fill="#c9a46a" ${tinta}/>`;
    return s;
  }
  // casa: parede, telhado, porta, janelas acesas
  const telhadoH = h * (l.id === 'solar' ? 0.25 : 0.32);
  const corpoY = y + telhadoH;
  const corpoH = h - telhadoH;
  let s = `<rect x="${x + w * 0.04}" y="${corpoY}" width="${w * 0.92}" height="${corpoH}" fill="${parede}" ${tinta}/>`;
  s += `<path d="M${x - w * 0.02},${corpoY + 4} L${x + w / 2},${y} L${x + w * 1.02},${corpoY + 4} Z" fill="${telhado}" ${tinta}/>`;
  if (l.id === 'solar') {
    // torre com ameias e estandarte
    const tx = x + w * 0.62;
    s += `<rect x="${tx}" y="${y - h * 0.25}" width="${w * 0.26}" height="${h * 0.6}" fill="#cfc2a6" ${tinta}/>`;
    for (let i = 0; i < 3; i += 1) s += `<rect x="${tx + (i * w * 0.26) / 3 + 2}" y="${y - h * 0.31}" width="${w * 0.055}" height="${h * 0.07}" fill="#cfc2a6" ${tinta}/>`;
    s += `<line x1="${tx + w * 0.13}" y1="${y - h * 0.31}" x2="${tx + w * 0.13}" y2="${y - h * 0.5}" stroke="#2b1f16" stroke-width="4"/>`;
    s += `<path d="M${tx + w * 0.13},${y - h * 0.5} l44,10 l-44,12 Z" fill="${telhado}"/>`;
  }
  s += `<path d="M${x + w * 0.4},${y + h} v${-corpoH * 0.42} a${w * 0.1},${w * 0.1} 0 0 1 ${w * 0.2},0 v${corpoH * 0.42} Z" fill="#4a3322" ${tinta}/>`;
  s += janelas(x + w * 0.08, corpoY + corpoH * 0.18, w * 0.84, corpoH * 0.22, 3);
  return s;
}

export function svgVilaProvisoria(): string {
  const ruaY = px(RUA_Y, H);
  return `<svg class="vila-provisoria" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <linearGradient id="vp-ceu" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#5d7fb6"/><stop offset="0.55" stop-color="#e9c99a"/><stop offset="1" stop-color="#f3dcae"/>
      </linearGradient>
      <linearGradient id="vp-rua" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#b9a07a"/><stop offset="1" stop-color="#8d7456"/>
      </linearGradient>
    </defs>
    <rect width="${W}" height="${H}" fill="url(#vp-ceu)"/>
    <path d="M0,520 C200,430 380,470 560,420 C760,370 900,450 1100,410 C1280,380 1400,430 1500,410 L1500,700 L0,700 Z" fill="#8fa477" opacity="0.7"/>
    <path d="M0,600 C250,540 520,580 760,550 C1000,520 1250,570 1500,540 L1500,1000 L0,1000 Z" fill="#9d8a62"/>
    <path d="M${W * 0.43},${H * 0.5} L${W * 0.57},${H * 0.5} L${W * 0.86},${H} L${W * 0.14},${H} Z" fill="url(#vp-rua)"/>
    ${LOCAIS.map(predio).join('')}
    <rect x="0" y="${ruaY}" width="${W}" height="${H - ruaY}" fill="#8d7456" opacity="0.35"/>
  </svg>`;
}
