// Spare time: the "+3 min" extension on flexible steps, the extra stage offer and the bonus sticker.
const { chromium } = require('playwright');
const path = require('path');
const out = process.argv[2] || require('os').tmpdir();
const url = process.argv[3] || 'file://' + path.resolve(__dirname, '..', 'index.html');
(async () => {
  const b = await chromium.launch(); const errs = [];
  const open = async (time, scheme, init) => {
    const ctx = await b.newContext({ viewport: { width: 400, height: 800 }, colorScheme: scheme || 'light' });
    const p = await ctx.newPage(); p.setDefaultTimeout(6000); await p.addLocatorHandler(p.locator('.cel'), async o => { while (await o.isVisible()) await o.click(); }, { noWaitAfter: true }); // tap away the celebration
    p.on('pageerror', e => errs.push('pageerror: ' + e.message));
    await p.clock.install({ time: new Date(time) });
    if (init) await p.addInitScript(init);
    await p.goto(url);
    return p;
  };
  const state = p => p.evaluate(() => JSON.parse(localStorage.getItem('junbi-v1')));
  const tickNow = async p => { await p.clock.fastForward(250); await p.waitForTimeout(30); };
  const slackMin = async p => { const t = await p.textContent('#slack'); const m = /(\d+)ふん/.exec(t); return m ? +m[1] : 0; };

  // 1. early start: 60 min to the goal, 40 planned -> 20 spare
  for (const scheme of ['light', 'dark']) {
    const p = await open('2026-12-03T06:56:00', scheme);
    const shot = n => p.screenshot({ path: `${out}/s-${scheme}-${n}.png`, fullPage: true });
    await p.click('[data-a="start"][data-k="morning"]'); await tickNow(p);
    let s = await slackMin(p); if (s < 19 || s > 20) errs.push('initial spare: ' + s);
    if (await p.$('#plus')) errs.push('plus button on a non-flexible step');
    await p.click('[data-a="stepdone"]'); await p.click('[data-a="stepdone"]'); await p.click('[data-a="w-skip"]'); await tickNow(p);
    // now on breakfast (flexible); two instant steps freed 15 more minutes
    s = await slackMin(p); if (s < 34 || s > 35) errs.push('spare at breakfast: ' + s);
    if (!(await p.isVisible('#plus'))) errs.push('plus button hidden with spare time');
    await shot('flex');
    await p.click('#plus'); await tickNow(p);
    const s2 = await slackMin(p); if (s2 < s - 4 || s2 > s - 3) errs.push(`spare after +3: ${s} -> ${s2}`);
    await p.clock.fastForward(21.5 * 60000); await p.waitForTimeout(30);
    if (/そろそろ/.test(await p.textContent('#hint'))) errs.push('extended step reported as over at 21.5 of 23 min');
    await p.clock.fastForward(2 * 60000); await p.waitForTimeout(30);
    if (!/そろそろ/.test(await p.textContent('#hint'))) errs.push('extended step not over at 23.5 min');
    await p.click('[data-a="stepdone"]');
    // after breakfast: wash hands, then rinse
    if (!/てを あらう/.test(await p.textContent('.step-name'))) errs.push('no hand washing after breakfast: ' + await p.textContent('.step-name'));
    await p.click('[data-a="stepdone"]');
    if (!/ぶくぶく うがい/.test(await p.textContent('.step-name'))) errs.push('no rinsing after hand washing');
    await p.click('[data-a="stepdone"]'); await tickNow(p);
    // 07:20, 40 min left, 5 planned -> offer
    if (!(await p.$('[data-a="x-yes"]'))) errs.push('no extra stage offer');
    if (!/くもん/.test(await p.textContent('.step-name'))) errs.push('offer does not name the extra stage');
    await shot('offer');
    const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (o > 0) errs.push('offer overflow ' + o);
    await p.click('[data-a="x-yes"]'); await tickNow(p);
    if (!/くもん/.test(await p.textContent('.step-name')) || !/エクストラ/.test(await p.textContent('.panel'))) errs.push('extra stage not running');
    await shot('extra');
    await p.clock.fastForward(8 * 60000);
    await p.click('[data-a="stepdone"]');
    if (!/でかける/.test(await p.textContent('.step-name'))) errs.push('did not return to the last step: ' + await p.textContent('.step-name'));
    if (await p.$('[data-a="x-yes"]')) errs.push('offer shown twice');
    await p.click('[data-a="stepdone"]');
    const done = await p.textContent('.panel');
    if (!/ボーナス/.test(done) || !/2まい/.test(done) || !/ぴったり/.test(done)) errs.push('done screen: ' + done.slice(0, 120));
    await shot('bonus');
    await p.click('[data-f="2"]'); await p.click('[data-a="help"][data-v="0"]');
    if (!/💎/.test(await p.textContent('#day')) || !/ぜんぶで 2まい/.test(await p.textContent('#app'))) errs.push('sticker book lacks bonus');
    const st = await state(p); const e = Object.values(st.log)[0].morning;
    if (!e.bonus || !(st.stats.morning.x && st.stats.morning.x[0] >= 470)) errs.push('log/stats: ' + JSON.stringify([e, st.stats.morning]));
    await p.context().close();
  }

  // 2. no spare time: no plus button, no offer, late finish still completes
  {
    const p = await open('2026-12-03T07:30:00');
    await p.click('[data-a="start"][data-k="morning"]'); await tickNow(p);
    if (await slackMin(p)) errs.push('spare shown when behind');
    for (let i = 0; i < 2; i++) { await p.clock.fastForward(10 * 60000); await p.click('[data-a="stepdone"]'); }
    if (!/ごはん まち/.test(await p.textContent('h1'))) errs.push('no meal-wait screen when behind');
    await p.click('[data-a="w-ready"]');
    await tickNow(p);
    if (await p.isVisible('#plus')) errs.push('plus button shown without spare time');
    await p.clock.fastForward(12 * 60000); await p.click('[data-a="stepdone"]');
    for (let i = 0; i < 3; i++) { if (await p.$('[data-a="x-yes"]')) errs.push('offer shown without spare time'); await p.click('[data-a="stepdone"]'); }
    const done = await p.textContent('.panel');
    if (/ボーナス/.test(done) || !/さいごまで/.test(done) || !/1まい/.test(done)) errs.push('late done: ' + done.slice(0, 100));
    await p.context().close();
  }

  // 3. declining the offer, saved state from before this feature, and switching the extra stage off
  {
    const old = () => { if (!localStorage.getItem('junbi-v1')) localStorage.setItem('junbi-v1', JSON.stringify({ routines: { morning: { name: 'あさ', ico: '☀️', goal: '08:00', goalWord: 'しゅっぱつ', steps: [{ id: 'm3', icon: '🍚', label: 'ごはん', min: 20 }, { id: 'm4', icon: '🎒', label: 'じゅんび', min: 5 }] }, evening: { name: 'よる', ico: '🌙', goal: '20:30', goalWord: 'おやすみ', steps: [{ id: 'e1', icon: '🛁', label: 'おふろ', min: 5 }] }, pickup: { name: 'おむかえ', ico: '🏫', goal: '', goalWord: 'もん', steps: [{ id: 'p1', icon: '👟', label: 'くつ', min: 2 }] } }, settings: { voice: true, sound: true }, avatar: '🐰', log: {}, stats: {}, run: null })); };
    const p = await open('2026-12-03T07:00:00', 'light', old);
    let st = await p.evaluate(() => null);
    await p.click('[data-a="start"][data-k="morning"]'); await p.click('[data-a="w-skip"]'); await tickNow(p);
    if (!(await p.isVisible('#plus'))) errs.push('migrated breakfast is not flexible');
    await p.click('[data-a="stepdone"]');
    if (!/てを あらう/.test(await p.textContent('.step-name'))) errs.push('migration did not add hand washing');
    await p.click('[data-a="stepdone"]'); await p.click('[data-a="stepdone"]');
    if (!(await p.$('[data-a="x-no"]'))) errs.push('migrated routine has no extra stage');
    await p.click('[data-a="x-no"]');
    if (!/じゅんび/.test(await p.textContent('.step-name'))) errs.push('decline did not continue');
    await p.click('[data-a="stepdone"]');
    if (/ボーナス/.test(await p.textContent('.panel'))) errs.push('bonus after declining');
    await p.click('[data-f="1"]'); await p.click('[data-a="help"][data-v="1"]'); await p.click('[data-a="home"]');
    const g = await p.$('#parent-gate'); await g.scrollIntoViewIfNeeded(); const bb = await g.boundingBox();
    await p.mouse.move(bb.x + 20, bb.y + 20); await p.mouse.down(); await p.clock.fastForward(1500); await p.mouse.up();
    await p.screenshot({ path: `${out}/s-parent.png`, fullPage: true });
    const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (o > 0) errs.push('parent overflow ' + o);
    await p.uncheck('#xo-morning');
    await p.fill('#xl-evening', 'えにっき'); await p.dispatchEvent('#xl-evening', 'change');
    await p.click('[data-a="home"]');
    st = await state(p);
    if (st.routines.morning.extra.on || st.routines.evening.extra.label !== 'えにっき') errs.push('extra settings not saved');
    await p.click('[data-a="start"][data-k="morning"]'); await p.click('[data-a="w-skip"]');
    for (let i = 0; i < 3; i++) await p.click('[data-a="stepdone"]');
    if (await p.$('[data-a="x-yes"]')) errs.push('offer shown although switched off');
    await p.context().close();
  }

  await b.close(); console.log(errs.length ? 'FAIL\n' + errs.join('\n') : 'ALL OK'); process.exit(errs.length ? 1 : 0);
})();
