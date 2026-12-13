/** Procedural, finite planets for Órbita Menor. No textures or asset downloads. */
const Y = [0, 1, 0];
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const mix = (a, b, t) => a + (b - a) * t;
const tau = Math.PI * 2;

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function noise({ x, y, z }) {
  return Math.sin(4.1*x + 7.1*y + 2.3*z) * Math.cos(5.3*z - 4.1*y)
    + .47 * Math.sin(12.1*x - 8.3*y + 11.7*z)
    + .21 * Math.cos(25.3*x + 16.9*y - 17.4*z);
}

function surfaceNode(T, planet, unit, radiusAt, offset = 0) {
  const re = new T.Group();
  re.position.copy(unit).multiplyScalar(radiusAt(unit) + offset);
  re.quaternion.setFromUnitVectors(new T.Vector3(...Y), unit);
  planet.add(re);
  return re;
}

function mesh(T, parent, geo, mat, pos, scale, rot) {
  const o = new T.Mesh(geo, mat);
  if (pos) o.position.set(...pos);
  if (scale) o.scale.set(...scale);
  if (rot) o.rotation.set(...rot);
  parent.add(o);
  return o;
}

function material(T, color, extra = {}) {
  return new T.MeshStandardMaterial({ color, roughness: .88, flatShading: true, ...extra });
}

function flat(T, color) {
  return new T.MeshBasicMaterial({ color });
}

function instancers(T, group, specs) {
  const proto = new T.Object3D();
  const color = new T.Color();
  return Object.fromEntries(specs.map(([name, geo, max, tint]) => {
    const obj = new T.InstancedMesh(geo, material(T, 0xffffff), max);
    obj.count = 0;
    group.add(obj);
    return [name, (where, normal, width, height, depth, turn, paint = tint) => {
      if (obj.count >= max) return;
      proto.position.copy(where);
      proto.quaternion.setFromUnitVectors(new T.Vector3(...Y), normal);
      proto.rotateY(turn);
      proto.scale.set(width, height, depth);
      proto.updateMatrix();
      obj.setMatrixAt(obj.count, proto.matrix);
      obj.setColorAt(obj.count, color.set(paint));
      obj.count++;
    }];
  }));
}

