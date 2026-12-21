"use strict";

// Local tangent-plane scales at 40.883° N on WGS84. South is positive Z.
function waltzPoint([lon, lat, elevation]) {
  return new V((lon - 115.44) * 84283.7872, elevation - 1600, (40.883 - lat) * 111051.647);
}

function waltzRoutes(base) {
  const nodes = waltzMap.points.map(waltzPoint);
  const raceLength = 1123;
  const horizontal = nodes.map(p => p.clone().setY(0));
  const lengths = horizontal.map((p, i) => i ? p.distanceTo(horizontal[i - 1]) : 0);
  const stations = [0];
  for (const d of lengths.slice(1)) stations.push(stations.at(-1) + d);
  const dirs = horizontal.slice(1).map((p, i) => p.clone().sub(horizontal[i]).normalize());
  const tangents = horizontal.map((p, i) => {
    if (i === 0 || i === dirs.length) return dirs[i ? i - 1 : 0];
    // Give the shorter side of a bend more weight so the inner bank cannot fold.
    return dirs[i - 1].clone().lerp(dirs[i], lengths[i] / (lengths[i] + lengths[i + 1])).normalize();
  });
  function plan(i, distance) {
    const len = lengths[i + 1], along = distance - stations[i];
    const dir = dirs[i], p = horizontal[i].clone().addScaledVector(dir, along);
    // Return to the mapped straight line outside the bend transition.
    for (const [j, u] of [[i, along], [i + 1, along - len]]) {
      const t = Math.abs(u) / Math.min(54, len);
      if (t < 1) p.addScaledVector(tangents[j].clone().sub(dir), u * (1 - t) ** 2);
    }
    return p;
  }

  // Start at the 1995 m contour. Keep race-specific constraints out of
  // the natural runout, where the two available elevation profiles disagree.
  const after = nodes.findIndex(p => p.y < 395);
  const startAt = mix(stations[after - 1], stations[after],
    (nodes[after - 1].y - 395) / (nodes[after - 1].y - nodes[after].y));
  const anchors = nodes.map((p, i) => ({ at: stations[i], y: p.y, i }));
  anchors.splice(after, 0, { at: startAt, y: 395, i: after - 1, start: true });
  const knots = [anchors[0]];
  for (const b of anchors.slice(1)) {
    const a = knots.at(-1);
    const steps = Math.round((b.at - a.at) / 46);
    if (steps > 1) {
      const samples = [];
      for (let k = 0; k <= steps; k++) {
        const p = plan(a.i, mix(a.at, b.at, k / steps));
        const h = raw(p.x, p.z);
        samples.push(k ? Math.min(samples.at(-1), h) : h);
      }
      const drop = samples[0] - samples.at(-1);
      for (let k = 1; k < steps; k++) {
        const t = k / steps;
        // Dampen local terraces in the ~29 m grid with the map segment grade.
        const f = drop > 0 ? mix(t, (samples[0] - samples[k]) / drop, 0.5) : t;
        knots.push({ at: mix(a.at, b.at, t), y: mix(a.y, b.y, f), i: a.i, dem: true });
      }
    }
    knots.push(b);
  }
  const grades = knots.slice(1).map((k, i) => (k.y - knots[i].y) / (k.at - knots[i].at));
  // Monotone Hermite interpolation keeps every elevation anchor intact.
  const slopes = knots.map((k, i) => {
    if (!i) return grades[0];
    if (i === grades.length) return grades.at(-1);
    const a = grades[i - 1], b = grades[i];
    return a * b > 0 ? 2 * a * b / (a + b) : 0;
  });
  const line = [nodes[0]], arc = [0], controls = [0];
  let first;
  for (let j = 0; j < knots.length - 1; j++) {
    const a = knots[j], b = knots[j + 1], span = b.at - a.at;
    const count = Math.ceil(span / 2);
    for (let k = 1; k <= count; k++) {
      const t = k / count, v = 1 - t;
      const p = plan(a.i, mix(a.at, b.at, t));
      p.y = mix(a.y, b.y, t * t * (3 - 2 * t)) +
        span * t * v * (v * slopes[j] - t * slopes[j + 1]);
      arc.push(arc.at(-1) + line.at(-1).distanceTo(p));
      line.push(p);
    }
    if (b.start) first = line.length - 1;
    else if (!b.dem) controls.push(arc.at(-1));
  }
  function locate(distances, s) {
    let a = 0, b = distances.length - 1;
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (distances[m] < s) a = m;
      else b = m;
    }
    return [a, clamp((s - distances[a]) / (distances[b] - distances[a]), 0, 1)];
  }
  function at(s) {
    const [i, t] = locate(arc, s);
    return line[i].clone().lerp(line[i + 1], t);
  }

  // The race follows the same horizontal line. Distribute the adjustment
  // needed for its 1665 m finish over the race only. Measure the adjusted
  // 3D arc so a metre in either mode still corresponds to a metre travelled.
  const length = arc.at(-1), start = arc[first];
  let finish, raceLine, raceArc, along;
  let lo = start + raceLength - 330, hi = start + raceLength;
  for (let i = 0; i < 30; i++) {
    finish = (lo + hi) / 2;
    const correction = (65 - at(finish).y) / (finish - start);
    along = [start];
    raceLine = [line[first]];
    raceArc = [0];
    for (let j = first + 1; arc[j - 1] < finish; j++) {
      const s = Math.min(finish, arc[j]);
      const p = s === finish ? at(s) : line[j].clone();
      p.y += correction * (s - start);
      along.push(s);
      raceArc.push(raceArc.at(-1) + raceLine.at(-1).distanceTo(p));
      raceLine.push(p);
    }
    if (raceArc.at(-1) < raceLength) lo = finish;
    else hi = finish;
  }
  const full = {
    id: base.id, name: base.name, level: base.level,
    drop: +(nodes[0].y - nodes.at(-1).y).toFixed(1), length, line, controls,
    at,
    splits: [
      { s: 0, name: "山顶出发" },
      { s: controls[3], name: "山脊弯道" },
      { s: start, name: "赛段入口" },
      { s: controls[10], name: "长坡大弯" },
      { s: finish, name: "小镇缓坡" },
    ],
  };
  const race = {
    id: base.id, name: "华尔兹 · 赛段", level: base.level, drop: 330,
    length: raceLength, line: raceLine,
    station(s) {
      const [i, t] = locate(raceArc, s);
      return mix(along[i], along[i + 1], t);
    },
    at(s) {
      const [i, t] = locate(raceArc, s);
      return raceLine[i].clone().lerp(raceLine[i + 1], t);
    },
    gates: Array.from({ length: 22 }, (_, i) => ({
      s: 52 + 48 * i,
      x: (i % 2 === 0 ? -1 : 1) * (6.4 + 1.3 * Math.sin(i * 1.77)),
      radius: 4.4,
    })),
  };
  return [full, race];
}

