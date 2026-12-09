// Persistence: stickers, companions and settings survive closing and reopening the page.
const { chromium } = require('playwright');
const path = require('path');
const url = process.argv[3] || 'file://' + path.resolve(__dirname, '..', 'index.html');
(async () => {
  const b = await chromium.launch(); const errs = [];
  const ctx = await b.newContext({ viewport: { width: 400, height: 800 } });
  let p = await ctx.newPage(); p.setDefaultTimeout(6000);
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  await p.addLocatorHandler(p.locator('.cel'), async o => { while (await o.isVisible()) await o.click(); }, { noWaitAfter: true });
  await p.clock.install({ time: new Date('2026-12-09T07:00:00') });
  await p.goto(url);
  for (const k of ['morning', 'evening', 'pickup']) {
    await p.click(`[data-a="start"][data-k="${k}"]`);
    if (await p.$('[data-p="0"]')) await p.click('[data-p="0"]');
    for (let g = 0; g < 40; g++) { const t = await p.$('[data-a="w-skip"], [data-a="w-ready"], [data-a="pickunit"], [data-a="x-no"], [data-a="stepdone"]'); if (!t) break; await t.click(); }
    if (await p.$('[data-a="kept"]')) await p.click('[data-a="kept"][data-v="1"]');
    await p.click('[data-f="2"]'); await p.click('[data-a="help"][data-v="0"]'); await p.click('[data-a="home"]');
  }
  const before = await p.evaluate(() => localStorage.getItem('junbi-v1'));
  await p.click('[data-a="stickers"]'); await p.click('details[data-acc="av"] > summary'); await p.click('[data-a="avatar"][data-v="🐻"]');
  const text1 = await p.textContent('#app');
  const st1 = JSON.parse(await p.evaluate(() => localStorage.getItem('junbi-v1')));
  if (st1.avatar !== '🐻') errs.push('avatar not saved');
  // close the page completely and open a new one in the same browser profile
  await p.close();
  p = await ctx.newPage(); p.setDefaultTimeout(6000); p.on('pageerror', e => errs.push('pageerror2: ' + e.message));
  await p.goto(url);
  const st2 = JSON.parse(await p.evaluate(() => localStorage.getItem('junbi-v1')));
  if (!st2 || Object.keys(st2.log).length !== 1 || st2.avatar !== '🐻') errs.push('state after reopen: ' + JSON.stringify(st2 && { log: st2.log, avatar: st2.avatar }).slice(0, 300));
  if (!/ぜんぶで 3まい/.test(await p.textContent('#app'))) errs.push('home count after reopen: ' + (await p.textContent('#app')).slice(0, 120));
  await p.click('[data-a="stickers"]');
  const text2 = await p.textContent('#app');
  const m1 = /(\d+) \/ 196/.exec(text1), m2 = /(\d+) \/ 196/.exec(text2);
  if (!m1 || !m2 || m1[1] !== m2[1]) errs.push('collection changed: ' + (m1 && m1[1]) + ' -> ' + (m2 && m2[1]));
  console.log('saved bytes', before.length);
  await b.close(); console.log(errs.length ? 'FAIL\n' + errs.join('\n') : 'ALL OK'); process.exit(errs.length ? 1 : 0);
})();
