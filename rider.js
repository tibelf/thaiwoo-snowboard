"use strict";
const rider = group(), spin = group(rider), body = group(spin), head = group(body);
const graphite = 0x1b212a, bootBlack = 0x141820;
const finishMaterial = (color, roughness = 0.74, metalness = 0) =>
  new T.MeshStandardMaterial({ color, roughness, metalness });

// Use continuous sections for cloth, footwear and helmet. Each row gives
// height, front-to-back radius, lateral radius and optional centre offset.
function section(parent, material, profile, wrinkle = 0, count = 48) {
  const pos = [], idx = [], colors = [], uv = [];
  const bottom = profile[0][0], height = profile.at(-1)[0] - bottom;
  for (const [j, [y, rx, rz, cx = 0]] of profile.entries()) {
    const t = (y - bottom) / height;
    for (let i = 0; i <= count; i++) {
      const a = i / count * 2 * PI, x = Math.cos(a), z = Math.sin(a);
      const drape = Math.sin(5*a + t*6) * 0.46 + Math.cos(9*a - t*4) * 0.27 +
        Math.sin(27*t + 4*z + Math.sin(3*a)) * (0.35 + 0.24*x);
      const r = 1 + wrinkle * drape;
      // Raise the front of a long jacket over the flexed thighs.
      const hem = parent===body && bottom<-.12 && height>.6 ?
        .122*Math.max(0,-x)**.4*(1-t)**5 : 0;
      pos.push(cx + x*rx*r, y + hem + wrinkle * (0.15*Math.sin(a*3 + 2*t) + 0.12*z), z*rz*r);
      uv.push(i/count, t);
      const ao = 1 - wrinkle * (1.7 - drape * 2 + 3 * t ** 5);
      colors.push(ao, ao, ao);
      const k = j*(count+1) + i;
      if (i && j) idx.push(k-count-2,k-1,k, k-count-2,k,k-count-1);
    }
  }
  const mat = material.isMaterial ? material : finishMaterial(material);
  mat.vertexColors = true;
  return mesh(parent, geo(pos, idx, colors, uv), mat);
}
function piping(parent, color, radius, points) {
  const path = new T.CatmullRomCurve3(points.map(p => new V(...p)));
  return mesh(parent, new T.TubeGeometry(path, points.length * 3, radius, 6), color);
}
function stroke(c, col, width, ...points) {
  c.beginPath();
  points.forEach(([u,v]) => c.lineTo(u,v));
  c.strokeStyle = col;
  c.lineWidth = width;
  c.stroke();
}
function emblem(c, u, v, size) {
  c.save();
  c.translate(u,v);
  c.scale(size,size);
  stroke(c,"#faf6f1",0.085,[-.54,.22],[-.19,-.27],[-.075,-.09]);
  stroke(c,"#faf6f1",0.085,[-.25,.22],[.08,-.27],[.43,.22],[.02,.22],[.1,.085]);
  c.restore();
}
function textile(paint) {
  const map = canvasTex(1024,512,(c,w,h)=>{
    paint(c,w,h);
    const pixels = c.getImageData(0,0,w,h);
    for(let i=0;i<pixels.data.length;i+=4) {
      const grain = (rand() - 0.5) * 13 + ((i/4)%3 === 0 ? 2 : -1);
      for(let j=0;j<3;j++) pixels.data[i+j] += grain;
    }
    c.putImageData(pixels,0,0);
  });
  map.anisotropy = 4;
  return new T.MeshStandardMaterial({map, roughness:0.85, vertexColors:true});
}
const jacketMat = textile((c,w,h)=>{
  c.fillStyle="#f35715";
  c.fillRect(0,0,w,h);
  c.fillStyle="#232c34";
  c.beginPath();
  [[0,190],[224,137],[355,95],[512,118],[669,95],[800,137],[1024,190],[1024,0],[0,0]].forEach(p=>c.lineTo(...p));
  c.fill();
  c.fillRect(0,492,w,20);
  for (let s of [-1,1]) {
    const pt = (x,y)=>[512+s*x,y];
    stroke(c,"#a33415",2,pt(206,490),pt(185,283),pt(205,164));
    stroke(c,"#171e24",11,pt(64,418),pt(112,298));
    stroke(c,"#79635c",2,pt(64,418),pt(112,298));
    stroke(c,"#18242d",6,pt(110,296),pt(110,322));
    stroke(c,"#ff9659",1.5,pt(80,421),pt(127,294));
    stroke(c,"#76828b",2,pt(102,11),pt(150,56),pt(204,148));
    stroke(c,"#b5390c",2,pt(0,238),pt(146,220));
  }
  stroke(c,"#22272c",14,[512,0],[512,506]);
  stroke(c,"#82746c",2,[512,0],[512,499]);
  stroke(c,"#452319",9,[448,152],[448,226]);
  stroke(c,"#dad7ce",3,[448,154],[448,174]);
  emblem(c,585,180,52);
  for(let x of [0,w]) emblem(c,x,264,121);
});
section(body,jacketMat,[
  [-.127,.105,.18],[-.122,.194,.25,-.016],[-.108,.197,.253,-.016],[-.08,.191,.246,-.015],
  [-.047,.185,.245,-.01],[-.017,.185,.242],[.013,.17,.233],[.041,.18,.241],
  [.086,.174,.235],[.129,.164,.227],[.174,.16,.22],[.23,.164,.223],
  [.301,.172,.229],[.35,.172,.239],[.4,.169,.25],[.445,.151,.244],
  [.483,.141,.215],[.521,.112,.137],[.531,.068,.079]
],.055,64);
section(body,graphite,[[-.179,.05,.12],[-.126,.143,.201],[-.04,.158,.207],[.05,.129,.19]],.04);
// Folded hood, wind collar and neck gaiter.
const hood = group(body);
hood.position.set(.128,.405,0);
hood.rotation.z=-.37;
section(hood,0xe7490b,[[-.079,.032,.045],[-.044,.087,.14],[.004,.112,.188],
  [.04,.121,.195],[.076,.119,.186],[.092,.126,.192],[.117,.104,.17],[.12,.055,.091]],.08);