// Simulated half widths in metres, blending the narrower ridge into the
// open race face and runout. Both modes use the same full-route distances.
const waltzWidths = [
  [0, 18], [120, 17], [270, 15], [395, 18], [530, 17], [585, 16],
  [720, 22], [800, 18], [900, 16.5], [1020, 17], [1160, 24],
  [1280, 19], [1420, 17], [1540, 16.5], [1660, 18], [1770, 21],
  [1850, 23], [1950, 25], [2077, 22],
];
function pisteWidth(s) {
  if (run.id !== "4C") return half;
  if (run.station) s = run.station(s);
  for (let i = 1; i < waltzWidths.length; i++) {
    const [b, right] = waltzWidths[i];
    if (s > b) continue;
    const [a, left] = waltzWidths[i - 1];
    return mix(left, right, T.MathUtils.smoothstep(s, a, b));
  }
  return waltzWidths.at(-1)[1];
}

// Local +X is rider's right and +Z faces uphill. Keep structures vertical.
function roadside(s, x, toeIn = 0) {
  const o = group(decor), { right } = frame(s);
  decor.userData.landmarks.push(o);
  o.position.copy(point(s, x));
  o.rotation.y = Math.atan2(-right.z, right.x) - Math.sign(x) * toeIn;
  return o;
}

