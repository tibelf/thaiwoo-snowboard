const rider = group(),
  spin = group(rider),
  body = group(spin),
  head = group(body);
const ink = 0x101c2a,
  slate = 0x25354a,
  coat = 0xff4c0c,
  light = 0xff762c,
  ice = 0xebf4f7,
  cyan = 0x49eed5;
function tube(p, col, top, btm, len) {
  return mesh(p, new T.CylinderGeometry(top, btm, len, 16), col);
}
function segment(obj, a, b) {
  obj.position.copy(a).lerp(b, 0.5);
  let dir = b.clone().sub(a);
  obj.scale.y = dir.length() + 0.045;
  obj.quaternion.setFromUnitVectors(new V(0, 1, 0), dir.normalize());
}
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
let board = deck(0.009, 0xffffff);
deck(0, 0x030e16);
deck(-0.012, 0x0eeee2);
board.material.map = canvasTex(256, 1024, (c, w, h) => {
  c.fillStyle = "#0b1f2d";
  c.fillRect(0, 0, w, h);
  c.fillStyle = "#21e3c4";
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
const legs = [],
  arms = [];
for (let s of [-1, 1]) {
  let boot = group(spin);
  boot.position.set(-0.015, 0.062, s * 0.295);
  boot.rotation.y = s * 0.26;
  box(boot, 0x091625, 0, 0.023, 0, 0.326, 0.057, 0.154);
  ball(boot, ink, -0.035, 0.08, 0, 0.16, 0.074, 0.082);
  box(boot, slate, 0.043, 0.142, 0, 0.155, 0.19, 0.14);
  box(boot, cyan, 0.133, 0.111, 0, 0.042, 0.196, 0.161).rotation.z = -0.21;
  for (let i = 0; i < 2; i++)
    box(
      boot,
      i ? 0x98b8bc : 0x3f5564,
      -0.119 + 0.088 * i,
      0.129 + i * 0.035,
      0,
      0.04,
      0.047,
      0.175,
    ).rotation.z = 0.45;
  legs.push({
    s,
    shin: tube(spin, slate, 0.109, 0.117, 1),
    thigh: tube(spin, 0x253348, 0.132, 0.12, 1),
    knee: ball(spin, slate, 0, 0, 0, 0.124, 0.125, 0.125),
    cuff: tube(spin, ink, 0.116, 0.123, 1),
  });
  arms.push({
    s,
    upper: tube(body, coat, 0.111, 0.097, 1),
    lower: tube(body, light, 0.087, 0.1, 1),
    elbow: ball(body, coat, 0, 0, 0, 0.105, 0.105, 0.106),
    hand: ball(body, ink, 0, 0, 0, 0.082, 0.11, 0.071),
    thumb: ball(body, slate, 0, 0, 0, 0.053, 0.065, 0.047),
    cuff: tube(body, ink, 0.09, 0.085, 1),
  });
}
ball(body, ink, 0, -0.015, 0, 0.18, 0.144, 0.246);
function jacket(y, r, l, h, m) {
  let t = tube(body, m, r, l, h);
  t.scale.z = 1.31;
  t.position.y = y;
  return t;
}
jacket(0.045, 0.19, 0.191, 0.085, ink);
jacket(0.25, 0.201, 0.191, 0.397, coat);
jacket(0.427, 0.184, 0.207, 0.145, ink);
ball(body, ink, 0, 0.465, 0, 0.188, 0.084, 0.238);
for (let s of [-1, 1]) {
  ball(body, ink, 0, 0.411, s * 0.238, 0.137, 0.129, 0.122);
  box(body, ink, -0.191, 0.178, s * 0.121, 0.014, 0.17, 0.016).rotation.x =
    s * 0.42;
  box(body, ice, -0.197, 0.348, s * 0.105, 0.016, 0.026, 0.112);
}
box(body, ink, -0.2, 0.266, 0, 0.015, 0.431, 0.015);
ball(body, light, 0.137, 0.479, 0, 0.135, 0.138, 0.222);
ball(body, coat, 0.16, 0.422, 0, 0.115, 0.137, 0.205);
let logo = mesh(
  body,
  new T.PlaneGeometry(0.32, 0.115),
  label("THAIWOO", "#fa460c", 512, 175),
  0.199,
  0.217,
  0,
);
logo.rotation.y = PI / 2;
head.position.set(-0.035, 0.568, 0);
ball(head, ink, 0, 0.053, 0, 0.137, 0.161, 0.129);
ball(head, 0x162335, 0.008, 0.149, 0, 0.161, 0.15, 0.153);
ball(head, 0x384b60, 0, 0.127, 0, 0.168, 0.048, 0.162);
ball(head, ink, -0.056, 0.176, 0, 0.169, 0.024, 0.155);
for (let s of [-1, 1]) {
  ball(head, ink, 0.026, 0.071, s * 0.128, 0.068, 0.083, 0.039);
  box(head, ice, 0, 0.125, s * 0.161, 0.079, 0.032, 0.006);
  box(head, coat, 0.003, 0.125, s * 0.165, 0.027, 0.033, 0.006);
}
ball(head, ink, -0.118, 0.101, 0, 0.086, 0.079, 0.161);
let glass = new T.MeshStandardMaterial({
  metalness: 0.32,
  roughness: 0.11,
  map: canvasTex(128, 256, (c, w, h) => {
    let g = c.createLinearGradient(0, 0, 0, h);
    ["#0e3694", "#00b9ff", "#acfaff", "#1b567b", "#202552", "#00eaff"].forEach(
      (v, i) => g.addColorStop(i * 0.2, v),
    );
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  }),
});
ball(head, glass, -0.137, 0.106, 0, 0.078, 0.062, 0.15);
rider.traverse((o) => {
  if (o.isMesh) o.castShadow = true;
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
    .addScaledVector(f.up, 0.04)
    .addScaledVector(f.right, 0.12);
  shadow.material.opacity = 1 / (1 + air * 1.2);
  rider.position
    .copy(f.p)
    .addScaledVector(
      f.up,
      air + Math.abs(press) * 0.109 + Math.abs(lean) * 0.045 + 0.009,
    );
  spin.rotation.set(press * 0.15 + air * 0.09, yaw, lean * 0.33, "YXZ");
  let squat = clamp(bend + 0.23 * air + 0.56 * grab, 0, 1),
    hip = 0.795 - 0.25 * squat;
  body.position.set(0.038 + 0.078 * squat, hip, press * 0.17);
  body.rotation.set(
    -lean * 0.35 - press * 0.22 + grab * 0.48,
    -0.32 + (menu ? 0.22 : 0),
    0.14 + squat * 0.57 + grab * 0.34,
    "YXZ",
  );
  head.rotation.y = menu ? -0.61 : -1.08 * Math.tanh(2.7 * Math.cos(yaw));
  head.rotation.z = -0.18 - 0.36 * squat;
  for (let { s, thigh, shin, knee, cuff } of legs) {
    let a = new V(0.014, 0.17, 0.295 * s),
      b = new V(
        -0.119 - 0.134 * squat,
        mix(0.48, 0.344, squat) - s * press * 0.035,
        s * 0.289 + press * 0.069,
      ),
      h = new V(body.position.x, hip, s * 0.131 + press * 0.17);
    segment(shin, a, b);
    segment(thigh, b, h);
    knee.position.copy(b);
    segment(cuff, a, a.clone().lerp(b, 0.17));
  }
  for (let { s, upper, lower, elbow, hand, thumb, cuff } of arms) {
    let reach = menu
      ? 0.08
      : Math.abs(lean) * 0.13 +
        Math.min(air, 0.75) * 0.18 +
        Math.abs(press) * 0.12;
    let a = new V(0, 0.415, s * 0.239),
      b = new V(
        -0.034,
        0.18 + reach * 0.7 + lean * s * 0.09,
        s * (0.356 + reach * 0.5),
      ),
      d = new V(
        -0.204,
        -0.012 + reach * 1.35 + lean * s * 0.116,
        s * (0.413 + reach),
      );
    if (s === 1 && grab > 0) {
      const grip = new V(-0.135, 0.07, 0.018)
        .sub(body.position)
        .applyQuaternion(body.quaternion.clone().invert());
      const elbowGoal = a
        .clone()
        .lerp(grip, 0.48)
        .add(new V(-0.072, 0, 0.105));
      b.lerp(elbowGoal, grab);
      d.lerp(grip, grab);
    }
    segment(upper, a, b);
    elbow.position.copy(b);
    segment(lower, b, d);
    segment(cuff, b.clone().lerp(d, 0.8), d);
    hand.position.copy(d);
    thumb.position.copy(d).add(new V(-0.046, 0.024, -0.04 * s));
  }
}
