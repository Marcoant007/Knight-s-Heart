import * as THREE from 'three';
import { SELA_LOCAL, type Ragdoll } from '../entities/Ragdoll';
import { vestirCorpo } from './CorpoArticulado';
import { CAMISA_MALHA } from '../data/malha';

let detalhes: {color:THREE.Texture;normal:THREE.Texture}|undefined;
let carregamento:Promise<void>|undefined;
export function precarregarDetalhesMalha():Promise<void>{
  return carregamento??=Promise.all(['color','normal'].map(nome=>new THREE.TextureLoader().loadAsync(`${import.meta.env.BASE_URL}textures/malha/${nome}.png`))).then(([color,normal])=>{
    for(const t of [color,normal]){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.channel=1;t.anisotropy=8;}
    color.colorSpace=THREE.SRGBColorSpace;normal.colorSpace=THREE.NoColorSpace;detalhes={color,normal};
  }).catch(error=>{carregamento=undefined;throw error;});
}

function acabamento(material: THREE.MeshStandardMaterial): void {
  material.name = 'malha_pbr_hauberk'; material.userData.propria = true;
  material.color.set('#727b83'); material.metalness = .82; material.roughness = .88;
  material.envMapIntensity = .65; material.normalScale.set(.8,.8);
  // Alpha-tested rings reveal the padded garment beneath, without transparent sorting artifacts.
  material.transparent = false; material.opacity = 1; material.alphaTest = .4;
  material.side = THREE.DoubleSide;
  if(detalhes){material.map=detalhes.color;material.normalMap=detalhes.normal;material.normalScale.set(.75,.75);}
}

export function vestirMalha(ragdoll: Ragdoll, camisa: THREE.Object3D, partes: THREE.Object3D): void {
  const malhas = vestirCorpo(camisa,ragdoll,CAMISA_MALHA,'#ffffff');
  for(const objeto of malhas){
    const mesh=objeto as THREE.SkinnedMesh;
    mesh.name='camisa_malha';mesh.userData.malha=true;
    ajustarCamisa(mesh,ragdoll);
    const uv=mesh.geometry.getAttribute('uv'),detalhe=new Float32Array(uv.count*2);
    for(let i=0;i<uv.count;i++){detalhe[i*2]=uv.getX(i)*24;detalhe[i*2+1]=uv.getY(i)*24;}
    mesh.geometry.setAttribute('uv1',new THREE.Float32BufferAttribute(detalhe,2));mesh.geometry.deleteAttribute('tangent');
    acabamento(mesh.material as THREE.MeshStandardMaterial);
  }
  const fonte=partes.getObjectByName('chainmail_Final_0') as THREE.Mesh | undefined;
  if(!fonte||!malhas.length)return;
  const geo=fonte.geometry.clone(),pos=geo.getAttribute('position'),uv=geo.getAttribute('uv');
  const ids:number[]=[],pesos:number[]=[],detalhe:number[]=[];
  const {altura,largura}=ragdoll.proporcao;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    const t=THREE.MathUtils.clamp((y+.292)/.214,0,1),w=THREE.MathUtils.smoothstep(t,.25,.88);
    const abertura=THREE.MathUtils.lerp(1.05,1,t),porte=THREE.MathUtils.lerp(largura,1,w);
    pos.setXYZ(i,x*abertura*porte*altura,(2.08-SELA_LOCAL.y+y*.65-.02)*altura,z*abertura*porte*altura+.04*altura);
    // The source panel is an invisible guide under thousands of separate rings.
    // Reuse its contour with the hauberk's baked ring PBR atlas, instead of those ring meshes.
    const u=(Math.atan2(z,x)/Math.PI/2+1)%1;
    uv.setXY(i,.09+u*.24,.25+(1-t)*.40);detalhe.push(u*8,t*5);
    ids.push(0,1,0,0);pesos.push(1-w,w,0,0);
  }
  geo.deleteAttribute('tangent');geo.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(ids,4));
  geo.setAttribute('uv1',new THREE.Float32BufferAttribute(detalhe,2));
  geo.setAttribute('skinWeight',new THREE.Float32BufferAttribute(pesos,4));geo.computeVertexNormals();geo.userData.propria=true;
  const bones=[...ragdoll.partes.values()];
  const skeleton=new THREE.Skeleton(bones.map(p=>p.visual) as THREE.Bone[],bones.map(p=>new THREE.Matrix4().compose(p.repousoPos,p.repousoQuat,new THREE.Vector3(1,1,1)).invert()));
  const mat=((malhas[0] as THREE.Mesh).material as THREE.MeshStandardMaterial).clone();mat.userData.propria=true;
  const coifa=new THREE.SkinnedMesh(geo,mat);coifa.name='camalha_articulada';coifa.userData.malha=true;
  coifa.frustumCulled=false;coifa.castShadow=coifa.receiveShadow=true;
  coifa.bind(skeleton,new THREE.Matrix4());ragdoll.raiz.add(coifa);
}

/** Fit the loose source shirt beneath the plates, keeping the original UVs/topology. */
function ajustarCamisa(mesh:THREE.SkinnedMesh,ragdoll:Ragdoll):void {
  const pos=mesh.geometry.getAttribute('position'),ids=mesh.geometry.getAttribute('skinIndex'),weights=mesh.geometry.getAttribute('skinWeight');
  const parts=[...ragdoll.partes.values()],direct=mesh.skeleton.boneInverses.map(m=>m.clone().invert());
  const source=new THREE.Vector3(),local=new THREE.Vector3(),result=new THREE.Vector3();
  for(let i=0;i<pos.count;i++){
    source.fromBufferAttribute(pos,i);result.set(0,0,0);
    for(let k=0;k<4;k++){
      const w=weights.getComponent(i,k);if(!w)continue;const b=ids.getComponent(i,k),part=parts[b];
      local.copy(source).applyMatrix4(mesh.skeleton.boneInverses[b]);
      const rx=part.def.raio*.90,rz=rx*(part.def.id==='tronco'?.78:.96);
      const radius=Math.hypot(local.x/rx,local.z/rz),fit=Math.pow(1+Math.pow(radius,8),-1/8);
      local.x*=fit;local.z*=fit;result.addScaledVector(local.applyMatrix4(direct[b]),w);
    }
    pos.setXYZ(i,result.x,result.y,result.z);
  }
  mesh.geometry.computeVertexNormals();
}