function waltzMarkers() {
  decor.userData.landmarks = [];
  const blue = "#0054a2", navy = 0x102c45;
  const poles = batch(new T.BoxGeometry(), new T.MeshLambertMaterial());
  function support(o, height) {
    const { x, y, z } = o.position;
    poles(x, y + height / 2, z, 0.14, height + 0.3, 0.14, o.rotation.y, navy);
    poles(x, y + 0.59, z, 0.4, 1.45, 0.4, o.rotation.y, 0xff5625);
  }
  // Place turn boards on the outside of bends, using the mapped heading change.
  const arrows = [-1, 1].map(direction => new T.MeshBasicMaterial({
    map: canvasTex(384, 160, (c, w, h) => {
      c.fillStyle = blue;
      c.fillRect(0, 0, w, h);
      c.strokeStyle = "white";
      c.lineWidth = 19;
      for (const x of [82, 192, 302]) {
        c.beginPath();
        c.moveTo(x - direction * 20, 24);
        c.lineTo(x + direction * 24, 80);
        c.lineTo(x - direction * 20, 136);
        c.stroke();
      }
    }),
  }));
  const landmarks = run.splits || [{ s: 0, name: "旗门赛" }];
  const occupied = landmarks.map(({ s }) => s || 14);
  for (let s = 65; s < run.length - 65; s += 35) {
    const turn = frame(s + 38).dir.dot(frame(s - 38).right);
    if (Math.abs(turn) < 0.29 || occupied.some(at => Math.abs(at - s) < 43)) continue;
    occupied.push(s + 12);
    const side = -Math.sign(turn);
    for (let ds of [0, 12, 24]) {
      const at = s + ds, o = roadside(at, side * (pisteWidth(at) - 1.6), 0.47);
      support(o, 2.1);
      mesh(o, new T.PlaneGeometry(2.65, 1.1), arrows[Number(turn > 0)], 0, 1.99, 0.1);
    }
    s += 90;
  }

  // Alternating distance boards and snowmaking equipment stay outside the rideable lane.
  const badge = label("4C   华尔兹   WALTZ", blue, 768, 155);
  for (let i = 0; i * 200 < run.length - 75; i++) {
    const s = run.length - (i + 1) * 200;
    if (s < 40) break;
    if (occupied.some(at => Math.abs(at - s) < 42)) continue;
    occupied.push(s);
    const o = roadside(s, (i % 2 ? 1 : -1) * (pisteWidth(s) - 0.86), 0.48);
    support(o, 3.2);
    mesh(o, new T.PlaneGeometry(4.45, 0.9), badge, 0, 2.99, 0.1);
    mesh(o, new T.PlaneGeometry(2.6, 0.7),
      label("终点   " + (i + 1) * 200 + " m", "#122c45"), 0, 2.1, 0.1);
  }
  const flag = canvasTex(144, 768, (c, w, h) => {
    c.fillStyle = "#f04317";
    c.fillRect(0, 0, w, h);
    c.translate(w * 0.5, h * 0.5);
    c.rotate(-PI / 2);
    c.textAlign = "center";
    c.fillStyle = "white";
    c.font = "italic 900 94px Arial";
    c.fillText("THAIWOO", 0, 32);
    for (let end of [-1, 1]) c.fillRect(end * 321, -72, 14, 144);
  });
  const fabric = new T.MeshBasicMaterial({ map: flag, side: T.DoubleSide });
  for (const split of landmarks) {
    const s = split.s || 14;
    for (let side of [-1, 1]) {
      const x = side * (pisteWidth(s) - 1.45);
      const o = roadside(s, x, 0.36);
      support(o, 5.6);
      mesh(o, new T.PlaneGeometry(0.84, 4.45), fabric, side * 0.49, 3.4, 0);
      const board = roadside(s + 12, side * (pisteWidth(s + 12) - 0.58), 0.45);
      support(board, 3.8);
      mesh(board, new T.PlaneGeometry(5.2, 1.3), label("4C   华尔兹  ↓", blue), 0, 3.33, 0.1);
      mesh(board, new T.PlaneGeometry(4.15, 0.92),
        label(split.name + "   " + Math.round(1600 + run.at(split.s).y) + " m", "#112e48"), 0, 2.14, 0.1);
    }
  }
  poles();

  const gun = new T.Group();
  box(gun, navy, 0, 0.44, 0, 1.2, 1.7, 1.2);
  box(gun, 0xffb52c, 0, 1.28, 0, 1.35, 0.22, 1.35);
  for (const side of [-1, 1]) box(gun, navy, side * 0.72, 1.78, 0, 0.14, 1.2, 0.17);
  const nozzle = group(gun);
  nozzle.position.y = 2.25;
  nozzle.rotation.x = 1.07;
  mesh(nozzle, new T.CylinderGeometry(0.51, 0.68, 1.6, 16), 0xffb52c);
  mesh(nozzle, new T.CylinderGeometry(0.53, 0.53, 0.18, 16), navy, 0, 0.83);
  mesh(nozzle, new T.TorusGeometry(0.47, 0.045, 6, 20), 0xb8c6cb, 0, 0.94).rotation.x = PI / 2;
  for (let s = 87, side = 1; s < run.length - 25; s += 168, side *= -1) {
    if (occupied.some(at => Math.abs(at - s) < 28)) continue;
    const o = roadside(s, side * (pisteWidth(s) + 1.3), 1.1);
    o.add(s === 87 ? gun : gun.clone());
  }
}

