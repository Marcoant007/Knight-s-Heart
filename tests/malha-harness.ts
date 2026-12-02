import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { carregarGlb } from '../src/assets/Assets';
import { precarregarDetalhesMalha } from '../src/assets/MalhaArmadura';
import { CORPOS } from '../src/data/corpos';
import { CABECAS } from '../src/data/cabecas';
import { MALHA } from '../src/data/malha';
import { item, EQUIPAMENTO_INICIAL, HERALDICA_JOGADOR } from '../src/data/equipamentos';
import { Cavaleiro } from '../src/entities/Cavaleiro';
import { Physics, iniciarRapier } from '../src/systems/Physics';

let renderer:THREE.WebGLRenderer|undefined;

export async function revisar(corpo='vagabundo', fotografar=false) {
  await iniciarRapier();
  const bases=await Promise.all([carregarGlb(CORPOS[corpo].caminho),carregarGlb(CORPOS.humano.caminho),
    carregarGlb(CABECAS.masculino.caminho),carregarGlb(MALHA.camisa),carregarGlb(MALHA.partes)]);
  await precarregarDetalhesMalha();
  const snapshot=bases.map(base=>{
    const geometrias:THREE.BufferGeometry[]=[];base.traverse(o=>{if(o instanceof THREE.Mesh)geometrias.push(o.geometry);});
    return geometrias.map(g=>({g,array:Array.from(g.getAttribute('position').array)}));
  }).flat();
  const scene=new THREE.Scene(),physics=new Physics(100);
  const knight=new Cavaleiro(physics,scene,{
    corpo, cabeca:'masculino',
    armadura:{tipo:'placeholder',cor:'#7d7466',detalhe:'#4a3b2a',variante:0},
    elmo:item(EQUIPAMENTO_INICIAL.elmo).modelo, cavalo:item(EQUIPAMENTO_INICIAL.cavalo).modelo,
    lanca:item(EQUIPAMENTO_INICIAL.lanca).modelo,escudo:item(EQUIPAMENTO_INICIAL.escudo).modelo,heraldica:HERALDICA_JOGADOR,
  },'jogador',0,()=>2,3,.7);
  knight.reiniciar(0);knight.ragdoll.sincronizarVisual();scene.updateMatrixWorld(true);
  const meshes:THREE.SkinnedMesh[]=[];
  knight.ragdoll.raiz.traverse(o=>{if(o instanceof THREE.SkinnedMesh&&o.userData.malha)meshes.push(o);});
  const gola=meshes.find(m=>m.name==='camalha_articulada')!;
  const mat=gola.material as THREE.MeshStandardMaterial;
  const materials=meshes.map(m=>m.material as THREE.MeshStandardMaterial);
  const pesos=gola.geometry.getAttribute('skinWeight');
  let blended=0,head=0,torso=0;
  for(let i=0;i<pesos.count;i++){
    if(pesos.getX(i)>.01&&pesos.getY(i)>.01)blended++;
    if(pesos.getX(i)>.999)torso++;if(pesos.getY(i)>.999)head++;
  }
  const before=Array.from({length:pesos.count},(_,i)=>gola.getVertexPosition(i,new THREE.Vector3()));
  const bone=knight.ragdoll.partes.get('cabeca')!.visual;
  bone.rotateX(.3);scene.updateMatrixWorld(true);
  let headMotion=0,torsoMotion=0;
  for(let i=0;i<pesos.count;i++){
    const moved=before[i].distanceTo(gola.getVertexPosition(i,new THREE.Vector3()));
    if(pesos.getY(i)>.999)headMotion=Math.max(headMotion,moved);
    if(pesos.getY(i)===0)torsoMotion=Math.max(torsoMotion,moved);
  }
  knight.ragdoll.sincronizarVisual();scene.updateMatrixWorld(true);
  // Original helmet geometry must surround the same anatomical axis as the inner head.
  const socket=knight.ragdoll.sockets.get('socket_head')!,inverse=socket.matrixWorld.clone().invert();
  const cranio=new THREE.Box3(),p=new THREE.Vector3();
  knight.ragdoll.raiz.traverse(o=>{
    if(!(o instanceof THREE.SkinnedMesh)||o.userData.malha||o.userData.forro)return;
    const indices=o.geometry.index,ids=o.geometry.getAttribute('skinIndex'),w=o.geometry.getAttribute('skinWeight');
    for(let k=0;k<(indices?.count??0);k++){
      const i=indices!.getX(k);if(ids.getX(i)!==1||w.getX(i)<.95)continue;
      o.getVertexPosition(i,p);p.applyMatrix4(o.matrixWorld).applyMatrix4(inverse);
      if(p.y>.02&&p.y<.07)cranio.expandByPoint(p);
    }
  });
  const centro=cranio.isEmpty()?null:cranio.getCenter(new THREE.Vector3()).toArray();
  const fotos:Record<string,string>={};
  let performance:unknown=null,env:THREE.WebGLRenderTarget|undefined;
  if(fotografar){
    renderer??=new THREE.WebGLRenderer({antialias:true});renderer.setSize(800,900);renderer.setClearColor('#302d29');
    renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1;
    const pm=new THREE.PMREMGenerator(renderer),room=new RoomEnvironment();env=pm.fromScene(room,.04);room.dispose();pm.dispose();scene.environment=env.texture;
    const sun=new THREE.DirectionalLight('#fff1d4',2);sun.position.set(2,4,4);scene.add(sun,new THREE.HemisphereLight('#f4f0e3','#48443b',1));
    const target=socket.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0,-.23,0)),camera=new THREE.PerspectiveCamera(32,800/900,.01,20);
    for(const [id,offset]of Object.entries({frente:[.15,.08,1.65],lado:[1.6,.02,.35],costas:[0,.08,-1.65]})){
      camera.position.copy(target).add(new THREE.Vector3(...offset));camera.lookAt(target);renderer.render(scene,camera);fotos[id]=renderer.domElement.toDataURL('image/png');
    }
    camera.position.copy(target).add(new THREE.Vector3(.15,.08,1.65));camera.lookAt(target);
    const medir=async(visible:boolean)=>{
      meshes.forEach(m=>m.visible=visible);for(let i=0;i<12;i++)renderer!.render(scene,camera);
      const frames:number[]=[];let last=await new Promise<number>(resolve=>requestAnimationFrame(resolve));
      for(let i=0;i<60;i++){
        renderer!.render(scene,camera);const now=await new Promise<number>(resolve=>requestAnimationFrame(resolve));frames.push(now-last);last=now;
      }
      frames.sort((a,b)=>a-b);return {calls:renderer!.info.render.calls,triangles:renderer!.info.render.triangles,frameP50:frames[30],frameP95:frames[57]};
    };
    performance={semMalha:await medir(false),comMalha:await medir(true)};
  }
  knight.ragdoll.derrubar(new THREE.Vector3(2,1,0),new THREE.Vector3(0,1.7,0),'tronco');
  for(let i=0;i<30;i++)physics.step(1/60);knight.ragdoll.sincronizarVisual();scene.updateMatrixWorld(true);
  const finite=meshes.every(m=>{
    for(let i=0;i<m.geometry.getAttribute('position').count;i++)if(!m.getVertexPosition(i,p).toArray().every(Number.isFinite))return false;return true;
  });
  const cacheIntacto=snapshot.every(({g,array})=>array.every((n,i)=>n===g.getAttribute('position').array[i]));
  let ownDisposed=0,cacheDisposed=0;
  const owned=new Set<THREE.BufferGeometry|THREE.Material>();meshes.forEach(m=>{owned.add(m.geometry);owned.add(m.material as THREE.Material);});
  const shared=new Set<THREE.Texture|THREE.BufferGeometry>(snapshot.map(s=>s.g));
  for(const m of materials)for(const value of Object.values(m))if(value instanceof THREE.Texture)shared.add(value);
  const onDispose=()=>cacheDisposed++;
  for(const resource of owned)resource.addEventListener('dispose',()=>ownDisposed++);
  for(const resource of shared)resource.addEventListener('dispose',onDispose);
  const triangles=meshes.reduce((n,m)=>n+m.geometry.index!.count/3,0);
  const report={corpo,centro,triangles,blended,head,torso,headMotion,torsoMotion,finite,cacheIntacto,
    pbr:!!mat.map&&!!mat.normalMap&&!!mat.roughnessMap&&!!mat.metalnessMap,
    spaces:[mat.map?.colorSpace,mat.normalMap?.colorSpace],
    texturesShared:materials.every(m=>m.map===mat.map&&m.normalMap===mat.normalMap),
    opaque:materials.every(m=>!m.transparent&&m.opacity===1&&m.alphaTest>0),
    fotos,performance};
  knight.dispose();physics.dispose();env?.dispose();
  for(const resource of shared)resource.removeEventListener('dispose',onDispose);
  return {...report,ownDisposed,owned:owned.size,cacheDisposed};
}
