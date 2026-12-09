// Reward goal, help question, weekly summary and the time-guess game.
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
    await p.clock.install({ time: new Date('2026-12-03T07:20:00') });
    await p.goto(url);
    const shot = n => p.screenshot({ path: `${out}/g-${scheme}-${n}.png`, fullPage: true });
    const ovf = async n => { const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (o > 0) errs.push(`${scheme} ${n}: overflow ${o}`); };
    const openParent = async () => {
      const g = await p.$('#parent-gate'); await g.scrollIntoViewIfNeeded(); const bb = await g.boundingBox();
      await p.mouse.move(bb.x + 20, bb.y + 20); await p.mouse.down(); await p.clock.fastForward(1500); await p.mouse.up();
    };
    // set a reward every 3 stickers
    await openParent();
    await p.fill('#rw-text', 'すきな えほんを 1さつ'); await p.dispatchEvent('#rw-text', 'change');
    await p.fill('#rw-every', '3'); await p.dispatchEvent('#rw-every', 'change');
    await p.click('[data-a="home"]');
    // three runs: morning slow on step 2 twice is not possible in one day, so use all three routines
    const run = async (k, slowMin) => {
      await p.click(`[data-a="start"][data-k="${k}"]`);
      if (await p.$('[data-p="0"]')) await p.click('[data-p="0"]');
      let first = true;
      while (await p.$('[data-a="stepdone"], [data-a="w-skip"], [data-a="w-ready"], [data-a="x-no"], [data-a="pickunit"]')) { const sk = await p.$('[data-a="w-skip"], [data-a="w-ready"], [data-a="x-no"], [data-a="pickunit"]'); if (sk) { await sk.click(); continue; } if (first && slowMin) await p.clock.fastForward(slowMin * 60000); first = false; await p.click('[data-a="stepdone"]'); }
    };
    await run('morning', 9);
    if (await p.$('.promise')) errs.push('reward shown after 1 sticker');
    await p.click('[data-f="2"]');
    if (!(await p.$('[data-a="help"]'))) errs.push('no help question');
    await p.click('[data-a="help"][data-v="0"]');
    if (!/あと 2まい/.test(await p.textContent('#app'))) errs.push('reward progress missing on sticker page');
    await shot('stickers'); await ovf('stickers');
    await p.click('[data-a="home"]');
    await run('evening'); await p.click('[data-f="1"]'); await p.click('[data-a="help"][data-v="2"]'); await p.click('[data-a="home"]');
    await run('pickup');
    if (!/ごほうび ゲット/.test(await p.textContent('#app'))) errs.push('reward not announced on 3rd sticker');
    await shot('reward');
    await p.click('[data-a="kept"][data-v="1"]'); await p.click('[data-f="2"]'); await p.click('[data-a="help"][data-v="1"]');
    if (!/1かい ゲット/.test(await p.textContent('#app'))) errs.push('earned count missing');
    await p.click('[data-a="home"]');
    // weekly summary
    await openParent();
    const sum = await p.textContent('.panel');
    if (!/この 7 日間/.test(sum) || !/1 \/ 1/.test(sum) || !/約束を守れた: 1 \/ 1/.test(sum)) errs.push('summary: ' + sum.slice(0, 300));
    await shot('parent'); await ovf('parent');
    const log = await p.evaluate(() => Object.values(JSON.parse(localStorage.getItem('junbi-v1')).log)[0]);
    if (log.morning.help !== 0 || log.evening.help !== 2 || !(log.morning.total >= 540)) errs.push('log: ' + JSON.stringify(log));
    await p.click('[data-a="home"]');
    // time guess: 10 s target, stop at 10.5 s -> hit; stop at 4 s -> early
    await p.click('[data-a="guess"]'); await shot('guess'); await p.click('[data-t="10"]');
    await p.clock.fastForward(10500); await p.click('[data-a="gs-stop"]');
    if (!/ぴったり/.test(await p.textContent('h1'))) errs.push('guess hit: ' + await p.textContent('h1'));
    await p.click('[data-a="gs"]'); await p.clock.fastForward(4000); await p.click('[data-a="gs-stop"]');
    if (!/はやかった/.test(await p.textContent('h1'))) errs.push('guess early: ' + await p.textContent('h1'));
    await shot('guess-result'); await ovf('guess');
    await ctx.close();
  }
  await b.close(); console.log(errs.length ? 'FAIL\n' + errs.join('\n') : 'ALL OK'); process.exit(errs.length ? 1 : 0);
})();
