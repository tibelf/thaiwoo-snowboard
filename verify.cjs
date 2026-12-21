const { chromium } = require("playwright-core"),
  assert = require("node:assert/strict");
(async () => {
  let b = await chromium.launch({
    ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : { channel: "chrome" }),
    headless: true,
    args: [
      "--enable-webgl",
      "--ignore-gpu-blocklist",
      "--enable-unsafe-swiftshader",
    ],
  });
  try {
    let p = await b.newPage({ viewport: { width: 1200, height: 750 } });
    let errors = [];
    p.on("pageerror", (e) => {
      errors.push(e.stack);
      console.log(e.stack);
    });
    p.on("console", (e) => {
      if (e.type() === "error") {
        console.log(e.text());
        if (/Shader Error|WebGLProgram|GL_INVALID/.test(e.text())) errors.push(e.text());
      }
    });
    await p.addInitScript(() => {
      window.requestAnimationFrame = () => 0;
    });
    const { pathToFileURL } = require("node:url");
    const path = require("node:path");
    const input = process.argv[2] || "index.html";
    const url = process.env.TEST_BASE_URL
      ? new URL(input, process.env.TEST_BASE_URL)
      : pathToFileURL(path.resolve(input));
    p.setDefaultTimeout(150000);
    await p.goto(url.href);
    await p.evaluate(() => {
      window.advance = (t) => {
        for (let i = 0; i < t * 120; i++) if (!modal) physics(1 / 120);
      };
      window.rideTo = (distance) => {
        for (let tick = 0; tick < 300 * 30 && state === "playing" && g.s < distance; tick++) {
          if (run.gates) {
            const target = run.gates[g.next]?.x ?? 0;
            const err = target - g.x - g.dx * 0.35;
            keys.KeyA = err < -0.46;
            keys.KeyD = err > 0.46;
          }
          advance(1 / 30);
        }
        keys = {};
        if (g.s < distance) throw Error("Stalled at " + g.s);
      };
      draw(0.01);
    });
    const rendering = await p.evaluate(() => {
      const clothing = [];
      rider.traverse(obj => {
        if (!obj.isSkinnedMesh) return;
        const {skinWeight:w, skinIndex:ids} = obj.geometry.attributes;
        const n = obj.skeleton.bones.length;
        let error = 0;
        for (let i=0; i<w.count; i++) {
          const sum=w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i);
          error = Math.max(error,Math.abs(1-sum));
        }
        if (!(error<1e-5) || ids.array.some(j => j>=n) ||
            !obj.skeleton.boneMatrices.every(Number.isFinite)) throw Error("Invalid skin");
        clothing.push(n);
      });
      return {clothing, shadows:piste.receiveShadow, snow:piste.material.isMeshStandardMaterial};
    });
    assert.deepEqual(rendering, {clothing:[9,9,9,9], shadows:true, snow:true});
    console.log("Outerwear weights, skeletons and snow receiver ok");
    let press = (k) => p.keyboard.press(k),
      down = (k) => p.keyboard.down(k),
      up = (k) => p.keyboard.up(k),
      advance = (t) => p.evaluate((t) => advance(t), t);
    assert.equal(await p.locator("#cruise").getAttribute("aria-pressed"), "true");
    assert.equal(await p.locator("#progress i").count(), 4);
    const audit = await p.evaluate(() => {
      const [full] = runs;
      const projected = waltzMap.points.map(([lon, lat, h]) =>
        new V((lon - 115.44) * 84283.7872, h - 1600, (40.883 - lat) * 111051.647));
      const anchorError = Math.max(...projected.map((q, i) =>
        q.distanceTo(full.at(full.controls[i]))));
      // Check the rendered surface as well as the curve used by physics.
      const vertices = piste.geometry.attributes.position;
      let meshError = 0;
      const vertex = new V();
      for (const q of projected) {
        let min = Infinity;
        for (let j = 0; j < vertices.count; j++)
          min = Math.min(min, vertex.fromBufferAttribute(vertices, j).distanceToSquared(q));
        meshError = Math.max(meshError, Math.sqrt(min));
      }
      const segments = [];
      for (let i = 1; i < projected.length; i++) {
        const a = projected[i - 1], b = projected[i];
        const start = full.controls[i - 1], end = full.controls[i];
        const dir = b.clone().sub(a).setY(0);
        let offset = 0, demGap = 0;
        // Measure the curve against the corresponding straight map segment,
        // not the nearest point anywhere on the mountain.
        for (let s = start; s < end; s++) {
          const q = full.at(s);
          const t = clamp(q.clone().sub(a).dot(dir) / dir.lengthSq(), 0, 1);
          const ref = a.clone().lerp(b, t);
          offset = Math.max(offset, Math.hypot(q.x - ref.x, q.z - ref.z));
          demGap = Math.max(demGap, Math.abs(q.y - raw(q.x, q.z)));
        }
        segments.push([i, start, end, a.distanceTo(b), end - start, a.y - b.y, offset, demGap]
          .map(x => +x.toFixed(2)));
      }
      // Locate projected 4C/4 intersections using signed distances to the cable.
      const crossings = [];
      const lift = waltzMap.gondola.map(waltzPoint);
      for (let i = 1; i < lift.length; i++) {
        const a = lift[i - 1], dir = lift[i].clone().sub(a).setY(0);
        let prev;
        for (let s = 0; s <= full.length; s++) {
          const v = full.at(s).sub(a).setY(0);
          const side = v.x * dir.z - v.z * dir.x;
          const dot = v.dot(dir);
          if (prev * side < 0 && dot >= 0 && dot <= dir.lengthSq()) crossings.push(s);
          prev = side;
        }
      }
      crossings.sort((a, b) => a - b);
      // Verify both actual wires above the piste, including their sag.
      const wires = [...new Set(cabs.filter(c => c.id === "4").map(c => c.curve))];
      const clearances = crossings.flatMap(s => wires.map(wire => {
        const q = full.at(s);
        let best = Infinity, height;
        for (let i = 0; i <= 2000; i++) {
          const v = wire.getPointAt(i / 2000);
          const d = Math.hypot(v.x - q.x, v.z - q.z);
          if (d < best) {
            best = d;
            height = v.y - q.y;
          }
        }
        if (best > 4) throw Error("Missing cable above " + s);
        return +height.toFixed(2);
      }));
      return { anchorError, meshError, segments, crossings, clearances };
    });
    assert.equal(audit.segments.length, 16);
    assert.ok(audit.anchorError < 0.001 && audit.meshError < 0.001);
    assert.deepEqual(audit.crossings, [243, 1240]);
    assert.equal(audit.clearances.length, 4);
    assert.ok(audit.clearances.every(h => h > 7));
    assert.ok(audit.segments.every(row => row[6] < 4 && row[5] > 0));
    console.log("4C map alignment", JSON.stringify(audit));
    if (process.env.WALTZ_PROFILE) {
      const profile = await p.evaluate(() => {
        const full = runs[0], samples = [];
        for (let s = 0; s < full.length; s += 0.5) {
          const { x, y, z } = full.at(s);
          samples.push([x, z, y + 1600, s]);
        }
        return { samples, controls: full.controls };
      });
      require("node:fs").writeFileSync(process.env.WALTZ_PROFILE, JSON.stringify(profile));
    }
    await press("v");
    assert.ok(await p.locator("#survey").isVisible());
    assert.ok(await p.locator("#reference").isVisible());
    assert.ok(await p.evaluate(() => !imagery && !showPhoto));
    for (let i = 0; i < 17; i++) {
      if (i) await press("ArrowRight");
      assert.equal(await p.locator("#pointNumber").inputValue(), String(i + 1));
      assert.ok(await p.evaluate(i => stationIndex === i && state === "survey" &&
        $("readout").textContent.includes(waltzMap.points[i][2].toFixed(1)) &&
        $("mapLink").href.includes("mlon=" + waltzMap.points[i][0]), i));
    }
    // Use a local response so this test also exercises offline fallback.
    await p.route("**/satellite.webp", route => route.fulfill({
      contentType: "text/plain", body: "unavailable"
    }), { times: 2 });
    await p.locator("#satellite").dispatchEvent("click");
    await p.waitForFunction(() => !$("satellite").disabled, null, { polling: 50 });
    assert.ok(await p.evaluate(() => !showPhoto && $("source").textContent.includes("离线")));
    await press("ArrowLeft");
    await press("Space");
    assert.ok(await p.evaluate(() => uphill && stationIndex === 15 && g.t === 0));
    await press("Escape");
    assert.ok(await p.evaluate(() => state === "home" && route === 0));
    assert.ok(await p.locator("#reference").isHidden());
    const alignment = await p.evaluate(() => {
      const [full, race] = runs;
      let error = 0, rise = 0, raceArc = 0;
      for (let s = 0; s <= race.length; s++) {
        const d = full.at(race.station(s)).sub(race.at(s));
        error = Math.max(error, Math.hypot(d.x, d.z));
        if (s) raceArc += race.at(s).distanceTo(race.at(s - 1));
      }
      for (let s = 1; s <= full.length; s++)
        rise = Math.max(rise, full.at(s).y - full.at(s - 1).y);
      return { error, rise, raceArc, widths: [pisteWidth(585), pisteWidth(1210)] };
    });
    assert.ok(alignment.error < 0.001 && alignment.rise < 0.001);
    assert.ok(Math.abs(alignment.raceArc - 1123) < 0.1);
    assert.ok(alignment.widths[0] < alignment.widths[1]);
    await p.locator("#slalom").dispatchEvent("click");
    assert.equal(await p.locator("#slalom").getAttribute("aria-pressed"), "true");
    assert.equal(await p.evaluate(() => run.gates.length), 22);
    assert.ok(await p.evaluate(() => run.gates.every(gate =>
      Math.abs(gate.x) + gate.radius < pisteWidth(gate.s) - 3.4)));
    await p.locator("#cruise").dispatchEvent("click");
    console.log("Waltz modes, shared plan and gate clearance ok");
    await p.locator('#helmet').dispatchEvent('click');
    assert.ok(await p.locator('#speedbox').isHidden());
    assert.ok(await p.evaluate(() => {
      advance(1);
      draw(1/60);
      mixSlopeSound();
      const h=cam.position.y-frame(g.s).p.y;
      return helmet && h>1.4 && h<1.65 && !board.material.colorWrite &&
        terrainMat.map.image?.width===3072;
    }));
    await press("1");
    assert.ok(await p.locator('#speedbox').isVisible());
    await press("1");
    await press("c");
    assert.ok(await p.evaluate(() => !helmet && board.material.colorWrite));
    const alignmentTests = await p.evaluate(() => {
      let worst=0, banks=[];
      for(const stance of [0,PI]) for(const lean of [-1,1]) {
        g.stance=stance;
        g.lean=lean;
        const f=frame(492);
        pose(f,stance-.45*lean,lean,.36,0,0,0,false);
        const hip=body.position.clone().applyQuaternion(spin.quaternion);
        banks.push(hip.x*lean);
        for(const press of [0,1,-1]) {
          pose(f,stance+press*1.25,lean,.36,press,0,0,false);
          rider.updateMatrixWorld(true);
          const vertices=baseSheet.geometry.attributes.position;
          let lowest=Infinity;
          for(let i=0;i<vertices.count;i++){
            const pos=new V().fromBufferAttribute(vertices,i);
            const h=baseSheet.localToWorld(pos).sub(f.p).dot(f.up);
            lowest=Math.min(lowest,h);
          }
          worst=Math.max(worst,Math.abs(lowest-.003));
        }
      }
      home();
      return {worst,banks};
    });
    assert.ok(alignmentTests.worst < .00001,JSON.stringify(alignmentTests));
    assert.ok(alignmentTests.banks.every(x=>x>.12),JSON.stringify(alignmentTests));
    console.log("Helmet, stance and board clearance ok",alignmentTests);
    await press("Enter");
    await down("w");
    await advance(3);
    await up("w");
    assert.ok(await p.evaluate(() => g.v > 8));
    await down("s");
    await down("a");
    await advance(2);
    assert.ok(await p.evaluate(() => g.v < 5 && g.x < 0 && g.brake > 0.9));
    await up("s");
    await up("a");
    await advance(0.7);
    await press("e");
    await advance(1);
    assert.equal(await p.evaluate(() => g.score), 120);
    await down("Space");
    await advance(0.9);
    await up("Space");
    await down("q");
    await down("f");
    await advance(0.48);
    assert.ok(await p.evaluate(() => g.air > 1 && g.held));
    await up("q");
    await up("f");
    await advance(0.9);
    console.log("landing", await p.evaluate(() => [g.score, g.air, g.s]));
    assert.ok(await p.evaluate(() => g.score > 120 && g.air === 0));
    await press("Escape");
    assert.equal(await p.evaluate(() => modal), "pause");
    await press("Escape");
    await press("r");
    assert.ok(await p.evaluate(() => g.s === 0 && g.score === 0));
    await press("h");
    assert.equal(await p.evaluate(() => modal), "help");
    await press("Escape");
    console.log("keys ok");
    await press("Escape");
    await p.locator("#back").dispatchEvent("click");
    await p.locator("#choose").dispatchEvent("click");
    assert.equal(await p.locator("[data-route]").count(), 17);
    await p.locator('[data-route="1"]').dispatchEvent("click");
    assert.equal(await p.evaluate(() => run.at(0).y + 1600), 1995);
    assert.ok(
      await p.evaluate(
        () => Math.abs(run.at(run.length).y + 1600 - 1665) < 0.01,
      ),
    );
    await press("Enter");
    await advance(10);
    assert.ok(await p.evaluate(() => g.next > 0 && g.passed === 0));
    console.log("race parameters and missed gates ok");
    for (let i = 0; i < 17; i++) {
      let stat = await p.evaluate((i) => {
        choose(i);
        start();
        let length = 0,
          prev = run.at(0),
          high = 0;
        for (let s = 1; s <= run.length; s++) {
          let q = run.at(s);
          length += q.distanceTo(prev);
          prev = q;
          let f = frame(s);
          if (!isFinite(f.right.x) || f.dir.length() < 0.98) throw Error("dir");
          const edge = pisteWidth(s) - 3.4;
          for (let x of [0, edge, -edge]) {
            let pt = point(s, x),
              u = pt.x / 4 + mid,
              v = pt.z / 4 + mid,
              j = Math.floor(u) + Math.floor(v) * stride,
              a = near.geometry.attributes.position.array,
              h = (k) => a[3 * k + 1];
            let y = mix(
              mix(h(j), h(j + 1), u % 1),
              mix(h(j + stride), h(j + stride + 1), u % 1),
              v % 1,
            );
            high = Math.max(high, y - pt.y);
          }
        }
        if (i <= 3) {
          rideTo(run.length * (i === 3 ? 0.175 : 0.36));
          draw(0.01);
        }
        if (i === 0 && (g.splitTimes.length !== 2 || !$("track").textContent.includes("赛段入口")))
          throw Error("Incorrect Waltz split");
        if (i === 1 && g.passed !== g.next) throw Error("Missed early gate");
        return [
          run.id,
          run.length,
          Math.round(length),
          run.drop,
          Math.round(high * 100) / 100,
        ];
      }, i);
      console.log(stat);
      assert.ok(Number.isFinite(stat[4]) && stat[4] < 0.1);
      if (i <= 3 && process.env.SCREENSHOTS)
        await p.screenshot({ path: "route" + i + ".jpg", quality: 84 });
      let f = await p.evaluate(() => {
        if (run.gates) {
          rideTo(run.length);
          if (g.passed !== run.gates.length)
            throw Error("Gate mismatch " + g.passed + "/" + g.next);
        } else advance(800);
        return [state, g.s, g.t];
      });
      assert.equal(f[0], "finish");
      if (i === 0) {
        assert.equal(await p.locator(".results > div").count(), 5);
        assert.ok(await p.evaluate(() => g.splitTimes.length === 4 &&
          g.splitTimes.every((t, i) => t > (g.splitTimes[i - 1] || 0) && t < g.t)));
        await press("Enter");
        assert.ok(await p.evaluate(() => !g.splitTimes.length && g.s === 0));
      }
    }
    assert.equal(errors.length, 0);
    console.log("OK");
  } finally {
    await b.close();
  }
})();
