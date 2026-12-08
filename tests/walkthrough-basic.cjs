const { chromium } = require('playwright');
const path = require('path');
const out = process.argv[2] || require('os').tmpdir();
const url = process.argv[3] || 'file://' + path.resolve(__dirname, '..', 'index.html');
(async () => {
  const b = await chromium.launch();
  const errs = [];
  for (const scheme of ['light', 'dark']) {
    const ctx = await b.newContext({ viewport: { width: 400, height: 800 }, colorScheme: scheme });
    const p = await ctx.newPage(); p.setDefaultTimeout(6000); await p.addLocatorHandler(p.locator('.cel'), async o => { while (await o.isVisible()) await o.click(); }, { noWaitAfter: true }); // tap away the celebration
    p.on('pageerror', e => errs.push(scheme + ': ' + e.message));
    p.on('console', m => { if (m.type() === 'error' && !/fonts\.g|ERR_/.test(m.text())) errs.push(scheme + ' console: ' + m.text()); });
    await p.clock.install({ time: new Date('2026-12-03T07:20:00') });
    await p.goto(url);
    const shot = n => p.screenshot({ path: `${out}/${scheme}-${n}.png`, fullPage: true });
    const ovf = async n => { const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (o > 0) errs.push(`${scheme} ${n}: horizontal overflow ${o}`); };
    await shot('home'); await ovf('home');
    // morning run, clock mode (07:20 -> 08:00)
    await p.click('[data-k="morning"]');
    await p.clock.fastForward(5 * 60000);
    const goal = await p.textContent('.row.spread .muted'); if (!/8:00/.test(goal)) errs.push('goal label: ' + goal);
    await shot('run'); await ovf('run');
    await p.click('[data-a="stepdone"]');
    await p.clock.fastForward(12 * 60000); // overrun きがえ (10 min)
    const hint = await p.textContent('#hint'); if (!/そろそろ/.test(hint)) errs.push('overrun hint missing: ' + hint);
    // leave and resume
    await p.click('[data-a="home"]'); await p.click('[data-a="resume"]');
    for (let i = 0; i < 3; i++) { for (const sk of ['w-skip', 'w-ready', 'x-no']) if (await p.$(`[data-a="${sk}"]`)) await p.click(`[data-a="${sk}"]`); await p.click('[data-a="stepdone"]'); await p.clock.fastForward(60000); }
    const h1 = await p.textContent('h1'); if (!/ぴったり/.test(h1)) errs.push('done title: ' + h1);
    await shot('done');
    await p.click('[data-f="2"]'); await p.click('[data-a="help"][data-v="0"]');
    await shot('stickers'); await ovf('stickers');
    const row = await p.textContent('#day'); if (!/⭐/.test(row)) errs.push('sticker row: ' + row);
    await p.click('[data-a="home"]');
    // evening started in the morning -> practice mode on planned total; finish late -> rainbow
    await p.click('[data-k="evening"]');
    await p.clock.fastForward(200 * 60000);
    for (let g = 0; g < 40; g++) { const t = await p.$('[data-a="pickunit"], [data-a="x-no"], [data-a="stepdone"]'); if (!t) break; await t.click(); }
    const h2 = await p.textContent('h1'); if (!/さいごまで/.test(h2)) errs.push('late title: ' + h2);
    await p.click('[data-f="1"]'); await p.click('[data-a="help"][data-v="0"]'); await p.click('[data-a="home"]');
    // countdown
    await p.click('[data-a="countdown"]'); await p.click('[data-m="3"]'); await p.clock.fastForward(30000);
    await shot('countdown');
    await p.clock.fastForward(3 * 60000);
    if (!/おしまい/.test(await p.textContent('h1'))) errs.push('countdown end');
    await p.click('[data-a="home"]');
    // freeze game: 5 rounds
    await p.click('[data-a="freeze"]'); await p.click('[data-a="fz-start"]');
    await p.clock.fastForward(2000); await shot('freeze-move');
    await p.clock.fastForward(9500); await p.waitForTimeout(100); await shot('freeze-stop');
    for (let i = 0; i < 14; i++) { await p.clock.fastForward(9500); await p.waitForTimeout(50); }
    if (!/5かい/.test(await p.textContent('.word'))) errs.push('freeze end: ' + await p.textContent('.stage'));
    await p.click('[data-a="home"]');
    // order game: always pick the right card; one wrong pick first
    await p.click('[data-a="order"]');
    const labels = await p.evaluate(() => JSON.parse(localStorage.getItem('junbi-v1') || 'null'));
    await shot('order'); await ovf('order');
    const ids = ['e1','e2','e3','e4','e5','e9','e6','e8','e10','e11','e7']; // dryer before brushing: free order
    await p.click('[data-id="e5"]'); if (!(await p.$('.cardbtn.hint'))) errs.push('no hint after wrong pick');
    for (const id of ids) await p.click(`[data-id="${id}"]`);
    if (!/ぜんぶ/.test(await p.textContent('h1'))) errs.push('order end');
    await p.click('[data-a="home"]');
    // breathing
    await p.click('[data-a="breathe"]'); await p.click('[data-a="br-start"]'); await p.clock.fastForward(3000); await shot('breathe');
    await p.clock.fastForward(52000);
    if (!/ゆっくり/.test(await p.textContent('h1'))) errs.push('breathe end');
    await p.click('[data-a="home"]');
    // parent gate by long press, edit, persistence
    const gate = await p.$("#parent-gate"); await gate.scrollIntoViewIfNeeded(); const bb = await gate.boundingBox();
    await p.mouse.move(bb.x + 20, bb.y + 20); await p.mouse.down(); await p.clock.fastForward(1500); await p.mouse.up();
    if (!/おとなの設定/.test(await p.textContent('h1'))) errs.push('gate failed');
    await shot('parent'); await ovf('parent');
    await p.fill('#mn-m2', '15'); await p.dispatchEvent('#mn-m2', 'change');
    await p.click('[data-a="add"][data-k="morning"]');
    await p.click('[data-a="mv"][data-k="morning"][data-i="4"][data-d="-1"]');
    await p.reload();
    const st = await p.evaluate(() => JSON.parse(localStorage.getItem('junbi-v1')));
    if (st.routines.morning.steps[1].min !== 15 || st.routines.morning.steps.length !== 5 || st.routines.morning.steps[3].label !== 'あたらしい ステップ') errs.push('persist: ' + JSON.stringify(st.routines.morning.steps));
    if (!st.stats.morning.m2 || st.stats.morning.m2[0] < 700) errs.push('stats: ' + JSON.stringify(st.stats.morning));
    await ctx.close();
  }
  await b.close();
  console.log(errs.length ? 'FAIL\n' + errs.join('\n') : 'ALL OK');
  process.exit(errs.length ? 1 : 0);
})();
