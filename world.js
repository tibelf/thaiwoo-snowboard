"use strict";
const $ = (s) => document.getElementById(s),
  T = THREE,
  V = T.Vector3,
  PI = Math.PI,
  clamp = (x, a, b) => Math.max(a, Math.min(b, x)),
  mix = (a, b, t) => a + (b - a) * t;
let seed = 12;
function rand() {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return seed / 4294967296;
}
const renderer = new T.WebGLRenderer({
  canvas: $("view"),
  antialias: true,
  powerPreference: "high-performance",
});
const scene = new T.Scene(),
  cam = new T.PerspectiveCamera(57, 1, 0.38, 13600);
renderer.setClearColor(0xd6eaf9);
function resize() {
  cam.aspect = innerWidth / innerHeight;
  cam.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.35));
  renderer.setSize(innerWidth, innerHeight, false);
}
window.onresize = resize;
resize();
const sun = new T.DirectionalLight(0xffe1b9, 4.16);
sun.position.set(-0.8, 1, 0.35);
scene.add(sun, new T.HemisphereLight(0xc3ddff, 0xb7cbe4, .79));

function group(p = scene) {
  let o = new T.Group();
  p.add(o);
  return o;
}
function mesh(p, g, m, x = 0, y = 0, z = 0) {
  let o = new T.Mesh(
    g,
    m.isMaterial ? m : new T.MeshStandardMaterial({ color: m }),
  );
  p.add(o);
  o.position.set(x, y, z);
  return o;
}
function box(p, m, x, y, z, w, h, d) {
  return mesh(p, new T.BoxGeometry(w, h, d), m, x, y, z);
}
function ball(p, m, x, y, z, w, h, d) {
  let o = mesh(p, new T.SphereGeometry(1, 24, 16), m, x, y, z);
  o.scale.set(w, h, d);
  return o;
}
function canvasTex(w, h, paint) {
  let c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  paint(c.getContext("2d"), w, h);
  let t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}
function geo(pos, idx, colors, uv) {
  let g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  if (idx) g.setIndex(idx);
  if (colors) g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  if (uv) g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}
const sky = mesh(
  scene,
  new T.SphereGeometry(10800, 48, 32),
  new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    depthTest: false,
    uniforms: { clock: { value: 0 } },
    vertexShader: `varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 v;uniform float clock;
float hash(vec2 p){return fract(sin(dot(mod(p,500.),vec2(41.3,289.1)))*4358.5453);}
float noise(vec2 p){vec2 f=fract(p);f=f*f*(3.-2.*f);p=floor(p);return mix(mix(hash(p),hash(p+vec2(1,0)),f.x),mix(hash(p+vec2(0,1)),hash(p+1.),f.x),f.y);}
void main(){vec3 d=normalize(v);float h=max(.0,d.y);
float sun=max(0.,dot(d,normalize(vec3(-10.,6.9,2.9))));
vec3 c=mix(vec3(.99,.93,.82),vec3(.28,.59,.86),1.-exp(-10.*h));
c=mix(c,vec3(.055,.244,.50),smoothstep(.04,.95,h));
vec2 p=d.xz/(.08+h)*2.3+clock*.004; p.x*=.44;
p+=.51*vec2(noise(p*.61),noise(p*.8+19.));
float n=0.,a=.53;
for(int i=0;i<6;i++){n+=noise(p)*a;p=p*2.11+3.;a*=.50;}
float cloud=smoothstep(.44,.81,n)*smoothstep(.025,.12,h);
c=mix(c,mix(vec3(.87,.87,.875),vec3(1.,.98,.918),n),cloud*.73);
c+=vec3(.83,.55,.26)*pow(sun,11.)+pow(sun,220.);
gl_FragColor=vec4(c,1.);}`,
  }),
);
sky.renderOrder = -100;
function decode(str) {
  return new Int16Array(
    Uint8Array.from(atob(str), (c) => c.charCodeAt(0)).buffer,
  );
}
const dem = decode(mountain.dem),
  runs = mountain.runs;
function raw(x, z) {
  let u = clamp(x / mountain.res + mountain.cx, 0, 719.99),
    v = clamp(z / mountain.res + mountain.cz, 0, 719.99),
    i = Math.floor(u) + 721 * Math.floor(v);
  return (
    mix(
      mix(dem[i], dem[i + 1], u % 1),
      mix(dem[i + 721], dem[i + 722], u % 1),
      v % 1,
    ) - 1600
  );
}
const width = 768,
  step = 4,
  mid = width / 2,
  stride = width + 1,
  extent = mid * step,
  index = (x, z) =>
    Math.round(x / step) + mid + (Math.round(z / step) + mid) * width;
const dist = new Float32Array(width * width).fill(9999),
  liftDist = dist.slice();
