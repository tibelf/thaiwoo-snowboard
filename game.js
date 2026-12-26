let state = "home",
  modal = "",
  keys = {},
  g,
  route = 0,
  elapsed = 0,
  last = performance.now(),
  sound = true,
  audio,
  wind,
  edgeNoise,
  cabinHum,
  helmet = false,
  view = 0;
const levels = ["初级", "中级", "高级"];
const timeStr = (t) => {
  const ticks = Math.round(t * 10);
  return (
    Math.floor(ticks / 600) +
    ":" +
    ((ticks % 600) / 10).toFixed(1).padStart(4, "0")
  );
};
function nameOf(r) {
  return (
    '<div class="name"><span class="badge l' +
    r.level +
    '">' +
    r.id +
    "</span>" +
    r.name +
    "</div>"
  );
}
function choice(r) {
  return (
    nameOf(r) +
    '<div class="meta">' +
    levels[r.level] +
    "　" +
    (r.length < 1500 ? r.length + " m" : (r.length / 1000).toFixed(2) + " km") +
    "　落差 " +
    r.drop +
    " m</div>"
  );
}
function reset() {
  g = {
    passed: 0,
    splitTimes: [],
    splitUntil: 0,
    next: 0,
    s: 0,
    x: 0,
    v: 0,
    dx: 0,
    t: 0,
    score: 0,
    lean: 0,
    follow: 0,
    residualYaw: 0,
    releaseGrab: 0,
    brake: 0,
    air: 0,
    vy: 0,
    charge: 0,
    spin: 0,
    stance: 0,
    butter: 0,
    press: 0,
    turn: 0,
    grab: 0,
    held: false,
    cool: 0,
    flash: 0,
    land: 0,
    combo: 0,
    life: 0,
    extent: 0,
    edge: 0,
  };
  keys = {};
  $("trick").style.opacity = 0;
  $("split").hidden = true;
  trailCount = 0;
  trail.geometry.setDrawRange(0, 0);
  flakes.forEach((p) => (p.life = 0));
  $("hint").style.opacity = 1;
}
function displayWaltz() {
  $("cruise").setAttribute("aria-pressed", String(!run.gates));
  $("slalom").setAttribute("aria-pressed", String(!!run.gates));
  $("stats").innerHTML = [
    ["难度", levels[run.level]], ["长度", Math.round(run.length) + " m"], ["落差", run.drop + " m"],
  ].map(([key, value]) => '<div><small>' + key + '</small>' + value + '</div>').join("");
  const canvas = $("profile"), c = canvas.getContext("2d");
  const { width: w, height: h } = canvas;
  const y0 = run.at(0).y, y1 = run.at(run.length).y;
  const X = s => 6 + s / run.length * (w - 12);
  const Y = s => 10 + (y0 - run.at(s).y) / (y0 - y1) * (h - 20);
  c.clearRect(0, 0, w, h);
  c.beginPath();
  for (let i = 0; i <= 180; i++) {
    const s = i * run.length / 180;
    c.lineTo(X(s), Y(s));
  }
  c.strokeStyle = "#95e6ff";
  c.lineWidth = 3;
  c.stroke();
  c.lineTo(X(run.length), h);
  c.lineTo(X(0), h);
  const shade = c.createLinearGradient(0, 0, 0, h);
  shade.addColorStop(0, "#59ccff77");
  shade.addColorStop(1, "#59ccff05");
  c.fillStyle = shade;
  c.fill();
  c.fillStyle = "white";
  for (const s of [...(run.splits?.map(split => split.s) || [0]), run.length]) {
    c.beginPath();
    c.arc(X(s), Y(s), 6, 0, PI * 2);
    c.fill();
  }
  c.font = "bold 26px Arial";
  c.textAlign = "left";
  c.fillText(Math.round(1600 + y0) + " m", 4, h - 8);
  c.textAlign = "right";
  c.fillText(Math.round(1600 + y1) + " m", w - 4, h - 23);
}
function choose(i) {
  route = (i + runs.length) % runs.length;
  if (run !== runs[route]) selectTrack(runs[route]);
  $("inspect").hidden = run.id !== "4C";
  $("featured").hidden = run.id !== "4C";
  $("standard").hidden = run.id === "4C";
  if (run.id === "4C") displayWaltz();
  $("race").hidden = !run.gates;
  $("progress").replaceChildren(document.createElement("div"));
  for (const { s } of run.splits?.slice(1) || []) {
    const mark = document.createElement("i");
    mark.style.left = (100 * s / run.length) + "%";
    $("progress").append(mark);
  }
  $("scorebox").firstChild.textContent = run.gates ? "赛段得分" : "动作得分";
  $("choice").innerHTML = choice(run);
  $("track").innerHTML = nameOf(run);
  reset();
  drawMap();
}
// Inspect the 17 published coordinates from eye height without progressing a run.
let stationIndex = 0, uphill = false, previousRoute;
let imagery, showPhoto = false;
function refreshReference() {
  if ($("satellite").disabled) return drawReference($("plan"), stationIndex, uphill);
  $("source").textContent = showPhoto ? "© Esri World Imagery" : "沿线俯视图";
  $("satellite").textContent = showPhoto ? "隐藏影像" : imagery ? "显示影像" : "加载卫星图";
  drawReference($("plan"), stationIndex, uphill, showPhoto && imagery);
}
$("satellite").onclick = async () => {
  if (!imagery) {
    $("satellite").disabled = true;
    $("satellite").textContent = "加载中…";
    for (const url of [".terrain/satellite.webp", referenceURL]) {
      const image = new Image();
      image.referrerPolicy = "no-referrer";
      image.src = url;
      try {
        await image.decode();
      } catch {
        continue;
      }
      if (image.naturalWidth === 4096 && image.naturalHeight === 4096) {
        imagery = image;
        break;
      }
    }
    $("satellite").disabled = false;
    if (!imagery) {
      $("source").textContent = "影像未加载 · 离线示意图";
      $("satellite").textContent = "重试";
      return;
    }
  }
  showPhoto = !showPhoto;
  refreshReference();
};
function inspectPoint(i) {
  const pts = waltzMap.points;
  stationIndex = clamp(i, 0, pts.length - 1);
  const [lon, lat, height] = pts[stationIndex];
  const s = run.controls[stationIndex];
  const part = run.splits.filter(split => split.s <= s).at(-1);
  refreshReference();
  $("pointNumber").value = stationIndex + 1;
  $("prevPoint").disabled = !stationIndex;
  $("nextPoint").disabled = stationIndex === pts.length - 1;
  $("reverse").textContent = uphill ? "看下坡" : "看上坡";
  $("readout").innerHTML =
    '<strong>4C　' + part.name + '</strong><b>' + (stationIndex + 1) +
    ' / ' + pts.length + '</b><div>里程 ' + Math.round(s) + ' m　海拔 ' +
    height.toFixed(1) + ' m</div><div>' + lat.toFixed(6) + '° N　' +
    lon.toFixed(6) + '° E</div><small>地图点 · 模拟视景　© OpenStreetMap 贡献者</small>';
  $("mapLink").href = "https://www.openstreetmap.org/?mlat=" + lat +
    "&mlon=" + lon + "#map=18/" + lat + "/" + lon;
}
$("inspect").onclick = () => {
  previousRoute = route;
  if (route !== 0) choose(0);
  state = "survey";
  document.body.classList.add("survey");
  $("survey").hidden = false;
  uphill = false;
  inspectPoint(0);
};
$("prevPoint").onclick = () => inspectPoint(stationIndex - 1);
$("nextPoint").onclick = () => inspectPoint(stationIndex + 1);
$("pointNumber").oninput = e => inspectPoint(+e.target.value - 1);
$("reverse").onclick = () => {
  uphill = !uphill;
  inspectPoint(stationIndex);
};
$("leaveSurvey").onclick = () => {
  document.body.classList.remove("survey");
  $("survey").hidden = true;
  choose(previousRoute);
  home();
};
function home() {
  state = "home";
  setHelmet(false);
  document.body.classList.remove("play");
  hide();
  reset();
}
function start(firstPerson = false) {
  if (state === "home") setHelmet(firstPerson === true);
  hide();
  reset();
  state = "playing";
  document.body.classList.add("play");
  g.v = 3.6;
  unlock();
}
function hide() {
  modal = "";
  $("overlay").hidden = true;
  keys = {};
  if (g) g.charge = 0;
}
function show(title, content, kind) {
  modal = kind;
  keys = {};
  $("content").innerHTML = "<h2>" + title + "</h2>" + content;
  $("overlay").hidden = false;
  $("close").hidden = state === "finish";
  $("overlay").querySelector("section").scrollTop = 0;
}
function menu() {
  if (state === "finish") return;
  if (modal) {
    hide();
    return;
  }
  if (state === "home") {
    help();
    return;
  }
  show(
    "暂停滑行",
    choice(run) +
      "<p>已滑行 " +
      Math.round(g.s) +
      " m　　 用时 " +
      timeStr(g.t) +
      '</p><button class="primary" id="resume">继续滑行 <span>ESC</span></button><button class="secondary" id="retry">重新开始　R</button><button class="secondary" id="back">返回选道</button>',
    "pause",
  );
  $("resume").onclick = hide;
  $("retry").onclick = start;
  $("back").onclick = home;
}
function help() {
  if (modal) return hide();
  let rows = [
    ["A D / ← →", "左右转弯 · 立刃"],
    ["W / ↑", "压低重心加速"],
    ["S / ↓", "横板推坡，配合左右落叶飘"],
    ["Shift", "急停"],
    ["Q / E", "板头或板尾平花 180°"],
    ["空格", "按住蓄力，松开起跳"],
    ["空中 Q / E", "左右转体，长按可连转"],
    ["空中 F", "抓板"],
    ["C / M", "切换跟拍视角 / 音效"],
    ["1", "切换第一人称 · 隐藏仪表"],
    ["Esc / R", "暂停 / 重滑"],
  ];
  show(
    "操作指南",
    rows
      .map(
        ([k, t]) =>
          '<div class="keys"><span>' + t + "</span><kbd>" + k + "</kbd></div>",
      )
      .join("") +
      '<p>沿雪道自动下滑。华尔兹赛段内，从同色旗门之间穿过可得分。连续完成平花、转体、抓板可累积连击。空中转体接近 180° 的整数倍时落地得分，横板落地会失速。</p><button id="ok" class="primary">知道了 <span>ESC</span></button>',
    "help",
  );
  $("ok").onclick = hide;
}
function pick() {
  show(
    "选择雪道",
    '<div class="rows">' +
      runs
        .map(
          (r, i) =>
            '<button data-route="' +
            i +
            '" class="' +
            (route === i ? "sel" : "") +
            '">' +
            choice(r) +
            "</button>",
        )
        .join("") +
      "</div><p>华尔兹赛段设有 22 组模拟旗门。其余路线可自由滑行，里程按地图轨迹估算，部分含连接段。</p>",
    "routes",
  );
  document.querySelectorAll("[data-route]").forEach(
    (b) =>
      (b.onclick = () => {
        choose(+b.dataset.route);
        hide();
      }),
  );
}
function finish() {
  state = "finish";
  let id = "tw-score-" + run.id + Math.round(run.length),
    record = g.score;
  try {
    record = Math.max(g.score, Number(localStorage.getItem(id)) || 0);
    localStorage.setItem(id, record);
  } catch {}
  const gateStats = run.gates
    ? "<p>通过旗门　" +
      g.passed +
      " / " +
      run.gates.length +
      (g.passed === run.gates.length ? "　全门通过！" : "") +
      "</p>"
    : "";
  const splits = run.splits ? '<div class="results">' + run.splits.map(({name, s}, i) => {
    const length = (run.splits[i + 1]?.s || run.length) - s;
    const duration = (g.splitTimes[i] ?? g.t) - (g.splitTimes[i - 1] || 0);
    return "<div><span>" + name + "</span><span>" + Math.round(length) +
      " m</span><b>" + timeStr(duration) + "</b></div>";
  }).join("") + "</div>" : "";
  show(
    "抵达终点",
    choice(run) +
      gateStats + splits +
      "<p>用时 " +
      timeStr(g.t) +
      "　 最高速度 " +
      Math.round(g.maxV * 3.6) +
      " km/h</p><h2>" +
      g.score +
      " 分</h2><p>本机雪道纪录　" +
      record +
      ' 分</p><button class="primary" id="again">再滑一次 <span>ENTER ↵</span></button><button class="secondary" id="back">返回选道</button>',
    "end",
  );
  $("again").onclick = start;
  $("back").onclick = home;
}
$("guide").onclick = help;
$("pause").onclick = menu;
$("start").onclick = () => start();
$("helmet").onclick = () => start(true);
$("close").onclick = hide;
$("choose").onclick = $("standardChoice").onclick = pick;
$("tips").onclick = help;
$("cruise").onclick = () => choose(0);
$("slalom").onclick = () => choose(1);
$("info").onclick = () =>
  show(
    "地形与还原范围",
    '<p>张家口崇礼 · 太舞滑雪场。场景按米建模，采用当地约 29 米网格的高程采样与公开雪道、索道折线。路线经平滑和压雪面处理，按三维中心线估算长度。</p><p>4C 取自 OpenSkiStats 收录的华尔兹 17 个地图点。点间坡形结合高程网格插值，游戏按坡形分为五段计时。全程和旗门赛沿同一条平面路线滑行。比赛模式单独调整坡度，拟合 1123 米赛程与 1995 至 1665 米的海拔范围。赛段位置和旗门为估算。</p><p>按 V 可逐点查看路线，点「加载卫星图」查看 Esri World Imagery。影像用于对照林线和建筑分布，拍摄日期不详。道宽、雪面、植被和建筑细节为模拟，未经现场测绘，无法确认实景 1∶1 还原。</p><p><a target="_blank" href="https://www.thaiwoo.com/p/huaxueditu2018">太舞雪场地图</a>　<a target="_blank" href="https://www.openstreetmap.org/way/738105357">4C 地图轨迹</a>　<a target="_blank" href="https://github.com/dhimmel/openskistats">OpenSkiStats / OpenSkiMap</a>　<a target="_blank" href="https://www.ridgetide.cn/maps/taiwu/">山脊浪尖</a>　<a target="_blank" href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors · ODbL</a>　<a target="_blank" href="https://registry.opendata.aws/terrain-tiles/">SRTM / AWS Terrain Tiles</a></p>',
    "info",
  );