// The lower terminal uses the 4 lift endpoint and cable bearing. The buildings,
// clock and facade are scenery, not footprints from a building survey.
function waltzVillage(ground) {
  const slate = 0x253b50, timber = 0x603c2c, snow = 0xf6fcff;
  const glass = 0x254868;
  const [{ x, z }, { x: u, z: v }] = waltzMap.gondola.map(waltzPoint);
  const station = group(decor);
  station.position.set(x, ground(x, z), z);
  station.rotation.y = Math.atan2(u - x, v - z);
  box(station, slate, 0, 2.4, -4, 11, 11, 10);
  box(station, glass, 0, 10.5, -5, 11.2, 5.2, 8);
  box(station, 0xd93113, 0, 14.5, 0, 12.3, 3.2, 24);
  box(station, snow, 0, 16.2, 0, 12.8, 0.4, 24.5);
  for (const side of [-1, 1]) {
    box(station, slate, side * 5.5, 5.9, 8, 0.7, 15, 1.25);
    box(station, glass, side * 6.2, 14.7, 0, 0.12, 1.8, 23.5);
    box(station, 0xff5d1c, side * 5.5, 1.5, 8, 1.35, 4, 1.9);
  }
  mesh(station, new T.PlaneGeometry(11, 2.5),
    label("4   " + waltzMap.lifts[4].name, "#bf3212"), 0, 14.55, 12.05);

  const lodge = group(decor);
  lodge.position.set(366, ground(366, -898), -898);
  lodge.rotation.y = -0.15;
  const wall = new T.MeshLambertMaterial({
    map: canvasTex(1024, 512, (c, w, h) => {
      c.fillStyle = "#efcc9e";
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) {
        const x = i * 128, y = j * 128;
        c.fillStyle = "#674235";
        c.fillRect(x, y, 128, 10);
        c.fillRect(x, y, 8, 128);
        c.fillRect(x + 24, y + 18, 86, 95);
        c.fillStyle = (i * 5 + j * 3) % 11 < 2 ? "#ffdb8e" : "#25405a";
        c.fillRect(x + 30, y + 24, 74, 84);
        c.fillStyle = "#aa8060";
        c.fillRect(x + 64, y + 24, 6, 84);
        c.fillRect(x + 30, y + 45, 74, 6);
      }
    }),
  });
  for (const side of [-1, 1]) {
    const wing = group(lodge);
    wing.position.set(side * 21, 0, 0);
    wing.rotation.y = -side * 0.14;
    box(wing, timber, 0, -1, 0, 33, 11, 16);
    box(wing, wall, 0, 12, 0, 33, 16, 16);
    for (let h of [4, 8, 12, 16, 20]) {
      box(wing, timber, 0, h, 8.5, 33.8, 0.48, 1.5);
      box(wing, snow, 0, h + 0.29, 8.5, 34, 0.14, 1.6);
    }
    for (let i = -3; i <= 3; i++)
      box(wing, timber, i * 4.6, 8, 8.8, 0.33, 25, 0.4);
    for (const face of [-1, 1]) {
      for (const [h, color] of [[22, timber], [22.5, snow]])
        box(wing, color, 0, h, face * 4.5, 35, 0.64, 10.45).rotation.x = face * 0.47;
    }
    for (let i of [-1, 1])
      box(wing, 0x874b31, 9 * i, 24, 0, 1.6, 6, 2.2);
  }
  box(lodge, timber, 0, 10, 3, 12, 31, 14);
  for (let x of [-3, 0, 3]) {
    box(lodge, glass, x, 6.25, 10.1, 2.6, 12.5, 0.2);
    for (let y of [4, 8]) box(lodge, timber, x, y, 10.2, 2.6, 0.24, 0.2);
  }
  box(lodge, snow, 0, 12.7, 10.6, 12, 0.36, 1.8);
  box(lodge, 0xf6dda9, 0, 26, 3, 11, 11, 13);
  box(lodge, timber, 0, 31, 3, 12.5, 0.9, 14);
  mesh(lodge, new T.ConeGeometry(10.2, 17, 4), slate, 0, 39.6, 3).rotation.y = PI / 4;
  box(lodge, 0xf9bd53, 0, 48, 3, 0.23, 5, 0.23);
  const clock = canvasTex(256, 256, c => {
    c.translate(128, 128);
    c.fillStyle = "#14334c";
    c.fillRect(-128, -128, 256, 256);
    c.fillStyle = "#ffe4ab";
    for (let i = 0; i < 12; i++) {
      c.rotate(PI / 6);
      c.fillRect(-5, -114, 10, 23);
    }
    c.rotate(-PI / 3);
    c.fillRect(-5, -64, 10, 70);
    c.rotate(2 * PI / 3);
    c.fillRect(-4, -88, 8, 96);
  });
  mesh(lodge, new T.CircleGeometry(3.65, 32), new T.MeshBasicMaterial({ map: clock }), 0, 26, 9.6);
  mesh(lodge, new T.PlaneGeometry(11.7, 2.9), label("太舞小镇", "#5a3124"), 0, 16, 10.1);
}

