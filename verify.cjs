const { chromium } = require("playwright-core"),
  assert = require("node:assert/strict");
(async () => {
  let b = await chromium.launch({
    channel: "chrome",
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
      if (e.type() === "error") console.log(e.text());
    });
    await p.addInitScript(() => {
      window.requestAnimationFrame = () => 0;
    });
    const { pathToFileURL } = require("node:url");
    const path = require("node:path");
    await p.goto(
      pathToFileURL(path.resolve(process.argv[2] || "index.html")).href,
    );
    await p.evaluate(() => {
      window.advance = (t) => {
        for (let i = 0; i < t * 120; i++) if (!modal) physics(1 / 120);
      };
      draw(0.01);
    });
    let press = (k) => p.keyboard.press(k),
      down = (k) => p.keyboard.down(k),
      up = (k) => p.keyboard.up(k),
      advance = (t) => p.evaluate((t) => advance(t), t);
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
          for (let x of [0, half - 4, 4 - half]) {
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
        if (i === 1) {
          while (g.s < run.length * 0.36) {
            const target = run.gates[g.next]?.x ?? 0,
              err = target - g.x - g.dx * 0.35;
            keys.KeyA = err < -0.46;
            keys.KeyD = err > 0.46;
            advance(1 / 30);
          }
          keys = {};
          draw(0.01);
          if (g.passed !== g.next)
            throw Error("Gate mismatch " + g.passed + "/" + g.next);
        } else {
          advance(8);
          if (i <= 3) {
            g.s = run.length * (i === 3 ? 0.175 : 0.36);
            draw(0.01);
          }
        }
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
        advance(800);
        return [state, g.s, g.t];
      });
      assert.equal(f[0], "finish");
    }
    assert.equal(errors.length, 0);
    console.log("OK");
  } finally {
    await b.close();
  }
})();
