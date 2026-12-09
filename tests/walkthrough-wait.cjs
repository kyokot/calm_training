// Bonus time before breakfast: promise, play, "もうすぐ" warning, "できたよ" call, and the quick-stop bonus.
const { chromium } = require('playwright');
const path = require('path');
const out = process.argv[2] || require('os').tmpdir();
const url = process.argv[3] || 'file://' + path.resolve(__dirname, '..', 'index.html');
(async () => {
  const b = await chromium.launch(); const errs = [];
  const open = async (scheme, time) => {
    const ctx = await b.newContext({ viewport: { width: 400, height: 800 }, colorScheme: scheme || 'light' });
    const p = await ctx.newPage(); p.setDefaultTimeout(6000); await p.addLocatorHandler(p.locator('.cel'), async o => { while (await o.isVisible()) await o.click(); }, { noWaitAfter: true }); // tap away the celebration
    p.on('pageerror', e => errs.push('pageerror: ' + e.message));
    await p.addInitScript(() => {
      window.__said = [];
      window.SpeechSynthesisUtterance = function (t) { this.text = t; };
      Object.defineProperty(window, 'speechSynthesis', { value: { speak: u => window.__said.push(u.text), cancel() {}, getVoices: () => [] } });
    });
    await p.clock.install({ time: new Date(time || '2026-12-07T07:00:00') });
    await p.goto(url);
    return p;
  };
  const state = p => p.evaluate(() => JSON.parse(localStorage.getItem('junbi-v1')));
  const tickNow = async p => { await p.clock.fastForward(250); await p.waitForTimeout(30); };
  const lastSaid = p => p.evaluate(() => window.__said[window.__said.length - 1] || '');
  const ovf = async (p, n) => { const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (o > 0) errs.push(n + ': overflow ' + o); };
  const toWait = async p => { await p.click('[data-a="start"][data-k="morning"]'); await p.click('[data-a="stepdone"]'); await p.click('[data-a="stepdone"]'); };
  const finish = async p => { for (let g = 0; g < 10; g++) { const t = await p.$('[data-a="x-no"], [data-a="stepdone"]'); if (!t) break; await t.click(); } };

  // 1. full flow with a quick stop: bonus
  for (const scheme of ['light', 'dark']) {
    const p = await open(scheme);
    const shot = n => p.screenshot({ path: `${out}/w-${scheme}-${n}.png`, fullPage: true });
    await toWait(p);
    if (!/ボーナスタイム/.test(await p.textContent('h1'))) errs.push('no bonus time after changing clothes');
    if (!/すぐやめて/.test(await lastSaid(p))) errs.push('promise not spoken: ' + await lastSaid(p));
    await shot('commit'); await ovf(p, scheme + ' commit');
    await p.click('[data-a="w-ok"]');
    await p.clock.fastForward(5 * 60000); await tickNow(p);
    if (!/あそんで 5ふん/.test(await p.textContent('#wplay'))) errs.push('play time: ' + await p.textContent('#wplay'));
    if (!/すきな あそび/.test(await p.textContent('h1'))) errs.push('play title: ' + await p.textContent('h1'));
    await shot('play'); await ovf(p, scheme + ' play');
    await p.click('[data-a="w-soon"]');
    if (!/もうすぐ/.test(await p.textContent('h1')) || !/きりのいい/.test(await lastSaid(p))) errs.push('soon warning missing');
    if (await p.$('[data-a="w-soon"]')) errs.push('soon button still shown');
    await p.clock.fastForward(60000);
    await p.click('[data-a="w-call"]');
    if (!/できたよ/.test(await p.textContent('h1')) || !/やめて/.test(await lastSaid(p))) errs.push('call missing');
    await p.clock.fastForward(10000); await tickNow(p);
    if (!/10びょう/.test(await p.textContent('#wsec'))) errs.push('stop seconds: ' + await p.textContent('#wsec'));
    await shot('called'); await ovf(p, scheme + ' called');
    await p.click('[data-a="w-stop"]');
    if (!/あさごはん/.test(await p.textContent('.step-name'))) errs.push('breakfast did not start: ' + await p.textContent('.step-name'));
    if (!/ボーナス/.test(await lastSaid(p))) errs.push('quick stop not praised: ' + await lastSaid(p));
    // undo returns to the call screen
    await p.click('[data-a="undo"]');
    if (!(await p.$('[data-a="w-stop"]'))) errs.push('undo did not return to the call');
    await p.click('[data-a="w-stop"]');
    await finish(p);
    const done = await p.textContent('.panel');
    if (!/⚡/.test(done) || !/2まい/.test(done)) errs.push('done screen: ' + done.slice(0, 160));
    await shot('done');
    const e = Object.values((await state(p)).log)[0].morning;
    if (!e.wait || !e.wait.fast || e.wait.stop < 10 || e.wait.stop > 11 || e.wait.play < 360) errs.push('log: ' + JSON.stringify(e.wait));
    await p.click('[data-f="2"]'); await p.click('[data-a="help"][data-v="0"]');
    if (!/⚡/.test(await p.textContent('#day')) || !/ぜんぶで 2まい/.test(await p.textContent('#app'))) errs.push('sticker book lacks ⚡');
    await p.context().close();
  }

  // 2. slow stop (no bonus), short play (no bonus), summary, skip, and switching it off
  {
    const p = await open();
    await toWait(p); await p.click('[data-a="w-ok"]'); await p.clock.fastForward(3 * 60000);
    await p.click('[data-a="w-call"]'); await p.clock.fastForward(45000); await tickNow(p);
    if (!/おもちゃを おいて/.test(await p.textContent('#whint'))) errs.push('late hint missing');
    await p.click('[data-a="w-stop"]');
    if (/ボーナス/.test(await lastSaid(p))) errs.push('bonus after a slow stop');
    await finish(p);
    if (/⚡/.test(await p.textContent('.panel'))) errs.push('⚡ after a slow stop');
    let e = Object.values((await state(p)).log)[0].morning;
    if (!e.wait || e.wait.fast || e.wait.stop < 45) errs.push('slow log: ' + JSON.stringify(e.wait));
    await p.click('[data-f="1"]'); await p.click('[data-a="help"][data-v="1"]'); await p.click('[data-a="home"]');
    // parent summary shows the stop record
    const g = await p.$('#parent-gate'); await g.scrollIntoViewIfNeeded(); const bb = await g.boundingBox();
    await p.mouse.move(bb.x + 20, bb.y + 20); await p.mouse.down(); await p.clock.fastForward(1500); await p.mouse.up();
    if (!/秒以内にやめられた: 0 \/ 1/.test(await p.textContent('.panel'))) errs.push('summary line missing');
    await p.screenshot({ path: `${out}/w-parent.png`, fullPage: true }); await ovf(p, 'parent');
    await p.click('[data-a="home"]');
    // a quick stop after under a minute of play earns no bonus (the meal was nearly ready anyway)
    await toWait(p); await p.click('[data-a="w-ok"]'); await p.clock.fastForward(20000); await p.click('[data-a="w-call"]'); await p.click('[data-a="w-stop"]');
    if (/ボーナス/.test(await lastSaid(p))) errs.push('bonus after under a minute of play');
    await p.click('[data-a="quit"]'); await p.click('[data-a="quit"]');
    // "もう できている" skips straight to breakfast
    await toWait(p); await p.click('[data-a="w-skip"]');
    if (!/あさごはん/.test(await p.textContent('.step-name'))) errs.push('skip did not go to breakfast');
    await p.click('[data-a="quit"]'); await p.click('[data-a="quit"]');
    // switched off in settings
    const g2 = await p.$('#parent-gate'); await g2.scrollIntoViewIfNeeded(); const bb2 = await g2.boundingBox();
    await p.mouse.move(bb2.x + 20, bb2.y + 20); await p.mouse.down(); await p.clock.fastForward(1500); await p.mouse.up();
    await p.uncheck('#wo-morning'); await p.fill('#wf-morning', '20'); await p.dispatchEvent('#wf-morning', 'change');
    await p.click('[data-a="home"]');
    const st = await state(p); if (st.routines.morning.wait.on || st.routines.morning.wait.fast !== 20) errs.push('wait settings not saved');
    await toWait(p);
    if (await p.$('[data-a="w-ok"]')) errs.push('bonus time shown although switched off');
    await p.context().close();
  }

  // 3. no bonus time without spare time: late morning, and an evening started after bedtime
  {
    const p = await open('light', '2026-12-07T07:35:00');
    await toWait(p);
    if (await p.$('[data-a="w-ok"]')) errs.push('bonus time offered with 25 min to go and 25 planned');
    if (!/ごはん まち/.test(await p.textContent('h1')) || !/おはしを/.test(await p.textContent('.step-name'))) errs.push('late morning: no meal-wait screen');
    if (!/おはしをならべる/.test(await lastSaid(p))) errs.push('meal wait not spoken: ' + await lastSaid(p));
    await p.screenshot({ path: `${out}/w-table.png`, fullPage: true }); await ovf(p, 'table');
    await p.clock.fastForward(4 * 60000);
    await p.click('[data-a="w-ready"]');
    if (!/あさごはん/.test(await p.textContent('.step-name'))) errs.push('ready did not start breakfast');
    await p.click('[data-a="undo"]');
    if (!(await p.$('[data-a="w-ready"]'))) errs.push('undo did not return to meal wait');
    await p.context().close();
    // evening started after bedtime: a practice run, so neither the bedtime bonus time nor the extra stage appears
    const q = await open('light', '2026-12-07T21:00:00');
    await q.click('[data-a="start"][data-k="evening"]');
    for (let i = 0; i < 20; i++) {
      if (await q.$('[data-a="w-ok"]')) errs.push('bonus time offered at 21:00 with bedtime 20:30');
      if (await q.$('[data-a="x-yes"]')) errs.push('extra stage offered in a practice run');
      const t = await q.$('[data-a="pickunit"], [data-a="x-no"], [data-a="w-skip"], [data-a="stepdone"]'); if (!t) break; await t.click();
    }
    if (!/さいごまで|ぴったり/.test(await q.textContent('h1'))) errs.push('practice evening did not finish');
    await q.context().close();
  }

  // 3b. bedtime bonus time: after the water, "おしまい" words, no meal wait, then bed
  {
    const p = await open('light', '2026-12-07T19:00:00');
    await p.click('[data-a="start"][data-k="evening"]');
    for (let i = 0; i < 20; i++) { if (await p.$('[data-a="w-ok"]')) break; const t = await p.$('[data-a="pickunit"], [data-a="x-no"], [data-a="stepdone"]'); if (!t) break; await t.click(); }
    if (!(await p.$('[data-a="w-ok"]'))) errs.push('no bedtime bonus time');
    else {
      if (!/おしまい/.test(await p.textContent('.promise')) || /ごはん/.test(await p.textContent('.panel'))) errs.push('bedtime bonus uses meal words');
      await p.screenshot({ path: `${out}/w-bed-commit.png`, fullPage: true });
      await p.click('[data-a="w-ok"]'); await p.clock.fastForward(2 * 60000);
      await p.click('[data-a="w-call"]');
      if (!/おしまい/.test(await p.textContent('h1')) || !/おしまいだよ/.test(await lastSaid(p))) errs.push('bedtime call words: ' + await p.textContent('h1'));
      await p.clock.fastForward(5000); await p.click('[data-a="w-stop"]');
      if (!/おふとん/.test(await p.textContent('.step-name'))) errs.push('bedtime stop did not go to bed: ' + await p.textContent('.step-name'));
      if (!/ボーナス/.test(await lastSaid(p))) errs.push('bedtime quick stop not rewarded');
    }
    await p.context().close();
  }

  // 4. play runs into the goal: automatic warning at 2 min of spare left, automatic stop call at 0
  {
    const p = await open('light', '2026-12-07T07:16:00');
    await toWait(p); // 40 min to go, 25 planned -> 15 spare
    if (!(await p.$('[data-a="w-ok"]'))) errs.push('bonus time not offered with 15 min spare');
    await p.click('[data-a="w-ok"]'); await tickNow(p);
    const t = await p.textContent('#wplay'); const m = /あと (\d+)ふんまで/.exec(t);
    if (!m || +m[1] < 14 || +m[1] > 15) errs.push('play limit text: ' + t);
    await p.clock.fastForward(13.5 * 60000); await tickNow(p);
    if (!/もうすぐ/.test(await p.textContent('h1'))) errs.push('no automatic warning: ' + await p.textContent('h1'));
    await p.clock.fastForward(2 * 60000); await tickNow(p);
    if (!/じかんに なったよ/.test(await p.textContent('h1')) || !/じかんになったよ/.test(await lastSaid(p))) errs.push('no automatic stop: ' + await p.textContent('h1'));
    await p.clock.fastForward(5000); await p.click('[data-a="w-stop"]');
    if (!/ボーナス/.test(await lastSaid(p))) errs.push('quick stop after the automatic call not rewarded');
    // time is up but the meal is not ready: wait at the table, then breakfast
    if (!/ごはん まち/.test(await p.textContent('h1')) || !/すぐ やめられた/.test(await p.textContent('.panel'))) errs.push('no meal wait after time-up');
    await p.click('[data-a="w-ready"]');
    if (!/あさごはん/.test(await p.textContent('.step-name'))) errs.push('ready after time-up did not start breakfast');
    await p.context().close();
  }

  await b.close(); console.log(errs.length ? 'FAIL\n' + errs.join('\n') : 'ALL OK'); process.exit(errs.length ? 1 : 0);
})();
