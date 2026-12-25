const { chromium } = require('playwright');
(async () => {
  const shots = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const s of shots) {
    const p = await b.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 });
    const logs = []; p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.text().slice(0, 200)); }); p.on('pageerror', e => logs.push('ERR ' + e.message));
    const t0 = Date.now();
    await p.goto('file://' + __dirname + '/scene.html?shot=' + s);
    try { await p.waitForFunction(() => window.__done || window.__err, null, { timeout: 280000, polling: 1000 }); } catch (e) { logs.push('timeout'); }
    console.log(s, ((Date.now() - t0) / 1000).toFixed(1) + 's', JSON.stringify(await p.evaluate(() => [window.__stats, window.__err])), logs.slice(0, 6).join(' | '));
    await p.screenshot({ path: __dirname + '/out-' + s.replace(/[^a-z]+/g, '-') + '.png' });
    await p.close();
  }
  await b.close();
})();
