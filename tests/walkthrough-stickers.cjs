// Sticker collection: new stickers on the done screen, the month calendar, day details and the collection book.
const { chromium } = require('playwright');
const path = require('path');
const out = process.argv[2] || require('os').tmpdir();
const url = process.argv[3] || 'file://' + path.resolve(__dirname, '..', 'index.html');
(async () => {
  const b = await chromium.launch(); const errs = [];
  for (const scheme of ['light', 'dark']) {
    const ctx = await b.newContext({ viewport: { width: 375, height: 800 }, colorScheme: scheme });
    const p = await ctx.newPage(); p.setDefaultTimeout(6000);
    p.on('pageerror', e => errs.push(scheme + ': ' + e.message));
    // an old log entry without stickers (saved before the collection existed) on Dec 2
    await p.addInitScript(() => {
      if (window.name === 'seeded') return; window.name = 'seeded';
      localStorage.setItem('junbi-v1', JSON.stringify({ routines: { morning: { name: 'あさ', ico: '☀️', goal: '08:00', goalWord: 'しゅっぱつ', steps: [{ id: 'm1', icon: '🚽', label: 'トイレ', min: 5 }] }, evening: { name: 'よる', ico: '🌙', goal: '20:30', goalWord: 'おやすみ', steps: [{ id: 'e1', icon: '🛁', label: 'おふろ', min: 5 }] }, pickup: { name: 'おむかえ', ico: '🏫', goal: '', goalWord: 'もん', steps: [{ id: 'p1', icon: '👟', label: 'くつ', min: 2 }] } },
        settings: { voice: false, sound: false }, avatar: '🐰', log: { '2026-12-02': { morning: { onTime: true, at: 0, total: 300, bonus: true } } }, stats: {}, run: null }));
    });
    await p.clock.install({ time: new Date('2026-12-08T07:50:00') });
    await p.goto(url);
    const shot = n => p.screenshot({ path: `${out}/k-${scheme}-${n}.png`, fullPage: true });
    // finish the (one-step) morning: a new sticker with NEW!
    await p.click('[data-a="start"][data-k="morning"]');
    for (let g = 0; g < 10; g++) { const t = await p.$('[data-a="w-skip"], [data-a="w-ready"], [data-a="x-no"], [data-a="stepdone"]'); if (!t) break; await t.click(); }
    // full-screen celebration: the sticker, then the companion that just unlocked, then gone
    if (!(await p.isVisible('.cel'))) errs.push('no celebration overlay');
    else {
      if (!/シール ゲット/.test(await p.textContent('.cel .kind')) || !/NEW/.test(await p.textContent('.cel'))) errs.push('celebration text: ' + await p.textContent('.cel'));
      await p.waitForTimeout(1000); await shot('cel-sticker');
      const big = await p.$eval('.cel .huge', x => x.getBoundingClientRect().height); if (big < 200) errs.push('sticker not huge: ' + big);
      const first = await p.textContent('.cel .huge');
      await p.click('.cel');
      if (!/なかま/.test(await p.textContent('.cel .kind')) || (await p.textContent('.cel .huge')) !== '🐻') errs.push('companion celebration missing');
      await p.waitForTimeout(1000); await shot('cel-mate');
      await p.click('.cel');
      if (await p.$('.cel')) errs.push('celebration did not close');
      const sv = await p.evaluate(() => JSON.parse(localStorage.getItem('junbi-v1')).log['2026-12-08'].morning.st[0]);
      if (first !== sv) errs.push('celebrated sticker differs from saved');
    }
    const newst = await p.$$eval('.newst', xs => xs.map(x => x.textContent));
    if (newst.length !== 1 || !/NEW/.test(newst[0])) errs.push('done screen stickers: ' + JSON.stringify(newst));
    // 2 old stickers + 1 new = 3: the second companion unlocks
    if (!/あたらしい なかま/.test(await p.textContent('.panel')) || !/🐻/.test(await p.textContent('.panel'))) errs.push('new companion not announced');
    await shot('done');
    const st = await p.evaluate(() => JSON.parse(localStorage.getItem('junbi-v1')).log['2026-12-08'].morning.st);
    if (!st || st.length !== 1) errs.push('sticker not saved: ' + JSON.stringify(st));
    else if (!newst[0].startsWith(st[0])) errs.push('shown sticker differs from saved');
    if (!(await p.$('.faces.invite'))) errs.push('faces not inviting');
    await p.click('[data-f="2"]'); await p.click('[data-a="help"][data-v="0"]');
    // the sticker book opens with today's stickers on top
    if (!(await p.$('#got')) || !(await p.textContent('#got')).includes(st[0])) errs.push('sticker book does not show what was just earned');
    await shot('got');
    // calendar: today selected, Dec 2 has two stickers (one normal + one rare) derived for the old entry
    if (!/2026ねん 12がつ/.test(await p.textContent('#calm'))) errs.push('month title');
    if (!(await p.textContent('#day')).includes(st[0])) errs.push('today detail lacks the sticker');
    const d2 = await p.textContent('[data-d="2026-12-02"] .e');
    if ([...d2].filter(c => c.trim()).length < 2) errs.push('old entry has no stickers: ' + d2);
    // accordions: calendar open, collection book and companions folded; opening one survives tapping a day
    const openOf = k => p.$eval(`details[data-acc="${k}"]`, d => d.open);
    if (!(await openOf('cal')) || (await openOf('zukan')) || (await openOf('av'))) errs.push('default accordion state');
    await shot('folded');
    const h = await p.evaluate(() => document.documentElement.scrollHeight); if (h > 1700) errs.push('folded page still tall: ' + h);
    await p.click('details[data-acc="zukan"] > summary');
    await p.click('details[data-acc="zどうぶつ"] > summary');
    await p.click('[data-d="2026-12-02"]');
    if (!(await openOf('zukan')) || !(await openOf('zどうぶつ'))) errs.push('accordion closed after tapping a day');
    if (!/12がつ 2にち/.test(await p.textContent('#day')) || !/💎/.test(await p.textContent('#day'))) errs.push('day detail: ' + await p.textContent('#day'));
    if (!/ぜんぶで 3まい/.test(await p.textContent('#app'))) errs.push('total');
    // collection book: 3 of N collected, rest shown as silhouettes
    const z = await p.$$eval('.zukan span', xs => [xs.length, xs.filter(x => !x.classList.contains('sil')).length]);
    if (z[0] < 150 || z[1] < 2 || z[1] > 3) errs.push('zukan counts: ' + z);
    if (!/2 \/ 50/.test(await p.textContent('#app'))) errs.push('companion count missing');
    if ((await p.$$('.avatars button')).length !== 50) errs.push('companion buttons');
    await p.click('details[data-acc="av"] > summary');
    await shot('book');
    const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (o > 0) errs.push(scheme + ' overflow ' + o);
    // month navigation: back to November and forward again; no going past this month
    await p.click('[data-a="calmo"][data-v="-1"]');
    if (!/11がつ/.test(await p.textContent('#calm'))) errs.push('prev month');
    await p.click('[data-a="calmo"][data-v="1"]');
    if (!(await p.isDisabled('[data-a="calmo"][data-v="1"]'))) errs.push('next month not disabled');
    await ctx.close();
  }
  await b.close(); console.log(errs.length ? 'FAIL\n' + errs.join('\n') : 'ALL OK'); process.exit(errs.length ? 1 : 0);
})();