// One tapered shell per gondola. Repeat the window and door texture on the
// four faces and bevel the corners so the cabins read clearly from below.
function waltzCabin() {
  const cabin = group(decor);
  const map = canvasTex(512, 512, (c, w, h) => {
    c.fillStyle = "#e83b11";
    c.fillRect(0, 0, w, h);
    const glass = c.createLinearGradient(0, 46, 0, 364);
    glass.addColorStop(0, "#0d2236");
    glass.addColorStop(0.45, "#52718b");
    glass.addColorStop(0.62, "#20374b");
    glass.addColorStop(1, "#071322");
    c.fillStyle = glass;
    c.fillRect(0, 46, w, 318);
    c.fillStyle = "#101e2d";
    for (let x of [55, 250, 445]) c.fillRect(x, 38, 12, 436);
    c.fillRect(0, 485, w, 27);
    c.fillStyle = "#f6f8ff";
    c.font = "italic 900 44px Arial";
    c.textAlign = "center";
    c.fillText("THAIWOO", 256, 443);
  });
  const pos = [], uv = [], idx = [];
  const rings = [[-3.12, 0.89], [-2.58, 1.1], [-1.58, 1.14], [-1, 1.01]];
  for (let side = 0; side < 4; side++) {
    for (const [j, [y, r]] of rings.entries()) {
      for (const [i, [x, z, u]] of [[-0.79, 1, 0], [0.79, 1, 0.87], [1, 0.79, 1]].entries()) {
        const k = pos.length / 3;
        const p = new V(x * r, y, z * r).applyAxisAngle(new V(0, 1, 0), side * PI / 2);
        pos.push(...p.toArray());
        uv.push(u, (y + 3.12) / 2.12);
        if (i && j) idx.push(k - 4, k - 3, k, k - 4, k, k - 1);
      }
    }
  }
  mesh(cabin, geo(pos, idx, null, uv), new T.MeshLambertMaterial({ map }));
  box(cabin, 0x192c3c, 0, -3.11, 0, 1.74, 0.13, 1.74);
  box(cabin, 0x192c3c, 0, -1.01, 0, 1.98, 0.12, 1.98);
  box(cabin, 0x253847, 0, -0.49, 0, 0.12, 1, 0.14);
  box(cabin, 0x14202b, 0, 0, 0, 0.22, 0.16, 0.74);
  return cabin;
}

