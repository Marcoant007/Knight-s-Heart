import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { carregarGlb } from '../src/assets/Assets';
import { CORPOS } from '../src/data/corpos';
import { CABECAS } from '../src/data/cabecas';
import { item, HERALDICA_JOGADOR, EQUIPAMENTO_INICIAL } from '../src/data/equipamentos';
import { Cavaleiro } from '../src/entities/Cavaleiro';
import { Physics, iniciarRapier } from '../src/systems/Physics';
import type { Proporcao } from '../src/entities/Ragdoll';

let renderer: THREE.WebGLRenderer | undefined;

export async function revisar(armaduraId='armadura-01-2', proporcao: Proporcao={altura:1,largura:1}, fotografar=false) {
  await iniciarRapier();
  await Promise.all([carregarGlb(CABECAS.masculino.caminho), ...['humano','noxariel','crimson','milanesa','salvador'].map(id=>carregarGlb(CORPOS[id].caminho))]);
  const scene=new THREE.Scene(), physics=new Physics(100);
  const knight=new Cavaleiro(physics,scene,{
    corpo:'noxariel', cabeca:'masculino', proporcao, elmoDaLoja:true, elmoDeCorpo:'salvador',
    elmo:item('elmo-cruzado').modelo, armadura:item(armaduraId).modelo,
    cavalo:item(EQUIPAMENTO_INICIAL.cavalo).modelo,lanca:item(EQUIPAMENTO_INICIAL.lanca).modelo,
    escudo:item(EQUIPAMENTO_INICIAL.escudo).modelo,heraldica:HERALDICA_JOGADOR,
  },'jogador',0,()=>2,3,.7);
  knight.reiniciar(0);knight.ragdoll.sincronizarVisual();scene.updateMatrixWorld(true);
  const forros:THREE.SkinnedMesh[]=[];
  knight.ragdoll.raiz.traverse(o=>{if(o instanceof THREE.SkinnedMesh&&o.userData.forro)forros.push(o);});
  const gola=forros.find(m=>m.name==='gola_forro_articulada')!;
  const corpo=forros.find(m=>m.name==='corpo_humano_completo')!;
  const centro=knight.ragdoll.sockets.get('socket_head')!.getWorldPosition(new THREE.Vector3());
  const fotos:Record<string,string>={};
  let env:THREE.WebGLRenderTarget|undefined;
  if(fotografar){
    renderer??=new THREE.WebGLRenderer({antialias:true});renderer.setSize(800,900);
    renderer.setClearColor('#302d29');renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.1;
    const pm=new THREE.PMREMGenerator(renderer),room=new RoomEnvironment();env=pm.fromScene(room,.04);room.dispose();pm.dispose();scene.environment=env.texture;
    const sun=new THREE.DirectionalLight('#fff1d4',3);sun.position.set(-2,4,-4);scene.add(sun,new THREE.HemisphereLight('#f4f0e3','#48443b',1));
    const camera=new THREE.PerspectiveCamera(32,800/900,.01,20),target=centro.clone().add(new THREE.Vector3(0,-.27,0));
    for(const [id,offset] of Object.entries({frente:[.12,.05,1.9],lado:[-1.7,.02,.5],costas:[0,.05,-1.9]})){
      camera.position.copy(target).add(new THREE.Vector3(...offset).applyQuaternion(knight.conjunto.quaternion));camera.lookAt(target);
      renderer.render(scene,camera);fotos[id]=renderer.domElement.toDataURL('image/png');
    }
    knight.ragdoll.raiz.traverse(o=>{if(o instanceof THREE.Mesh&&!o.userData.forro)o.visible=false;});
    knight.conjunto.visible=false;
    camera.position.copy(target).add(new THREE.Vector3(.2,0,2.4).applyQuaternion(knight.conjunto.quaternion));camera.lookAt(target.clone().add(new THREE.Vector3(0,-.15,0)));
    renderer.render(scene,camera);fotos.forro=renderer.domElement.toDataURL('image/png');
    knight.ragdoll.raiz.traverse(o=>{if(o instanceof THREE.Mesh)o.visible=true;});knight.conjunto.visible=true;
  }
  const sondar=()=>{
    scene.updateMatrixWorld(true);
    // SkinnedMesh caches raycast bounds; the fall moves the neck beyond its initial sphere.
    for(const m of forros)m.computeBoundingSphere();
    const socket=knight.ragdoll.sockets.get('socket_head')!;
    return [-.10,-.135,-.17,-.20].map(y=>{
      const p=socket.localToWorld(new THREE.Vector3(0,y*proporcao.altura,0));
      const dir=new THREE.Vector3(0,0,-1).transformDirection(socket.matrixWorld);
      const ray=new THREE.Raycaster(p.clone().addScaledVector(dir,-.4),dir,0,.8);
      return ray.intersectObjects(forros,false).length;
    });
  };
  const montado=sondar();
  const sondarJuntas=()=>{
    scene.updateMatrixWorld(true);
    for(const m of forros)m.computeBoundingSphere();
    return ['bracoD','bracoE','antebracoD','antebracoE','canelaD','canelaE'].map(id=>{
      const parte=knight.ragdoll.partes.get(id as import('../src/entities/Ragdoll').ParteId)!;
      const comprimento=new THREE.Vector3(...parte.def.fim!).distanceTo(new THREE.Vector3(...parte.def.junta));
      const centro=parte.visual.localToWorld(new THREE.Vector3(0,-comprimento/2,0));
      const dir=new THREE.Vector3(0,0,-1).transformDirection(parte.visual.matrixWorld);
      const ray=new THREE.Raycaster(centro.clone().addScaledVector(dir,-.3),dir,0,.6);
      return {id,cobertura:ray.intersectObjects(forros,false).length};
    });
  };
  const juntasMontado=sondarJuntas();
  const materiais=forros.map(m=>({nome:(m.material as THREE.Material).name,opacity:(m.material as THREE.Material).opacity}));
  const originais=!!corpo.geometry.getAttribute('_ragdoll_joints');
  const verticesGola=gola.geometry.getAttribute('position').count;
  const antes=new THREE.Vector3();gola.getVertexPosition(Math.floor(verticesGola/2),antes);
  knight.ragdoll.derrubar(new THREE.Vector3(1,1,0),new THREE.Vector3(0,1.7,0),'tronco');
  for(let i=0;i<15;i++)physics.step(1/60);
  knight.ragdoll.sincronizarVisual();
  const caindo=sondar();
  const juntasCaindo=sondarJuntas();
  const depois=new THREE.Vector3();gola.getVertexPosition(Math.floor(verticesGola/2),depois);
  const moveu=antes.distanceTo(depois);
  const indices=gola.geometry.getAttribute('skinIndex'),weights=gola.geometry.getAttribute('skinWeight');
  let mistura=0;for(let i=0;i<indices.count;i++)if(weights.getX(i)>0&&weights.getY(i)>0)mistura++;
  const finite=forros.every(m=>{
    const p=new THREE.Vector3();for(let i=0;i<m.geometry.getAttribute('position').count;i++){m.getVertexPosition(i,p);if(!p.toArray().every(Number.isFinite))return false;}return true;
  });
  knight.dispose();physics.dispose();env?.dispose();
  return {montado,caindo,juntasMontado,juntasCaindo,moveu,mistura,finite,originais,materiais,fotos};
}
