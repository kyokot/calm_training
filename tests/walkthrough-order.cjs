// Free-order steps (brushing → floss, dryer in any order), undo during a run and after finishing,
// and the one-time migration that adds floss and dryer to an evening saved by an older version.
const { chromium } = require('playwright');
const path = require('path');
const out = process.argv[2] || require('os').tmpdir();
const url = process.argv[3] || 'file://' + path.resolve(__dirname, '..', 'index.html');
(async () => {
  const b = await chromium.launch(); const errs = [];
  const open = async (scheme, init) => {
    const ctx = await b.newContext({ viewport: { width: 400, height: 800 }, colorScheme: scheme || 'light' });
    const p = await ctx.newPage(); p.setDefaultTimeout(6000); await p.addLocatorHandler(p.locator('.cel'), async o => { while (await o.isVisible()) await o.click(); }, { noWaitAfter: true }); // tap away the celebration
    p.on('pageerror', e => errs.push('pageerror: ' + e.message));
    await p.clock.install({ time: new Date('2026-12-06T19:00:00') });
    if (init) await p.addInitScript(init);
    await p.goto(url);
    return p;
  };
  const name = p => p.textContent('.step-name');
  const state = p => p.evaluate(() => JSON.parse(localStorage.getItem('junbi-v1')));
  const ovf = async (p, n) => { const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (o > 0) errs.push(`${n}: overflow ${o}`); };

  for (const scheme of ['light', 'dark']) {
    const p = await open(scheme);
    const shot = n => p.screenshot({ path: `${out}/o-${scheme}-${n}.png`, fullPage: true });
    await p.click('[data-a="start"][data-k="evening"]');
    if (await p.$('[data-a="undo"]')) errs.push('undo shown before any step');
    // おかたづけ, てをあらう, ばんごはん, おふろ, パジャマ
    for (let i = 0; i < 4; i++) await p.click('[data-a="stepdone"]');
    if (!/パジャマ/.test(await name(p))) errs.push('expected pajamas, got ' + await name(p));
    if (!/すきな じゅんばん/.test(await p.textContent('.panel'))) errs.push('next line does not announce the choice');
    // undo once, then redo
    await p.click('[data-a="undo"]');
    if (!/おふろ/.test(await name(p))) errs.push('undo did not return to bath: ' + await name(p));
    await p.click('[data-a="stepdone"]'); await p.click('[data-a="stepdone"]');
    // chooser: two units, brushing→floss and dryer
    const units = await p.$$eval('[data-a="pickunit"]', bs => bs.map(x => x.textContent));
    if (units.length !== 2 || !units.some(t => /はみがき → フロス/.test(t)) || !units.some(t => /ドライヤー/.test(t))) errs.push('units: ' + JSON.stringify(units));
    await shot('choose'); await ovf(p, scheme + ' choose');
    // pick dryer first
    await p.click('[data-a="pickunit"]:has-text("ドライヤー")');
    if (!/ドライヤー/.test(await name(p))) errs.push('dryer not started');
    // undo from the dryer goes back to the chooser
    await p.click('[data-a="undo"]');
    if ((await p.$$('[data-a="pickunit"]')).length !== 2) errs.push('undo did not return to chooser');
    await p.click('[data-a="pickunit"]:has-text("ドライヤー")');
    await p.click('[data-a="stepdone"]');
    // only one unit left: no chooser, brushing then floss
    if (await p.$('[data-a="pickunit"]')) errs.push('chooser shown with one unit left');
    if (!/はみがき/.test(await name(p))) errs.push('expected brushing, got ' + await name(p));
    if (!/フロス/.test(await p.textContent('.panel'))) errs.push('next is not floss');
    await p.click('[data-a="stepdone"]');
    if (!/フロス/.test(await name(p))) errs.push('expected floss');
    await p.click('[data-a="stepdone"]');
    if (!/スリーパー/.test(await name(p))) errs.push('expected sleeping vest, got ' + await name(p));
    await p.click('[data-a="stepdone"]');
    if (!/みずを のむ/.test(await name(p))) errs.push('expected water, got ' + await name(p));
    await p.click('[data-a="stepdone"]');
    // evening bonus time comes after the water, before bed
    if (!/ボーナスタイム/.test(await p.textContent('h1')) || !/おしまい/.test(await p.textContent('.promise'))) errs.push('no bedtime bonus time after water');
    await p.click('[data-a="w-skip"]');
    if (!/おふとん/.test(await name(p))) errs.push('expected bed, got ' + await name(p));
    await shot('bed');
    await p.click('[data-a="stepdone"]');
    if (!/ぴったり|さいごまで/.test(await p.textContent('h1'))) errs.push('not finished');
    // undo after finishing: back to the last step, sticker removed
    if (!(await p.$('#undo-hold'))) errs.push('no undo on done screen');
    await shot('done');
    // a child's quick tap does nothing; an adult's long press reopens the last step
    await p.click('#undo-hold');
    if (!/ぴったり|さいごまで/.test(await p.textContent('h1'))) errs.push('a short tap undid the finish');
    { const u = await p.$('#undo-hold'); await u.scrollIntoViewIfNeeded(); const bb = await u.boundingBox();
      await p.mouse.move(bb.x + 10, bb.y + 10); await p.mouse.down(); await p.clock.fastForward(1700); await p.mouse.up(); }
    if (!/おふとん/.test(await name(p))) errs.push('undo-done did not reopen the last step');
    let st = await state(p);
    if (Object.keys(st.log).length) errs.push('log entry kept after undo-done');
    if (st.stats.evening.e7) errs.push('stat for undone step kept');
    await p.click('[data-a="stepdone"]');
    await p.click('[data-f="2"]'); await p.click('[data-a="help"][data-v="0"]');
    st = await state(p);
    const e = Object.values(st.log)[0].evening;
    if (!e || e.face !== 2) errs.push('final log wrong: ' + JSON.stringify(e));
    if (!st.stats.evening.e9 || st.stats.evening.e9.length !== 1) errs.push('dryer stat should be recorded once: ' + JSON.stringify(st.stats.evening.e9));
    if (st.lastRun && st.lastRun.run.key !== 'evening') errs.push('lastRun odd');
    await p.click('[data-a="home"]');
    // a new run clears the done-screen undo
    await p.click('[data-a="start"][data-k="morning"]');
    if ((await state(p)).lastRun !== null) errs.push('lastRun not cleared by a new run');
    await p.click('[data-a="quit"]'); await p.click('[data-a="quit"]');
    // order game accepts any order inside the free block, but floss must follow brushing
    await p.click('[data-a="order"][data-k]'.replace('[data-k]', '')); // opens with the time-based routine
    await p.click('[data-a="order"][data-k="evening"]');
    for (const id of ['e1', 'e2', 'e3', 'e4', 'e5']) await p.click(`[data-id="${id}"]`);
    if (!/すきな じゅんばん/.test(await p.textContent('.panel'))) errs.push('order game does not say free order');
    await p.click('[data-id="e8"]');
    if (!(await p.$('.cardbtn.hint'))) errs.push('floss before brushing accepted');
    for (const id of ['e6', 'e8', 'e9', 'e10', 'e11', 'e7']) await p.click(`[data-id="${id}"]`);
    if (!/ぜんぶ/.test(await p.textContent('h1'))) errs.push('order game (brush first) not finished');
    await p.context().close();
  }

  // settings: switching free order off removes the chooser; migration of an older save
  {
    const old = () => { if (window.name === 'seeded') return; window.name = 'seeded'; if (!localStorage.getItem('junbi-v1')) localStorage.setItem('junbi-v1', JSON.stringify({ routines: {
      morning: { name: 'あさ', ico: '☀️', goal: '08:00', goalWord: 'しゅっぱつ', steps: [{ id: 'm1', icon: '🚽', label: 'トイレ', min: 5 }] },
      evening: { name: 'よる', ico: '🌙', goal: '20:30', goalWord: 'おやすみ', steps: [{ id: 'e5', icon: '👕', label: 'パジャマ', min: 10 }, { id: 'e6', icon: '🪥', label: 'はみがき', min: 5 }, { id: 'e7', icon: '🛏️', label: 'おふとん', min: 5 }] },
      pickup: { name: 'おむかえ', ico: '🏫', goal: '', goalWord: 'もん', steps: [{ id: 'p1', icon: '👟', label: 'くつ', min: 2 }] } },
      settings: { voice: true, sound: true }, avatar: '🐰', log: {}, stats: {}, run: null })); };
    const p = await open('light', old);
    const st = await state(p); // migration is applied on load and saved with the next change
    await p.click('[data-a="start"][data-k="evening"]');
    const ev = (await state(p)).routines.evening.steps.map(x => x.id + (x.free ? 'F' : '') + (x.link ? 'L' : '')).join(',');
    if (ev !== 'e5,e6F,e8FL,e9F,e10,e11,e7') errs.push('migration: ' + ev);
    await p.click('[data-a="stepdone"]');
    if ((await p.$$('[data-a="pickunit"]')).length !== 2) errs.push('migrated evening has no chooser');
    await p.click('[data-a="quit"]'); await p.click('[data-a="quit"]');
    // turn free order off for dryer: brushing→floss then dryer, in the listed order, no chooser
    const g = await p.$('#parent-gate'); await g.scrollIntoViewIfNeeded(); const bb = await g.boundingBox();
    await p.mouse.move(bb.x + 20, bb.y + 20); await p.mouse.down(); await p.clock.fastForward(1500); await p.mouse.up();
    await p.screenshot({ path: `${out}/o-parent.png`, fullPage: true });
    await ovf(p, 'parent');
    if (!(await p.isDisabled('#lk-m1'))) errs.push('first step link checkbox should be disabled');
    await p.uncheck('#fr-e9');
    await p.click('[data-a="home"]');
    await p.click('[data-a="start"][data-k="evening"]'); await p.click('[data-a="stepdone"]');
    if (await p.$('[data-a="pickunit"]')) errs.push('chooser shown with a single free unit');
    if (!/はみがき/.test(await name(p))) errs.push('expected brushing after turning dryer to fixed order');
    // reload in the middle of a run keeps the position and the undo history
    await p.click('[data-a="stepdone"]');
    await p.reload(); await p.click('[data-a="resume"]'); // the seeding script above runs on the first load only
    if (!/フロス/.test(await name(p))) errs.push('resume lost position: ' + await name(p));
    await p.click('[data-a="undo"]');
    if (!/はみがき/.test(await name(p))) errs.push('undo after reload failed');
    await p.context().close();
  }

  await b.close(); console.log(errs.length ? 'FAIL\n' + errs.join('\n') : 'ALL OK'); process.exit(errs.length ? 1 : 0);
})();