function chairlift(seats) {
  const chair = group(decor);
  const width = seats * 0.54;
  const steel = 0x435566;
  box(chair, steel, 0, -0.98, -0.24, 0.1, 2.08, 0.1).rotation.x = 0.24;
  box(chair, steel, 0, -1.92, -0.48, width + 0.16, 0.11, 0.1);
  box(chair, 0x172839, 0, -2.84, 0, width, 0.16, 0.83);
  box(chair, 0x116c9a, 0, -2.35, -0.4, width, 0.75, 0.13).rotation.x = -0.1;
  for (const side of [-1, 1]) {
    box(chair, steel, side * width / 2, -2.4, -0.42, 0.08, 1.08, 0.08);
    box(chair, steel, side * width / 2, -2.35, 0.06, 0.08, 0.08, 1);
  }
  box(chair, steel, 0, -2.35, 0.55, width, 0.09, 0.09);
  return chair;
}

// Approximate groups of roofs visible around the base plaza, in world metres.
// The footprints, roof details and heights are illustrative.
const waltzHotels = [
  // West side of the lower station, facing the open snowfront.
  [230, -830, -0.7], [255, -849, -0.7], [277, -865, 0.85],
  [295, -891, 0.85], [319, -907, 0.25],
  // North of the plaza.
  [410, -879, -0.64], [410, -936, 1.46], [408, -964, 1.18],
  [386, -990, -0.6], [450, -984, 0.45], [470, -1006, 0.52],
  [453, -962, 1.55], [474, -938, -0.26],
  [414, -1035, 0.91], [428, -1060, 1.18], [423, -1092, 1.78],
  [442, -1070, -0.22], [331, -1116, 1.43], [327, -1084, 1.43],
  [321, -1052, 1.33], [310, -1024, 1.14], [292, -998, 1.04],
  // Eastern valley strip.
  [501, -648, 1.67], [506, -613, 1.67], [510, -579, 1.5],
  [504, -497, 1.45], [497, -457, 1.4], [499, -389, 1.6],
  [503, -358, 1.6], [504, -325, 1.6], [510, -276, 1.42],
];