section(body,graphite,[[.434,.157,.151,-.025],[.476,.168,.163,-.025],[.49,.163,.161,-.028],
  [.515,.161,.155,-.027],[.576,.149,.14,-.023],[.584,.145,.14,-.022],[.586,.098,.09]],.025);
section(body,0x10161d,[[.47,.096,.1],[.61,.088,.089,-.035],[.68,.095,.085,-.025]]);
head.position.set(-.073,.535,0);
section(head,0x1c232d,[[-.036,.056,.057,-.044],[-.009,.10,.087,-.035],
  [.031,.111,.098,-.027],[.096,.124,.108,-.012],[.168,.102,.096]],.02);
section(head,finishMaterial(0x262e37,.44),[[.062,.114,.117,.022],[.09,.135,.132,.013],
  [.136,.144,.136,.007],[.174,.141,.135,.01],[.207,.128,.122,.011],[.238,.101,.101,.014],
  [.258,.065,.068,.011],[.267,.036,.039,.01],[.27,0,0,.01]],0,64);
section(head,0x0c1119,[[.134,.145,.133],[.142,.154,.136,-.006],[.15,.145,.136]]);
const strap = textile((c,w,h)=>{
  c.fillStyle="#0d131c";c.fillRect(0,0,w,h);
  c.fillStyle="#343b42";c.fillRect(0,22,w,16);c.fillRect(0,h-44,w,16);
  c.scale(1,9);
  for(const x of [212,812]) emblem(c,x,29,62);
});
section(head,strap,[[.083,.147,.137,.008],[.089,.149,.14,.008],[.127,.149,.14,.008],[.132,.147,.138,.008]]);
for (const s of [-1,1]){
  ball(head,bootBlack,.02,.048,s*.114,.06,.075,.025);
  for (let j=0;j<3;j++) {

    piping(head,0x0e161e,.004,[[.01,.235-j*.011,s*(.081+j*.014)],[-.038,.229-j*.012,s*(.078+j*.013)],[-.069,.211-j*.011,s*(.071+j*.012)]]);
  }
  piping(head,0x0f1318,.009,[[.055,.095,.13*s],[.026,.004,.118*s],[-.046,-.019,.083*s]]);
}
// Curved visor with a mirrored alpine horizon. The world-space reflection
// follows the wearer when the head turns or the board spins.
function visor(scale, mat) {
  const pos=[], idx=[];
  for(let j=0;j<=12;j++) for(let i=0;i<=48;i++){
    const t=(i-24)/24, a=t*1.34, v=j/6-1, corner=Math.pow(1-Math.abs(t)**8,.3);
    const y=.092+.048*v*corner+.029*Math.exp(-t*t*28)*Math.max(0,-v);
    const r=scale*(1-.041*v*v);
    pos.push(-.021-.148*Math.cos(a)*r,y,.141*Math.sin(a)*r);
    const k=j*49+i;
    if(i&&j) idx.push(k-50,k-49,k,k-50,k,k-1);
  }
  return mesh(head,geo(pos,idx),mat);
}
ball(head,0x141921,-.066,.092,0,.097,.060,.131);
const rim=visor(1,new T.MeshStandardMaterial({color:0x101318,side:T.DoubleSide}));
rim.scale.set(1,1.21,1.05);rim.position.y=-.019;
visor(1.034,new T.ShaderMaterial({
  side:T.DoubleSide,
  vertexShader:`varying vec3 n,p;
  void main(){n=mat3(modelMatrix)*normal;p=(modelMatrix*vec4(position,1.)).xyz;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
  fragmentShader:`varying vec3 n,p;
  void main(){
    vec3 r=reflect(normalize(p-cameraPosition),normalize(n));
    float a=atan(r.x,r.z), h=r.y;
    float m=.04*sin(15.*a)+.02*sin(37.*a)+.007*sin(104.*a);
    vec3 c=mix(vec3(.50,.93,1.),vec3(.025,.12,.45),smoothstep(0.,.72,h));
    if(h<m) c=mix(vec3(.045,.09,.19),vec3(.04,.59,.82),smoothstep(.03,.75,m-h));
    if(h<m && h>m-.018-.022*sin(19.*a)) c=vec3(.06,.32,.56);
    c+=vec3(.94)*pow(max(0.,dot(r,normalize(vec3(-.9,1.,.35)))),180.);
    gl_FragColor=vec4(c,1.);}`
}));
function deck(offset, col) {
  let pts = [],
    uv = [],
    idx = [];
  for (let j = 0; j <= 64; j++) {
    let z = (j - 32) / 40,
      t = Math.max(0, (Math.abs(z) - 0.63) / 0.17),
      w = (0.132 + z * z * 0.051) * Math.sqrt(Math.max(0.001, 1 - t * t)),
      y = 0.033 + t * t * 0.089 + offset;
    pts.push(-w, y, z, w, y, z);
    uv.push(0, j / 64, 1, j / 64);
    let i = j * 2;
    if (j) idx.push(i - 2, i, i + 1, i - 2, i + 1, i - 1);
  }
  return mesh(
    spin,
    geo(pts, idx, null, uv),
    new T.MeshStandardMaterial({ color: col, side: T.DoubleSide }),
  );
}
let board = deck(0.005, 0xffffff);
deck(0, 0x030e16);
deck(-0.006, 0x295c63);
board.material.map = canvasTex(256, 1024, (c, w, h) => {
  c.fillStyle = "#0b1f2d";
  c.fillRect(0, 0, w, h);
  c.fillStyle = "#57b8b5";
  c.fillRect(0, 0, w, 196);
  c.fillRect(0, 833, w, 220);
  c.font = "italic 900 145px Arial";
  c.fillStyle = "#112739";
  c.fillText("TW", 3, 145, 248);
  for (let i = 0; i < 4; i++) {
    c.fillRect(0, 855 + 25 * i, w, 9);
    c.fillStyle = "#f34219";
  }
});
const pants = textile((c,w,h)=>{
  c.fillStyle="#374252";c.fillRect(0,0,w,h);
  c.fillStyle="#252e3b";c.fillRect(0,460,w,52);
  for(const x of [255,769]){
    stroke(c,"#151c27",4,[x,0],[x,512]);
    c.fillStyle="#232e3d";c.fillRect(x-92,102,184,114);
    c.fillStyle="#414c59";c.fillRect(x-89,104,178,105);
    c.fillStyle="#151e29";c.fillRect(x-89,119,178,8);
    c.fillStyle="#abb1af";c.fillRect(x+61,119,7,16);
  }
  stroke(c,"#222b36",4,[380,270],[512,247],[644,270]);
  stroke(c,"#58626b",2,[388,272],[512,249],[636,272]);
});
const sleeves = textile((c,w,h)=>{
  c.fillStyle="#f35817";c.fillRect(0,0,w,h);
  c.fillStyle="#27313c";c.fillRect(0,0,w,95);c.fillRect(0,455,w,57);
  c.fillStyle="#17212a";c.fillRect(0,477,w,19);
  for(const x of [256,768]){
    stroke(c,"#c03c0d",3,[x-50,99],[x-12,249],[x-40,454]);
    c.fillStyle="#252d33";c.fillRect(x,139,124,40);
    c.fillStyle="#ebe6dc";c.fillRect(x+9,147,32,7);
    c.fillStyle="#f57934";c.fillRect(x+9,158,32,7);
  }
});
// A ring follows each section of the bent limb. Blending the two bone
// directions around the joint keeps the outer fabric continuous.
function garment(parent, leg, side) {
  const radii = leg ? [.103,.112,.119,.106,.114,.106,.104,.113,.099,.108,.108,.11,.118,.115,.117,.115,.08]
    : [.057,.066,.071,.076,.074,.083,.092,.086,.086,.092,.095,.096,.102,.101,.09,.068,.016];
  const rows=48, cols=28, coords=[], uv=[], idx=[], colors=[], offsets=[];
  for(let j=0;j<=rows;j++){
    const t=j/rows, k=Math.min(15,Math.floor(t*16)), r=mix(radii[k],radii[k+1],t*16-k);
    for(let i=0;i<=cols;i++){
      const a=i*2*PI/cols, u=Math.cos(a), v=Math.sin(a);
      const wave=Math.sin(a*5+side+t*3)*.37+Math.sin(9*a-7*t)*.18+
        Math.sin(76*t+3*Math.sin(a*2+t*11)+side*4)*(.22+.38*Math.abs(Math.cos(t*7)))+
        .25*Math.cos(t*117+3*u+side);
      const radius=r*(1+wave*.068);
      offsets.push([u*radius,v*radius*(leg?.91:1),.008*Math.sin(3*a+7*t)*Math.sin(PI*t)]);
      const ao=(.9+.15*wave)*(1-.28*Math.pow(t,4))*(1-.17*Math.exp(-t*13));
      colors.push(ao,ao,ao);
      coords.push(0,0,0);uv.push(i/cols,t);
      const n=j*(cols+1)+i;
      if(i&&j)idx.push(n-cols-2,n-1,n,n-cols-2,n,n-cols-1);
    }
  }
  const geometry=geo(coords,idx,colors,uv);
  const cloth=mesh(parent,geometry,leg?pants:sleeves);
  cloth.frustumCulled=false;
  const pos=geometry.attributes.position, axis=new V(), x=new V(), z=new V(), p=new V();
  pos.setUsage(T.DynamicDrawUsage);
  return (a,b,c)=>{
    const lower=b.clone().sub(a), upper=c.clone().sub(b);
    for(let j=0;j<=rows;j++){
      const t=j/rows, f=T.MathUtils.smoothstep(t,.34,.66);
      axis.copy(lower).lerp(upper,f).normalize();
      x.set(axis.y,-axis.x,0).normalize();
      z.crossVectors(x,axis);
      // Round the elbow / knee through a short quadratic blend.
      const d=t-.5, blend=Math.abs(d)<.13 ? (d+.13)**2/.26 : Math.max(0,2*d);
      p.copy(a).addScaledVector(lower,2*t-blend).addScaledVector(upper,blend);
      for(let i=0;i<=cols;i++){
        const n=j*(cols+1)+i,[u,v,w]=offsets[n];
        pos.setXYZ(n,p.x+x.x*u+z.x*v+axis.x*w,p.y+x.y*u+z.y*v+axis.y*w,p.z+z.z*v+axis.z*w);
      }
    }
    pos.needsUpdate=true;
    geometry.computeVertexNormals();
  };
}
const limbs=[];
for(const s of [-1,1]){
  const boot=group(spin);
  boot.position.set(0,.04,s*.286);
  boot.rotation.y=s*.265;
  section(boot,bootBlack,[[0,.146,.057],[.009,.16,.066],[.035,.16,.069],[.046,.155,.068]]);
  section(boot,0x2b3540,[[.041,.155,.068],[.066,.155,.068],[.09,.143,.069],
    [.106,.127,.067,.014],[.125,.105,.07,.035],[.172,.085,.067,.055],[.241,.074,.06,.053]]);
  for(let k=0;k<6;k++){
    const x=-.13+k*.044;
    box(boot,0x0e141d,x,.014,0,.024,.022,.138);
  }
  for(const side of [-1,1]){
    piping(boot,0x586674,.009,[[.115,.16,side*.067],[.118,.051,side*.077],[.016,.023,side*.075],[-.115,.029,side*.07]]);
    box(boot,0x4e5963,.026,.103,side*.078,.056,.048,.012).rotation.z=.5;
    box(boot,0xbac8cc,.018,.107,side*.088,.028,.013,.008).rotation.z=.5;
  }
  for(let i=0;i<2;i++){
    const x=-.111+i*.086,y=.106+i*.046;
    piping(boot,graphite,.021,[[x+.018,.038,-.071],[x,y-.02,-.062],[x-.015,y+.004,0],[x,y-.02,.062],[x+.018,.038,.071]]);
    piping(boot,0x929a9f,.004,[[x-.021,y-.02,-.06],[x-.029,y+.02,0],[x-.021,y-.02,.06]]);
  }
  const highback=group(boot);
  highback.position.set(.136,.064,0);
  highback.rotation.z=-.12;
  section(highback,0x223c45,[[0,.013,.077],[.13,.021,.077],[.215,.018,.071],[.24,.016,.045],[.242,0,0]]);
  box(highback,0x6dacaf,.02,.17,0,.004,.013,.118);
  const hand=group(body);
  section(hand,0x131b24,[[-.148,.015,.011],[-.14,.035,.026],[-.099,.054,.04],[-.053,.05,.046],
    [-.02,.045,.041],[.008,.06,.054],[.054,.059,.054]],.03,24);
  ball(hand,graphite,-.037,-.055,-s*.028,.03,.062,.027).rotation.z=-.42;
  for(let i=0;i<3;i++) piping(hand,0x303943,.005,[
    [-.041,-.12+i*.026,s*.014],[0,-.123+i*.026,s*.045],[.037,-.117+i*.026,s*.024]]);
  limbs.push({s,hand,pant:garment(spin,true,s),sleeve:garment(body,false,s)});
}
rider.traverse(o=>{
  if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}
});
const shadow = mesh(
  scene,
  new T.PlaneGeometry(1.48, 2.5),
  new T.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    map: canvasTex(128, 128, (c, w, h) => {
      let g = c.createRadialGradient(64, 64, 4, 64, 64, 64);
      g.addColorStop(0, "#172e538f");
      g.addColorStop(1, "#19365500");
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }),
  }),
);
function pose(f, yaw, lean, bend, press, air, grab, menu) {
  let basis = new T.Matrix4().makeBasis(f.right, f.up, f.dir.clone().negate());
  rider.quaternion.setFromRotationMatrix(basis);
  shadow.quaternion.copy(rider.quaternion);
  shadow.rotateX(-PI / 2);
  shadow.position
    .copy(f.p)
    .addScaledVector(f.up, 0.019)
    .addScaledVector(f.right, 0.12);
  shadow.material.opacity = 1 / (1 + air * 1.2);
  rider.position
    .copy(f.p)
    .addScaledVector(
      f.up,
      air + Math.abs(press) * 0.093 + Math.abs(lean) * 0.048 - 0.024,
    );
  spin.rotation.set(press * 0.15 + air * 0.09, yaw, lean * 0.33, "YXZ");
  const squat=clamp(bend+.10*Math.abs(lean)+.24*air+.45*grab,0,1), breath=.006*Math.sin(elapsed*2.25);
  const hip=.878-.246*squat+breath;
  body.position.set(.093+.086*squat,hip,press*.17+(menu?-.055:-lean*.031));
  body.rotation.set(-lean*.36-press*.24+grab*.55+(menu?.035:0),
    menu?-.065:-.44+.11*lean,.30+squat*.48+grab*.39,"YXZ");
  head.rotation.y=menu?-.32+.042*Math.sin(elapsed*.83):-1.02*Math.tanh(2.7*Math.cos(yaw))+.16*lean;
  head.rotation.z=-.165-.34*squat;
  for(const {s,hand,pant,sleeve} of limbs){
    const foot=new V(.039,.18,s*.278);
    const thigh=new V(.024,-.019,s*.092).applyQuaternion(body.quaternion).add(body.position);
    const axis=thigh.clone().sub(foot), length=axis.length();
    axis.normalize();
    const pole=new V(-1,0,s*.32+lean*.19);
    pole.addScaledVector(axis,-pole.dot(axis)).normalize();
    const mid=foot.clone().lerp(thigh,.49).addScaledVector(pole,Math.sqrt(Math.max(.003,.397**2-length**2/4)));
    pant(foot,mid,thigh);
    const reach=menu?0:Math.abs(lean)*.19+Math.min(air,1)*.23+Math.abs(press)*.15;
    const shoulder=new V(.014,.483,s*.193);
    const elbow=new V(.005+.044*s,.191+reach*.56+lean*s*.083,s*(.32+reach*.44));
    const wrist=new V(-.226+s*.095,-.033+reach*1.16+lean*s*.147-s*.054,
      s*(.39+reach)+breath*1.45);
    if(s===1 && grab>0){
      const grip=new V(-.14,.099,.015).sub(body.position).applyQuaternion(body.quaternion.clone().invert());
      elbow.lerp(shoulder.clone().lerp(grip,.48).add(new V(-.09,0,.12)),grab);
      wrist.lerp(grip,grab);
    }
    sleeve(wrist,elbow,shoulder);
    hand.position.copy(wrist);
    hand.quaternion.setFromUnitVectors(new V(0,1,0),elbow.clone().sub(wrist).normalize());
    hand.rotateZ(.12);
  }
}
