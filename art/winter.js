// Direction of the late afternoon sun, shared by snow, trees and sky.
const winterSun = new V(-10, 6.9, 2.9);
scene.fog = new T.FogExp2(0xadc2d4, .000405);

// Trace the skyline once from the start of Waltz. Linear radiance exceeds
// 1 around the solar disc. Three prefilters it for rough materials. The
// mirror lens samples the original panorama so the ridge stays sharp.
function mountainProbe() {
  const w=512,h=256, data=new Uint16Array(w*h*4);
  const origin = runs[0].at(43), light=winterSun.clone().normalize();
  const half = T.DataUtils.toHalfFloat;
  for(let i=0;i<w;i++) {
    const az=(i/w-.5)*2*PI, x=Math.cos(az), z=Math.sin(az);
    let horizon=-.2;
    for(let d=36;d<7600;d*=1.05) {
      const y=raw(origin.x+x*d,origin.z+z*d);
      horizon=Math.max(horizon,Math.atan2(y-origin.y-3,d));
    }
    const trees=.045*(.6+.26*Math.cos(i*1.81)+.14*Math.sin(i*3.76));
    for(let j=0;j<h;j++) {
      const lat=((j+.5)/h-.5)*PI, y=Math.sin(lat);
      const dot=Math.max(0,(x*light.x+z*light.z)*Math.cos(lat)+light.y*y);
      const glow=.3*dot**12+1.55*dot**360+38*dot**6800;
      const haze=Math.exp(-Math.abs(y)*5);
      const ground=.4+.22*Math.abs(y);
      let r=.062+.43*haze, g=.18+.4*haze, b=.38+.32*haze;
      if(lat<horizon+trees){
        const v=lat>horizon-.16 ? .038+.03*Math.cos(i*1.7)+.014*Math.sin(j*1.7) : ground;
        r=v*.83; g=v*.96; b=v*1.16;
      }
      data.set([half(r+glow),half(g+glow*.85),half(b+glow*.64),half(1)],4*(j*w+i));
    }
  }
  const hdr=renderer.capabilities.isWebGL2 && renderer.extensions.has('EXT_color_buffer_float');
  const texture = hdr ? new T.DataTexture(data,w,h,T.RGBAFormat,T.HalfFloatType)
    : new T.DataTexture(Uint8Array.from(data,v=>Math.min(255,255*T.DataUtils.fromHalfFloat(v))),w,h);
  texture.mapping=T.EquirectangularReflectionMapping;
  texture.wrapS=T.RepeatWrapping;
  texture.minFilter=texture.magFilter=T.LinearFilter;
  texture.needsUpdate=true;
  return texture;
}
const skyline = mountainProbe();
if(skyline.type===T.HalfFloatType) scene.environment=skyline;
else scene.children.find(o=>o.isHemisphereLight).intensity=1.68;

// A tile stores tangent slopes in RG, crystal density in B and wind-packed
// patches in A. Render near-field grooming grooves analytically to avoid moiré.
function snowSurface() {
  const n=512, pixels=new Uint8Array(n*n*4), heights=new Float32Array(n*n);
  const mask = new Float32Array(n*n);
  let state=551;
  const random=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)-.5;
  for(let size=4;size<=n;size*=2) {
    const grid=Float32Array.from({length:size*size},random);
    for(let j=0;j<n;j++) {
      const v=j/n*size,y=Math.floor(v),top=y*size,low=(y+1)%size*size;
      for(let i=0;i<n;i++) {
        const u=i/n*size,x=Math.floor(u),right=(x+1)%size;
        const value=mix(mix(grid[top+x],grid[top+right],u-x),
          mix(grid[low+x],grid[low+right],u-x),v-y);
        heights[j*n+i]+=value*(n/size)**.57;
        if(size<=64) mask[j*n+i]+=value*1.6;
      }
    }
  }
  for(let j=0;j<n;j++) for(let i=0;i<n;i++){
    const k=j*n+i;
    const x=heights[j*n+(i+1)%n]-heights[j*n+(i+n-1)%n];
    const y=heights[(k+n)%(n*n)]-heights[(k+n*n-n)%(n*n)];
    pixels.set([clamp(128-35*x,0,255),clamp(128-35*y,0,255),
      128+random()*253,clamp(128+62*mask[k],0,255)],4*k);
  }
  const map=new T.DataTexture(pixels,n,n);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.generateMipmaps=true;
  map.minFilter=T.LinearMipMapLinearFilter;
  map.magFilter=T.LinearFilter;
  map.anisotropy=4;
  map.needsUpdate=true;
  return map;
}
const snowRelief=snowSurface();
function pisteSurface(groom, shade) {
  const mat=new T.MeshStandardMaterial({
    map:groom,lightMap:shade,lightMapIntensity:0,roughness:.82,
    vertexColors:true,side:T.DoubleSide,envMapIntensity:.8,
  });
  mat.onBeforeCompile = shader => {
    shader.uniforms.relief={value:snowRelief};
    shader.vertexShader = 'attribute float looseSnow; varying float cover;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ncover=looseSnow;');
    shader.fragmentShader = 'uniform sampler2D relief; varying float cover;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', `
        vec2 metres=vMapUv*7.;
        float range=length(vViewPosition);
        vec4 field=texture2D(relief,metres*vec2(.063,.026));
        vec4 crust=texture2D(relief,metres*.37+field.rg*.002);
        vec4 flecks=texture2D(relief,metres*1.9);
        float dust=smoothstep(.3,.74,texture2D(relief,metres*vec2(.14,.093)).a);
        float wear=smoothstep(.12,.79,field.a*.51+crust.a*.19+dust*.30);
        float phase=(metres.x+.025*field.a+.006*crust.a+.017*dust)*152.;
        float grooves=(1.-smoothstep(.8,3.9,fwidth(phase)))*(.97-.87*wear)*(1.-cover);
        vec3 baked=texture2D(lightMap,vLightMapUv).rgb;
        float scrape=1.-baked.r;
        baked=mix(baked,baked*vec3(.69,.87,1.2),smoothstep(.14,.45,scrape));
        vec3 albedo=texture2D(map,vMapUv).rgb;
        diffuseColor.rgb*=mix(vec3(.97,.985,1.),albedo,.27*(1.-cover))*baked;
        diffuseColor.rgb*=vec3(1.053,1.046,1.01)+.147*(field.a-.5)+.12*(crust.b-.5)
          +.132*(flecks.b-.5)+.034*grooves*cos(phase);
      `)
      .replace('#include <roughnessmap_fragment>', `
        float roughnessFactor=mix(.59+.27*wear-.22*scrape,.91,cover);
      `)
      .replace('#include <normal_fragment_maps>', `
        vec3 dx=dFdx(-vViewPosition), dy=dFdy(-vViewPosition);
        vec2 sx=dFdx(metres),sy=dFdy(metres);
        float orientation=sign(sx.x*sy.y-sx.y*sy.x);
        vec3 across=normalize((dx*sy.y-dy*sx.y)*orientation);
        vec3 along=normalize((dy*sx.x-dx*sy.x)*orientation);
        vec2 grad=(field.rg-.5)*.22+(crust.rg-.5)*(.34+.52*wear)+(flecks.rg-.5)*.21;
        grad+=cover*((field.rg-.5)*.42+(crust.rg-.5)*.35);
        grad.x+=.166*grooves*sin(phase);
        normal=normalize(normal+grad.x*across+grad.y*along);
      `)
      .replace('#include <opaque_fragment>', `
        float sparkle=smoothstep(.85,1.,flecks.b)*smoothstep(.36,.85,crust.b);
        outgoingLight+=.38*sparkle*reflectedLight.directDiffuse;
        // Compress bright highlights while retaining detail on sunlit rolls.
        outgoingLight=min(outgoingLight,.78+.22*(1.-exp(-max(outgoingLight-.78,vec3(0.))*4.55)));
        #include <opaque_fragment>
      `);
  };
  return mat;
}