function brush(grid, x, z, r) {
  let i = index(x, z);
  for (let a = -r; a <= r; a++)
    for (let b = -r; b <= r; b++) {
      let k = i + a + b * width;
      grid[k] = Math.min(grid[k], a * a + b * b);
    }
}
for (const r of runs) {
  const data = decode(r.path),
    pts = [];
  for (let i = 0; i < data.length; i += 3)
    pts.push(new V(data[i] / 20, data[i + 1] / 20, data[i + 2] / 20));
  r.line = pts;
  r.at = (s) => {
    let f = clamp(s / r.length, 0, 1) * (pts.length - 1),
      i = Math.min(pts.length - 2, Math.floor(f));
    return pts[i].clone().lerp(pts[i + 1], f - i);
  };
  r.drop = Math.round(pts[0].y - pts.at(-1).y);
  for (let p of pts) brush(dist, p.x, p.z, 9);
}
runs.splice(0, 1, ...waltzRoutes(runs[0]));
for (let [id, pts] of mountain.lifts) {
  for (let i = 1; i < pts.length; i++) {
    let [x, z] = pts[i - 1],
      [a, b] = pts[i],
      n = Math.hypot(a - x, b - z) / 3;
    for (let j = 0; j < n; j++)
      brush(liftDist, mix(x, a, j / n), mix(z, b, j / n), 4);
  }
}
// Match the DEM bake in world metres and fade to coarse slope lighting
// outside its extent. Snow-covered runs and the station apron stay clear.
function alpineMap() {
  const map = new T.TextureLoader().load(winterRidges);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const mat = new T.MeshBasicMaterial({map, vertexColors:true});
  mat.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 ridgePosition;\n'+shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nridgePosition=position;');
    shader.fragmentShader = 'varying vec3 ridgePosition;\n'+shader.fragmentShader
      .replace('#include <map_fragment>','')
      .replace('#include <color_fragment>', `
        vec2 edge=abs(vMapUv-.5);
        float weight=1.-smoothstep(.415,.499,max(edge.x,edge.y));
        float trail=smoothstep(.62,.86,vColor.r);
        vec3 hills=texture2D(map,vMapUv).rgb;
        diffuseColor.rgb=mix(vColor.rgb,hills,weight*(1.-trail));
      `)
      .replace('#include <fog_fragment>', `
        float metres=length(cameraPosition-ridgePosition);
        float low=1.-smoothstep(50.,520.,ridgePosition.y);
        float mist=1.-exp(-metres*(.00026+.00022*low));
        vec3 air=mix(vec3(.54,.67,.81),vec3(.87,.878,.87),low*.43+smoothstep(4100.,8000.,metres)*.5);
        gl_FragColor.rgb=mix(gl_FragColor.rgb,air,mist);
      `);
  };
  return mat;
}
const terrainMat=alpineMap();
function terrain(n, scale, far) {
  const pos = [],
    idx = [],
    colors = [],
    uv = [];
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= n; i++) {
      let x = (i - n / 2) * scale,
        z = (j - n / 2) * scale,
        y = raw(x, z),
        k = j * (n + 1) + i,
        local = Math.max(Math.abs(x), Math.abs(z)) < extent - 20;
      let dx = (raw(x + 15, z) - raw(x - 15, z)) / 30,
        dz = (raw(x, z + 15) - raw(x, z - 15)) / 30;
      let light = clamp(0.49 + dx * 1.42 - dz * 0.78, 0.04, 1),
        snow = local
          ? clamp((6 - Math.sqrt(dist[index(x, z)])) * 0.7, 0, 1)
          : 0;
      let band =
        Math.sin(x * 0.077 + z * 0.021 + 2 * Math.sin(z * 0.05)) * 0.025 +
        rand() * 0.08;
      let col = new T.Color(0x24374d)
        .lerp(new T.Color(0xbcafa0), light * light)
        .multiplyScalar(0.73 + band * 2);
      if (!local)
        col.lerp(
          new T.Color(0xd6e1ec),
          clamp((y - 150) * 0.0008 + band * 1.2, 0, 0.46),
        );
      else col.lerp(new T.Color(0xbecfdd), 0.08 + band * 1.4);
      col.lerp(new T.Color(0xeaf6ff), snow);
      colors.push(col.r, col.g, col.b);
      pos.push(x, y - (far ? 2 : 0), z);
      uv.push(.5+x/6144, .5-z/6144);
      if (
        i &&
        j &&
        (far || (i % 4 === 0 && j % 4 === 0)) &&
        (!far || Math.abs(x) > extent - 93 || Math.abs(z) > extent - 93)
      ) {
        let a = far ? 1 : 4,
          b = a * (n + 1);
        idx.push(k - b - a, k - a, k, k - b - a, k, k - b);
      }
    }
  const g = geo(pos, idx, colors, uv);
  let obj = mesh(
    scene,
    g,
    terrainMat,
  );
  obj.userData.initial = g.attributes.position.array.slice();
  return obj;
}
terrain(320, 60, true);
const near = terrain(width, step, false);
// Apply the winter apron only to 4C. Save just the affected vertex colours
// so switching trails can restore the original terrain without a full copy.
const apron = [];
const terrainColors = near.geometry.attributes.color;
for (let z = -860; z < -480; z += step)
  for (let x = 100; x < 500; x += step) {
    const side = 0.85 * (x - 339) + 0.53 * (z + 778);
    const s = 0.53 * (x - 339) - 0.85 * (z + 778);
    const edge = Math.min(56 - s, s + 256, side + 14, 98 - 0.19 * s - side);
    if (edge < -14) continue;
    const k = (z / step + mid) * stride + x / step + mid;
    const base = new T.Color().fromBufferAttribute(terrainColors, k);
    const snow = base.clone().lerp(new T.Color(0xe2eef9), T.MathUtils.smoothstep(edge, -14, 3));
    apron.push({ k, base, snow });
  }
let run,
  decor,
  cabs = [],
  piste,
  half;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