// Leave the station clearing and the town approach open. Use the local
// direction of travel to place the belt of woods on the correct bank.
function waltzClearing(x, z) {
  return (z < -565 && x > 100 && x < 575) ||
    (z < -235 && x > 445 && x < 570) ||
    Math.hypot(x + 390, z - 315) < 62;
}
function waltzTreeStand(x, z, localS) {
  const s = run.station ? run.station(localS) : localS;
  const { p, right } = frame(localS);
  const left = (x - p.x) * right.x + (z - p.z) * right.z < 0;
  if (s < 120) return 0.15;
  if (s < 330) return left ? 0.94 : 0.48;
  if (s < 730) return left ? 0.97 : 0.04;
  if (s < 1075) return left ? 1 : 0.55;
  if (s < 1430) return left ? 0.08 : 0.34;
  if (s < 1650) return left ? 0.96 : 0.35;
  return 0.05;
}

// Canopy boundaries read from the overhead reference in local metres.
// Each row is south coordinate, west edge, east edge. Keep the fork and
// the snowmaking apron open as the strip separating the two trails ends.
const waltzWoods = [
  [[-625, -705, -468], [-580, -790, 25], [-470, -920, 5],
    [-380, -1070, -24], [-245, -1120, -95], [-125, -1160, -205],
    [0, -1170, -284], [180, -1190, -365], [330, -1170, -565],
    [465, -1150, -640], [600, -1150, -722], [655, -940, -787]],
  [[-494, 88, 106], [-443, 56, 120], [-355, 9, 76],
    [-296, -12, 38], [-254, -27, -6]],
  [[-109, 128, 163], [-45, 78, 139], [52, -10, 54],
    [150, -156, -64], [230, -308, -255]],
];

// The middle station turns from the upper line towards the valley. Align
// the two canopies with the actual cable legs, leaving the centre enclosed.
function waltzLiftStations(ground) {
  const points = waltzMap.gondola.map(waltzPoint);
  const steel = 0x2d484e, pane = 0x28526b;
  const station = group(decor);
  const bend = points[10];
  const hubY = ground(bend.x, bend.z);
  box(station, steel, bend.x, hubY + 5.5, bend.z, 26, 22, 19).rotation.y = -0.85;
  box(station, 0xe0edf5, bend.x, hubY + 16.8, bend.z, 28, 0.75, 21).rotation.y = -0.85;
  for (const [i, j, len] of [[10, 9, 27], [10, 11, 28], [15, 14, 29]]) {
    const a = points[i], b = points[j];
    const y = ground(a.x, a.z);
    const wing = group(station);
    wing.position.set(a.x, y, a.z);
    wing.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
    box(wing, steel, 0, 15, len / 2, 13, 3.8, len);
    box(wing, 0xe6eff4, 0, 17.1, len / 2, 14, 0.5, len + 0.8);
    box(wing, pane, 0, 9.5, len / 2, 12, 6.8, len);
    box(wing, 0x827363, 0, 0, len / 2, 11.8, 13, len);
    for (const side of [-1, 1]) {
      for (let z = 1; z < len; z += 5)
        box(wing, steel, side * 6, 6, z, 0.35, 15, 0.36);
      box(wing, 0xe76e2c, side * 6.06, 11.7, len / 2, 0.3, 0.45, len);
    }
  }
}

// Surface conveyors next to the base are visual landmarks, not playable runs.
// Sample the same surface as the rendered ground, since this side of the valley
// has been blended into the groomed piste and has no surveyed snow depths.
function waltzCarpets(ground) {
  const pieces = batch(new T.BoxGeometry(), new T.MeshLambertMaterial());
  for (const [, lower, upper] of waltzMap.carpets) {
    const a = waltzPoint(lower), b = waltzPoint(upper);
    const angle = Math.atan2(b.x - a.x, b.z - a.z);
    const count = Math.ceil(a.distanceTo(b) / 3);
    const size = a.distanceTo(b) / count;
    for (let i = 0; i <= count; i++) {
      const p = a.clone().lerp(b, i / count);
      const { x, z } = p, y = ground(x, z);
      pieces(x, y - 0.75, z, 2.3, 2.5, size + 0.3, angle, 0x243545);
      for (const side of [-1, 1]) {
        pieces(x + side * Math.cos(angle), y + 0.54, z - side * Math.sin(angle),
          0.2, 0.34, size + 0.3, angle, 0x2a769e);
      }
      if (!i || i === count) {
        pieces(x, y + 2.9, z, 3.8, 0.5, 4.8, angle, 0x215573);
        pieces(x, y + 3.2, z, 3.9, 0.15, 4.9, angle);
        for (const side of [-1, 1])
          pieces(x + side * Math.cos(angle) * 1.5, y + 1, z - side * Math.sin(angle) * 1.5,
            0.27, 4, 0.27, angle, 0xed5724);
      }
    }
  }
  pieces();
}

