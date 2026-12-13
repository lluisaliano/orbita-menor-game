const randSeed=(initial)=>()=>((initial=Math.imul(initial,1664525)+1013904223>>>0)/4294967296);

export function atmosphere(T,planet){
  const radius=planet.radius;
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.FrontSide,blending:T.AdditiveBlending,
    uniforms:{tint:{value:new T.Color(planet.color)}},
    vertexShader:`varying vec3 worldPos; varying vec3 worldNormal;
      void main(){
        vec4 w=modelMatrix*vec4(position,1.0); worldPos=w.xyz;
        worldNormal=normalize(mat3(modelMatrix)*normal);
        gl_Position=projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader:`uniform vec3 tint; varying vec3 worldPos; varying vec3 worldNormal;
      void main(){
        vec3 n=normalize(worldNormal);
        float rim=pow(1.0-clamp(dot(n,normalize(cameraPosition-worldPos)),0.0,1.0),3.7);
        float day=smoothstep(-0.3,0.65,dot(n,normalize(-worldPos)));
        gl_FragColor=vec4(mix(tint,vec3(0.65,0.80,1.0),0.32),rim*(0.09+0.38*day));
      }`,
  });
  const shell=new T.Mesh(new T.SphereGeometry(radius*1.14,38,22),material);
  shell.renderOrder=2;
  planet.group.add(shell);
}

export function starBelt(T,scene){
  const rnd=randSeed(9784);
  const positions=[], colors=[];
  const mist=new T.Color(), palette=[new T.Color("#76a3d8"),new T.Color("#c4aecb"),new T.Color("#ddd9bf")];
  const tilt=.49, ct=Math.cos(tilt),st=Math.sin(tilt);
  for(let i=0;i<1650;i++){
    const a=rnd()*Math.PI*2;
    const spread=(rnd()+rnd()+rnd()-1.5)*(.17+.16*rnd());
    const r=7400+1100*rnd(), x=Math.cos(a)*r, y=r*spread, z=Math.sin(a)*r;
    positions.push(x,y*ct-z*st,y*st+z*ct);
    mist.copy(palette[i%3]).multiplyScalar(.34+.66*rnd());
    colors.push(mist.r,mist.g,mist.b);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute("position",new T.Float32BufferAttribute(positions,3));
  geo.setAttribute("color",new T.Float32BufferAttribute(colors,3));
  const cloud=new T.Points(geo,new T.PointsMaterial({color:"#ffffff",vertexColors:true,size:8,transparent:true,opacity:.43,depthWrite:false,blending:T.AdditiveBlending}));
  scene.add(cloud);
}

export function speedDust(T,scene){
  const count=140, xyz=new Float32Array(count*3), start=new Float32Array(count*3);
  const rnd=randSeed(448);
  for(let i=0;i<count*3;i+=3){
    const phi=rnd()*Math.PI*2,r=14+88*Math.pow(rnd(),.5);
    start[i]=Math.cos(phi)*r;
    start[i+1]=Math.sin(phi)*r;
    start[i+2]=rnd()*180;
  }
  const geometry=new T.BufferGeometry(), attr=new T.BufferAttribute(xyz,3).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute("position",attr);
  const material=new T.PointsMaterial({color:"#b7d5ff",size:.51,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending});
  const dust=new T.Points(geometry,material);
  dust.frustumCulled=false;dust.visible=false;scene.add(dust);
  const right=new T.Vector3(), up=new T.Vector3(), heading=new T.Vector3();
  let advance=0,lastOpacity=0;
  return (position,direction,axis,speed,dt,visible,boost)=>{
    const strength=visible?Math.max(0,Math.min(1,(speed-63)/145)):0;
    lastOpacity+=(strength-lastOpacity)*(1-Math.exp(-dt*5));
    dust.visible=visible&&lastOpacity>.021;
    if(!dust.visible)return;
    const n=direction.lengthSq()>.1?direction:heading.set(0,0,-1);
    heading.copy(n).normalize();right.crossVectors(heading,axis).normalize();
    if(right.lengthSq()<.05)right.set(1,0,0);
    up.crossVectors(right,heading).normalize();
    dust.position.copy(position);
    advance=(advance+dt*speed*(.82+boost*.6))%180;
    for(let i=0;i<count*3;i+=3){
      const z=(start[i+2]-advance+180)%180-15,x=start[i],y=start[i+1];
      xyz[i]=x*right.x+y*up.x+z*heading.x;
      xyz[i+1]=x*right.y+y*up.y+z*heading.y;
      xyz[i+2]=x*right.z+y*up.z+z*heading.z;
    }
    attr.needsUpdate=true;
    material.opacity=lastOpacity*(boost?.64:.43);
    material.size=.38+lastOpacity*.25;
  };
}
