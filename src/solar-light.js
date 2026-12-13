export function groundLight(T,scene,renderer,enabled,coarse){
  if(!enabled)return ()=>{};
  const sunKey=new T.DirectionalLight("#ffe1b3",1);
  sunKey.castShadow=false;sunKey.visible=false;
  const camera=sunKey.shadow.camera;
  camera.left=camera.bottom=-32;camera.right=camera.top=32;
  camera.near=21;camera.far=151;camera.updateProjectionMatrix();
  sunKey.shadow.mapSize.set(coarse?512:1024,coarse?512:1024);
  sunKey.shadow.normalBias=.25;
  sunKey.shadow.bias=-.0002;
  scene.add(sunKey,sunKey.target);

  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  const incoming=new T.Vector3(),radial=new T.Vector3();
  let active=null;
  function enableLocal(body,value){
    body?.group.traverse(o=>{
      if(!o.isMesh||o.material?.transparent||o.material?.isShaderMaterial)return;
      o.castShadow=value;o.receiveShadow=value;
    });
  }
  return (p,body,landed,ship,astronaut,sunCenter)=>{
    const hasBody=body&&!!body.surfaceMesh;
    const dist=hasBody?radial.subVectors(p,body.center).length():0;
    const gap=hasBody&&dist>0?dist-body.radiusAt(radial.multiplyScalar(1/dist)):Infinity;
    incoming.subVectors(sunCenter,p).normalize();
    const day=hasBody?radial.dot(incoming):0;
    const chosen=hasBody&&(landed||gap<20)&&day>.025?body:null;
    if(active!==chosen){
      enableLocal(active,false);
      enableLocal(chosen,true);
      active=chosen;
      ship.traverse(o=>{if(o.isMesh&&!o.material?.transparent){o.castShadow=!!active;o.receiveShadow=!!active;}});
      astronaut.traverse(o=>{if(o.isMesh){o.castShadow=!!active;o.receiveShadow=!!active;}});
    }
    sunKey.visible=!!active;sunKey.castShadow=!!active;
    if(!active)return;
    sunKey.target.position.copy(p);
    sunKey.position.copy(p).addScaledVector(incoming,83);
    // Real directional shadows for key objects, over the point Sun's ambient fill.
    sunKey.intensity=(1.68-Math.min(1,p.distanceTo(sunCenter)/7.5e6)*.62)*Math.min(1,day*2.7);
  };
}
