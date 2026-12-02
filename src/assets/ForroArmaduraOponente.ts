import * as THREE from 'three';
import type { Ragdoll } from '../entities/Ragdoll';

/** Preserve the shell's original exterior; its reverse faces form a dark, opaque lining. */
export function forrarArmaduraOponente(ragdoll:Ragdoll):void {
  const copies=new Map<THREE.Material,THREE.Material>();
  ragdoll.raiz.traverse(o=>{
    if(!(o instanceof THREE.Mesh))return;
    const forrar=(original:THREE.Material):THREE.Material=>{
      const existing=copies.get(original);if(existing)return existing;
      const mat=original.userData.propria?original:original.clone();
      mat.userData.propria=true;mat.userData.forroInterior=true;mat.side=THREE.DoubleSide;
      const compile=mat.onBeforeCompile,key=mat.customProgramCacheKey();
      mat.onBeforeCompile=(shader,renderer)=>{
        compile.call(mat,shader,renderer);
        shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_fragment>',`
          if (!gl_FrontFacing) {
            diffuseColor.rgb = vec3(0.008, 0.009, 0.011);
            roughnessFactor = 1.0;
            metalnessFactor = 0.0;
          }
          #include <lights_physical_fragment>
        `);
      };
      mat.customProgramCacheKey=()=>`${key}:forro-armadura-oponente-v1`;
      mat.needsUpdate=true;copies.set(original,mat);return mat;
    };
    o.material=Array.isArray(o.material)?o.material.map(forrar):forrar(o.material);
  });
}
