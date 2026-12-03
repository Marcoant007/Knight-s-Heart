import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { carregarGlb } from '../src/assets/Assets';
import { CABECAS, type CabecaId } from '../src/data/cabecas';
import { CORPOS } from '../src/data/corpos';
import { ARMADURAS } from '../src/data/armaduras';
import { MALHA } from '../src/data/malha';
import { precarregarDetalhesMalha } from '../src/assets/MalhaArmadura';
import { EQUIPAMENTO_INICIAL, HERALDICA_JOGADOR, item, type ModeloRef } from '../src/data/equipamentos';
import { Cavaleiro } from '../src/entities/Cavaleiro';
import { Physics, iniciarRapier } from '../src/systems/Physics';

let renderer: THREE.WebGLRenderer;

export async function revisar(options: { elmo?: string; corpo?: string; armadura?: string; face?: CabecaId; altura?: number; largura?: number; fotos?: boolean; queda?: boolean; ref?: ModeloRef }) {
  const { elmo = 'elmo-01-8', corpo = 'noxariel', armadura, face = 'masculino', altura = 1, largura = 1, fotos = true } = options;
  await iniciarRapier();
  const helmet = item(elmo), ref = options.ref ?? helmet.modelo;
  const armor: ModeloRef = armadura ? item(armadura).modelo : { tipo: 'placeholder', cor: '#b8bec4', detalhe: '#444444', variante: 0 };
  const origem = armor.tipo === 'placeholder' && armor.formaArmadura !== undefined ? ARMADURAS[armor.formaArmadura].corpo : corpo;
  await Promise.all([
    carregarGlb(CABECAS[face].caminho), carregarGlb(CORPOS.humano.caminho), carregarGlb(CORPOS[corpo].caminho), carregarGlb(CORPOS[origem].caminho),
    ...(helmet.elmoDeCorpo ? [carregarGlb(CORPOS[helmet.elmoDeCorpo].caminho)] : []),
    ...(ref.tipo === 'glb' ? [carregarGlb(ref.caminho)] : []),
    carregarGlb(MALHA.camisa), carregarGlb(MALHA.partes), carregarGlb('models/cavaleiros/sentinel.glb'), precarregarDetalhesMalha(),
  ]);
  const physics = new Physics(100), scene = new THREE.Scene();
  const knight = new Cavaleiro(physics, scene, {
    corpo, cabeca: face, elmoDaLoja: true, elmoDeCorpo: helmet.elmoDeCorpo, proporcao: { altura, largura },
    elmo: ref, armadura: armor, cavalo: item(EQUIPAMENTO_INICIAL.cavalo).modelo, lanca: item(EQUIPAMENTO_INICIAL.lanca).modelo,
    escudo: item(EQUIPAMENTO_INICIAL.escudo).modelo, heraldica: HERALDICA_JOGADOR,
  }, 'jogador', 0, () => 2, 3, .7);
  knight.reiniciar(0); knight.ragdoll.sincronizarVisual(); scene.updateMatrixWorld(true);
  const socket = knight.ragdoll.sockets.get('socket_head')!, anatomy = socket.getObjectByName('cabeca_humana')!;
  const interior = socket.getObjectByName('corpo_interno_cabeca')!;
  const metal = socket.children.filter(o => o !== interior);
  const inverse = socket.matrixWorld.clone().invert();
  const points = (objects: THREE.Object3D[]) => {
    const vertices: THREE.Vector3[] = [];
    for (const object of objects) object.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      const pos = o.geometry.getAttribute('position'), idx = o.geometry.index;
      for (let k = 0; k < (idx?.count ?? pos.count); k++) {
        const v = new THREE.Vector3(); o.getVertexPosition(idx?.getX(k) ?? k, v);
        vertices.push(v.applyMatrix4(o.matrixWorld).applyMatrix4(inverse).divideScalar(altura));
      }
    });
    return vertices;
  };
  const shell = points(metal), head = points([anatomy]);
  const bounds = (vs: THREE.Vector3[]) => {
    const box = new THREE.Box3().setFromPoints(vs);
    return { min: box.min.toArray(), max: box.max.toArray(), size: box.getSize(new THREE.Vector3()).toArray() };
  };
  const sections = [-.12, -.08, -.04, 0, .04, .08].map(y => ({ y, ...bounds(shell.filter(v => Math.abs(v.y - y) < .018)) }));
  const coverage = [-.08, -.04, 0, .04].flatMap(y => [-.045, 0, .045].map(x => {
    const ray = new THREE.Raycaster(socket.localToWorld(new THREE.Vector3(x * altura, y * altura, .6 * altura)), new THREE.Vector3(0, 0, -1).transformDirection(socket.matrixWorld), 0, altura);
    const skin = ray.intersectObject(anatomy, true)[0], shell = ray.intersectObjects(metal, true)[0];
    return { x, y, skin: skin?.distance, metal: shell?.distance, covered: !!shell && (!skin || shell.distance < skin.distance) };
  }));
  const containment = Object.entries({ nuca: [0, 0, -1], esquerda: [1, 0, 0], direita: [-1, 0, 0], topo: [0, 1, 0] }).map(([lado, eixo]) => {
    const origin = new THREE.Vector3(...eixo).multiplyScalar(.6 * altura);
    const ray = new THREE.Raycaster(socket.localToWorld(origin), new THREE.Vector3(...eixo).negate().transformDirection(socket.matrixWorld), 0, altura);
    const skin = ray.intersectObject(anatomy, true)[0], shell = ray.intersectObjects(metal, true)[0];
    return { lado, skin: skin?.distance, metal: shell?.distance, covered: !!shell && (!skin || shell.distance < skin.distance) };
  });
  const liningCoverage = [-.03, 0, .03].flatMap(y => [90, 120, 150, 180, 210, 240, 270].map(angle => {
    const a = angle * Math.PI / 180, direction = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
    const ray = new THREE.Raycaster(socket.localToWorld(new THREE.Vector3(direction.x * .6 * altura, y * altura, direction.z * .6 * altura)), direction.negate().transformDirection(socket.matrixWorld), 0, altura);
    const body = ray.intersectObject(interior, true)[0], shell = ray.intersectObjects(metal, true)[0];
    return { y, angle, body: body?.distance, metal: shell?.distance, covered: !!shell && (!body || shell.distance < body.distance) };
  }));
  const armorMeshes: THREE.Mesh[] = [];
  knight.ragdoll.raiz.traverse(o => { if (o instanceof THREE.Mesh && o.name.startsWith('corpo_') && o.name !== 'corpo_humano_completo') armorMeshes.push(o); });
  const trunk = knight.ragdoll.partes.get('tronco')!.visual;
  const garment = knight.ragdoll.raiz.getObjectByName('corpo_humano_completo')!;
  const chest = [-.06, 0, .06].map(x => {
    const ray = new THREE.Raycaster(trunk.localToWorld(new THREE.Vector3(x * altura, .06 * altura, .6 * altura)), new THREE.Vector3(0, 0, -1).transformDirection(trunk.matrixWorld), 0, altura);
    const body = ray.intersectObject(garment, true)[0], armor = ray.intersectObjects(armorMeshes, true)[0];
    return { x, body: body?.distance, armor: armor?.distance, covered: !!armor && (!body || armor.distance < body.distance) };
  });
  const images: Record<string, string> = {};
  if (fotos) {
    knight.cavalo.raiz.visible = knight.lanca.raiz.visible = false;
    const escudo = knight.ragdoll.sockets.get('socket_left_arm')!;
    escudo.visible = false;
    renderer ??= new THREE.WebGLRenderer({ antialias: true }); renderer.setSize(360, 420); renderer.setClearColor('#33363b');
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1;
    const pm = new THREE.PMREMGenerator(renderer), env = pm.fromScene(new RoomEnvironment(), .04); pm.dispose();
    scene.environment = env.texture; scene.environmentIntensity = .6;
    const light = new THREE.DirectionalLight('#fff1df', 2.5); light.position.set(2, 4, -4);
    scene.add(light, new THREE.HemisphereLight('#f5f0e8', '#524b44', 1.5));
    const center = socket.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, -.09 * altura, 0));
    const camera = new THREE.OrthographicCamera(-.3 * altura, .3 * altura, .35 * altura, -.35 * altura, .01, 20);
    for (const [name, pos] of Object.entries({ frente: [0, .03, 2], lado: [-2, .03, 0], costas: [0, .03, -2] })) {
      camera.position.copy(center).add(new THREE.Vector3(...pos).applyQuaternion(knight.conjunto.quaternion)); camera.lookAt(center);
      renderer.render(scene, camera); images[name] = renderer.domElement.toDataURL();
    }
    interior.visible = false;
    renderer.render(scene, camera); images.casco = renderer.domElement.toDataURL();
    interior.visible = true;
    for (const o of metal) o.visible = false;
    camera.position.copy(center).add(new THREE.Vector3(0, .03, 2).applyQuaternion(knight.conjunto.quaternion)); camera.lookAt(center);
    renderer.render(scene, camera); images.interior = renderer.domElement.toDataURL();
    for (const o of metal) o.visible = true;
    knight.cavalo.raiz.visible = knight.lanca.raiz.visible = escudo.visible = true;
    camera.left = -.65 * altura; camera.right = .65 * altura; camera.top = .76 * altura; camera.bottom = -.76 * altura; camera.updateProjectionMatrix();
    center.y -= .4 * altura;
    for (const [name, pos] of Object.entries({ corpo: [.9, .1, 2], perfil: [-2, .1, 0] })) {
      camera.position.copy(center).add(new THREE.Vector3(...pos).applyQuaternion(knight.conjunto.quaternion)); camera.lookAt(center);
      renderer.render(scene, camera); images[name] = renderer.domElement.toDataURL();
    }
    env.dispose();
  }
  if (options.queda) {
    knight.ragdoll.derrubar(new THREE.Vector3(3, 2, 0), new THREE.Vector3(0, 1.7, 0), 'tronco');
    for (let i = 0; i < 30; i++) physics.step(1 / 60);
    knight.ragdoll.sincronizarVisual(); scene.updateMatrixWorld(true);
  }
  const headDistance = interior.getWorldPosition(new THREE.Vector3()).distanceTo(socket.getWorldPosition(new THREE.Vector3()));
  const result = { elmo, corpo: origem, face, altura, largura, humanHead: !!anatomy, humanBody: !!garment, head: bounds(head), helmet: bounds(shell), sections, coverage, containment, liningCoverage, chest, headDistance, images };
  knight.dispose(); physics.dispose();
  return result;
}
