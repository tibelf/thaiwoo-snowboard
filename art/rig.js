// Read the packed, single-primitive meshes produced by outerwear.py. Attributes
// reference the decoded GLB directly. Left and right use one set of vertices.
function readOuterwear(encoded) {
  const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
  const size = new DataView(bytes.buffer).getUint32(12, true);
  const doc = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + size)));
  const types = {5121: Uint8Array, 5123: Uint16Array, 5126: Float32Array};
  const sizes = {SCALAR:1, VEC2:2, VEC3:3, VEC4:4};
  function attribute(index) {
    const a = doc.accessors[index], view = doc.bufferViews[a.bufferView];
    const offset = size + 28 + (view.byteOffset || 0) + (a.byteOffset || 0);
    const n = sizes[a.type];
    if (view.byteStride || !n) throw Error("Unexpected outerwear layout");
    return new T.BufferAttribute(new types[a.componentType](bytes.buffer, offset, n*a.count), n, !!a.normalized);
  }
  const parts = {};
  for (const {name, primitives:[p]} of doc.meshes) {
    const g = new T.BufferGeometry();
    const semantics = {POSITION:'position', NORMAL:'normal', TEXCOORD_0:'uv',
      COLOR_0:'color', JOINTS_0:'skinIndex', WEIGHTS_0:'skinWeight'};
    for (const [key, index] of Object.entries(p.attributes))
      g.setAttribute(semantics[key], attribute(index));
    g.setIndex(attribute(p.indices));
    const uv = g.attributes.uv;
    for (let i=0; i<uv.count; i++) uv.setY(i, 1-uv.getY(i));
    const skin = doc.skins.find(s=>s.name===name+'Rig');
    if (skin) {
      const names = skin.joints.map(j=>doc.nodes[j].name);
      if (!names.every((v,i)=>v===name+i)) throw Error("Unexpected joint order");
      g.userData.jointCount = names.length;
    }
    parts[name] = g;
  }
  return parts;
}
const outerwear = readOuterwear(outerwearGLB);

// The bind mesh spans [0,1] along Y. Drive the weighted rings with joint
// targets in parent space, blending through the inside of the elbow/knee.
function garment(parent, leg) {
  const geometry = leg ? outerwear.Cargo : outerwear.Shell;
  const cloth = new T.SkinnedMesh(geometry, leg ? pants : sleeves);
  const count = geometry.userData.jointCount;
  const bones = Array.from({length:count}, (_,i) => {
    const b = new T.Bone();
    b.position.y = i/(count-1);
    cloth.add(b);
    return b;
  });
  cloth.bind(new T.Skeleton(bones));
  cloth.frustumCulled = false;
  parent.add(cloth);
  const lower = new V(), upper = new V(), axis = new V();
  const from = new V(0,1,0);
  return (a,b,c) => {
    lower.subVectors(b,a);
    upper.subVectors(c,b);
    bones.forEach((bone,i) => {
      const t = i/(count-1), d = t-.5;
      const blend = Math.abs(d)<.15 ? (d+.15)**2/.3 : Math.max(0,2*d);
      bone.position.copy(a).addScaledVector(lower,2*t-blend).addScaledVector(upper,blend);
      axis.copy(lower).lerp(upper,T.MathUtils.smoothstep(t,.30,.70)).normalize();
      bone.quaternion.setFromUnitVectors(from,axis);
      bone.scale.y = lower.length() + upper.length();
    });
  };
}