function unlock() {
  if (!sound) return;
  if (audio) {
    audio.resume();
    return;
  }
  try {
    audio = new AudioContext();
    // Separate turbulent wind, granular edge contact and the low mechanical
    // sound of a passing gondola. Each layer has its own envelope and pan.
    function layer(type, frequency, q) {
      const buffer=audio.createBuffer(1,audio.sampleRate*3,audio.sampleRate);
      const samples=buffer.getChannelData(0);
      for(let i=0;i<samples.length;i++) samples[i]=Math.random()*2-1;
      const src=audio.createBufferSource(), eq=audio.createBiquadFilter();
      const gain=audio.createGain(), pan=audio.createStereoPanner();
      src.loop=true;
      src.buffer=buffer;
      eq.type=type;
      eq.frequency.value=frequency;
      eq.Q.value=q;
      gain.gain.value=0;
      src.connect(eq).connect(gain).connect(pan).connect(audio.destination);
      src.start();
      return (level,hz,side,fade)=>{
        const t=audio.currentTime;
        gain.gain.setTargetAtTime(level,t,fade);
        eq.frequency.setTargetAtTime(hz,t,fade);
        pan.pan.setTargetAtTime(clamp(side,-1,1),t,.08);
      };
    }
    wind=layer('lowpass',310,.8);
    edgeNoise=layer('bandpass',1300,.55);
    cabinHum=layer('bandpass',156,7);
  } catch { wind=edgeNoise=cabinHum=null; }
}
function mixSlopeSound() {
  if (!wind) return;
  const active=sound && state==="playing" && !modal;
  const speed=active ? g.v/27 : 0;
  const pressure=Math.abs(g.lean)*.74+g.brake*1.6+g.land*2;
  const rasp=.74+.21*Math.sin(g.s*1.76)+.1*Math.sin(g.s*4.71);
  wind(speed*speed*.38,280+speed*400,-g.follow*.58,.11);
  edgeNoise(g.air ? 0 : speed*(.043+pressure*.15)*rasp,1050+pressure*510,g.lean*.48,.033);
  let near=38, side=0;
  if (active) for(const {o} of cabs){
    if (!o.visible) continue;
    const d=o.position.distanceTo(cam.position);
    if (d>=near) continue;
    near=d;
    side=(o.position.x-cam.position.x)*cam.matrixWorld.elements[0]+
      (o.position.z-cam.position.z)*cam.matrixWorld.elements[2];
  }
  cabinHum(.6*(1-near/38)**2,145+near*.5,side/18,.19);
}
function tone(hz) {
  if (!sound || !audio) return;
  let osc = audio.createOscillator(),
    vol = audio.createGain();
  osc.frequency.value = hz;
  vol.gain.value = 0.07;
  vol.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.28);
  osc.connect(vol).connect(audio.destination);
  osc.start();
  osc.stop(audio.currentTime + 0.31);
}
function toggle() {
  sound = !sound;
  $("waves").style.display = sound ? "" : "none";
  $("mute").style.display = sound ? "none" : "";
  if (sound) {
    unlock();
    tone(550);
  }
}
$("mute").style.display = "none";
$("audio").onclick = toggle;
function trick(txt, n) {
  if (n) {
    g.combo = g.life > 0 ? Math.min(5, g.combo + 1) : 1;
    g.life = 3.5;
    g.score += n * g.combo;
    tone(400 + g.combo * 93);
  } else {
    g.life = 0;
    g.combo = 0;
  }
  $("trick").textContent =
    txt + (n ? "  +" + n + (g.combo > 1 ? " ×" + g.combo : "") : "");
  g.flash = 1.45;
}
function launch() {
  if (g.air || g.butter || g.cool > 0 || g.v < 0.8 || g.brake > 0.6) return;
  g.air = 0.001;
  g.vy = 3.35 + 2.75 * g.charge;
  g.spin = 0;
  g.held = false;
  g.grab = 0;
  g.extent = 0;
}
function butter(side) {
  if (g.butter || g.air || g.cool > 0 || g.brake > 0.4 || g.v < 2) return;
  g.butter = 0.82;
  g.turn = side;
  g.charge = 0;
}
window.onkeydown = (e) => {
  let k = e.code;
  if (
    [
      "Space",
      "ArrowUp",
      "ArrowDown",
      "ArrowLeft",
      "ArrowRight",
      "Enter",
    ].includes(k)
  )
    e.preventDefault();
  if (e.repeat) return;
  if (k === "KeyM") return toggle();
  if (state === "survey") {
    if (k === "Escape" || k === "KeyV") $("leaveSurvey").click();
    if (k === "ArrowLeft" || k === "ArrowRight")
      inspectPoint(stationIndex + (k === "ArrowRight" ? 1 : -1));
    if (k === "Space" || k === "ArrowUp" || k === "ArrowDown") $("reverse").click();
    return;
  }
  if (k === "Escape") {
    if (modal && state !== "finish") hide();
    else if (state === "playing") menu();
    return;
  }
  if (k === "KeyH" && state !== "finish") return help();
  if (modal) {
    if (
      (k === "Enter" && state === "finish") ||
      (k === "KeyR" && modal === "pause")
    )
      start();
    else if (k === "Enter" && modal === "pause") hide();
    return;
  }
  if (state === "home") {
    if (k === "Digit1" || k === "Numpad1") return start(true);
    if (k === "KeyV" && run.id === "4C") $("inspect").click();
    if (k === "Enter" || k === "Space") start();
    if (k === "ArrowLeft" || k === "ArrowRight")
      choose(route + (k === "ArrowLeft" ? -1 : 1));
    return;
  }
  if (k === "KeyR") return start();
  if (k === "Digit1" || k === "Numpad1") return setHelmet(!helmet);
  if (k === "KeyC") {
    if (helmet) setHelmet(false);
    else view = (view + 1) % 3;
  }
  keys[k] = true;
  if (k === "KeyQ" || k === "KeyE") {
    if (!g.air) butter(k === "KeyQ" ? -1 : 1);
  }
};
window.onkeyup = (e) => {
  if (e.code === "Space" && keys.Space && state === "playing" && !modal) {
    launch();
    g.charge = 0;
  }
  keys[e.code] = false;
};
window.onblur = () => {
  keys = {};
  if (state === "playing" && !modal) menu();
};
function physics(dt) {
  const steer =
      Number(!!(keys.KeyD || keys.ArrowRight)) -
      Number(!!(keys.KeyA || keys.ArrowLeft)),
    tuck = keys.KeyW || keys.ArrowUp,
    slow = keys.KeyS || keys.ArrowDown,
    stop = keys.ShiftLeft || keys.ShiftRight;
  g.t += dt;
  g.flash -= dt;
  g.life -= dt;
  g.cool -= dt;
  g.land = Math.max(0, g.land - dt * 3.7);
  g.residualYaw *= Math.exp(-dt*14);
  g.releaseGrab *= Math.exp(-dt*18);
  let f = frame(g.s),
    slope = Math.max(0.035, -f.dir.y);
  g.lean = mix(g.lean, steer, 1 - Math.exp(-dt * 6));
  g.brake = mix(g.brake, slow || stop ? 1 : 0, 1 - Math.exp(-dt * 8));
  if (!g.air) {
    let accel =
      9.81 * slope +
      (tuck ? 1.65 : 0.15) -
      0.0063 * g.v * g.v -
      Math.abs(g.lean) * 0.038 * g.v;
    const loose = Math.min(1, driftDepth(g.s, g.x) * 2);
    accel -= loose * (.42 + .11 * g.v) * (.35 + Math.abs(g.lean));
    if (stop) accel = -10;
    else if (slow) accel = clamp((2.8 - .55 * loose - g.v) * 3, -7 - 1.4 * loose, 3);
    g.v = clamp(g.v + dt * accel, 0, 27);
    if (keys.Space && !g.butter) g.charge = Math.min(1, g.charge + dt * 1.35);
    g.dx = mix(
      g.dx,
      g.lean * Math.min(g.v * (slow ? 0.94 : 0.58), 10),
      1 - Math.exp(-dt * 4.6),
    );
    if (g.butter) {
      g.butter = Math.max(0, g.butter - dt);
      if (!g.butter) {
        g.stance += g.turn * PI;
        g.cool = 0.12;
        trick(g.turn < 0 ? "板头平花 180°" : "板尾平花 180°", 120);
      }
    }
  } else {
    g.vy -= 9.81 * dt;
    g.air += g.vy * dt;
    let rot = (keys.KeyE ? 1 : 0) - (keys.KeyQ ? 1 : 0);
    g.spin += rot * dt * 6.6;
    if (!rot)
      g.spin = mix(g.spin, Math.round(g.spin / PI) * PI, 1 - Math.exp(-dt * 7));
    g.grab = mix(g.grab, keys.KeyF ? 1 : 0, 1 - Math.exp(-dt * 11));
    if (g.grab > 0.5) g.held = true;
    if (g.air <= 0) {
      g.air = 0;
      g.cool = 0.18;
      g.land = 1;
      let n = Math.round(g.spin / PI);
      if (Math.abs(g.spin - n * PI) > 0.96) {
        g.v *= 0.5;
        trick("横板落地 · 失速", 0);
      } else
        trick(
          (n ? "转体 " + Math.abs(n) * 180 + "°" : "Ollie") +
            (g.held ? " + 抓板" : ""),
          50 + 100 * Math.abs(n) + (g.held ? 100 : 0),
        );
      g.residualYaw = g.spin - n * PI;
      g.releaseGrab = g.grab;
      g.stance += n * PI;
      g.spin = 0;
      g.grab = 0;
    }
  }
  // Time-based damping is independent of render rate. Side velocity lags
  // the edge change, so the camera follows the path instead of the keys.
  const lateral = clamp(g.dx/Math.max(3,g.v),-.8,.8);
  g.follow = mix(g.follow, lateral, 1-Math.exp(-dt*5.8));
  g.x += g.dx * dt;
  const limit = pisteWidth(g.s) - 3.4;
  if (Math.abs(g.x) > limit) {
    g.x = clamp(g.x, -limit, limit);
    g.dx = 0;
    g.v = Math.max(0, g.v - dt * 10);
    if (g.t > g.edge) {
      trick("接近护网 · 向内转弯", 0);
      g.edge = g.t + 2;
    }
  }
  g.maxV = Math.max(g.maxV || 0, g.v);
  g.s = Math.min(
    run.length,
    g.s + dt * Math.sqrt(Math.max(0, g.v * g.v - 0.8 * g.dx * g.dx)),
  );
  const split = run.splits?.[g.splitTimes.length + 1];
  if (split && g.s >= split.s) {
    const duration = g.t - (g.splitTimes.at(-1) || 0);
    g.splitTimes.push(g.t);
    $("split").textContent = split.name + "　/　上段 " + timeStr(duration);
    g.splitUntil = g.t + 3;
  }
  let gate = run.gates?.[g.next];
  if (gate && g.s >= gate.s) {
    g.next++;
    if (Math.abs(g.x - gate.x) <= gate.radius) {
      g.passed++;
      trick("通过旗门", 80);
    } else trick("漏门", 0);
  }
  if (g.s >= run.length) finish();
}
const flakes = Array.from({ length: 900 }, () => ({
    p: new V(),
    v: new V(),
    life: 0,
  })),
  particles = new T.BufferGeometry(),
  spray = new Float32Array(flakes.length * 3);