// Optional, on-demand geographic reference for the 4C inspection view.
// Raster registration, attribution and reproducible checks are in WALTZ.md.
const referenceURL = "https://raw.githubusercontent.com/wttat/WTTATSNOWMAP3D/" +
  "4f0eaa75fac2754ea89ceb6421db7a005bcf5f6e/apps/web/public/resorts/thaiwoo/satellite.webp";
function drawReference(canvas, station, uphill, photo) {
  const c = canvas.getContext("2d");
  const full = runs[0], s = full.controls[station], p = full.at(s);
  const dir = full.at(s + 7).sub(full.at(s - 7));
  if (uphill) dir.negate();
  c.setTransform(2, 0, 0, 2, 0, 0);
  c.fillStyle = "#102c45";
  c.fillRect(0, 0, 300, 230);
  // One logical pixel per metre. True north at the top, local south is +Z.
  c.save();
  c.translate(150 - p.x, 115 - p.z);
  if (photo) {
    c.save();
    // Invert the local X/Z -> UTM 50N raster transform about the map origin.
    const a = 1.04348264, b = 0.0186001, d = a * a + b * b;
    c.transform(a / d, -b / d, b / d, a / d, 0, 0);
    c.drawImage(photo, -2057.10886, -1776.67061);
    c.restore();
  } else {
    c.fillStyle = "#23435d";
    for (let i = -1000; i <= 1000; i += 50) {
      c.fillRect(i, -1000, 1, 2000);
      c.fillRect(-1000, i, 2000, 1);
    }
  }
  function trace(points, color, width) {
    c.beginPath();
    for (const q of points) c.lineTo(q.x, q.z);
    c.lineWidth = width + 2;
    c.strokeStyle = "#081a2ac0";
    c.stroke();
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  }
  trace(full.line, "#5ee7ff", 2.5);
  for (const [, a, b] of waltzMap.carpets) trace([a, b].map(waltzPoint), "#ffb653", 1.6);
  trace(waltzMap.gondola.map(waltzPoint), "#ffb653", 2);
  c.fillStyle = "white";
  for (const t of full.controls) {
    const q = full.at(t);
    c.beginPath();
    c.arc(q.x, q.z, 3, 0, 2 * PI);
    c.fill();
  }
  c.translate(p.x, p.z);
  c.rotate(Math.atan2(dir.x, -dir.z));
  c.beginPath();
  c.moveTo(0, -13);
  c.lineTo(8, 9);
  c.lineTo(0, 5);
  c.lineTo(-8, 9);
  c.closePath();
  c.strokeStyle = "#fff";
  c.lineWidth = 2.5;
  c.stroke();
  c.fillStyle = "#ff4928";
  c.fill();
  c.restore();
  c.fillStyle = "#06182ab5";
  c.fillRect(0, 202, 300, 28);
  c.fillRect(260, 8, 32, 24);
  c.font = "bold 12px system-ui";
  c.fillStyle = "white";
  c.fillText("↑ N", 266, 24);
  c.fillText("50 m", 69, 221);
  c.fillRect(12, 216, 50, 2);
  c.fillStyle = "#5ee7ff";
  c.fillText("4C 华尔兹", 132, 221);
  c.fillStyle = "#ffb653";
  c.fillText("索道 / 魔毯", 221, 221);
}
