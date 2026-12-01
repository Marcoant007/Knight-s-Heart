import * as THREE from 'three';
import type { Ragdoll } from '../entities/Ragdoll';

/** Visual only: the padding and anatomy follow the existing ragdoll, without new colliders. */
export function vestirInterior(ragdoll: Ragdoll, aberto = false, modelo?: THREE.Object3D, corpoHumano = false): void {
  const tecido = material('#39332c');
  for (const [id, parte] of ragdoll.partes) {
    if (corpoHumano) break;
    if (!parte.def.fim) continue;
    const comprimento = new THREE.Vector3(...parte.def.junta).distanceTo(new THREE.Vector3(...parte.def.fim));
    const raio = parte.def.raio * (id === 'tronco' ? 0.77 : 0.78);
    // The rounded ends overlap the joints, so elbows and knees remain filled when bent.
    const geometria = new THREE.CapsuleGeometry(raio, Math.max(0.001, comprimento - raio), 6, 12);
    geometria.scale(1, 1, id === 'tronco' ? 0.78 : 0.92);
    const malha = peca(`acolchoado_${id}`, geometria, tecido);
    parte.visual.add(malha);
  }
  if (corpoHumano) tecido.dispose();
  const cabeca = criarCabecaInterna(modelo, aberto);
  cabeca.scale.setScalar(ragdoll.proporcao.altura);
  cabeca.position.multiplyScalar(ragdoll.proporcao.altura);
  ragdoll.sockets.get('socket_head')!.add(cabeca);
}

/** Shared GLB geometry/textures stay in the asset cache; only the padded collar is owned. */
export function criarCabecaInterna(modelo?: THREE.Object3D, aberto = true): THREE.Group {
  const grupo = new THREE.Group();
  grupo.name = 'corpo_interno_cabeca';
  const tecido = material('#39332c');
  const gola = peca('gola_acolchoada', new THREE.CylinderGeometry(0.048, 0.065, 0.13, 16), tecido);
  gola.position.set(0, -0.172, -0.014);
  grupo.add(gola);
  const cranio = modelo?.clone(true) ?? peca('coifa_provisoria', new THREE.SphereGeometry(1, 20, 16), tecido);
  if (modelo) {
    cranio.name = 'cabeca_humana';
  } else {
    // Loading failure only: a cloth hood, never the rejected primitive face.
    cranio.scale.set(0.077, 0.114, 0.08);
    cranio.position.set(0, -0.015, -0.012);
  }
  const ajuste = new THREE.Group();
  ajuste.name = 'ajuste_cavidade_elmo';
  if (!aberto) {
    ajuste.scale.set(0.91, 0.86, 0.83);
    ajuste.position.y = -0.02;
  } else if (modelo) {
    ajuste.scale.set(0.96, 0.92, 0.93);
    ajuste.position.y = -0.012;
  }
  ajuste.add(cranio);
  grupo.add(ajuste);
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
