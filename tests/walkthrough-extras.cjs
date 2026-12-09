const { chromium } = require('playwright');
const path = require('path');
const out = process.argv[2] || require('os').tmpdir();
const url = process.argv[3] || 'file://' + path.resolve(__dirname, '..', 'index.html');
(async () => {
  const b = await chromium.launch(); const errs = [];
  for (const scheme of ['light', 'dark']) {
    const ctx = await b.newContext({ viewport: { width: 400, height: 800 }, colorScheme: scheme });
    const p = await ctx.newPage(); p.setDefaultTimeout(6000); await p.addLocatorHandler(p.locator('.cel'), async o => { while (await o.isVisible()) await o.click(); }, { noWaitAfter: true }); // tap away the celebration
    p.on('pageerror', e => errs.push(scheme + ': ' + e.message));
    await p.clock.install({ time: new Date('2026-12-03T17:00:00') });
    // old saved state without promises must be migrated
    await p.addInitScript(() => { if (!localStorage.getItem('junbi-v1')) localStorage.setItem('junbi-v1', JSON.stringify({ routines: { morning: { name: 'あさ', ico: '☀️', goal: '08:00', goalWord: 'しゅっぱつ', steps: [{ id: 'm1', icon: '🚽', label: 'トイレ', min: 5 }] }, evening: { name: 'よる', ico: '🌙', goal: '20:30', goalWord: 'おやすみ', steps: [{ id: 'e1', icon: '🛁', label: 'おふろ', min: 5 }] }, pickup: { name: 'おむかえ', ico: '🏫', goal: '', goalWord: 'もんを でる', steps: [{ id: 'p1', icon: '👟', label: 'くつ', min: 2 }, { id: 'p2', icon: '🤝', label: 'て', min: 2 }] } }, settings: { voice: true, sound: true }, avatar: '🐰', log: {}, stats: {}, run: null })); });
    await p.goto(url);
    const shot = n => p.screenshot({ path: `${out}/n-${scheme}-${n}.png`, fullPage: true });
    const ovf = async n => { const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (o > 0) errs.push(`${scheme} ${n}: overflow ${o}`); };
    await shot('home'); await ovf('home');
    // pickup -> promise screen -> run shows promise -> done asks kept
    await p.click('[data-a="start"][data-k="pickup"]');
    if (!/やくそく/.test(await p.textContent('h1'))) errs.push('no promise screen');
    await shot('promise'); await ovf('promise');
    await p.click('[data-p="1"]');
    if (!/また あした/.test(await p.textContent('.promise'))) errs.push('promise not on run');
    await shot('run'); await ovf('run');
    await p.click('[data-a="stepdone"]'); await p.click('[data-a="stepdone"]');
    await shot('done');
    await p.click('[data-a="kept"][data-v="1"]');
    if (await p.$('[data-a="kept"]')) errs.push('kept buttons remain');
    await p.click('[data-f="2"]'); await p.click('[data-a="help"][data-v="0"]');
    const st = await p.evaluate(() => JSON.parse(localStorage.getItem('junbi-v1')).log);
    const e = Object.values(st)[0].pickup; if (e.kept !== 1 || !/また/.test(e.promise) || e.face !== 2) errs.push('log: ' + JSON.stringify(e));
    await p.click('[data-a="home"]');
    // morning has no promises -> starts directly
    await p.click('[data-a="start"][data-k="morning"]');
    if (!(await p.$('[data-a="stepdone"]'))) errs.push('morning did not start directly');
    await p.click('[data-a="quit"]'); await p.click('[data-a="quit"]');
    // feelings thermometer -> each level has an action
    await p.click('[data-a="feel"]');
    for (let i = 0; i < 5; i++) { await p.click(`[data-a="lv"][data-i="${i}"]`); if (!(await p.$('#feel-act .go'))) errs.push('no action for level ' + i); }
    await p.click('[data-a="lv"][data-i="1"]'); await shot('feel'); await ovf('feel');
    await p.click('#feel-act .go');
    if (!(await p.$('[data-a="bd-go"]'))) errs.push('calm body activity not shown');
    await shot('body'); await ovf('body');
    const n1 = await p.textContent('.step-name'); await p.click('.ghost[data-a="body"]'); const n2 = await p.textContent('.step-name');
    if (n1 === n2) errs.push('another activity repeated the same one');
    await p.click('[data-a="bd-go"]'); await p.clock.fastForward(50000); await p.waitForTimeout(50);
    if (!/できた/.test(await p.textContent('h1'))) errs.push('body end');
    await p.click('[data-a="home"]');
    await p.click('[data-a="body"]'); await shot('body-menu');
    for (const k of ['calm', 'energy', 'focus']) if (!(await p.$(`[data-need="${k}"]`))) errs.push('need ' + k);
    await p.click('[data-a="home"]');
    // parent: promise inputs
    const gt = await p.$("#parent-gate"); await gt.scrollIntoViewIfNeeded(); const bb = await gt.boundingBox();
    await p.mouse.move(bb.x + 20, bb.y + 20); await p.mouse.down(); await p.clock.fastForward(1500); await p.mouse.up();
    await p.fill('#pr-pickup-0', ''); await p.dispatchEvent('#pr-pickup-0', 'change'); await ovf('parent');
    await p.click('[data-a="home"]'); await p.click('[data-a="start"][data-k="pickup"]');
    if ((await p.$$('.big[data-p]')).length !== 2) errs.push('blank promise still offered');
    await ctx.close();
  }
  await b.close(); console.log(errs.length ? 'FAIL\n' + errs.join('\n') : 'ALL OK'); process.exit(errs.length ? 1 : 0);
})();