// A near fir has a real trunk and a spiral of drooping, snow-tipped branches.
// Keep the flat whole-tree impostors for the forest beyond the piste.
function roadsideFir() {
  const p=[],uv=[],rgb=[],tri=[];
  const tex = canvasTex(256,256,(c,w,h)=>{
    let s=55;
    function next() {
      s = (Math.imul(1664525,s)+1013904223)>>>0;
      return s/4294967296;
    }
    function needle(x,y,u,v,size,col){
      c.lineWidth=size;
      c.strokeStyle=col;
      c.beginPath(); c.moveTo(x,y); c.lineTo(u,v); c.stroke();
    }
    c.lineCap='round';
    needle(2,128,251,128,7,'#453e32');
    for(let i=0;i<130;i++){
      const x=next()*221, y=128+(next()-.5)*14;
      const side=next()<.5?-1:1, r=(.4+next()*.6)*(1-x/263)**.59;
      const dx=78*r,dy=110*r*side;
      needle(x,y,x+dx,y+dy,6,'#1d3838');
      for(let j=0;j<75;j++){
        const t=next(), u=x+dx*t, v=y+dy*t;
        const col=j>53 && next()<.59 ? (j>62?'#e1eaf0':'#869fae') :
          (j%2?'#365454':'#1b3635');
        needle(u,v,u+16*next()+3,v+(next()-.45)*25,2+next()*3,col);
      }
    }
    c.fillStyle='#413a35'; c.fillRect(0,0,8,8);
  });
  function vertex(x,y,z,u,v,shade) {
    p.push(x,y,z); uv.push(u,v); rgb.push(shade,shade,shade);
  }
  for(let k=0;k<=6;k++){
    const a=k*PI/3,j=p.length/3;
    for(const h of [0,1])
      vertex(Math.cos(a)*(.014-.013*h),h,Math.sin(a)*(.014-.013*h),.01,.99,.8);
    if(k) tri.push(j-2,j-1,j,j,j-1,j+1);
  }
  for(let i=0;i<94;i++){
    const t=i/94, y=.155+.84*t, a=i*2.39996;
    const span=(.037+.214*(1-t)**.77)*(.89+.16*Math.sin(i*21));
    const x=Math.cos(a)*span,z=Math.sin(a)*span;
    for(let j=0;j<3;j++){
      const q=j*.5,k=p.length/3;
      const h=y+span*(q*q*.61-q*.91)+q*t*.027;
      for(const sign of [-1,1]){
        const w=sign*(.38-.18*q);
        vertex(x*q-z*w,h+sign*.14*span*Math.cos(i),z*q+x*w,
          q,.5+.5*sign,(.24+.66*q+.25*t)*(.86-.28*Math.cos(a)));
      }
      if(j) tri.push(k-2,k,k-1,k,k+1,k-1);
    }
  }
  return {geometry:geo(p,tri,rgb,uv), material:new T.MeshBasicMaterial({
    map:tex,side:T.DoubleSide,alphaTest:.48,vertexColors:true,alphaToCoverage:true,
  })};
}
const spruce = roadsideFir();
