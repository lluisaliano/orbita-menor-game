import * as T from "three";

// Screen x/y are stored after perspective division. Interpolate x*w and y*w
// at the near plane so terrain does not disappear where it meets the camera.
export function clipNear(vertices,near=.24) {
  const clipped=[];
  for(let i=0;i<vertices.length;i++){
    const a=vertices[i],b=vertices[(i+1)%vertices.length];
    const inside=a[2]>=near,next=b[2]>=near;
    if(inside)clipped.push(a);
    if(inside!==next){
      const t=(near-a[2])/(b[2]-a[2]);
      clipped.push([((1-t)*a[0]*a[2]+t*b[0]*b[2])/near,
        ((1-t)*a[1]*a[2]+t*b[1]*b[2])/near,near]);
    }
  }
  return clipped;
}

// Software 3D fallback for devices or embedded browsers without WebGL2.
// The game loop and camera are shared; only the last rendering stage changes.
export class SoftwareRenderer {
  constructor(canvas) {
    this.canvas=canvas; this.ctx=canvas.getContext("2d",{alpha:false});
    if(!this.ctx)throw new Error("No 2D canvas support");
    this.pixelRatio=1; this.rows=[]; this.vp=new T.Matrix4(); this.frustum=new T.Frustum();
    this.matrix=new T.Matrix4(); this.model=new T.Matrix4();this.instance=new T.Matrix4();
    this.tmp=new T.Vector4(); this.normal=new T.Vector3();this.world=new T.Vector3(); this.origin=new T.Vector3();
    this.materialImages=new WeakMap();this.instanceColor=new T.Color();
  }
  setPixelRatio(){this.pixelRatio=1;}
  setSize(w,h){this.canvas.width=Math.max(1,w|0);this.canvas.height=Math.max(1,h|0);}
  project(x,y,z,m,w,h) {
    const p=this.tmp.set(x,y,z,1).applyMatrix4(m);
    const safeW=Math.abs(p.w)>.000001?p.w:(p.w<0?-.000001:.000001);
    return [w*(.5+.5*p.x/safeW),h*(.5-.5*p.y/safeW),safeW];
  }
  paintParticles(obj,w,h) {
    const mat=obj.material,a=obj.geometry.attributes.position, m=this.matrix.multiplyMatrices(this.vp,obj.matrixWorld);
    for(let i=0;i<a.count;i++){const p=this.project(a.getX(i),a.getY(i),a.getZ(i),m,w,h);
      if(p[2]<=.3||p[0]<0||p[0]>w||p[1]<0||p[1]>h)continue;
      this.rows.push({d:p[2],dot:p,r:Math.max(.7,Math.min(3.2,(mat.size??2)*h/Math.max(1,p[2])*.5)),color:"#"+mat.color.getHexString(),opacity:mat.opacity??1});}
  }
  localTexture(mat){
    const img=mat.map?.image;
    if(!img?.width)return null;
    if(this.materialImages.has(img))return this.materialImages.get(img);
    try{
      const c=document.createElement("canvas");c.width=128;c.height=128;
      const draw=c.getContext("2d",{willReadFrequently:true});draw.drawImage(img,0,0,128,128);
      const data={w:128,h:128,image:draw.getImageData(0,0,128,128).data};
      this.materialImages.set(img,data);return data;
    }catch{this.materialImages.set(img,null);return null;}
  }
  addMesh(obj,model,w,h,instanceColor) {
    const geo=obj.geometry,a=geo.attributes.position,mat=Array.isArray(obj.material)?obj.material[0]:obj.material;
    if(!a||!mat)return;
    const clr=geo.attributes.color,norm=geo.attributes.normal,uv=geo.attributes.uv,idx=geo.index;
    const texture=obj.userData.colorMap??this.localTexture(mat);
    const isGround=typeof obj.name==="string"&&obj.name.startsWith("Superficie mineral:");
    const m=this.matrix.multiplyMatrices(this.vp,model);
    const vertices=Array.from({length:a.count},(_,i)=>this.project(a.getX(i),a.getY(i),a.getZ(i),m,w,h));
    const base=mat.color??new T.Color(mat.uniforms?.clock?"#ffaa4f":"#aaaaaa");
    const color=new T.Color(base),tint=new T.Color(),p0=new T.Vector3(),p1=new T.Vector3(),p2=new T.Vector3(),light=new T.Vector3(.5,.8,.42).normalize();
    const solar=this.solarLight&&Boolean(this.sunDirection);
    if(solar)light.copy(this.sunDirection);
    const primitiveCount=(idx?.count??a.count)/3;
    for(let f=0;f<primitiveCount;f++){
      let i=f*3,j=i+1,k=i+2;
      if(idx){i=idx.getX(i);j=idx.getX(j);k=idx.getX(k);}
      const orig=[vertices[i],vertices[j],vertices[k]];
      const cut=orig[0][2]<.24||orig[1][2]<.24||orig[2][2]<.24;
      const poly=cut?clipNear(orig):orig;
      if(poly.length<3)continue;
      const [p,q,r]=poly;
      let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
      for(const v of poly){minX=Math.min(minX,v[0]);maxX=Math.max(maxX,v[0]);minY=Math.min(minY,v[1]);maxY=Math.max(maxY,v[1]);}
      if(maxX<0||minX>w||maxY<0||minY>h)continue;
      const area=(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
      if((mat.side===T.FrontSide&&area>=0)||(mat.side===T.BackSide&&area<=0)||Math.abs(area)<.1)continue;
      color.copy(base);
      if(instanceColor)color.multiply(instanceColor);
      if(texture&&uv){
        const {w:tw,h:th,image}=texture;
        const u=(uv.getX(i)+uv.getX(j)+uv.getX(k))/3;
        const v=(uv.getY(i)+uv.getY(j)+uv.getY(k))/3;
        const px=Math.min(tw-1,Math.max(0,Math.floor(u*tw)));
        const py=Math.min(th-1,Math.max(0,Math.floor((1-v)*th)));
        const x=(py*tw+px)*4;
        color.multiply(tint.setRGB(image[x]/255,image[x+1]/255,image[x+2]/255,T.SRGBColorSpace));
      }else if(clr&&mat.vertexColors)color.multiply(tint.setRGB((clr.getX(i)+clr.getX(j)+clr.getX(k))/3,(clr.getY(i)+clr.getY(j)+clr.getY(k))/3,(clr.getZ(i)+clr.getZ(j)+clr.getZ(k))/3));
      if(!mat.isMeshBasicMaterial){
        if(isGround&&norm){
          p0.fromBufferAttribute(norm,i);p1.fromBufferAttribute(norm,j);p2.fromBufferAttribute(norm,k);
          this.normal.copy(p0).add(p1).add(p2).transformDirection(model).normalize();
        }else{
          p0.fromBufferAttribute(a,i);p1.fromBufferAttribute(a,j);p2.fromBufferAttribute(a,k);
          this.normal.crossVectors(p1.sub(p0),p2.sub(p0)).transformDirection(model).normalize();
        }
        const lightAmount=this.normal.dot(light);
        const fill=mat.uniforms?.clock?.value!==undefined?.9:solar?.38:.66;
        color.multiplyScalar(isGround?.29+1.13*Math.max(0,lightAmount):fill+(solar?.74:.39)*Math.max(solar?0:-.35,lightAmount));
      }
      if(mat.emissive){
        const e=.2*mat.emissiveIntensity;
        color.r+=mat.emissive.r*e;color.g+=mat.emissive.g*e;color.b+=mat.emissive.b*e;
      }
      const depth=(p[2]+q[2]+r[2])/3;
      const decal=!cut&&isGround&&texture?.source&&uv&&depth<120&&Math.abs(area)>750
        ? {image:texture.source,uvs:[i,j,k].map(j=>[uv.getX(j)*texture.source.width,(1-uv.getY(j))*texture.source.height])}:null;
      const paint="#"+color.getHexString(),opacity=mat.opacity??1;
      this.rows.push({d:depth,p,q,r,color:paint,opacity,decal});
      if(poly.length===4)this.rows.push({d:(p[2]+r[2]+poly[3][2])/3,p,q:r,r:poly[3],color:paint,opacity,decal:null});
    }
  }
  paintDetail(e) {
    const {ctx}=this,{image,uvs:[u,v,w]}=e.decal;
    const a=v[0]-u[0],b=w[0]-u[0],c=v[1]-u[1],d=w[1]-u[1],det=a*d-b*c;
    if(!det||image.width<1||image.height<1)return;
    const ex=e.q[0]-e.p[0],fx=e.r[0]-e.p[0],ey=e.q[1]-e.p[1],fy=e.r[1]-e.p[1];
    const ax=(ex*d-fx*c)/det,bx=(fx*a-ex*b)/det,ay=(ey*d-fy*c)/det,by=(fy*a-ey*b)/det;
    const tx=e.p[0]-ax*u[0]-bx*u[1],ty=e.p[1]-ay*u[0]-by*u[1];
    const sx=Math.max(0,Math.floor(Math.min(u[0],v[0],w[0])));
    const sy=Math.max(0,Math.floor(Math.min(u[1],v[1],w[1])));
    const sw=Math.min(image.width,Math.ceil(Math.max(u[0],v[0],w[0])))-sx;
    const sh=Math.min(image.height,Math.ceil(Math.max(u[1],v[1],w[1])))-sy;
    if(sw<1||sh<1)return;
    ctx.save();ctx.clip();ctx.globalAlpha=.35;
    ctx.setTransform(ax,ay,bx,by,tx,ty);
    ctx.drawImage(image,sx,sy,sw,sh,sx,sy,sw,sh);
    ctx.restore();
  }
  render(scene,camera) {
    this.solarLight=scene.userData.solarLight===true;
    this.sunDirection=scene.userData.sunDirection;
    camera.updateMatrixWorld();scene.updateMatrixWorld();this.vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.vp);
    const {ctx}=this,{width:w,height:h}=this.canvas;this.rows.length=0;
    ctx.globalAlpha=1;ctx.fillStyle="#"+scene.background.getHexString();ctx.fillRect(0,0,w,h);
    const sky=scene.userData.panorama;
    if(sky?.width){
      camera.getWorldDirection(this.normal);
      const rx=(Math.atan2(this.normal.z,-this.normal.x)+Math.PI)/(2*Math.PI);
      const ry=Math.acos(Math.max(-1,Math.min(1,this.normal.y)))/Math.PI;
      const hh=sky.height*camera.fov/180, ww=Math.min(sky.width,hh*(w/h));
      const y=Math.max(0,Math.min(sky.height-hh,ry*sky.height-hh/2));
      const x=(rx*sky.width-ww/2+sky.width)%sky.width;
      const head=Math.min(ww,sky.width-x);
      ctx.globalAlpha=.88;
      ctx.drawImage(sky,x,y,head,hh,0,0,head*w/ww,h);
      if(head<ww)ctx.drawImage(sky,0,y,ww-head,hh,head*w/ww,0,(ww-head)*w/ww,h);
      ctx.globalAlpha=1;
    }
    scene.traverseVisible(obj=>{
      if(obj.isSprite){
        this.world.setFromMatrixPosition(obj.matrixWorld);const p=this.project(this.world.x,this.world.y,this.world.z,this.vp,w,h);
        if(p[2]>0){
          const radius=Math.min(w*.8,obj.scale.x*h/(p[2]*2));
          if(radius>1&&p[0]+radius>0&&p[0]-radius<w&&p[1]+radius>0&&p[1]-radius<h){
            const g=ctx.createRadialGradient(p[0],p[1],0,p[0],p[1],radius);
            g.addColorStop(0,"#ffaf5280");g.addColorStop(.4,"#dd6b2b47");g.addColorStop(1,"#e17d5400");ctx.fillStyle=g;ctx.fillRect(p[0]-radius,p[1]-radius,2*radius,2*radius);
          }
        }
        return;
      }
      if(obj.isPoints){this.paintParticles(obj,w,h);return;}
      if(!obj.isMesh||!this.frustum.intersectsObject(obj))return;
      if(obj.isInstancedMesh){for(let i=0;i<obj.count;i++){obj.getMatrixAt(i,this.instance);if(obj.instanceColor)obj.getColorAt(i,this.instanceColor);this.addMesh(obj,this.model.multiplyMatrices(obj.matrixWorld,this.instance),w,h,obj.instanceColor?this.instanceColor:null);}}
      else this.addMesh(obj,obj.matrixWorld,w,h);
    });
    this.rows.sort((a,b)=>b.d-a.d);
    let details=0;
    for(const entry of this.rows){
      ctx.globalAlpha=entry.opacity;ctx.fillStyle=entry.color;
      if(entry.dot){ctx.fillRect(entry.dot[0]-entry.r*.5,entry.dot[1]-entry.r*.5,entry.r,entry.r);continue;}
      ctx.beginPath();ctx.moveTo(entry.p[0],entry.p[1]);ctx.lineTo(entry.q[0],entry.q[1]);ctx.lineTo(entry.r[0],entry.r[1]);ctx.closePath();ctx.fill();
      // A subpixel stroke hides pinholes between adjacent canvas triangles.
      ctx.strokeStyle=entry.color;ctx.lineWidth=.48;ctx.stroke();
      if(entry.decal&&details<125){this.paintDetail(entry);details++;}
    }
    ctx.globalAlpha=1;
  }
}
