import * as T from "three";
import { buildPlanet, buildCave } from "./worlds.js";
import { SoftwareRenderer } from "./software-renderer.js";
import { flightGestures } from "./flight-gestures.js";
import { buildShip } from "./ship.js";
import { animateExhaust } from "./engine-effects.js";
import { animateAstronaut, buildAstronaut } from "./astronaut.js";
import { sampleOrbit } from "./orbits.js";
import { planetMu } from "./gravity.js";
import { loadFlightPhysics } from "./flight-physics.js";
import { groundLight } from "./solar-light.js";
import { atmosphere, speedDust, starBelt } from "./space-atmosphere.js";
import { createComets } from "./comets.js";
import { detailPlanet,immersiveSky,solarProminences,makeContactShadow } from "./surface-detail.js";
import { buildExtraPlanet } from "./extra-worlds.js";
import { chaseFrame, followHeading } from "./chase-camera.js";
import {
  AU_KM,KM_PER_UNIT,LIGHT_KM_S,SUN_RADIUS_KM,scaledRadius,realOrbit,
  kmDistance,lightMultiplier,cruiseUnitsPerSecond,cruiseETA,safetyStop,cruiseStep,manualCruiseSpeed,
} from "./solar-scale.js";
const $ = id => document.getElementById(id);
const canvas = $("space"), nav = $("navigation"), overlay = $("dialog");
const V = (x=0,y=0,z=0) => new T.Vector3(x,y,z);
const clamp = (x,a,b) => Math.max(a,Math.min(x,b));
const smooth = (r,d) => 1-Math.exp(-r*d);
const lux = {id:"sol", name:"Sol", hint:"Zona letal", center:V(), radius:SUN_RADIUS_KM/KM_PER_UNIT, color:"#ffb35b"};
const planets = [
  {id:"brasa",name:"Brasa",hint:"Volcán activo",kind:"volcano",center:V(),color:"#e17d54",landmark:V(.23,.36,.91)},
  {id:"caliza",name:"Caliza",hint:"Cueva de cristal",kind:"cave",center:V(),color:"#72b5c5",landmark:V(.62,.27,-.55)},
  {id:"musgo",name:"Musgo",hint:"Bosque y monolito",kind:"forest",center:V(),color:"#a6bf78",landmark:V(.13,.41,.88)},
  {id:"escarcha",name:"Escarcha",hint:"Agujas de hielo",kind:"ice",center:V(),color:"#a6d9eb",landmark:V(-.25,.40,.86).normalize()},
  {id:"anillo",name:"Anillo",hint:"Dunas y anillos de polvo",kind:"ring",center:V(),color:"#e5b176",landmark:V(-.52,.62,.48).normalize()},
  {id:"marea",name:"Marea",hint:"Islas entre arrecifes",kind:"tide",center:V(),color:"#63c5c3",landmark:V(.63,.39,.66).normalize()},
  {id:"umbral",name:"Umbral",hint:"Basalto luminiscente",kind:"basalt",center:V(),color:"#9676bb",landmark:V(.77,.40,.49).normalize()},
];
const bodies = [...planets,lux];
for(const p of planets)p.radius=scaledRadius(p.id);
let orbitalTime=0;
const newWorldKinds=new Set(["ice","ring","tide","basalt"]);
const keys = new Set(), visits = new Set();
let touchPower=0;
const origin=V(), pos=V(), velocity=V(), forward=V(), normal=V(0,1,0), person=V(), cavePos=V();
const frameTarget=V(), right=V(), heading=V(), accel=V(), camIdeal=V(), sceneFocus=V(), localUp=V(), delta=V();
const rotation = new T.Matrix4(), targetQuat = new T.Quaternion(), zero=V();
const frameChase=chaseFrame(), smoothHeading=followHeading();
const scene=new T.Scene(), caveScene=new T.Scene();
const orbitOffset=V(), landingVelocity=V(), gravAccel=V();
const shift=V(), cruiseTarget=V(), cruiseDirection=V(), solarDirection=V();
scene.background=new T.Color("#071321");scene.userData.solarLight=true; caveScene.background=new T.Color("#050b12");
caveScene.fog = new T.FogExp2("#0a1421",.038);
const camera = new T.PerspectiveCamera(61,1,.20,11000);
let renderer;
const gl=canvas.getContext("webgl2",{antialias:true,powerPreference:"high-performance"});
const coarsePointer=matchMedia("(pointer:coarse)").matches;
const maxDensity=Math.min(window.devicePixelRatio || 1,coarsePointer?1.7:2);
let density=gl?maxDensity:1;
let renderFrames=0,renderElapsed=0;
if(gl){renderer=new T.WebGLRenderer({canvas,context:gl});canvas.dataset.render="webgl";}
else{renderer=new SoftwareRenderer(canvas);canvas.dataset.render="software";}
renderer.setPixelRatio(density);
renderer.outputColorSpace=T.SRGBColorSpace;
renderer.toneMapping=gl?T.ACESFilmicToneMapping:T.NoToneMapping;
renderer.toneMappingExposure=1.19;
const textures=new T.TextureLoader();
const anisotropy=gl?Math.min(8,renderer.capabilities.getMaxAnisotropy()):1;
immersiveSky(T,scene,!!gl,textures);
const solarVisual=new T.Group();scene.add(solarVisual);
const updateProminences=solarProminences(T,solarVisual);
const shipShadow=gl?makeContactShadow(T,scene):null;
const astronautShadow=gl?makeContactShadow(T,scene):null;
scene.add(new T.HemisphereLight("#dae7fb","#594752",.43));
const rim=new T.DirectionalLight("#b3ccf2",.33);rim.position.set(-350,550,480);scene.add(rim);
const sunLight=new T.DirectionalLight("#fff0d6",1.55);
scene.add(sunLight,sunLight.target);
const updateGroundLight=groundLight(T,scene,renderer,!!gl,coarsePointer);
const starBall = new T.Mesh(new T.IcosahedronGeometry(105,4), new T.ShaderMaterial({
  uniforms:{clock:{value:0}},vertexShader:`varying vec3 p; void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`uniform float clock;varying vec3 p;
    float hash(vec3 q){q=fract(q*0.3183099+vec3(.11,.35,.47));q*=17.;return fract(q.x*q.y*q.z*(q.x+q.y+q.z));}
    float grain(vec3 v){vec3 i=floor(v);vec3 f=fract(v);vec3 u=f*f*(3.-2.*f);
      return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),u.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),u.x),u.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),u.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),u.x),u.y),u.z);}
    void main(){
      vec3 n=normalize(p);float c=clock*.036;
      float flows=grain(n*12.+vec3(c,-c*.6,c*.1));
      float texture=grain(n*47.+flows*2.7+vec3(c*.75,0.,0.));
      float cells=grain(n*148.+texture);
      float rim=1.-pow(max(0.,dot(n,normalize(cameraPosition))),.28);
      float power=smoothstep(.03,.91,.26*flows+.49*texture+.25*cells);
      vec3 hot=mix(vec3(.66,.062,.025),vec3(1.,.65,.23),power);
      hot=mix(hot,vec3(1.,.86,.48),pow(power,7.)+rim*.16);
      gl_FragColor=vec4(hot,1.);
    }`
}));
solarVisual.add(starBall);
function glowTexture(inner,outer){
  const c=document.createElement("canvas");c.width=c.height=128;
  const x=c.getContext("2d"),g=x.createRadialGradient(64,64,3,64,64,64);
  g.addColorStop(0,inner);g.addColorStop(.42,outer);g.addColorStop(1,"rgba(255,255,255,0)");
  x.fillStyle=g;x.fillRect(0,0,128,128);
  return new T.CanvasTexture(c);
}
const aura=new T.Sprite(new T.SpriteMaterial({map:glowTexture("rgba(255,211,99,.9)","rgba(253,118,45,.31)"),transparent:true,blending:T.AdditiveBlending,depthWrite:false,opacity:.85}));
aura.scale.setScalar(475);aura.material.opacity=.62; aura.renderOrder=-2;solarVisual.add(aura);
function starfield(){
  let seed=273; const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let bucket=0;bucket<3;bucket++){
    const coords=[];
    for(let i=0;i<800;i++){
      const y=rand()*2-1,theta=rand()*Math.PI*2,r=4800+rand()*2600,s=Math.sqrt(1-y*y);
      coords.push(Math.sin(theta)*s*r,y*r,Math.cos(theta)*s*r);
    }
    const geo=new T.BufferGeometry();geo.setAttribute("position",new T.Float32BufferAttribute(coords,3));
    scene.add(new T.Points(geo,new T.PointsMaterial({color:[0xb6ccde,0xffddb5,0xa6cbea][bucket],size:[1.6,2.4,3.8][bucket],opacity:[.55,.7,.85][bucket],transparent:true,sizeAttenuation:true,depthWrite:false})));
  }
}
starfield();if(!gl)starBelt(T,scene);
for (const p of planets){
  p.orbit=realOrbit(p.id);p.orbitVelocity=V();p.worldCenter=V();p.previousCenter=V();
  p.mu=planetMu(p);p.minRadius2=(p.radius*.90)**2;
  sampleOrbit(p.orbit,0,p.worldCenter,p.orbitVelocity);
  p.center.copy(p.worldCenter);
  p.previousCenter.copy(p.center);
  Object.assign(p,newWorldKinds.has(p.kind)?buildExtraPlanet(T,p):buildPlanet(T,p));
  p.group.position.copy(p.center);scene.add(p.group);
  p.surfaceMesh=detailPlanet(T,p,!!gl,textures,anisotropy);
  if(gl)atmosphere(T,p);
}
lux.mu=1.3271244e11/(KM_PER_UNIT**3);lux.minRadius2=(lux.radius*.92)**2;
const comets=createComets(T,scene);
const cometTargets=comets.comets.map((c,i)=>({
  id:"cometa-"+i,name:c.spec.name,hint:"Cometa en órbita",center:V(),radius:5,
  color:i?"#b6d2fb":"#7be0fb",comet:c,
}));
const destinations=[...bodies,...cometTargets];
const updateSpeedDust=speedDust(T,scene);
function advanceOrbits(dt){
  orbitalTime+=dt;
  for(const p of planets){
    p.previousCenter.copy(p.center);
    sampleOrbit(p.orbit,orbitalTime,p.worldCenter,p.orbitVelocity);
    p.center.copy(p.worldCenter).sub(origin);
    p.group.position.copy(p.center);
    if(p===localPlanet&&(phase==="landed"||phase==="foot"||phase==="cave")){
      orbitOffset.subVectors(p.center,p.previousCenter);
      pos.add(orbitOffset);
      if(phase!=="landed")person.add(orbitOffset);
    }
  }
}
function recenter(offset){
  origin.add(offset);
  pos.sub(offset);
  person.sub(offset);
  lux.center.sub(offset);
  for(const p of planets){
    p.center.sub(offset);p.previousCenter.sub(offset);
    p.group.position.copy(p.center);
  }
  for(const c of cometTargets)c.center.sub(offset);
  camera.position.sub(offset);
}
function cometCenter(target,out){
  return target.comet.orbit(orbitalTime,out).sub(origin);
}
const caveWorld=buildCave(T);
caveScene.add(caveWorld.group??caveWorld);
caveScene.add(new T.HemisphereLight("#b8e4ed","#3f2648",1.45));
const helmetLight=new T.PointLight("#b7ffef",24,24,1.6);caveScene.add(helmetLight);
const { ship, exhaust } = buildShip(T);
scene.add(ship);
const personModel=buildAstronaut(T),cavePerson=buildAstronaut(T);
scene.add(personModel);
cavePerson.scale.setScalar(.78);caveScene.add(cavePerson);
const trailCount=200;
const boomGeometry=new T.BufferGeometry(), boomValues=new Float32Array(3*trailCount), boomVelocity=new Float32Array(3*trailCount);
boomGeometry.setAttribute("position",new T.BufferAttribute(boomValues,3).setUsage(T.DynamicDrawUsage));
const boom=new T.Points(boomGeometry,new T.PointsMaterial({color:"#ffb451",size:5,transparent:true,opacity:1,depthWrite:false,blending:T.AdditiveBlending}));
boom.frustumCulled=false;boom.visible=false;scene.add(boom);
let phase="flight",selected=planets[0],localPlanet=null, holdScreen="",clock=0, last=performance.now(), refresh=0, messageUntil=0, boomAt=0, pressedAim=false, approach=null, camReset=true, caveYaw=0,cavePitch=0, viewYaw=0;
let cruise=null, cruiseBrake=0, manualCruise=false, manualSpeed=0;
const multiplierControl=$("lightFactor"), cruiseButton=$("cruiseButton"), manualButton=$("manualButton");
function speedFactor(){return lightMultiplier(multiplierControl.value);}
function positionTarget(target,out){
  return target.comet?cometCenter(target,out):out.copy(target.center);
}
function safeRadius(body){
  return body.radius+(body===lux?lux.radius*.08:Math.max(12,body.radius*.20));
}
function arrivalRadius(target){
  if(target.comet)return target.radius+100;
  const up=radial(target);
  return target.radiusAt(up.lengthSq()?up:target.landmark)+96;
}
function startCruise(){
  if(holdScreen||phase!=="flight")return;
  if(cruise){stopCruise("Crucero cancelado.");return;}
  if(selected===lux){setNotice("Para acercarte al Sol, activa Manual y da gas. Es una zona letal.");return;}
  const distance=positionTarget(selected,cruiseTarget).distanceTo(pos);
  if(distance<=arrivalRadius(selected)+4){setNotice("Ya estás cerca de "+selected.name+". Elige otro destino en Carta.");setNav(true);return;}
  manualCruise=false;manualSpeed=0;approach=null;pressedAim=false;cruise=selected;
  setNotice("Crucero de ficción · "+selected.name);
}
function startManualCruise(){
  if(holdScreen||phase!=="flight")return;
  if(manualCruise){stopCruise("Crucero manual desactivado.");return;}
  cruise=null;approach=null;manualCruise=true;manualSpeed=0;
  // A deliberate Sol selection gives an initial heading only. Steering
  // immediately overrides it; there is no target-following in manual mode.
  if(pressedAim&&selected===lux){
    forward.copy(lux.center).sub(pos).normalize();
    if(Math.abs(normal.dot(forward))>.95)normal.copy(tangent(zero.set(0,1,0),forward));
    camReset=true;
  }
  pressedAim=false;setNav(false);
  setNotice("Manual · mantén W o desliza arriba a la izquierda para dar gas.",4500);
}
function stopCruise(message,arrival){
  cruise=null;manualCruise=false;manualSpeed=0;cruiseBrake=1;camReset=true;
  velocity.copy(arrival&&!arrival.comet?arrival.orbitVelocity:zero.set(0,0,0));
  if(arrival?.comet){
    arrival.comet.orbit(orbitalTime+.1,heading).sub(arrival.comet.orbit(orbitalTime,frameTarget));
    velocity.copy(heading).multiplyScalar(10);
  }
  if(message)setNotice(message);
}
function advanceCruise(dt){
  positionTarget(cruise,cruiseTarget);
  cruiseDirection.copy(cruiseTarget).sub(pos);
  const distance=cruiseDirection.length();
  cruiseDirection.normalize();forward.copy(cruiseDirection);
  if(Math.abs(normal.dot(forward))>.95)normal.copy(tangent(zero.set(0,1,0),forward));
  const {step,arrived}=cruiseStep(distance,cruiseUnitsPerSecond(speedFactor()),dt,arrivalRadius(cruise));
  let stop=Infinity,hazard=null;
  for(const body of bodies){
    if(body===cruise)continue;
    const hit=safetyStop(pos,cruiseDirection,step,body.center,safeRadius(body));
    if(hit<stop){stop=hit;hazard=body;}
  }
  if(hazard){
    pos.addScaledVector(cruiseDirection,Math.max(0,stop-2));
    recenter(shift.copy(pos));
    stopCruise("Crucero interrumpido: la trayectoria pasa demasiado cerca de "+hazard.name+".");
    return;
  }
  pos.addScaledVector(cruiseDirection,step);
  recenter(shift.copy(pos));
  if(arrived){
    const target=cruise;
    stopCruise("Llegada a "+target.name+" · vuelo local.",target);
    // Keep the near-side arrival facing the destination; manual flight can
    // approach the surface without carrying faster-than-light momentum.
    if(!target.comet)normal.copy(tangent(radial(target),forward));
  }
}
function advanceManualCruise(dt){
  const turnX=(keys.has("ArrowRight")?1:0)-(keys.has("ArrowLeft")?1:0);
  if(turnX)turn(turnX*dt*1.6,0);
  if(pressedAim){
    heading.copy(positionTarget(selected,frameTarget)).sub(pos);
    if(heading.lengthSq()>0){
      forward.copy(heading).normalize();
      if(Math.abs(normal.dot(forward))>.95)normal.copy(tangent(zero.set(0,1,0),forward));
    }
    pressedAim=false;
  }
  const old=manualSpeed;
  manualSpeed=manualCruiseSpeed(old,cruiseUnitsPerSecond(speedFactor()),powerForward(),dt);
  const step=Math.min((old+manualSpeed)*.5,cruiseUnitsPerSecond(speedFactor()))*dt;
  if(step<=0)return;
  let stop=Infinity,hazard=null;
  for(const body of bodies){
    // Unlike guided cruise, the player may fly towards the real solar
    // radius. A swept intersection prevents tunnelling through the Sun.
    const hit=safetyStop(pos,forward,step,body.center,body===lux?lux.radius+12:safeRadius(body));
    if(hit<stop){stop=hit;hazard=body;}
  }
  if(hazard===lux){
    pos.addScaledVector(forward,stop);
    recenter(shift.copy(pos));stopCruise();
    explode("Incineración solar");return;
  }
  if(hazard){
    pos.addScaledVector(forward,Math.max(0,stop-2));
    recenter(shift.copy(pos));
    stopCruise("Límite de proximidad · vuelo local cerca de "+hazard.name+".",hazard);return;
  }
  pos.addScaledVector(forward,step);recenter(shift.copy(pos));
}
const flight=await loadFlightPhysics(bodies,gravAccel);
const format = new Intl.NumberFormat("es-ES",{maximumFractionDigits:0});
const decimal = new Intl.NumberFormat("es-ES",{maximumFractionDigits:2});
function displayDistance(units){
  const km=kmDistance(Math.max(0,units));
  return km>=AU_KM*.1?decimal.format(km/AU_KM)+" UA":format.format(km)+" km";
}
function displayETA(seconds){
  if(seconds<60)return format.format(Math.ceil(seconds))+" s";
  const minutes=Math.ceil(seconds/60);
  return minutes<60?format.format(minutes)+" min":Math.floor(minutes/60)+" h "+minutes%60+" min";
}
function setNotice(text,forMs=3600){$("notice").textContent=text;messageUntil=performance.now()+forMs;}
function show(title,text,button,label,type){
  holdScreen=type; clearInputs();
  $("dialogTitle").textContent=title;$("dialogText").textContent=text;
  $("dialogButton").textContent=button;$("dialogKicker").textContent=label;
  overlay.hidden=false;$("dialogButton").focus();
}
function hide(){overlay.hidden=true;holdScreen="";canvas.focus?.();}
function orient(p,closeNav=true){
  selected=p;
  if(cruise&&cruise!==selected)stopCruise("Crucero cancelado al cambiar de destino.");
  if(phase==="flight"){
    pressedAim=true;
    if(closeNav)setNav(false);
    setNotice(p===lux?"Sol fijado · zona letal":p.comet?"Siguiendo al cometa "+p.name:"Rumbo fijado: "+p.name,2400);
  }else if(closeNav)setNav(false);
  updateNav();
}
function setNav(open){nav.hidden=!open;$("navToggle").setAttribute("aria-expanded",String(open));}
function updateNav(){
  $("discovered").textContent=visits.size+" / "+planets.length;
  for(const p of destinations){
    p.button.setAttribute("aria-pressed",String(p===selected));
    p.caption.textContent=(visits.has(p.id)?"✓ ":"")+p.hint+" · "+displayDistance(positionTarget(p,frameTarget).distanceTo(pos));
  }
}
for(const p of destinations){
  p.button=document.createElement("button");p.button.type="button";p.button.className="destination";
  const dot=document.createElement("i");dot.className="planet-dot";dot.setAttribute("aria-hidden","true");dot.style.setProperty("--orb",p.color);
  const title=document.createElement("strong"), copy=document.createElement("span"); p.caption=document.createElement("small");
  title.textContent=p.name;copy.append(title,p.caption);p.button.append(dot,copy);$("targets").append(p.button);
  p.button.addEventListener("click",()=>orient(p));
}
function reset(){
  clearInputs();
  const p=planets[0];phase="flight";localPlanet=null;approach=null;cruise=null;manualCruise=false;manualSpeed=0;cruiseBrake=0;selected=p;pressedAim=true;viewYaw=0;
  recenter(shift.copy(p.center));
  pos.copy(p.center).addScaledVector(p.landmark,p.radiusAt(p.landmark)+91);
  velocity.copy(p.orbitVelocity);forward.copy(p.center).sub(pos).normalize();normal.set(0,1,0);
  ship.visible=true;boom.visible=false;camReset=true;personModel.visible=false;updateNav();
}
function radial(p,where=pos) {return where.clone().sub(p.center).normalize();}
function altitude(p,where=pos){const d=where.distanceTo(p.center);return d-(p.radiusAt?p.radiusAt(radial(p,where)):p.radius);}
function nearest(){let body=lux,gap=Infinity;for(const p of bodies){const a=altitude(p);if(a<gap){gap=a;body=p;}}return {body,gap};}
function tangent(dir,up){
  const h=dir.clone().addScaledVector(up,-dir.dot(up));
  if(h.lengthSq()<.014){h.set(0,0,-1).addScaledVector(up,up.z);if(h.lengthSq()<.014)h.set(1,0,0).addScaledVector(up,-up.x);}
  return h.normalize();
}
function turn(dx,dy){
  if(phase==="dead"||holdScreen)return;
  if(phase==="cave"){caveYaw-=dx;cavePitch=clamp(cavePitch-dy,-.72,.72);return;}
  pressedAim=false;
  if(phase==="landed"||phase==="foot"){viewYaw-=dx;return;}
  const up=normal;
  forward.applyAxisAngle(up,-dx).normalize();
  right.crossVectors(forward,up).normalize();
  if(right.lengthSq()>.1){
    const c=forward.clone().applyAxisAngle(right,-dy);
    if(Math.abs(c.dot(up))<.965 || Math.abs(c.dot(up))<Math.abs(forward.dot(up)))forward.copy(c);
  }
}
function land(p,way){
  phase="landed";localPlanet=p;approach=null;pressedAim=false;viewYaw=0;camReset=true;
  const u=way.clone().normalize();
  if(u.distanceTo(p.landmark)*p.radius<26)u.copy(p.landmark);
  pos.copy(p.center).addScaledVector(u,p.radiusAt(u)+1.55);
  normal.copy(u);forward.copy(tangent(forward,normal));
  velocity.set(0,0,0);visits.add(p.id);updateNav();
  setNotice("Aterrizaje en "+p.name+" · puedes bajar de la nave.",4200);
}
function depart(){
  const p=localPlanet;phase="flight";camReset=true;approach=null;
  pos.addScaledVector(normal,11);velocity.copy(p.orbitVelocity).addScaledVector(normal,23);
  forward.copy(normal);
  normal.copy(tangent(zero.set(0,1,0),forward));
  if(selected!==p && selected){pressedAim=true;}else{pressedAim=false;}
  setNotice("Despegue confirmado · elige tu próximo destino.",3800);
}
function disembark(){
  phase="foot";camReset=true;
  const ahead=tangent(forward,normal);
  const hatch=right.crossVectors(ahead,normal).normalize();
  person.copy(pos).addScaledVector(ahead,2.4).addScaledVector(hatch,4.0);
  const u=radial(localPlanet,person);
  person.copy(localPlanet.center).addScaledVector(u,localPlanet.radiusAt(u)+.24);
  if(localPlanet.cave)setNotice("Busca la entrada de cristal. E para entrar.",4800);
  else setNotice(localPlanet.hint+" · explora y vuelve a la nave.",4800);
}
function distanceToCave(){
  if(!localPlanet?.cave)return Infinity;
  return radial(localPlanet,person).distanceTo(localPlanet.cave)*localPlanet.radius;
}
function enterCave(){
  phase="cave";caveYaw=0;cavePitch=0;cavePos.set(0,1.65,1.4);camReset=true;
  setNotice("Cueva de cristal · avanza para explorar.",3800);
}
function leaveCave(){phase="foot";camReset=true;setNotice("Has vuelto a la superficie.");}
function explode(reason){
  if(phase==="dead")return;
  phase="dead";approach=null;pressedAim=false;ship.visible=false;boom.visible=true;boomAt=performance.now();
  for(let i=0;i<trailCount*3;i+=3){boomValues[i]=pos.x;boomValues[i+1]=pos.y;boomValues[i+2]=pos.z;
    for(let j=0;j<3;j++)boomVelocity[i+j]=(Math.random()-.5)*140;}
  boomGeometry.attributes.position.needsUpdate=true;
  setNotice(reason,1400);
  setTimeout(()=>{if(phase==="dead")show(reason,"La nave se ha perdido. Puedes volver a despegar: los planetas visitados se quedan en tu bitácora.","Volver a la órbita","SEÑAL PERDIDA","death");},1100);
}
function perform(){
  if(holdScreen){$("dialogButton").click();return;}
  if(phase==="flight"){
    if(cruise||manualCruise){stopCruise("Crucero cancelado.");return;}
    if(approach){approach=null;setNotice("Maniobra cancelada.");return;}
    const {body,gap}=nearest();
    if(body===lux){setNotice("No se puede aterrizar en el sol.");return;}
    if(gap>148){setNotice("Acércate a menos de 148 m de la superficie.");return;}
    if(landingVelocity.copy(velocity).sub(body.orbitVelocity).length()>126){setNotice("Frena antes de aterrizar.");return;}
    const u=radial(body);
    if(u.distanceTo(body.landmark)*body.radius<45)u.copy(body.landmark);
    approach={body,up:u};pressedAim=false;setNotice("Maniobra de aterrizaje…",1800);
  }else if(phase==="landed")disembark();
  else if(phase==="foot"){
    if(distanceToCave()<8)enterCave();
    else if(person.distanceTo(pos)<11){phase="landed";camReset=true;setNotice("A bordo. Pulsa Despegar.",2300);}
    else setNotice("Acércate a la nave para volver a bordo.");
  }else if(phase==="cave"){if(cavePos.z>-.5)leaveCave();else setNotice("La salida está detrás de ti.");}
}
function powerForward(){return keys.has("KeyW")||keys.has("ArrowUp") ? 1 : Math.max(0,touchPower);}
function powerBrake(){return keys.has("KeyS")||keys.has("ArrowDown") ? 1 : Math.max(0,-touchPower);}
function walkEffort(){return Math.max(Math.abs(powerForward()-powerBrake()),keys.has("KeyA")||keys.has("KeyD")?1:0);}
$("action").addEventListener("click",perform);
cruiseButton.addEventListener("click",startCruise);
manualButton.addEventListener("click",startManualCruise);
multiplierControl.addEventListener("change",()=>{multiplierControl.value=String(speedFactor());});
const liftoff=document.createElement("button");liftoff.id="liftoff";liftoff.type="button";liftoff.className="primary";liftoff.textContent="Despegar";
$("action").after(liftoff);liftoff.addEventListener("click",depart);
$("navToggle").addEventListener("click",()=>setNav(nav.hidden));
$("helpToggle").addEventListener("click",()=>{
  show("Controles de vuelo","Táctil · Desliza arriba en la mitad izquierda para empujar y abajo para frenar. Cuanto más lejos del punto de inicio, más fuerza. Suelta para dejar de empujar. Arrastra en la mitad derecha para dirigir la nave. Puedes usar los dos dedos a la vez.\n\nTeclado · W acelera, S frena. A y D desplazan, arrastra para girar y Mayús da más empuje. Elige un destino en Carta y pulsa L o Crucero para viaje guiado. Para pilotar tú, pulsa Manual o M y da gas con W o el gesto izquierdo. Puedes fijar el Sol en Carta, pero se destruye la nave si lo alcanzas. S, el gesto de freno o Escape devuelven al vuelo local. Al acercarte, usa E o el control contextual para aterrizar, bajar o entrar en la cueva.","Seguir explorando","MANUAL DE VUELO","help");
});
$("dialogButton").addEventListener("click",()=>{
  const screen=holdScreen;hide();
  if(screen==="death"){reset();return;}
  if(screen==="start"){setNotice("Ya estás cerca de Brasa. Prueba Aterrizar o cambia de rumbo.",5000);if(matchMedia("(pointer:coarse)").matches)setNav(false);}
});
window.addEventListener("keydown",ev=>{
  if(ev.code==="Escape"){if(cruise||manualCruise){stopCruise("Crucero cancelado.");return;}if(holdScreen==="help"){hide();return;}if(!nav.hidden){setNav(false);return;}}
  if(ev.code==="KeyM"&&!ev.repeat&&ev.target!==multiplierControl){startManualCruise();return;}
  if(ev.code==="KeyL"&&!ev.repeat&&ev.target!==multiplierControl){startCruise();return;}
  if(["ArrowUp","ArrowDown","ArrowLeft","ArrowRight","KeyW","KeyS","KeyA","KeyD","KeyE","Space","KeyR","ShiftLeft","ShiftRight"].includes(ev.code)){
    if(ev.target instanceof HTMLButtonElement && (ev.code==="Space"||ev.code==="Enter"))return;
    if(!holdScreen)ev.preventDefault();
    keys.add(ev.code);
    if(ev.repeat)return;
    if(ev.code==="KeyR" && (!holdScreen||holdScreen==="death")){hide();reset();}
    if(ev.code==="KeyE"&&!holdScreen)perform();
    if(ev.code==="Space"&&!holdScreen&&phase==="landed")depart();
  }
});
window.addEventListener("keyup",e=>keys.delete(e.code));
const gestures = flightGestures({
  turn,
  onThrottle(value) {
    touchPower=value;
    $("powerTrace").style.setProperty("--amount",Math.abs(value).toFixed(3));
    $("powerTrace").dataset.direction=value<0?"brake":"thrust";
  },
});
function clearInputs(){keys.clear();gestures.reset();}
window.addEventListener("blur",clearInputs);
document.addEventListener("visibilitychange",()=>{clearInputs();last=performance.now();});
canvas.addEventListener("pointerdown",e=>{
  if(holdScreen||phase==="dead"||(e.pointerType==="mouse"&&e.button!==0))return;
  const rect=canvas.getBoundingClientRect();
  const role=gestures.start({id:e.pointerId,type:e.pointerType,x:e.clientX,y:e.clientY,width:rect.width,left:rect.left});
  if(role)canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener("pointermove",e=>{
  gestures.move({id:e.pointerId,x:e.clientX,y:e.clientY,height:canvas.clientHeight});
});
for(const event of ["pointerup","pointercancel","lostpointercapture"])canvas.addEventListener(event,e=>gestures.end(e.pointerId));
function resize(){const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);}
window.addEventListener("resize",resize);resize();
function integrate(dt,damp,cap,reference){
  flight.integrate(pos,velocity,accel,dt,damp,cap,reference);
}
function fly(dt){
  cruiseBrake=Math.max(0,cruiseBrake-dt*1.9);
  if(cruise||manualCruise){
    if(powerBrake()>0){stopCruise("Frenado · regreso al vuelo local.");return;}
    if(manualCruise)advanceManualCruise(dt);else advanceCruise(dt);
    return;
  }
  if(pos.lengthSq()>3000**2)recenter(shift.copy(pos));
  flight.prepare();
  const turnX=(keys.has("ArrowRight")?1:0)-(keys.has("ArrowLeft")?1:0);
  if(turnX)turn(turnX*dt*1.6,0);
  const {body,gap}=nearest();
  const surface=body!==lux && gap<120;
  const brake=powerBrake(), thrust=powerForward(), braking=brake>0;
  if(approach && !thrust && !braking){
    const p=approach.body,u=approach.up,r=p.radiusAt(u)+1.55;
    frameTarget.copy(p.center).addScaledVector(u,r);
    delta.copy(frameTarget).sub(pos);
    if(delta.length()<1.4){land(p,u);return;}
    const v=Math.min(60,Math.max(4,delta.length()*1.7));
    accel.copy(delta).normalize().multiplyScalar(v).add(p.orbitVelocity).sub(velocity).multiplyScalar(5).sub(flight.gravityAt(pos,gravAccel));
    forward.lerp(tangent(forward,u),smooth(3,dt)).normalize();
    normal.lerp(u,smooth(4,dt)).normalize();
    integrate(dt,1,65,p.orbitVelocity);
    return;
  }
  if(approach){approach=null;setNotice("Maniobra manual.");}
  if(pressedAim){
    frameTarget.copy(selected.center);
    if(selected.comet){
      const lead=Math.min(3,frameTarget.distanceTo(pos)/Math.max(100,velocity.length()));
      selected.comet.orbit(orbitalTime+lead*.52,frameTarget).sub(origin);
    }
    if(selected.landmark){
      frameTarget.addScaledVector(selected.landmark,selected.radiusAt(selected.landmark)+7);
      const lead=Math.min(5,frameTarget.distanceTo(pos)/Math.max(100,velocity.length()));
      frameTarget.addScaledVector(selected.orbitVelocity,lead*.62);
    }
    heading.copy(frameTarget).sub(pos);
    if(heading.length()>3){
      heading.normalize();
      if(forward.dot(heading)<-.93)forward.applyAxisAngle(normal,dt*2);
      forward.lerp(heading,smooth(6,dt)).normalize();
    }
  }
  if(surface){
    heading.copy(pos).sub(body.center).normalize();
    if(Math.abs(heading.dot(forward))<.96)normal.lerp(heading,smooth(2,dt)).normalize();
  }else if(Math.abs(forward.y)<.9){normal.lerp(zero.set(0,1,0),smooth(1,dt)).normalize();}
  const boost=keys.has("ShiftLeft")||keys.has("ShiftRight")||touchPower>.93;
  accel.set(0,0,0);
  if(thrust&&!braking)accel.addScaledVector(forward,thrust*(boost?126:80));
  const strafe=(keys.has("KeyD")?1:0)-(keys.has("KeyA")?1:0);
  if(strafe)accel.addScaledVector(right.crossVectors(forward,normal).normalize(),strafe*48);
  if(keys.has("Space")&&!thrust)accel.addScaledVector(normal,60);
  const speedLimit=thrust?(boost?340:235):650;
  integrate(dt,braking?Math.exp(-3.7*brake*dt):1,
    thrust?Math.max(speedLimit,velocity.length()):speedLimit,
    braking&&body!==lux&&gap<240?body.orbitVelocity:undefined);
  if(pos.distanceTo(lux.center)<lux.radius+12){explode("Incineración solar");return;}
  if(body!==lux && altitude(body)<1.9){
    if(landingVelocity.copy(velocity).sub(body.orbitVelocity).length()>56){explode("Impacto en "+body.name);return;}
    land(body,radial(body));return;
  }
}
function walk(dt){
  const horizontal=(keys.has("KeyD")?1:0)-(keys.has("KeyA")?1:0);
  const depth=powerForward()-powerBrake();
  const turnX=(keys.has("ArrowRight")?1:0)-(keys.has("ArrowLeft")?1:0);
  if(turnX)turn(turnX*dt*1.5,0);
  if(phase==="cave"){
    const look=heading.set(-Math.sin(caveYaw),0,-Math.cos(caveYaw));
    right.set(Math.cos(caveYaw),0,-Math.sin(caveYaw));
    cavePos.addScaledVector(look,depth*dt*6.8).addScaledVector(right,horizontal*dt*6.8);
    cavePos.x=clamp(cavePos.x,-2.05,2.05);
    cavePos.z=clamp(cavePos.z,-25,3.8);
    if(cavePos.z>3.1)leaveCave();
    return;
  }
  if(phase!=="foot")return;
  const up=radial(localPlanet,person);
  const ahead=tangent(forward,up).applyAxisAngle(up,viewYaw);
  right.crossVectors(ahead,up).normalize();
  person.addScaledVector(ahead,depth*dt*10.4).addScaledVector(right,horizontal*dt*10.4);
  const u=radial(localPlanet,person);
  person.copy(localPlanet.center).addScaledVector(u,localPlanet.radiusAt(u)+.24);
  personModel.position.copy(person);
  rotation.lookAt(zero.set(0,0,0),ahead,u);personModel.quaternion.setFromRotationMatrix(rotation);
}
function ui(){
  const {body,gap}=nearest(), isGround=phase==="landed"||phase==="foot", cave=phase==="cave";
  $("mode").textContent=phase==="dead"?"Sin señal":cave?"Cueva":phase==="foot"?"A pie":phase==="landed"?"En tierra":manualCruise?"Manual":cruise?"Crucero":approach?"Descenso":gap<120?"Cerca":"Vuelo";
  $("speed").textContent=manualCruise?decimal.format(kmDistance(manualSpeed)/LIGHT_KM_S)+"× c · "+format.format(kmDistance(manualSpeed))+" km/s":cruise?speedFactor()+"× c · "+format.format(LIGHT_KM_S*speedFactor())+" km/s":format.format(phase==="flight"?velocity.length():0)+" u/s local";
  const distance=positionTarget(selected,frameTarget).distanceTo(pos);
  $("distance").textContent=cave?"Caliza":isGround?localPlanet.name:displayDistance(distance-selected.radius);
  const travel=phase==="flight"&&selected!==lux&&!manualCruise?distance-arrivalRadius(selected):0;
  $("cruiseEta").textContent=travel>4?(cruise?"Llegada · ":"Crucero · ")+displayETA(cruiseETA(travel,speedFactor())):"";
  cruiseButton.disabled=manualButton.disabled=phase!=="flight"||!!holdScreen;
  manualButton.setAttribute("aria-label",manualCruise?"Salir de crucero manual":"Activar crucero manual");
  manualButton.setAttribute("aria-pressed",String(manualCruise));
  cruiseButton.textContent=cruise?"Salir":"Crucero";
  cruiseButton.setAttribute("aria-label",cruise?"Salir de crucero":"Activar crucero");
  cruiseButton.setAttribute("aria-pressed",String(!!cruise));
  const label=phase==="flight"?((cruise||manualCruise)?"Salir de crucero":approach?"Cancelar descenso":"Aterrizar"):phase==="landed"?"Bajar de la nave":phase==="cave"?"Salir de la cueva":distanceToCave()<8?"Entrar en la cueva":"Volver a la nave";
  const action=$("action");
  if(action.dataset.label!==label){action.dataset.label=label;action.textContent=label;const k=document.createElement("kbd");k.textContent="E";action.append(" ",k);}
  action.disabled=phase==="dead";
  action.hidden=false;liftoff.hidden=phase!=="landed";
  const screen=$("game");
  screen.dataset.mode=phase;
  $("touchPowerLabel").textContent=cave||phase==="foot"?"Avanzar / retroceder":"Acelerar / frenar";
  if(messageUntil && performance.now()>messageUntil){$("notice").textContent="";messageUntil=0;}
  canvas.dataset.flight=flight.mode;canvas.dataset.mode=phase;
}
function draw(dt){
  if(phase==="cave"){
    if(camera.fov!==76){camera.fov=76;camera.updateProjectionMatrix();}
    const cp=Math.cos(cavePitch);
    const dir=heading.set(-Math.sin(caveYaw)*cp,Math.sin(cavePitch),-Math.cos(caveYaw)*cp);
    const up=localUp.set(0,1,0);
    cavePerson.position.set(cavePos.x,0,cavePos.z);
    rotation.lookAt(zero.set(0,0,0),right.set(dir.x,0,dir.z).normalize(),up);
    cavePerson.quaternion.setFromRotationMatrix(rotation);
    animateAstronaut(cavePerson,clock,holdScreen?0:walkEffort());
    sceneFocus.copy(cavePerson.position).y=.91;
    camIdeal.copy(sceneFocus).addScaledVector(dir,-3.35).y+=.88;
    camIdeal.x=clamp(camIdeal.x,-2.05,2.05);
    camIdeal.y=clamp(camIdeal.y,.75,2.75);
    camIdeal.z=Math.min(camIdeal.z,3.8);
    if(camIdeal.distanceToSquared(sceneFocus)<.15)camIdeal.y=Math.min(3,camIdeal.y+.85);
    frameChase(camera,sceneFocus,camIdeal,up,.26);
    helmetLight.position.copy(cavePos).addScaledVector(dir,2);
    renderer.render(caveScene,camera);camReset=true;return;
  }

  if(camera.fov!==61){camera.fov=61;camera.updateProjectionMatrix();}
  personModel.visible=phase==="foot";
  ship.visible=phase!=="dead";
  if(personModel.visible)animateAstronaut(personModel,clock,holdScreen?0:walkEffort());
  if(phase!=="dead"){
    ship.position.copy(pos);
    rotation.lookAt(zero.set(0,0,0),forward,normal);
    targetQuat.setFromRotationMatrix(rotation);
    if(camReset)ship.quaternion.copy(targetQuat);else ship.quaternion.slerp(targetQuat,smooth(11,dt));
  }
  const boost=keys.has("ShiftLeft")||keys.has("ShiftRight")||touchPower>.93;
  const power=cruise?1:phase==="flight"?(approach ? .36 : powerBrake()>0 ? 0 : powerForward()*(boost?1:.86)):0;
  animateExhaust(exhaust,cruise?340:manualCruise?Math.min(340,manualSpeed):velocity.length(),power,dt,clock,Math.max(cruiseBrake,Math.min(1,powerBrake())));
  let u=normal,dir=forward,focus=pos;
  if(phase==="foot"){u=radial(localPlanet,person);dir=tangent(forward,u).applyAxisAngle(u,viewYaw);focus=person;}
  if(phase==="landed"){dir=tangent(forward,u).applyAxisAngle(u,viewYaw);}
  const chase=smoothHeading(dir,smooth(8,dt),camReset);
  sceneFocus.copy(focus);
  let verticalOffset=1.05;
  if(phase==="dead"){
    camIdeal.copy(pos).addScaledVector(chase,-24).addScaledVector(u,7);
    verticalOffset=0;
    if(boom.visible){
      for(let i=0;i<boomValues.length;i++)boomValues[i]+=boomVelocity[i]*dt;
      boomGeometry.attributes.position.needsUpdate=true;
      boom.material.opacity=clamp(1-(performance.now()-boomAt)/2100,0,1);
    }
  }else if(phase==="foot"){
    sceneFocus.addScaledVector(u,1.05);
    const shipBehind=heading.copy(pos).sub(person);
    const clearance=shipBehind.dot(chase)<.5 ? clamp(1-shipBehind.length()/10,0,1)*5.3 : 0;
    camIdeal.copy(sceneFocus).addScaledVector(chase,-7.2).addScaledVector(u,3.15+clearance);
    verticalOffset=.58;
  }else if(phase==="landed"){
    camIdeal.copy(focus).addScaledVector(chase,-18.5).addScaledVector(u,6.8);
  }else{
    camIdeal.copy(focus).addScaledVector(chase,-22).addScaledVector(u,6.30);
  }
  if(phase!=="dead"){
    for(const p of planets){
      const offset=heading.copy(camIdeal).sub(p.center),len=offset.length();
      if(len<p.radius+15&&len>0){
        offset.multiplyScalar(1/len); const r=p.radiusAt(offset)+1.4;
        if(len<r)camIdeal.copy(p.center).addScaledVector(offset,r);
      }
    }
  }
  if(phase==="foot"){
    const ray=heading.subVectors(sceneFocus,camIdeal),length=ray.lengthSq();
    const t=length>0?delta.copy(pos).sub(camIdeal).dot(ray)/length:-1;
    if(t>0&&t<1&&delta.copy(camIdeal).addScaledVector(ray,t).distanceToSquared(pos)<9.7)ship.visible=false;
  }
  camReset=false;
  frameChase(camera,sceneFocus,camIdeal,u,verticalOffset);
  if(shipShadow||astronautShadow){
    const ground=phase==="foot"||phase==="landed"?localPlanet:nearest().body;
    const valid=ground&&ground!==lux&&phase!=="dead";
    shipShadow?.(pos,valid?ground:null,false);
    astronautShadow?.(person,phase==="foot"?localPlanet:null,true);
  }
  // Place the rendered Sun within camera range while preserving its angular
  // size. The physics and safety checks use the real centre and radius.
  solarDirection.copy(lux.center).sub(pos);
  const sunDistance=solarDirection.length(), sunDrawDistance=Math.min(8500,sunDistance);
  solarDirection.normalize();
  solarVisual.position.copy(pos).addScaledVector(solarDirection,sunDrawDistance);
  solarVisual.scale.setScalar(lux.radius*sunDrawDistance/Math.max(1,sunDistance)/105);
  sunLight.target.position.copy(pos);
  sunLight.position.copy(pos).addScaledVector(solarDirection,1000);
  scene.userData.sunDirection=solarDirection;
  updateProminences(orbitalTime);
  if(gl){
    const here=phase==="foot"?person:pos, ground=phase==="foot"||phase==="landed"?localPlanet:nearest().body;
    updateGroundLight(here,phase==="dead"?null:ground,phase==="foot"||phase==="landed",ship,personModel,lux.center);
  }
  updateSpeedDust(pos,forward,normal,cruise?340:manualCruise?Math.min(340,manualSpeed):velocity.length(),dt,phase==="flight"&&!holdScreen,cruise||manualCruise&&manualSpeed>0||boost?1:0);
  comets.update(orbitalTime,dt,origin);
  for(const target of cometTargets)cometCenter(target,target.center);
  starBall.material.uniforms.clock.value=clock;
  renderer.render(scene,camera);
}
let accumulator=0;
let lastDraw=0;
function run(now){
  const rawDelta=(now-last)/1000;
  const dt=clamp(rawDelta,0,.05);last=now;clock+=dt;
  if(gl&&!holdScreen&&rawDelta>0&&rawDelta<.15){
    renderFrames++;renderElapsed+=rawDelta;
    if(renderFrames>=130){
      const secondsPerFrame=renderElapsed/renderFrames;
      const nextDensity=secondsPerFrame>.027 ? Math.max(Math.min(maxDensity,1.05),density-.18)
        : secondsPerFrame<.0175 ? Math.min(maxDensity,density+.12) : density;
      if(nextDensity!==density){density=nextDensity;renderer.setPixelRatio(density);resize();}
      renderFrames=0;renderElapsed=0;
    }
  }
  if(!holdScreen){
    accumulator+=dt;
    while(accumulator>=1/120){
      advanceOrbits(1/120);
      if(phase==="flight")fly(1/120);
      else if(phase==="foot"||phase==="cave")walk(1/120);
      accumulator-=1/120;
    }
  }
  if(now>refresh){ui();if(!nav.hidden)updateNav();refresh=now+95;}
  if(canvas.dataset.render==="webgl" || now-lastDraw>33){draw(Math.max(dt,Math.min(.075,(now-lastDraw)/1000)));lastDraw=now;}requestAnimationFrame(run);
}
reset();
show("A un salto de lo desconocido.","Siete mundos con radios y órbitas de escala astronómica. Elige un destino en Carta para crucero guiado, o activa Manual y da gas en la dirección que quieras. Cerca de la superficie, pilota y aterriza en modo local.","Tomar los mandos","BITÁCORA / ÓRBITA 01","start");
requestAnimationFrame(run);