export function buildPlanet(T, def) {
  const group = new T.Group();
  group.name = def.name || def.kind;
  const radius = def.radius;
  const kind = def.kind;
  const v = (x, y, z) => new T.Vector3(x, y, z);
  const marker = def.landmark;
  const landmark = marker?.isVector3
    ? marker.clone().normalize()
    : Array.isArray(marker)
      ? v(...marker).normalize()
      : v(...(kind === "volcano" ? [.30, .65, .71] : kind === "cave" ? [.02, .87, .50] : [-.35, .76, .51])).normalize();
  const volcano = landmark.clone().applyAxisAngle(v(.7, 0, -.2).normalize(), .21);
  const a = new T.Color(), b = new T.Color(), c = new T.Color();
  const random = rng(kind === "volcano" ? 404 : kind === "cave" ? 929 : 177);
  function details(u) {
    const n = noise(u);
    const zone = clamp((landmark.dot(u) - .98) / .018, 0, 1);
    const distance = Math.acos(clamp(volcano.dot(u), -1, 1));
    let delta = n * (kind === "cave" ? .042 : .055);
    // Flat patch near the landmark gives the ship a readable landing zone.
    delta = mix(delta, kind === "cave" ? .022 : .035, zone * .86);
    if (kind === "volcano") {
      const cone = Math.max(0, 1 - distance / .38) ** 1.48;
      const dip = Math.max(0, 1 - distance / .076);
      delta += .245 * cone - .133 * dip;
    }
    return { n, zone, distance, delta };
  }
  const radiusAt = (unitVector) => radius * (1 + details(unitVector).delta);
  const source = new T.IcosahedronGeometry(1, 15);
  const terrain = source.index ? source.toNonIndexed() : source;
  if (source !== terrain) source.dispose();
  const pos = terrain.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const point = v(0, 0, 0);
  const face = v(0, 0, 0);
  const result = v(0, 0, 0);
  for (let i = 0; i < pos.count; i += 3) {
    face.set(0, 0, 0);
    for (let j = 0; j < 3; j++) face.add(point.fromBufferAttribute(pos, i+j));
    face.normalize();
    const d = details(face);
    const speck = random() * .13;
    if (kind === "volcano") {
      a.set("#5f3440"); b.set("#cf7550"); c.set("#362839");
      a.lerp(b, clamp(.52+d.n*.29+speck, 0, 1));
      if (d.distance < .27) a.lerp(c, clamp(1-d.distance/.27, 0, .85));
      if (d.distance < .18 && Math.sin(53*face.x+28*face.z) > .84) a.lerp(b, .55);
    } else if (kind === "cave") {
      a.set("#255d65"); b.set("#87c8ba"); c.set("#c2d7b8");
      a.lerp(b, clamp(.43+d.n*.34+speck, 0, 1)).lerp(c, clamp(d.zone*.48, 0, 1));
    } else {
      a.set("#5a597e"); b.set("#7cba99"); c.set("#e5c193");
      a.lerp(b, clamp(.43+d.n*.39+speck, 0, .94));
      if (d.delta > .035) a.lerp(c, .32);
    }
    for (let j = 0; j < 3; j++) {
      point.fromBufferAttribute(pos, i+j).normalize();
      result.copy(point).multiplyScalar(radiusAt(point));
      pos.setXYZ(i+j, result.x, result.y, result.z);
      colors.set([a.r, a.g, a.b], (i+j)*3);
    }
  }
  terrain.setAttribute("color", new T.BufferAttribute(colors, 3));
  terrain.computeVertexNormals();
  group.add(new T.Mesh(terrain, material(T, 0xffffff, { vertexColors:true })));

  const shapes = instancers(T, group, [
    ["rocks", new T.IcosahedronGeometry(1, 0), 115, "#4b5e69"],
    ["spires", new T.ConeGeometry(1, 2, 5), 64, "#88504b"],
    ["trunks", new T.CylinderGeometry(.41, .61, 1, 5), 76, "#655658"],
    ["canopy", new T.ConeGeometry(1, 1.6, 6), 145, "#74b49f"],
  ]);
  const world = v(0,0,0);
  for (let i=0; i<145; i++) {
    const y = 2*random()-1;
    const theta = random()*tau;
    const slice = Math.sqrt(1-y*y);
    point.set(Math.sin(theta)*slice, y, Math.cos(theta)*slice);
    // A ship can set down on the feature approach without hitting ornaments.
    if (point.dot(landmark) > .986) continue;
    const d = details(point);
    if (kind === "volcano" && d.distance < .13) continue;
    const ground = radiusAt(point);
    const sc = radius * mix(.008, .034, random());
    if (kind === "forest" && d.n < .42 && i % 4 !== 0) {
      const size = sc * 1.7;
      shapes.trunks(world.copy(point).multiplyScalar(ground+size*.7), point, size*.26, size*1.6, size*.26, theta);
      shapes.canopy(world.copy(point).multiplyScalar(ground+size*2.15), point, size*.84, size*1.15, size*.84, theta, i % 3 ? "#91b5a2" : "#c9ab7f");
      shapes.canopy(world.copy(point).multiplyScalar(ground+size*1.49), point, size, size*.85, size, theta, "#5d9c8d");
    } else if (kind === "cave" && i % 4 === 1) {
      shapes.spires(world.copy(point).multiplyScalar(ground+sc), point, sc*.6, sc*1.9, sc*.6, theta, i%3 ? "#8fcbcc" : "#c2a8d7");
    } else if (kind === "volcano" && i % 4 === 1) {
      shapes.spires(world.copy(point).multiplyScalar(ground+sc*.8), point, sc*.75, sc*1.35, sc*.75, theta, "#614249");
    } else {
      shapes.rocks(world.copy(point).multiplyScalar(ground+sc*.24), point, sc, sc*.71, sc*.84, theta, kind === "volcano" ? "#aa6755" : kind === "cave" ? "#51868c" : "#777489");
    }
  }

  if (kind === "volcano") {
    const lava = surfaceNode(T, group, volcano, radiusAt, radius*.051);
    const lavaMat = material(T, "#ff653b", { emissive: "#ef4925", emissiveIntensity: 1.2 });
    const magma = flat(T, "#ffd26e");
    const rim = material(T, "#66363a");
    const poolRadius = radius*.066;
    mesh(T, lava, new T.CircleGeometry(poolRadius, 23), lavaMat, [0,0,0], null, [-Math.PI/2,0,0]);
    mesh(T, lava, new T.CircleGeometry(poolRadius*.73, 16), magma, [-poolRadius*.15,.12,0], [1,.75,1], [-Math.PI/2,0,0]);
    for (let i=0; i<16; i++) {
      const a = i*tau/16;
      const sc = radius*mix(.009,.021,random());
      mesh(T,lava,new T.IcosahedronGeometry(1,0),rim,[Math.cos(a)*poolRadius,.4,Math.sin(a)*poolRadius],[sc,sc*.62,sc]);
    }
    const ember = new T.InstancedMesh(new T.IcosahedronGeometry(radius*.0067,0), flat(T,"#ffaf58"), 32);
    const obj = new T.Object3D();
    for(let i=0;i<32;i++) {
      const y = (.04 + random()*.21)*radius;
      obj.position.set((random()-.5)*y*.65,y,(random()-.5)*y*.65);
      obj.scale.setScalar(.32+random()*.86);
      obj.updateMatrix();
      ember.setMatrixAt(i,obj.matrix);
    }
    lava.add(ember);
  }

  if (kind === "cave") {
    const gate = surfaceNode(T, group, landmark, radiusAt, .10);
    const s = radius*.055;
    const dark = flat(T, "#14142c");
    const slate = material(T, "#50657d");
    const violet = material(T, "#8b8ba8");
    // Open entrance faces toward local +z; dark interior silhouette and faceted rim.
    mesh(T, gate, new T.CircleGeometry(1, 14), new T.MeshBasicMaterial({ color:"#14142c", side:T.DoubleSide }), [0,s*.60,0], [s,s*.91,1]);
    mesh(T, gate, new T.SphereGeometry(1,12,8), dark, [0,s*.29,-s*.18], [s*.98,s*.78,s*.36]);
    const rock = new T.IcosahedronGeometry(1,0);
    for(let i=0;i<=8;i++) {
      const t = i*Math.PI/8;
      const sz = s*(.36+random()*.16);
      mesh(T,gate,rock,i%3 ? slate : violet,[Math.cos(t)*s,s*.16+Math.sin(t)*s*.91,0],[sz,sz*1.32,sz*.78],[t,0,t]);
    }
    const glint = material(T,"#a0f4e3",{ emissive:"#60e1d8",emissiveIntensity:.65 });
    for (let sign of [-1,1]) {
      mesh(T,gate,new T.ConeGeometry(s*.13,s*.63,5),glint,[s*sign*.75,s*.20,s*.35],null,[.14,0,sign*.15]);
    }
  }

  if (kind === "forest") {
    const monument = surfaceNode(T, group, landmark, radiusAt, .05);
    const copper = material(T, "#b89070");
    const gold = material(T, "#efd39f", { emissive:"#d88349", emissiveIntensity:.24 });
    const s = radius*.038;
    mesh(T,monument,new T.CylinderGeometry(s*1.33,s*1.54,s*.28,6),copper,[0,s*.1,0]);
    for(let i=0;i<3;i++) {
      const a=i*tau/3;
      mesh(T,monument,new T.CylinderGeometry(s*.21,s*.34,s*1.85,5),copper,[Math.cos(a)*s*.93,s*.9,Math.sin(a)*s*.93]);
    }
    mesh(T,monument,new T.OctahedronGeometry(s*.67),gold,[0,s*1.9,0],[1,1.35,1]);
  }

  return { group, radiusAt, landmark, cave: kind === "cave" ? landmark.clone() : null };
}

