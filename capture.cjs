// Reproducible visual fixtures. Poses isolate lighting and rig changes from physics.
const { chromium } = require("playwright-core");
const fs = require("node:fs");
const path = require("node:path");
const [input = 'http://127.0.0.1:3000/', output = 'proof', ...selected] = process.argv.slice(2);
const scenes = ['home','510','800','1200','1420','235'];
(async () => {
  fs.mkdirSync(output,{recursive:true});
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN || '/usr/bin/chromium',
    args: ['--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader'],
  });
  try {
    const width = Number(process.env.WIDTH || 1440);
    const p = await browser.newPage({viewport:{width,height:Math.round(width*5/8)}});
    const errors = [];
    p.setDefaultTimeout(180000);
    p.on('pageerror', e => errors.push(e.stack));
    p.on('console', m => { if (m.type()==='error') errors.push(m.text()); });
    await p.addInitScript(() => { window.requestAnimationFrame = () => 0; });
    await p.goto(input, {timeout:90000});
    if (process.env.CAPTURE_UI) {
      await p.evaluate(()=>draw(1/60));
      await p.screenshot({path:path.join(output,'menu.jpg'),quality:90});
    }
    for (const name of selected.length ? selected : scenes) {
      const [jpeg,calls,tris] = await p.evaluate(name => {
        seed = 78;
        elapsed = 8;
        if (name === 'home') { reset(); state = 'home'; }
        else {
          start();
          const s=name==='helmet'?1190:+name;
          if (name==='helmet') setHelmet(true);
          Object.assign(g,{s, v:18, t:s/18});
          if (name==='510') Object.assign(g,{lean:.88,dx:8.5,follow:.44});
          if (name==='800') g.brake = 1;
          if (name==='1200') Object.assign(g,{air:.94,grab:1,spin:2.1});
          // Allow the spray to develop along the approach, at 60 Hz.
          if (!g.air) for (let i=20;i>0;i--) {
            const f=frame(g.s-i*Math.sqrt(g.v*g.v-.8*g.dx*g.dx)/60);
            f.p.addScaledVector(f.right,-g.dx*i/60);
            effects(1/60,f);
          }
        }
        draw(1/60);
        const result = [$('view').toDataURL('image/jpeg',.95), renderer.info.render.calls,
          renderer.info.render.triangles];
        if(name==='helmet') setHelmet(false);
        return result;
      },name);
      if (errors.length) throw new Error(errors.join('\n'));
      fs.writeFileSync(path.join(output,name+'.jpg'), Buffer.from(jpeg.split(',')[1],'base64'));
      console.log(name,calls,tris);
    }
  } finally { await browser.close(); }
})();