particles.setAttribute("position", new T.BufferAttribute(spray, 3));
const plume = new T.BufferAttribute(new Float32Array(flakes.length*2),2);
particles.setAttribute("plume",plume);
let powder = new T.Points(
  particles,
  new T.PointsMaterial({
    color: 0xffffff,
    size: 0.105,
    map:canvasTex(64,64,(c)=>{
      const fade=c.createRadialGradient(32,32,1,32,32,32);
      fade.addColorStop(0,"#fff");
      fade.addColorStop(.25,"#ffffff95");
      fade.addColorStop(1,"#ffffff00");
      c.fillStyle=fade;
      c.fillRect(0,0,64,64);
    }),
    transparent: true,
    opacity: 0.83,
    depthWrite: false,
  }),
);
// Each ejection has a core of sharp grains and an expanding mist.
powder.material.onBeforeCompile = shader => {
  shader.vertexShader = "attribute vec2 plume; varying float alpha;\n" + shader.vertexShader
    .replace("gl_PointSize = size;", "gl_PointSize = size * plume.x; alpha = plume.y;");
  shader.fragmentShader = "varying float alpha;\n" + shader.fragmentShader
    .replace("#include <opaque_fragment>", "diffuseColor.a *= alpha;\n#include <opaque_fragment>");
};
powder.frustumCulled = false;
scene.add(powder);
// Each cross-section has a low scraped bed and two raised lips of displaced snow.
const trackCapacity = 600, sectionU = [0, .13, .25, .75, .87, 1];
const sectionSize = sectionU.length, segmentVerts = sectionSize * 2;
const segmentIndices = (sectionSize - 1) * 6;
let trailCount = 0,
  tracks = new Float32Array(trackCapacity * segmentVerts * 3),
  tg = new T.BufferGeometry();
