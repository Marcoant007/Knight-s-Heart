import * as THREE from 'three';
import type { Ragdoll } from '../entities/Ragdoll';

/** Visual only: the padding and anatomy follow the existing ragdoll, without new colliders. */
export function vestirInterior(ragdoll: Ragdoll, aberto = false, modelo?: THREE.Object3D, corpoHumano = false): void {
  const tecido = corpoHumano ? undefined : material('#39332c');
  for (const [id, parte] of ragdoll.partes) {
    if (corpoHumano) break;
    if (!parte.def.fim) continue;
    const comprimento = new THREE.Vector3(...parte.def.junta).distanceTo(new THREE.Vector3(...parte.def.fim));
    const raio = parte.def.raio * (id === 'tronco' ? 0.77 : 0.78);
    // The rounded ends overlap the joints, so elbows and knees remain filled when bent.
    const geometria = new THREE.CapsuleGeometry(raio, Math.max(0.001, comprimento - raio), 6, 12);
    geometria.scale(1, 1, id === 'tronco' ? 0.78 : 0.92);
    const acolchoado = peca(`acolchoado_${id}`, geometria, tecido!);
    parte.visual.add(acolchoado);
  }
  const cabeca = criarCabecaInterna(modelo, aberto, !corpoHumano);
  cabeca.scale.setScalar(ragdoll.proporcao.altura);
  cabeca.position.multiplyScalar(ragdoll.proporcao.altura);
  ragdoll.sockets.get('socket_head')!.add(cabeca);
}

/** Shared GLB geometry/textures stay in the asset cache; only the padded collar is owned. */
export function criarCabecaInterna(modelo?: THREE.Object3D, aberto = true, comGola = true): THREE.Group {
  const grupo = new THREE.Group();
  grupo.name = 'corpo_interno_cabeca';
  // Gola de cota de malha (camalha): cobre o pescoço entre o elmo e o peitoral.
  if (comGola) {
    const gola = peca('gola_acolchoada', new THREE.LatheGeometry([
      new THREE.Vector2(0.13,-0.065), new THREE.Vector2(0.12,-0.05),
      new THREE.Vector2(0.075,-0.02), new THREE.Vector2(0.054,0.035), new THREE.Vector2(0.052,0.065),
    ],24), materialCotaDeMalha(5));
    gola.position.set(0, -0.172, -0.014); grupo.add(gola);
  }
  // A cabeça permanece sob qualquer elmo. O metal deve envolver a anatomia;
  // esconder o rosto para disfarçar um encaixe ruim deixa o capacete vazio.
  const cranio = modelo?.clone(true) ?? peca('coifa_provisoria', new THREE.SphereGeometry(1, 20, 16), material('#39332c'));
  if (modelo) {
    cranio.name = 'cabeca_humana';
  } else {
    // Loading failure only: a cloth hood, never the rejected primitive face.
    cranio.scale.set(0.077, 0.114, 0.08);
    cranio.position.set(0, -0.015, -0.012);
  }
  const ajuste = new THREE.Group();
  ajuste.name = 'ajuste_cavidade_elmo';
  if (modelo) {
    ajuste.scale.set(0.96, 0.92, 0.93);
    ajuste.position.y = -0.012;
  }
  ajuste.add(cranio);
  grupo.add(ajuste);
  if (modelo && !aberto) {
    // Coifa de armar sobre o cabelo, aberta no rosto. A anatomia real continua
    // inteira por baixo, inclusive nos modelos que têm a nuca aberta.
    const geo = new THREE.SphereGeometry(1, 24, 20);
    geo.scale(.081, .113, .099); geo.translate(0, -.012, -.012);
    const pos = geo.getAttribute('position'), idx = geo.index!, manter: number[] = [];
    for (let i = 0; i < idx.count; i += 3) {
      const tri = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)];
      const y = tri.reduce((s, v) => s + pos.getY(v), 0) / 3;
      const z = tri.reduce((s, v) => s + pos.getZ(v), 0) / 3;
      if (z > .025 && y < .042 && y > -.105) continue;
      manter.push(...tri);
    }
    geo.setIndex(manter);
    grupo.add(peca('coifa_acolchoada', geo, material('#302c28')));
  }
  return grupo;
}

function material(cor: string): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color: cor, roughness: 0.96, metalness: 0 });
  mat.userData.propria = true;
  return mat;
}

function peca(nome: string, geo: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh {
  geo.userData.propria = true;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = nome;
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

const texturasMalha = new Map<number, THREE.CanvasTexture>();
let canvasMalha: HTMLCanvasElement | null = null;
/** Anéis de cota de malha desenhados num canvas (uma vez só; repetidos pela UV do corpo). */
function malha(repeticao: number): THREE.CanvasTexture | null {
  const pronta = texturasMalha.get(repeticao);
  if (pronta) return pronta;
  if (typeof document === 'undefined') return null;
  const n = 64, c = canvasMalha ?? document.createElement('canvas');
  if (canvasMalha) return guardar(c, repeticao);
  canvasMalha = c;
  c.width = c.height = n;
  const g = c.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#1b1c1e'; g.fillRect(0, 0, n, n);
  const anel = (x: number, y: number) => {
    g.beginPath(); g.ellipse(x, y, 9, 7, 0, 0, Math.PI * 2);
    g.lineWidth = 4.5; g.strokeStyle = '#6d7075'; g.stroke();
    g.beginPath(); g.ellipse(x, y - 1.5, 7.5, 5, 0, Math.PI * 1.1, Math.PI * 1.9);
    g.lineWidth = 1.6; g.strokeStyle = '#b9bcc0'; g.stroke();
  };
  for (let fila = -1; fila <= 4; fila++) for (let col = -1; col <= 4; col++) anel(col * 16 + (fila % 2 ? 8 : 0), fila * 12 + 6);
  return guardar(c, repeticao);
}

function guardar(c: HTMLCanvasElement, repeticao: number): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeticao, repeticao);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  texturasMalha.set(repeticao, t);
  return t;
}

/** Cota de malha de ferro (textura compartilhada; o material é do cavaleiro e é descartado com ele). */
export function materialCotaDeMalha(repeticao = 26): THREE.MeshStandardMaterial {
  const t = malha(repeticao);
  const mat = new THREE.MeshStandardMaterial({ color: '#8a8d92', map: t, roughnessMap: t, roughness: 0.75, metalness: 0.75, envMapIntensity: 0.9 });
  mat.name = 'cota_de_malha';
  mat.userData.propria = true;
  return mat;
}