sun.castShadow = true;
scene.add(sun.target);
Object.assign(sun.shadow.camera, {
  left: -4,
  right: 4,
  top: 4,
  bottom: -4,
  near: 0.2,
  far: 32,
});
sun.shadow.camera.updateProjectionMatrix();
sun.shadow.mapSize.set(768, 768);
sun.shadow.bias = -0.00018;
sun.shadow.normalBias = .004;
function frame(s) {
  const at = clamp(s, 0, run.length),
    p = run.at(at),
    dir = run
      .at(at + 7)
      .sub(run.at(at - 7))
      .normalize(),
    right = new V(-dir.z, 0, dir.x).normalize();
  if (s < 0) p.addScaledVector(dir, s);
  if (s > run.length) p.addScaledVector(dir, s - run.length);
  return { p, dir, right, up: right.clone().cross(dir) };
}
// Wind deposits loose snow in long, uneven banks along the groomed margins.
function driftDepth(s, x, width = pisteWidth(s)) {
  if (run.id !== "4C") return 0;
  const margin = width - Math.abs(x);
  if (margin >= 10 || margin <= -7) return 0;
  const station = run.station ? run.station(s) : s;
  const phase = station * .065 + Math.sign(x) * 2.3;
  const toe = 7.8 + 2.2 * Math.sin(phase * .48);
  const bank = 1 - T.MathUtils.smoothstep(margin, -1.2, toe);
  return bank * T.MathUtils.smoothstep(margin, -7, -3) *
    (.77 + .21 * Math.sin(phase) + .14 * Math.cos(phase * .37));
}
function point(s, x = 0, h = 0) {
  let f = frame(s);
  f.p.y += driftDepth(s, x);
  return f.p.addScaledVector(f.right, x).addScaledVector(f.up, h);
}
// Bake a strip in piste coordinates for the static shadows. Keep the
// high-resolution moving shadow map centred on the rider.
function snowLightMap() {
  const map = canvasTex(512,4096,(c,w,h)=>{
    c.fillStyle="white";
    c.fillRect(0,0,w,h);
    c.translate(w/2,h);
    c.scale(w/64,-h/run.length);
    // Overlapping carve marks run along the slope independently of corduroy.
    for(let i=0;i<42;i++){
      const x=rand()*44-22, period=6+rand()*15, phase=rand()*7;
      const amplitude=1+rand()*4;
      c.beginPath();
      for(let s=0;s<=run.length+2;s+=1.8) {
        const lateral=x+amplitude*Math.sin(s/period+phase)+2*Math.cos(s/43+phase);
        c.lineTo(lateral,s);
      }
      c.strokeStyle="rgba(115,150,188,.165)";
      c.lineWidth=.055+rand()*.11;
      c.stroke();
    }
  });
  // Short, intersecting sideslips break up the continuous groomer lines.
  const c=map.image.getContext("2d");
  c.save();
  for(let i=0;i<680;i++){
    const u=22*Math.sin(371*i), v=run.length*((i*.6180339)%1);
    const dx=8*Math.cos(i*3.33), length=5+10*(1+Math.cos(i*3.6));
    c.beginPath();
    c.moveTo(u,v);
    c.bezierCurveTo(u+dx,v+length*.45,u+2*dx,v+length*.67,u+dx,v+length);
    c.lineWidth=.08+.18*(.5+.5*Math.cos(i));
    c.strokeStyle="rgba(94,132,174,.13)";
    c.stroke();
  }
  c.restore();
  // Cast the padded poles and the high section banners onto the snow.
  if(run.id==="4C"){
    for(const {s:at} of run.splits || []) {
      const s=at||14, {right,dir}=frame(s);
      const u=-winterSun.dot(right)/winterSun.y;
      const v=-(winterSun.x*dir.x+winterSun.z*dir.z)/winterSun.y;
      for(const side of [-1,1]){
        c.save();
        c.transform(1,0,u,v,side*(pisteWidth(s)-1.45),s);
        c.fillStyle="#5679a383";
        c.fillRect(-.11,0,.22,5.6);
        c.fillRect(side*.49-.42,1.17,.84,4.45);
        c.restore();
      }
    }
  }
  map.repeat.set(7/64,7/run.length);
  map.offset.x=.5;
  map.anisotropy=4;
  return map;
}
function treeShade(map,x,z,h,s) {
  const {p,right,dir}=frame(s);
  const dx=x-p.x,dz=z-p.z;
  const u=right.x*dx+right.z*dz;
  const v=s+dx*dir.x+dz*dir.z;
  // Project onto the inclined face rather than onto a level plane.
  const horizontal=Math.hypot(dir.x,dir.z);
  const down=-(winterSun.x*dir.x+winterSun.z*dir.z)/horizontal;
  const rise=Math.max(2,winterSun.y+dir.y*down/horizontal);
  const across=-winterSun.dot(right)/rise;
  const along=down/(horizontal*rise);
  if(Math.abs(u+h*across)>pisteWidth(s)+6) return;
  const c=map.image.getContext("2d");
  c.save();
  const scale=Math.hypot(along,across);
  c.transform(along/scale,-across/scale,-across,-along,u+across*h,v+along*h);
  c.globalAlpha=.39;
  c.drawImage(fir.material.map.image,-h*.29,0,h*.58,h);
  c.restore();
}