tg.setAttribute("position", new T.BufferAttribute(tracks, 3));
let trail = mesh(
  scene,
  tg,
  new T.MeshBasicMaterial({
    map: canvasTex(128,256,(c,w,h)=>{
      const g=c.createLinearGradient(0,0,w,0);
      for(const [x,color] of [[0,"#ffffff00"],[.12,"#fafdffd9"],[.22,"#7293b1a5"],
        [.37,"#9eb4c93c"],[.74,"#acc1d549"],[.81,"#7895b28f"],[.87,"#ffffffe0"],[1,"#ffffff00"]])
        g.addColorStop(x,color);
      c.fillStyle=g;
      c.fillRect(0,0,w,h);
      // Faint scrape striations break up the bed while the groom shows through.
      c.strokeStyle="#f1f8ff32";
      c.lineWidth=.65;
      for(let i=0;i<90;i++) {
        const x=8+(i*67)%112, y=(i*43)%256;
        c.beginPath();
        c.moveTo(x,y);
        c.quadraticCurveTo(x+.8,y+5,x+.4,y+8+i%21);
        c.stroke();
      }
    }),
    transparent: true,
    opacity: 0.65,
    side: T.DoubleSide,
    depthWrite: false,
  }),
);
const trackUv = [], trackIndex = [];
for (let k = 0; k < trackCapacity; k++) {
  const base = k * segmentVerts;
  for (const v of [k % 10 / 10, (k % 10 + 1) / 10])
    for (const u of sectionU) trackUv.push(u,v);
  for (let i = 0; i < sectionSize - 1; i++) {
    const j = base + i;
    trackIndex.push(j, j+1, j+sectionSize, j+sectionSize, j+1, j+sectionSize+1);
  }
}
tg.setIndex(trackIndex);
tg.setAttribute("uv",new T.Float32BufferAttribute(trackUv,2));
trail.frustumCulled = false;
function effects(dt, f) {
  const edge = Math.min(1.25,g.brake+Math.abs(g.lean)+g.land);
  const loose = .35 + .65 * Math.min(1, driftDepth(g.s, g.x) * 2.4);
  const load = edge * (.58 + .42 * loose);
  // Keep powder density stable across display rates and slow traverses.
  g.pendingSnow = g.air ? 0 : (g.pendingSnow || 0) + g.v*dt*(5+110*load);
  let n = Math.floor(g.pendingSnow);
  g.pendingSnow -= n;
  flakes.forEach((o, i) => {
    if (o.life <= 0 && n-- > 0) {
      const mist = i % 3 === 0;
      const flow = Math.sqrt(Math.min(1, g.v / 13)) * (.22 + .78 * load);
      const side = rand() * 2 - 1;
      o.life = o.duration = (mist ? .48 : .25) + rand() * .31;
      o.size = mist ? 2.2 + rand() * 3.8 : .35 + rand() * .82;
      o.mist = mist;
      o.p.copy(f.p).addScaledVector(f.up, .045)
        .addScaledVector(f.right, side * (.12 + .58 * g.brake))
        .addScaledVector(f.dir, -.45 + .52 * g.brake);
      o.v.copy(f.up).multiplyScalar((1.1 + rand() * 3.3) * flow)
        .addScaledVector(f.dir, g.v * (.23 + .39 * rand()) + 1.6 * g.brake * flow)
        .addScaledVector(f.right, (side * (2.4 + 3.6 * g.brake) - 6 * g.lean) * flow);
    }
    if (o.life > 0) {
      o.p.addScaledVector(o.v, dt);
      o.v.y -= dt * (o.mist ? 4.8 : 9.81);
      const t = o.life/o.duration;
      plume.setXY(i, o.size*(o.mist ? 2.1-1.1*t : 1),t*(o.mist ? .59 : 1));
      o.life -= dt;
      o.p.toArray(spray, i * 3);
    } else spray[i * 3 + 1] = -1500;
  });
  particles.attributes.position.needsUpdate = plume.needsUpdate = true;
  if (g.air) {
    g.prev = null;
    return;
  }
  if (!g.prev || g.prev.p.distanceTo(f.p) > 0.12) {
    const width = (.105 + .67*g.brake - .04*Math.abs(g.lean)) * (1 + .05*Math.sin(g.s*6));
    const ridge = (.015 + .14*load) * (.87 + .13*Math.sin(g.s*3.2));
    const section = sectionU.map((u,i) => {
      let height = .019;
      if (i === 1) height += ridge * (1 + .42*g.lean);
      if (i === 4) height += ridge * (1 - .42*g.lean);
      return f.p.clone().addScaledVector(f.right,(2*u-1)*width).addScaledVector(f.up,height);
    });
    if (g.prev) {
      let offset = (trailCount++ % trackCapacity) * segmentVerts * 3;
      for (const row of [g.prev.section,section]) for (const vertex of row) {
        vertex.toArray(tracks,offset);
        offset += 3;
      }
      tg.attributes.position.needsUpdate = true;
      tg.setDrawRange(0, segmentIndices * Math.min(trackCapacity,trailCount));
    }
    g.prev = { p: f.p.clone(), section };
  }
}
function drawMap() {
  let c = $("map").getContext("2d"),
    pts = run.line,
    x = pts.map((p) => p.x),
    z = pts.map((p) => p.z),
    d =
      252 /
      Math.max(
        Math.max(...x) - Math.min(...x),
        Math.max(...z) - Math.min(...z),
      );
  let cx = (Math.max(...x) + Math.min(...x)) / 2,
    cz = (Math.max(...z) + Math.min(...z)) / 2;
  let X = (p) => 150 + (p.x - cx) * d,
    Z = (p) => 180 + (p.z - cz) * d;
  c.clearRect(0, 0, 300, 360);
  c.lineCap = "round";
  c.lineJoin = "round";
  c.beginPath();
  for (let p of pts) c.lineTo(X(p), Z(p));
  c.strokeStyle = "#10294490";
  c.lineWidth = 17;
  c.stroke();
  c.strokeStyle = "white";
  c.lineWidth = 7;
  c.stroke();
  if (run.splits) {
    const current = run.at(g.s);
    c.beginPath();
    for (let p of pts) {
      c.lineTo(X(p), Z(p));
      if (p.y < current.y) break;
    }
    c.strokeStyle = "#ff602e";
    c.stroke();
    c.fillStyle = "#133856";
    c.strokeStyle = "white";
    c.lineWidth = 3;
    for (const { s } of run.splits) {
      const p = run.at(s);
      c.beginPath();
      c.arc(X(p), Z(p), 7, 0, 2 * PI);
      c.fill();
      c.stroke();
    }
  }
  let a = run.at(g.s);
  c.beginPath();
  c.arc(X(a), Z(a), 12, 0, PI * 2);
  c.fillStyle = "#ff451c";
  c.fill();
  c.lineWidth = 4;
  c.stroke();
}
function hud() {
  let q = g.s / run.length;
  if (run.splits) {
    const part = g.splitTimes.length;
    if (g.part !== part) {
      g.part = part;
      $("track").innerHTML = nameOf({ ...run, name: "华尔兹 · " + run.splits[part].name });
    }
    $("split").hidden = g.t >= g.splitUntil;
  }
  if (run.gates) {
    const gate = run.gates[g.next],
      delta = gate ? gate.x - g.x : 0;
    const direction =
      Math.abs(delta) < (gate?.radius ?? 0)
        ? "直行"
        : delta < 0
          ? "← 左移"
          : "右移 →";
    $("race").innerHTML =
      "<b>旗门 " +
      g.passed +
      " / " +
      run.gates.length +
      "</b>" +
      (gate
        ? direction + "　" + Math.max(0, Math.ceil(gate.s - g.s)) + " m"
        : "终点冲刺");
  }
  $("progress").firstChild.style.width = q * 100 + "%";
  $("meters").textContent =
    "海拔 " +
    Math.round(1600 + run.at(g.s).y) +
    " m　/　剩余 " +
    Math.round(run.length - g.s) +
    " m";
  $("speed").textContent = Math.round(g.v * 3.6);
  $("power").style.width = (keys.Space ? g.charge : g.v / 27) * 100 + "%";
  $("power").style.background = keys.Space ? "#4bfbdc" : "";
  $("action").textContent = g.air
    ? g.grab > 0.3
      ? "空中抓板"
      : "腾空 " + g.air.toFixed(1) + " m"
    : g.butter
      ? g.turn < 0
        ? "板头平花"
        : "板尾平花"
      : g.charge
        ? "蓄力 " + Math.round(g.charge * 100) + "%"
        : g.brake > 0.4
          ? g.v < 0.1
            ? "停止"
            : Math.abs(g.lean) > 0.3
              ? "落叶飘"
              : "推坡"
          : Math.abs(g.lean) > 0.3
            ? "立刃转弯"
            : keys.KeyW || keys.ArrowUp
              ? "直线加速"
              : Math.cos(g.stance) < 0
                ? "反脚滑行"
                : "自由滑行";
  $("score").textContent = g.score;
  $("time").textContent = timeStr(g.t);
  $("hint").style.opacity = g.t < 11 ? 1 : 0;
  $("trick").style.opacity = clamp(g.flash * 3, 0, 1);
  if (!g.draw || g.t - g.draw > 0.14) {
    drawMap();
    g.draw = g.t;
  }
}
function setHelmet(on) {
  helmet = on;
  document.body.classList.toggle("helmet",on);
  // Preserve the rider in the light's shadow pass, including aerial tricks.
  rider.traverse(o=>{
    if (!o.isMesh) return;
    o.material.colorWrite = o.material.depthWrite = !on;
  });
}
function draw(dt) {
  rider.visible = shadow.visible = state !== "survey";
  if (state === "survey") {
    powder.visible = trail.visible = false;
    const { p, dir } = frame(run.controls[stationIndex]);
    rider.position.copy(p);
    cam.clearViewOffset();
    cam.fov = 67;
    cam.position.copy(p);
    cam.position.y += 1.65;
    cam.lookAt(cam.position.clone().addScaledVector(dir, uphill ? -1 : 1));
    cam.updateProjectionMatrix();
    updateWorld(elapsed);
    renderer.render(scene, cam);
    return;
  }
  let menu = state === "home",
    s = menu ? (run.id === "4C" ? 43 : 5) : g.s,
    f = frame(s);
  f.p.addScaledVector(f.right, g.x);
  const depth = driftDepth(s, g.x);
  if (depth > 0) {
    f.p.y += depth;
    f.right.y = driftDepth(s, g.x + .5) - driftDepth(s, g.x - .5);
    f.right.normalize();
    f.up.crossVectors(f.right, f.dir).normalize();
    f.dir.crossVectors(f.up, f.right).normalize();
  }
  let k = 1 - g.butter / 0.82,
    press = g.butter ? Math.sin(k * PI) * g.turn : 0;
  const heading = Math.asin(clamp(g.dx/Math.max(g.v,2),-.86,.86));
  const yaw = menu ? 1.26 : g.stance + g.spin + g.residualYaw
    + (g.butter ? g.turn*PI*k*k*(3-2*k) : 0)
    - (heading*.84 + g.lean*.13)*(1-g.brake)
    + g.brake*(1.47-g.lean*.14);
  pose(
    f,
    yaw,
    menu ? 0 : g.lean,
    menu
      ? 0.17
      : 0.18 +
          g.charge * 0.65 +
          (keys.KeyW || keys.ArrowUp ? 0.25 : 0) +
          g.land * 0.61 + g.brake*.23 + Math.abs(g.lean)*.16,
    press,
    g.air,
    Math.max(g.grab,g.releaseGrab),
    menu,
  );
  powder.visible = trail.visible = !menu;
  const dir = f.dir.clone().setY(0).normalize(),
    target = f.p.clone();
  if (menu) {
    cam.fov = 40;
    cam.position
      .copy(target)
      .addScaledVector(dir, -3.42)
      .addScaledVector(f.right, 0.43);
    cam.position.y += 1.64;
    target.y += 0.92;
    cam.setViewOffset(
      innerWidth,
      innerHeight,
      -innerWidth * 0.185,
      0,
      innerWidth,
      innerHeight,
    );
  } else {
    cam.clearViewOffset();
    cam.fov = view === 1 ? 64 : view === 2 ? 72 : 55 + g.v * 0.245;
    const dis = [4.1, 7.2, 2.55][view],
      ht = [1.64, 3.15, 1.22][view];
    cam.position
      .copy(f.p)
      .addScaledVector(f.dir, -dis)
      .addScaledVector(f.right, -(g.follow*1.7+.15*g.lean));
    cam.position.y += ht + g.air * 0.41 - .085*g.land;
    target.addScaledVector(f.dir, 2.3).addScaledVector(f.right, .84*g.follow+.14*g.lean);
    if (run.id === "4C") {
      // Look into the next bend without changing the rider's board orientation.
      const ahead = frame(s + Math.min(g.v * 0.9, 18)).dir;
      target.addScaledVector(f.right, 1.9 * ahead.dot(f.right));
      target.y += 1.1 * (ahead.y - f.dir.y);
    }
    target.y += 1.12 + g.air * 0.6;
    if (helmet) {
      // Stabilised downhill gaze. Follow the rider's compression but keep
      // the horizon in view during spins and grabs.
      cam.fov = 77 + .29*g.v;
      cam.position.copy(f.p).addScaledVector(f.right,.22*g.lean);
      cam.position.y += 1.53 + g.air - .31*g.charge - .19*g.land - .18*g.brake
        - .12*Math.abs(g.lean) - .13*g.grab + .013*Math.sin(g.s*.49);
      target.copy(cam.position).addScaledVector(frame(s+5).dir,11)
        .addScaledVector(f.right,5.7*g.follow+.58*g.lean);
      target.y -= 1.37+.34*g.charge;
    }
    if (!modal) effects(dt, f);
    if (!helmet) hud();
  }
  cam.updateProjectionMatrix();
  cam.lookAt(target);
  if (!menu) cam.rotateZ((helmet ? -.107 : -.048) * g.lean);
  updateWorld(elapsed);
  renderer.render(scene, cam);
}
function loop(now) {
  let dt = Math.min(0.12, (now - last) / 1000);
  last = now;
  if (!modal) {
    elapsed += dt;
    if (state === "playing")
      for (let t = dt; t > 0 && state === "playing"; t -= 1 / 120)
        physics(Math.min(1 / 120, t));
  }
  mixSlopeSound();
  if (!modal || !loop.frozen) draw(dt);
  loop.frozen = !!modal;
  requestAnimationFrame(loop);
}
choose(0);
requestAnimationFrame(loop);
