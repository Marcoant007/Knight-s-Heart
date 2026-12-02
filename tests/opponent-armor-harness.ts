import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { carregarGlb } from '../src/assets/Assets';
import { CORPOS } from '../src/data/corpos';
import { item, EQUIPAMENTO_INICIAL, HERALDICA_JOGADOR } from '../src/data/equipamentos';
import { Cavaleiro } from '../src/entities/Cavaleiro';
import { Physics, iniciarRapier } from '../src/systems/Physics';
let renderer:THREE.WebGLRenderer|undefined;

export async function revisar(corpo:string,fotografar=false){
  await iniciarRapier();const helmet=item('elmo-01-5').modelo;
  const base=await carregarGlb(CORPOS[corpo].caminho);
  if(helmet.tipo==='glb')await carregarGlb(helmet.caminho);
  const scene=new THREE.Scene(),physics=new Physics(100);
  const knight=new Cavaleiro(physics,scene,{
    corpo,armadura:{tipo:'placeholder',cor:'#8f9499',detalhe:'#7c2f2f',variante:0},
    elmo:helmet,cavalo:item(EQUIPAMENTO_INICIAL.cavalo).modelo,
    lanca:item(EQUIPAMENTO_INICIAL.lanca).modelo,escudo:item(EQUIPAMENTO_INICIAL.escudo).modelo,heraldica:HERALDICA_JOGADOR,
  },'oponente',0,()=>2,3,.7);
  knight.reiniciar(0);knight.ragdoll.sincronizarVisual();scene.updateMatrixWorld(true);
  const meshes:THREE.Mesh[]=[];knight.ragdoll.raiz.traverse(o=>{if(o instanceof THREE.Mesh)meshes.push(o);});
  const hasAnatomy=!!knight.ragdoll.raiz.getObjectByName('cabeca_humana')||!!knight.ragdoll.raiz.getObjectByName('corpo_humano_completo');
  const shells=meshes.filter(m=>m.name.startsWith('corpo_'));
  const lining=meshes.flatMap(m=>Array.isArray(m.material)?m.material:[m.material]).filter(m=>m.userData.forroInterior);
  const sourceMaps=new Set<THREE.Texture>();base.traverse(o=>{if(o instanceof THREE.Mesh)for(const mat of Array.isArray(o.material)?o.material:[o.material])for(const v of Object.values(mat))if(v instanceof THREE.Texture)sourceMaps.add(v);});
  const mapsPreserved=shells.every(m=>sourceMaps.has((m.material as THREE.MeshStandardMaterial).map!));
  const photos:Record<string,string>={};let env:THREE.WebGLRenderTarget|undefined;
  if(fotografar){
    renderer??=new THREE.WebGLRenderer({antialias:true});renderer.setSize(800,900);renderer.setClearColor('#302d29');renderer.toneMapping=THREE.ACESFilmicToneMapping;
    const pm=new THREE.PMREMGenerator(renderer),room=new RoomEnvironment();env=pm.fromScene(room,.04);room.dispose();pm.dispose();scene.environment=env.texture;
    const light=new THREE.DirectionalLight('#fff1d6',2);light.position.set(2,4,4);scene.add(light,new THREE.HemisphereLight('#f4f0e3','#48443b',1));
    const target=knight.ragdoll.sockets.get('socket_head')!.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0,-.23,0));
    const camera=new THREE.PerspectiveCamera(32,800/900,.01,20);
    for(const [id,offset]of Object.entries({frente:[.15,.08,1.65],lado:[1.6,.02,.35],costas:[0,.08,-1.65]})){
      camera.position.copy(target).add(new THREE.Vector3(...offset));camera.lookAt(target);renderer.render(scene,camera);photos[id]=renderer.domElement.toDataURL('image/png');
    }
  }
  const p=new THREE.Vector3();
  const vertices=meshes.reduce((n,m)=>n+(m.geometry.index?.count??m.geometry.getAttribute('position').count)/3,0);
  knight.ragdoll.derrubar(new THREE.Vector3(2,1,0),new THREE.Vector3(0,1.7,0),'tronco');
  for(let i=0;i<30;i++)physics.step(1/60);knight.ragdoll.sincronizarVisual();scene.updateMatrixWorld(true);
  const finite=shells.every(m=>{const a=m.geometry.getAttribute('position');for(let i=0;i<a.count;i++)if(!m.getVertexPosition(i,p).toArray().every(Number.isFinite))return false;return true;});
  const own=new Set<THREE.BufferGeometry|THREE.Material>();
  for(const m of meshes){if(m.geometry.userData.propria)own.add(m.geometry);for(const mat of Array.isArray(m.material)?m.material:[m.material])if(mat.userData.propria)own.add(mat);}
  let disposed=0,cacheDisposed=0;for(const r of own)r.addEventListener('dispose',()=>disposed++);
  const onDispose=()=>cacheDisposed++;for(const t of sourceMaps)t.addEventListener('dispose',onDispose);
  const report={corpo,hasAnatomy,meshCount:meshes.length,shells:shells.length,lining:lining.length,mapsPreserved,
    interiorsDark:lining.every(mat=>mat.side===THREE.DoubleSide&&mat.customProgramCacheKey().endsWith(':forro-armadura-oponente-v1')),
    vertices,finite,owned:own.size,photos};
  knight.dispose();physics.dispose();env?.dispose();for(const t of sourceMaps)t.removeEventListener('dispose',onDispose);
  return {...report,disposed,cacheDisposed};
}