function selectTrack(r) {
  if (decor) {
    let mats = new Set();
    decor.traverse((o) => {
      if (o.geometry && o.geometry !== spruce.geometry && o.geometry !== fir.geometry && o.geometry !== deciduous.geometry) o.geometry.dispose();
      if (o.material && o.material !== spruce.material && o.material !== fir.material && o.material !== deciduous.material) mats.add(o.material);
      if (o.isInstancedMesh) o.dispose();
    });
    mats.forEach((m) => {
      if (m.map) m.map.dispose();
      if (m.lightMap) m.lightMap.dispose();
      m.dispose();
    });
    scene.remove(decor);
  }
  seed = 73;
  decor = group();
  run = r;
  for (const { k, base, snow } of apron) {
    const color = run.id === "4C" ? snow : base;
    terrainColors.setXYZ(k, color.r, color.g, color.b);
  }
  terrainColors.needsUpdate = true;
  cabs = [];
  half = r.id === "4C" ? 26 : r.level === 2 ? 17 : 20;
  let attr = near.geometry.attributes.position,
    ar = attr.array;
  ar.set(near.userData.initial);
  let min = new Float32Array(dist.length).fill(1e6),
    best = new Float32Array(dist.length);
  for (let s = -60; s < r.length + 91; s += 2) {
    let { p, dir } = frame(s),
      a = Math.round(p.x / 4) + mid,
      b = Math.round(p.z / 4) + mid;
    for (let j = b - 20; j <= b + 20; j++)
      for (let i = a - 20; i <= a + 20; i++) {
        let dx = i * 4 - extent - p.x,
          dz = j * 4 - extent - p.z,
          d = dx * dx + dz * dz,
          k = i + j * width;
        if (d < min[k]) {
          min[k] = d;
          best[k] = s;
        }
      }
  }
  for (let k = 0; k < min.length; k++)
    if (min[k] < 4900) {
      let i = (k + Math.floor(k / width)) * 3,
        { p, dir } = frame(best[k]);
      let dy =
        (((ar[i] - p.x) * dir.x + (ar[i + 2] - p.z) * dir.z) * dir.y) /
        (1 - dir.y * dir.y);
      let t = clamp((Math.sqrt(min[k]) - pisteWidth(best[k]) - 6) / 37, 0, 1);
      ar[i + 1] = mix(p.y + dy - 0.32, ar[i + 1], t * t * (3 - 2 * t));
    }
  attr.needsUpdate = true;
  let ids = [];
  if (near.geometry.index) near.geometry.dispose();
  function cell(i, j, a) {
    let k = j * stride + i,
      d = min[Math.floor(j + a / 2) * width + i + Math.floor(a / 2)];
    if (a === 4 && d < 4790) {
      for (let u = 0; u < 4; u++)
        for (let v = 0; v < 4; v++) cell(i + u, j + v, 1);
      return;
    }
    if (a === 4) {
      for (let u = 1; u < 4; u++)
        for (let [q, skip] of [
          [k, 1],
          [k, stride],
          [k + 4, stride],
          [k + 4 * stride, 1],
        ]) {
          ar[(q + u * skip) * 3 + 1] = mix(
            ar[q * 3 + 1],
            ar[(q + 4 * skip) * 3 + 1],
            u / 4,
          );
        }
    }
    let b = a * stride;
    ids.push(k, k + b, k + b + a, k, k + b + a, k + a);
  }
  for (let i = 0; i < width; i += 4)
    for (let j = 0; j < width; j += 4) cell(i, j, 4);
  near.geometry.setIndex(ids);
  function ground(x, z) {
    let i = Math.round(x / 4) + mid,
      j = Math.round(z / 4) + mid;
    return i < 0 || i >= width || j < 0 || j >= width
      ? raw(x, z)
      : ar[(i + j * stride) * 3 + 1];
  }
  let pos = [],
    uv = [],
    idx = [],
    colors = [],
    looseSnow = [],
    cols = 30;
  const rows = Array.from({ length: Math.ceil((run.length + 98) / 2) + 1 },
    (_, j) => j * 2 - 27);
  // Mesh vertices pass through the same anchors used by physics and inspection.
  for (const s of run.controls || []) rows[Math.round((s + 27) / 2)] = s;
  for (const [j, s] of rows.entries()) {
    let widthAtRow = pisteWidth(s),
      { p, right, dir: frameDir } = frame(s);
    for (let i = 0; i <= cols; i++) {
      let x = ((i - cols * 0.5) * (widthAtRow + 7)) / 15,
        k = j * (cols + 1) + i,
        edge = clamp((Math.abs(x) - widthAtRow) / 7, 0, 1);
      let a = p.clone().addScaledVector(right, x);
      const depth = driftDepth(s, x, widthAtRow);
      looseSnow.push(Math.min(1, depth * 2.4));
      a.y += depth + edge * (0.36 + rand() * 0.5) - edge ** 10 * 2.6;
      pos.push(...a.toArray());
      uv.push(x / 7, s / 7);
      let shade = 1 - edge * 0.39 - rand() * 0.036 + Math.sin(x * 1.8) * 0.009;
      if (run.id === "4C") {
        // Cool the bank under the trees, leaving a brighter groomed centre.
        const margin = widthAtRow - Math.abs(x);
        const stand = 0.5 + 0.25 * Math.sin(s * 0.12) + 0.25 * Math.cos(s * 0.41);
        const shadeSide = x < 0 ? 1 : 0.45;
        const blue = (1 - T.MathUtils.smoothstep(margin, -3, 5 + 7 * stand)) *
          shadeSide * (0.22 + 0.32 * stand);
        const pitch = -frameDir.y;
        shade *= 0.90 + pitch * 0.34 - 0.053 * Math.cos(s / 49);
        colors.push(shade * (0.94 - blue), shade * (0.98 - blue * 0.64), shade * (1.06 - blue * 0.24));
      } else colors.push(shade * 0.92, shade * 0.97, shade);
      if (i && j)
        idx.push(k - cols - 2, k - cols - 1, k, k - cols - 2, k, k - 1);
    }
  }
  let groom = canvasTex(1024, 1024, (c, w, h) => {
    c.fillStyle = "#f6faff";
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < w; i += 6) {
      c.fillStyle = "#9cb6d044";
      c.fillRect(i, 0, 1.8, h);
      c.fillStyle = "#fff";
      c.fillRect(i + 2, 0, 1.5, h);
    }
    for (let i = 0; i < 12000; i++) {
      c.fillStyle = rand() < 0.5 ? "#b3cce735" : "#ffffff99";
      c.fillRect(rand() * w, rand() * h, rand() * 4, rand() * 11);
    }
    // Fine snow grains, shallow ruts and reflected highlights.
    const pixels=c.getImageData(0,0,w,h);
    for(let i=0;i<pixels.data.length;i+=4) {
      const grain=(rand()-.42)*27;
      for(let j=0;j<3;j++) pixels.data[i+j]+=grain;
    }
    c.putImageData(pixels,0,0);
    for(let i=0;i<60;i++) {
      const x=rand()*w,z=rand()*h;
      c.fillStyle=rand()<.5?"#ffffff60":"#879eba2b";
      c.fillRect(x,z,.6+rand()*2,rand()*88);
    }
  });
  groom.wrapS = groom.wrapT = T.RepeatWrapping;
  groom.anisotropy = 8;
  piste = mesh(
    decor,
    geo(pos, idx, colors, uv),
    pisteSurface(groom,snowLightMap()),
  );
  piste.geometry.setAttribute("looseSnow", new T.Float32BufferAttribute(looseSnow, 1));
  piste.receiveShadow=true;
  forest(min, ground, best);
  details(ground, min);
  lifts(ground, min);
}
function batch(g, m) {
  let groups = new Map(),
    o = new T.Object3D();
  return function (x, y, z, w, h, d, rot = 0, col = 0xffffff) {
    if (x === undefined) {
      for (let a of groups.values()) {
        let b = new T.InstancedMesh(g, m, a.length);
        a.forEach(([mat, c], i) => {
          b.setMatrixAt(i, mat);
          b.setColorAt(i, c);
        });
        decor.add(b);
        b.computeBoundingSphere();
      }
      return;
    }
    o.position.set(x, y, z);
    o.rotation.set(0, rot, 0);
    o.scale.set(w, h, d);
    o.updateMatrix();
    let k = Math.floor(x / 260) + 100 * Math.floor(z / 260);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push([o.matrix.clone(), new T.Color(col)]);
  };
}
// Each canopy uses three intersecting vertical planes. Paint needles and
// snow-laden branch tips once, then instance the geometry along the slope.
function canopy(evergreen) {
  const map = canvasTex(512, 1024, (c, w, h) => {
    c.lineCap = "round";
    function twig(x,y,u,v,width,color) {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.beginPath();
      c.moveTo(x,y);
      c.lineTo(u,v);
      c.stroke();
    }
    for(let i=0;i<100;i++)
      twig(256, h-i*10,256,h-i*10-11, 13-i*.12,"#493c37");
    const boughs = evergreen ? 139 : 46;
    for(let i=0;i<boughs;i++) {
      const t = rand()**1.12;
      const y = 18 + t*(evergreen ? 860 : 788);
      const side = i%2 ? 1 : -1;
      const span = (4+209*t**.88)*side*(.48+.52*rand());
      const fall = (evergreen ? rand()*.44+.12 : rand()*.32-.65)*Math.abs(span);
      const shade = rand()*.32+.38*(1-t)+.14+(side<0?.17:0);
      const needles = shade < .41 ? "#152933" : shade < .63 ? "#213b41" : "#365052";
      let lastX=256, lastY=y;
      for(let j=1;j<=24;j++){
        const f=j/24;
        const x=256+span*f, v=y+fall*f-18*f**5+rand()*4;
        twig(lastX,lastY,x,v,1+(1-f)*(evergreen?7:3),evergreen?needles:"#574946");
        lastX=x;lastY=v;
        const len=(1-f*.78)*(14+rand()*42)*(.38+.72*t);
        if(evergreen) {
          const end=x+side*len*.58;
          twig(x,v,end,v+len,4+rand()*6,needles);
          for(let k=0;k<6;k++) {
            const b=rand();
            twig(mix(x,end,b),v+b*len,mix(x,end,b)+side*(rand()-.22)*15,v+b*len+rand()*16,2.7,needles);
          }
          if(rand()<shade*.87)
            twig(x-2,v-1,x+side*(4+rand()*12),v+rand()*7-5,2+rand()*6,
              shade>.68?"#cedce5":"#829ba9");
        } else {
          const end=x+side*(rand()-.16)*len;
          twig(x,v,end,v-len,1.9,"#564946");
          twig(end,v-len,end+side*(rand()-.6)*18,v-len-13,1.4,"#5d514e");
        }
      }
    }
  });
  const material = new T.MeshBasicMaterial({
    map, side:T.DoubleSide, alphaTest:evergreen?.37:.18, alphaToCoverage:true
  });
  const pos=[], indices=[], uv=[];
  for(let i=0;i<3;i++) {
    const x=Math.cos(i*PI/3)*.31, z=Math.sin(i*PI/3)*.31, k=4*i;
    pos.push(-x,0,-z,x,0,z,x,1,z,-x,1,-z);
    uv.push(0,0,1,0,1,1,0,1);
    indices.push(k,k+1,k+2,k,k+2,k+3);
  }
  return {geometry:geo(pos,indices,null,uv),material};
}
const fir = canopy(true), deciduous = canopy(false);
function forest(min, ground, best) {
  const waltz = run.id === "4C";
  const conifer=batch(fir.geometry,fir.material);
  const young=batch(spruce.geometry,spruce.material);
  const larch=batch(deciduous.geometry,deciduous.material);
  for (let i = 0; i < 83000; i++) {
    let x = rand() * 2240 - 1120,
      z = rand() * 2630 - 1140,
      k = index(x, z),
      d = min[k];
    if (
      d < (waltz ? pisteWidth(best[k]) + 5 : half + 3) ** 2 ||
      (waltz && waltzClearing(x, z)) ||
      dist[k] < 21 ||
      liftDist[k] < 5 ||
      d > 325 ** 2 ||
      (d > 145 ** 2 && rand() < 0.79) ||
      (z < -800 && x > 100) ||
      Math.hypot(x - 500, z - 20) < 72
    )
      continue;
    const stand = waltz && d < 75 ** 2 ? waltzTreeStand(x, z, best[k]) : null;
    if (stand !== null && rand() > stand) continue;
    let y = ground(x, z) - .95,
      h = 6 + rand() * 9,
      rot = rand() * 6;
    let pine = rand() < (stand ?? (0.54 + 0.31 * Math.sin(x / 46 + z / 35)));

    if (pine && d < 46 ** 2) treeShade(piste.material.lightMap,x,z,h,best[k]);
    if (pine) {
      const close = waltz && d < (pisteWidth(best[k])+18)**2;
      const plant = close ? young : conifer;
      plant(
        x,
        y,
        z,
        h * (.75+.22*rand()),
        h,
        h * (.75+.22*rand()),
        rot,
        rand() < 0.5 ? 0xadbdbe : 0xffffff,
      );
    } else if (d < 190 ** 2) larch(x, y, z, h, h, h, rot);
  }

  young();
  conifer();
  larch();
  // Winter stands on the opposing hills. Low detail trees stay outside the riding corridor.
  const distant=batch(fir.geometry,fir.material);
  function woods(x,y,z,w,h,d,rot,color) {
    if(x===undefined) return distant();
    distant(x,y-h*.51,z,w*1.5,h*.91,d*1.5,rot,color);
  }
  for (let k = 0; k < 1900; k++) {
    let a = rand() * 2880 - 1440,
      b = rand() * 2880 - 1440;
    if (
      Math.sin(a * 0.023 + b * 0.017) + Math.sin(b * 0.021 - a * 0.006) <
      -0.55
    )
      continue;
    for (let j = 0; j < 41; j++) {
      let x = a + rand() * 90 - 45,
        z = b + rand() * 90 - 45,
        i = index(x, z);
      if (
        min[i] < 210 ** 2 ||
        (waltz && waltzClearing(x, z)) ||
        dist[i] < 36 ||
        liftDist[i] < 6 ||
        (z < -810 && z > -1250 && x > 20 && x < 590) ||
        (x > 565 && x < 870 && z > -190 && z < 60)
      )
        continue;
      let y = ground(x, z),
        h = 6 + rand() * 11;
      woods(
        x,
        y + h * 0.28,
        z,
        h * 0.39,
        h,
        h * 0.39,
        rand() * PI,
        rand() < 0.52 ? 0xb4c3cf : 0xd3c4ba,
      );
    }
  }
  // Fill the mapped forest belts with low-poly trees. Keep the detailed
  // near trees and leave both mapped pistes and cable corridors unobstructed.
  if (waltz) {
    for (const rows of waltzWoods) {
      for (let i = 1; i < rows.length; i++) {
        const [a, left, right] = rows[i - 1], [b, west, east] = rows[i];
        for (let z = a; z < b; z += 8) {
          const t = (z - a) / (b - a);
          for (let u = mix(left, west, t); u < mix(right, east, t); u += 8) {
            const x = u + rand() * 8, v = z + rand() * 8;
            const k = index(x, v);
            if (min[k] < 28 ** 2 || dist[k] < 33 || liftDist[k] < 6 ||
                waltzClearing(x, v)) continue;
            const h = 7 + rand() * 7;
            woods(x, ground(x, v) + h * 0.27, v, h * 0.53, h, h * 0.53,
              rand() * PI, rand() < 0.75 ? 0xafc3c6 : 0xeef1f6);
          }
        }
      }
    }
  }
  woods();
}
function label(text, bg = "#0758ac", w = 512, h = 128) {
  let map = canvasTex(w, h, (c, w, h) => {
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = "white";
    c.lineWidth = 4;
    c.strokeRect(6, 6, w - 12, h - 12);
    c.fillStyle = "white";
    c.font = "bold " + h * 0.52 + "px sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(text, w / 2, h * 0.52, w * 0.9);
  });
  return new T.MeshBasicMaterial({ map, side: T.DoubleSide });
}
function raceCourse() {
  const rods = batch(
    new T.CylinderGeometry(0.051, 0.068, 1, 8),
    new T.MeshLambertMaterial({ color: 0xffffff }),
  );
  const flags = batch(
    new T.BoxGeometry(),
    new T.MeshBasicMaterial({ color: 0xffffff }),
  );
  for (const [i, gate] of run.gates.entries()) {
    const { p, right, dir } = frame(gate.s),
      angle = Math.atan2(-right.z, right.x),
      tint = i % 2 ? 0xe62f22 : 0x0768ca;
    for (const side of [-1, 1]) {
      let post = p.clone().addScaledVector(right, gate.x + side * gate.radius);
      for (let j = 0; j < 2; j++) {
        let a = post.clone().addScaledVector(right, side * j * 1.44);
        rods(a.x, a.y + 1.08, a.z, 1, 2.25, 1, angle, tint);
      }
      let b = post.clone().addScaledVector(right, side * 0.72);
      flags(b.x, b.y + 1.43, b.z, 1.46, 0.82, 0.06, angle, tint);
      flags(b.x, b.y + 1.16, b.z, 1.46, 0.057, 0.074, angle);
    }
    let line = p.clone().addScaledVector(right, gate.x);
    flags(
      line.x,
      line.y + 0.026,
      line.z,
      gate.radius * 2,
      0.02,
      0.12,
      angle,
      tint,
    );
  }
  rods();
  flags();
}
function details(ground, min) {
  if (run.gates) raceCourse();
  if (run.id === "4C") waltzMarkers();
  let posts = batch(
    new T.CylinderGeometry(0.05, 0.064, 1, 6),
    new T.MeshLambertMaterial({ color: 0xff3910 }),
  );
  let netPos = [],
    uv = [],
    idx = [],
    sign = run.id !== "4C" && label(
      run.id + "   " + run.name + "   ↓",
      ["#008669", "#005fae", "#1c2836"][run.level],
    ),
    flag = run.id !== "4C" && label("THAIWOO", "#e53618");
  for (let side of [-1, 1]) {
    const edgeAt = (s) => side * (pisteWidth(s) - 0.8);
    for (let s = -16; s < run.length + 20; s += 5) {
      let a = point(s, edgeAt(s)),
        b = point(s + 5, edgeAt(s + 5)),
        i = netPos.length / 3;
      if (s % 100 < 49 || s < 35 || s > run.length - 90 ||
          (run.id === "4C" && Math.abs(frame(s + 30).dir.dot(frame(s - 30).right)) > 0.16)) {
        posts(a.x, a.y + 0.61, a.z, 1, 1.65, 1);
        for (let j=0;j<=4;j++) {
          const t=j/4, p=a.clone().lerp(b,t), k=i+j*2;
          const sag=Math.sin(PI*t)*(.12+.054*Math.cos(s));
          netPos.push(p.x,p.y+.15-.32*sag,p.z,p.x,p.y+1.26-sag,p.z);
          uv.push(5*t,0,5*t,1);
          if (j) idx.push(k-2,k-1,k,k-1,k+1,k);
        }
      }
    }
    if (run.id === "4C") continue;
    for (let s = side < 0 ? 17 : 65; s < run.length - 35; s += 142) {
      let p = point(s, side * (half - 2)),
        g = group(decor);
      g.position.copy(p);
      g.lookAt(
        p
          .clone()
          .sub(frame(s).dir)
          .addScaledVector(frame(s).right, -side * 0.6)
          .setY(p.y),
      );
      posts(p.x, p.y + 1.4, p.z, 1, 3.5, 1);
      mesh(g, new T.PlaneGeometry(3.8, 0.95), sign, 0, 2.65, 0);
      mesh(g, new T.PlaneGeometry(2.8, 0.7), flag, 0, 1.72, 0);
    }
  }
  posts();
  let map = canvasTex(128, 128, (c, w, h) => {
    c.fillStyle = "#df531e";
    for (let i = 0; i < w; i += 10) {
      c.fillRect(i, 0, 2, h);
      c.fillRect(0, i, w, 2);
    }
    c.fillRect(0, 0, w, 7);
    c.fillRect(0, h - 6, w, 6);
  });
  map.wrapS = T.RepeatWrapping;
  mesh(
    decor,
    geo(netPos, idx, null, uv),
    new T.MeshLambertMaterial({ map, emissive:0x662108, side: T.DoubleSide, alphaTest: 0.13, alphaToCoverage: true }),
  );
  let span = pisteWidth(run.length),
    gate = group(decor),
    f = frame(run.length);
  gate.position.copy(f.p);
  gate.lookAt(f.p.clone().sub(f.dir).setY(f.p.y));
  for (let side of [-1, 1])
    box(gate, 0xe43414, side * (span - 0.3), 2.8, 0, 0.55, 6.2, 0.55);
  mesh(
    gate,
    new T.PlaneGeometry(span * 2 + 1, 1.75),
    label(
      "THAIWOO      /      终   点      /      FINISH",
      "#fa3a17",
      2048,
      100,
    ),
    0,
    5.5,
    0,
  );
  let blocks = batch(
      new T.BoxGeometry(),
      new T.MeshLambertMaterial({ color: 0xffffff }),
    ),
    windows = canvasTex(512, 512, (c, w, h) => {
      c.fillStyle = "#dab993";
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 8; i++)
        for (let j = 0; j < 5; j++) {
          c.fillStyle = "#58413b";
          c.fillRect(0, j * 102, w, 12);
          c.fillStyle = rand() < 0.15 ? "#ffe0a1" : "#344555";
          c.fillRect(64 * i + 10, 102 * j + 23, 43, 62);
          c.fillStyle = "#836453";
          c.fillRect(64 * i + 29, 102 * j + 23, 5, 62);
          c.fillRect(64 * i + 3, 102 * j + 80, 57, 9);
        }
    }),
    walls = batch(
      new T.BoxGeometry(),
      new T.MeshLambertMaterial({ map: windows }),
    );
  let roofGeo = geo(
    [
      -0.5, 0, -0.5, 0.5, 0, -0.5, -0.5, 0, 0.5, 0.5, 0, 0.5, -0.39, 1, 0, 0.39,
      1, 0,
    ],
    [0, 4, 1, 1, 4, 5, 2, 3, 4, 3, 5, 4, 0, 2, 4, 1, 5, 3],
  ).toNonIndexed();
  roofGeo.computeVertexNormals();
  let roofs = batch(
    roofGeo,
    new T.MeshLambertMaterial({ color: 0xffffff, side: T.DoubleSide }),
  );
  const hotels = run.id === "4C" ? waltzHotels : null;
  for (let i = 0; i < (hotels ? hotels.length : 110); i++) {
    const [x, z, bearing] = hotels ? hotels[i] : [
      i < 80 ? 45 + (i % 10) * 54 + rand() * 19 : 600 + (i % 6) * 45,
      i < 80 ? -875 - Math.floor(i / 10) * 47 + rand() * 20 : -160 + Math.floor((i - 80) / 6) * 36,
    ];
    if (min[index(x, z)] < 45 ** 2) continue;
    const y = ground(x, z),
      h = 11 + rand() * 17,
      w = hotels ? 32 : 20 + rand() * 16,
      a = bearing ?? rand() * 0.55;
    walls(x, y + h / 2 - 3, z, w, h + 6, 19, a);
    if(hotels) {
      for (const side of [-1,1]) {
        const dx=Math.sin(a)*side, dz=Math.cos(a)*side;
        for(let level=0;level<5;level++) {
          const floor=y-6+(level+.14)*(h+6)/5;
          blocks(x+dx*9.9, floor, z+dz*9.9, w+.52,.56,1.75,a,0x4d3930);
          blocks(x+dx*10.5, floor+.37, z+dz*10.5, w+.54,.18,.59,a,0xe1e7ed);
          blocks(x+dx*10.65, floor+1.32, z+dz*10.65, w,.14,.16,a,0x453732);
        }
        for(let post=-4;post<=4;post++) {
          const offset=post*w/8;
          blocks(x+dx*10.54+Math.cos(a)*offset, y+h*.5-3,
            z+dz*10.54-Math.sin(a)*offset, .3,h+6,.43,a,0x583c2d);
        }
      }
    }
    blocks(x, y + h, z, w + 2, 1.3, 21, a, 0x57433a);
    roofs(x, y + h + 0.6, z, w + 3, 6.1, 22, a, 0xdae5ef);
    for (let j of [-1, 1])
      blocks(
        x + Math.cos(a) * j * w * 0.29,
        y + h + 4,
        z - Math.sin(a) * j * w * 0.29,
        1.6,
        6.8,
        1.6,
        a,
        0x84524a,
      );
    if (i % 4 === 0) {
      blocks(x, y + h + 4, z, 7, 10, 7, a, 0xb68259);
      let spire = mesh(
        decor,
        new T.ConeGeometry(6, 12, 4),
        0x3b4451,
        x,
        y + h + 15,
        z,
      );
      spire.rotation.y = a + 0.78;
    }
  }
  walls();
  blocks();
  roofs();
  if (run.id === "4C") {
    waltzVillage(ground);
    waltzLiftStations(ground);
    waltzCarpets(ground);
  }
}
function lifts(ground, min) {
  let towers = batch(
      new T.BoxGeometry(),
      new T.MeshLambertMaterial({ color: 0xffffff }),
    ),
    lines = [];
  for (let [id, pts] of mountain.lifts) {
    const mapped = run.id === "4C" && id === "4";
    const spec = waltzMap.lifts[id];
    let path = mapped ? waltzMap.gondola.map(waltzPoint)
      : pts.map(([x, z]) => new V(x, ground(x, z) + 15, z)),
      cur = new T.CatmullRomCurve3(path),
      len = cur.getLength(),
      n = mapped ? path.length - 1 : Math.ceil(len / 130),
      cable = [];
    for (let j = 0; j <= n; j++) {
      // Keep the mapped 4 line, including its dogleg. Only towers have to
      // clear the piste. The wire itself can cross it overhead.
      let p = mapped ? path[j].clone() : cur.getPointAt(j / n);
      p.y = ground(p.x, p.z) + 15;
      if (!mapped && j > 0 && j < n && min[index(p.x, p.z)] < (half + 2) ** 2) {
        for (let off of [0.12, -0.12, 0.23, -0.23, 0.37, -0.37]) {
          let q = cur.getPointAt((j + off) / n);
          if (min[index(q.x, q.z)] > (half + 2) ** 2) {
            p = q;
            p.y = ground(p.x, p.z) + 15;
            break;
          }
        }
      }
      let v = mapped ? cur.getTangent(j / n) : cur.getTangentAt(j / n),
        angle = Math.atan2(v.x, v.z);
      if (min[index(p.x, p.z)] > (half + 1) ** 2 && !(mapped && (j === 0 || j === n || (j >= 9 && j <= 11)))) {
        towers(p.x, p.y - 9, p.z, 0.68, 18, 0.68, angle, 0x52606b);
        towers(p.x, p.y - 0.25, p.z, 7, 0.54, 1.2, angle, 0x273948);
        towers(p.x, p.y - 14, p.z, 1.45, 4, 1.45, angle, 0xf04d15);
      }
      cable.push(p);
    }
    for (let side of [-1, 1]) {
      let wire = [];
      for (let j = 0; j < n; j++) {
        let a = cable[j],
          b = cable[j + 1],
          dir = b.clone().sub(a).normalize(),
          right = new V(dir.z, 0, -dir.x).normalize();
        for (let q = 0; q <= 10; q++) {
          let p = a
            .clone()
            .lerp(b, q / 10)
            .addScaledVector(right, side * 2.65);
          p.y -= Math.sin((PI * q) / 10) * 1.9;
          p.y = Math.max(p.y, ground(p.x, p.z) + 8.5);
          wire.push(p);
          if (wire.length > 1)
            lines.push(...wire.at(-2).toArray(), ...p.toArray());
        }
      }
      const curve = new T.CatmullRomCurve3(wire);
      let cabin;
      if (mapped) cabin = waltzCabin();
      else if (run.id === "4C" && spec?.type === "chair_lift")
        cabin = chairlift(spec.seats);
      else {
        cabin = group(decor);
        box(cabin, 0xf2380b, 0, -2.75, 0, 2.15, 0.72, 2.15);
        box(cabin, 0x172b3e, 0, -1.79, 0, 2.2, 1.27, 2.2);
        box(cabin, 0xe9380b, 0, -1.1, 0, 2.32, 0.23, 2.32);
        box(cabin, 0x293845, 0, -0.56, 0, 0.1, 1.15, 0.13);
        for (let u of [-1, 1])
          box(cabin, 0xd7280b, u * 1.07, -1.8, 0, 0.09, 1.39, 0.08);
      }
      for (let j = 0; j < Math.floor(len / 85); j++) {
        let cab = j ? cabin.clone() : cabin;
        decor.add(cab);
        cabs.push({
          o: cab,
          id,
          curve,
          side,
          len,
          t: (j + 0.27) / Math.floor(len / 85),
        });
      }
    }
  }
  towers();
  let g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(lines, 3));
  decor.add(
    new T.LineSegments(g, new T.LineBasicMaterial({ color: 0x182532 })),
  );
}
function updateWorld(t) {
  sky.position.copy(cam.position);
  sky.material.uniforms.clock.value = t;
  sun.target.position.copy(rider.position);
  sun.position.copy(rider.position).add(winterSun);
  for (const o of decor.userData.landmarks || []) {
    o.visible = o.userData.skyline || o.position.distanceToSquared(cam.position) < 430 ** 2;
  }
  for (let a of cabs) {
    let u = (10 + a.t + (t * 4.6 * a.side) / a.len) % 1;
    if (u < 0) u += 1;
    let p = a.curve.getPointAt(u);
    a.o.visible = p.distanceToSquared(cam.position) < 520 ** 2;
    if (a.o.visible) {
      a.o.position.copy(p);
      let v = a.curve.getTangentAt(u);
      a.o.rotation.y = Math.atan2(v.x, v.z) + (a.side < 0 ? PI : 0);
    }
  }
}
