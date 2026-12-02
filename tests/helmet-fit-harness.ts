import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { carregarGlb } from '../src/assets/Assets';
import { CABECAS, type CabecaId } from '../src/data/cabecas';
import { CORPOS } from '../src/data/corpos';
import { item, EQUIPAMENTO_INICIAL, HERALDICA_JOGADOR } from '../src/data/equipamentos';
import { Cavaleiro } from '../src/entities/Cavaleiro';
import { Physics, iniciarRapier } from '../src/systems/Physics';

let rendererShared: THREE.WebGLRenderer | undefined;

export async function conferir(id: string, face: CabecaId = 'masculino', altura=1, largura=1) {
  await iniciarRapier(); const helmet=item(id);
  await Promise.all([carregarGlb(CABECAS[face].caminho), ...['humano','noxariel','crimson','salvador','vagabundo'].map(id=>carregarGlb(CORPOS[id].caminho)), ...(helmet.modelo.tipo==='glb'?[carregarGlb(helmet.modelo.caminho)]:[])]);
  const physics=new Physics(100), scene=new THREE.Scene();
  const knight=new Cavaleiro(physics,scene,{
    corpo:'noxariel',cabeca:face,elmoDaLoja:id!=='elmo-capelo',elmoDeCorpo:helmet.elmoDeCorpo,proporcao:{altura,largura},
    cavalo:item(EQUIPAMENTO_INICIAL.cavalo).modelo,lanca:item(EQUIPAMENTO_INICIAL.lanca).modelo,
    armadura:item('armadura-01-2').modelo,elmo:helmet.modelo,escudo:item(EQUIPAMENTO_INICIAL.escudo).modelo,heraldica:HERALDICA_JOGADOR,
  },'jogador',0,()=>2,3,.7);
  knight.reiniciar(0); knight.ragdoll.sincronizarVisual(); scene.updateMatrixWorld(true);
  const renderer=rendererShared??=new THREE.WebGLRenderer({antialias:true,alpha:false}); renderer.setSize(600,700); renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=.9; renderer.setClearColor('#242327');
  const pm=new THREE.PMREMGenerator(renderer); const env=pm.fromScene(new RoomEnvironment(),.04); pm.dispose();scene.environment=env.texture;scene.environmentIntensity=.5;
  const light=new THREE.DirectionalLight('#fff1d6',2);light.position.set(2,4,4);scene.add(light,new THREE.HemisphereLight('#f8eedb','#453d35',1));
  const socket=knight.ragdoll.sockets.get('socket_head')!, center=socket.getWorldPosition(new THREE.Vector3());
  const camera=new THREE.PerspectiveCamera(30,600/700,.01,20);camera.position.copy(center).add(new THREE.Vector3(.35,.10,1.1).applyQuaternion(knight.conjunto.quaternion));camera.lookAt(center.clone().add(new THREE.Vector3(0,-.035,0)));
  renderer.render(scene,camera);
  const anatomy=socket.getObjectByName('cabeca_humana')!;
  const metals: THREE.Object3D[]=[];
  knight.ragdoll.raiz.traverse(o=>{
    if(!(o instanceof THREE.Mesh)||o===anatomy||anatomy.getObjectById(o.id))return;
    if(o instanceof THREE.SkinnedMesh){const si=o.geometry.getAttribute('skinIndex');if(si && si.count && si.getX(0)===1 && si.getX(Math.floor(si.count/2))===1)metals.push(o);}
    else if(o.parent && socket.getObjectById(o.id) && !socket.getObjectByName('corpo_interno_cabeca')?.getObjectById(o.id))metals.push(o);
  });
  const coords=[[-.035,-.04],[0,-.04],[.035,-.04],[0,-.08]];
  const coverage=coords.map(([x,y])=>{
    const ray=new THREE.Raycaster(socket.localToWorld(new THREE.Vector3(x*altura,y*altura,.5)),new THREE.Vector3(0,0,-1).transformDirection(socket.matrixWorld),0,1);
    const skin=ray.intersectObject(anatomy,true)[0],metal=ray.intersectObjects(metals,true)[0];
    return {x,y,skin:skin?.distance??null,metal:metal?.distance??null,covered:!!metal&&(!skin||metal.distance<skin.distance)};
  });
  const eyeWindows=[-.025,-.015,-.005,.005,.015,.025,.035].map(y=>{
    const visible=[-.03,.03].map(x=>{
      const ray=new THREE.Raycaster(socket.localToWorld(new THREE.Vector3(x*altura,y*altura,.5)),new THREE.Vector3(0,0,-1).transformDirection(socket.matrixWorld),0,1);
      const skin=ray.intersectObject(anatomy,true)[0],metal=ray.intersectObjects(metals,true)[0];
      return !!skin&&(!metal||metal.distance>skin.distance);
    });
    return {y,visible};
  });
  const image=renderer.domElement.toDataURL('image/png');
  const triangleCount=metals.reduce((sum,o)=>{const g=(o as THREE.Mesh).geometry;return sum+(g.index?.count??g.getAttribute('position').count)/3;},0);
  const headBounds=new THREE.Box3().setFromObject(anatomy).getSize(new THREE.Vector3()).toArray();
  const helmetBounds=metals.map(o=>{const box=new THREE.Box3().setFromObject(o).applyMatrix4(socket.matrixWorld.clone().invert());return {min:box.min.toArray(),max:box.max.toArray()};});
  const inverse=socket.matrixWorld.clone().invert();
  const helmetSections=[[-.13,-.05],[-.05,.03],[.03,.11]].map(([lo,hi])=>{
    const box=new THREE.Box3();const v=new THREE.Vector3();
    for(const o of metals){const mesh=o as THREE.Mesh,pos=mesh.geometry.getAttribute('position'),idx=mesh.geometry.index;for(let k=0;k<(idx?.count??pos.count);k++){const i=idx?.getX(k)??k;mesh.getVertexPosition(i,v);v.applyMatrix4(mesh.matrixWorld).applyMatrix4(inverse);if(v.y>=lo*altura&&v.y<=hi*altura)box.expandByPoint(v);}}
    return {lo,hi,min:box.min.toArray(),max:box.max.toArray()};
  });
  knight.dispose();physics.dispose();env.dispose();
  return {id,face,altura,largura,image,coverage,eyeWindows,triangleCount,headBounds,helmetBounds,helmetSections};
}