export function buildCave(T) {
  const group = new T.Group();
  group.name = "Gruta Ceniza";
  const rock = material(T, "#687289", { side:T.DoubleSide });
  const floor = material(T, "#494b69", { side:T.DoubleSide });
  // Entrance at z=+3; deepest chamber at z=-25. Floor is y=0.
  const stations = [
    [3,0,3.8,3.3],[0,0,3.35,3.05],[-4,.27,3.02,3.5],[-8,.22,3.28,3.7],
    [-12,-.25,4.27,4.2],[-16,-.28,5.1,4.9],[-21,.25,5,4.7],[-26,.12,3.8,3.5],
  ];
  const wall = [];
  const random = rng(145);
  const cross = stations.map(([z,x,w,h], j) => Array.from({length:11}, (_,i) => {
    const t=i*Math.PI/10;
    const off = j===0 ? 1 : .9+random()*.2;
    return [x+w*Math.cos(t)*off, h*Math.sin(t)*off, z];
  }));
  function tri(dst,a,b,c) { dst.push(...a,...b,...c); }
  for(let j=1;j<cross.length;j++) {
    const a=cross[j-1], b=cross[j];
    for(let i=0;i<10;i++) { tri(wall,a[i],b[i],b[i+1]); tri(wall,a[i],b[i+1],a[i+1]); }
  }
  for(let i=0;i<10;i++) tri(wall,cross.at(-1)[i],cross.at(-1)[i+1],[.12,.32,-26.4]);
  const walls=new T.BufferGeometry();
  walls.setAttribute("position",new T.Float32BufferAttribute(wall,3));
  walls.computeVertexNormals();
  mesh(T,group,walls,rock);
  mesh(T,group,new T.PlaneGeometry(10.3,29.3,1,1),floor,[0,-.045,-11.55],null,[-Math.PI/2,0,0]);

  const crystalColors=["#7bf8e6","#a5afff","#d891fa"];
  for(let i=0;i<18;i++) {
    const side=i%2 ? -1 : 1;
    const z=-3.3-i*1.11;
    const x=side*(2.18 + (i>9?.45:0) + random()*.42);
    const h=.55+random()*1.08;
    const c=crystalColors[i%3];
    const m=material(T,c,{emissive:c,emissiveIntensity:.38});
    const geo=new T.OctahedronGeometry(1,0);
    mesh(T,group,geo,m,[x,h*.46,z],[.18+random()*.22,h,.27],[-.11,0,side*.26]);
    if(i%3===0) {
      const light=new T.PointLight(c,3.5,9,1.35);
      light.position.set(x*.89,1.17,z+.2);
      group.add(light);
    }
  }
  const coreMat = material(T, "#f5d490", { emissive:"#e49d5c", emissiveIntensity:.7 });
  const pedestal = material(T, "#5e7a89");
  mesh(T,group,new T.CylinderGeometry(.8,1.22,.65,6),pedestal,[0,.33,-23]);
  mesh(T,group,new T.OctahedronGeometry(.54),coreMat,[0,1.38,-23],[.81,1.4,.81]);
  const beacon=new T.PointLight("#ffd6ae",5.5,10,1.35);
  beacon.position.set(0,2.1,-22.5);
  group.add(beacon);
  group.add(new T.HemisphereLight("#b5caff","#675e78",.82));
  return group;
}
