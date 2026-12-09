// Backup: export the saved state as text, lose the browser storage, import it back.
const { chromium } = require('playwright');
const path = require('path');
const out = process.argv[2] || require('os').tmpdir();
const url = process.argv[3] || 'file://' + path.resolve(__dirname, '..', 'index.html');
(async () => {
  const b = await chromium.launch(); const errs = [];
  const ctx = await b.newContext({ viewport: { width: 400, height: 800 } });
  const p = await ctx.newPage(); p.setDefaultTimeout(6000); await p.addLocatorHandler(p.locator('.cel'), async o => { while (await o.isVisible()) await o.click(); }, { noWaitAfter: true }); // tap away the celebration
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  await p.clock.install({ time: new Date('2026-12-03T17:00:00') });
  await p.goto(url);
  const openParent = async () => {
    const g = await p.$('#parent-gate'); await g.scrollIntoViewIfNeeded(); const bb = await g.boundingBox();
    await p.mouse.move(bb.x + 20, bb.y + 20); await p.mouse.down(); await p.clock.fastForward(1500); await p.mouse.up();
  };
  const state = () => p.evaluate(() => JSON.parse(localStorage.getItem('junbi-v1')));

  // make some data: one evening run and a changed step
  await p.click('[data-a="start"][data-k="evening"]');
  for (let g = 0; g < 40; g++) { const t = await p.$('[data-a="pickunit"], [data-a="x-no"], [data-a="stepdone"]'); if (!t) break; await t.click(); }
  await p.click('[data-f="2"]'); await p.click('[data-a="help"][data-v="1"]'); await p.click('[data-a="home"]');
  await p.click('[data-a="start"][data-k="morning"]'); await p.click('[data-a="home"]'); // leave a run in progress
  await openParent();
  await p.fill('#lb-m1', 'おトイレ'); await p.dispatchEvent('#lb-m1', 'change');
  if (!/保存できています/.test(await p.textContent('#app'))) errs.push('storage status missing');
  await p.click('[data-a="bk-out"]');
  const text = await p.inputValue('#bk-text');
  await p.screenshot({ path: `${out}/b-export.png`, fullPage: true });
  const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (o > 0) errs.push('overflow ' + o);
  let parsed; try { parsed = JSON.parse(text); } catch (e) { errs.push('export is not JSON'); }
  if (parsed && (parsed.run !== null || parsed.routines.morning.steps[0].label !== 'おトイレ')) errs.push('export content wrong');
  await p.click('[data-a="bk-copy"]'); await p.waitForTimeout(100);
  if (!(await p.textContent('#bk-copied'))) errs.push('copy gave no feedback');

  // lose everything
  await p.evaluate(() => localStorage.clear()); await p.reload();
  if ((await state()) !== null) errs.push('storage not cleared');
  if (!/ぜんぶで 0まい/.test(await p.textContent('#app'))) errs.push('not reset after clear');
  await openParent();
  // garbage is refused and changes nothing
  await p.fill('#bk-in', '{"oops":1'); await p.click('[data-a="bk-in"]');
  if (!/読み込めませんでした/.test(await p.textContent('#bk-msg'))) errs.push('bad text not refused');
  await p.fill('#bk-in', '{"routines":{"morning":{}}}'); await p.click('[data-a="bk-in"]');
  if (!/読み込めませんでした/.test(await p.textContent('#bk-msg'))) errs.push('incomplete data not refused');
  // real text: first press describes it, second press replaces
  await p.fill('#bk-in', text); await p.click('[data-a="bk-in"]');
  if (!/シール 1 枚/.test(await p.textContent('#bk-msg'))) errs.push('preview: ' + await p.textContent('#bk-msg'));
  if ((await p.inputValue('#bk-in')) !== text) errs.push('pasted text lost on confirm step');
  if ((await state()) !== null) errs.push('replaced before confirmation');
  await p.screenshot({ path: `${out}/b-import.png`, fullPage: true });
  await p.click('[data-a="bk-in"]');
  if (!/読み込みました/.test(await p.textContent('#bk-msg'))) errs.push('no success message');
  const st = await state();
  if (!st || st.routines.morning.steps[0].label !== 'おトイレ' || Object.keys(st.log).length !== 1 || st.run !== null) errs.push('restored state wrong');
  await p.reload();
  if (!/ぜんぶで 1まい/.test(await p.textContent('#app'))) errs.push('stickers not restored after reload');

  // text exported before promises / extra stage existed still imports, with the gaps filled in
  await openParent();
  const old = JSON.stringify({ routines: { morning: { name: 'あさ', ico: '☀️', goal: '08:00', goalWord: 'しゅっぱつ', steps: [{ id: 'm3', icon: '🍚', label: 'ごはん', min: 20 }] }, evening: { name: 'よる', ico: '🌙', goal: '20:30', goalWord: 'おやすみ', steps: [{ id: 'e1', icon: '🛁', label: 'おふろ', min: 5 }] }, pickup: { name: 'おむかえ', ico: '🏫', goal: '', goalWord: 'もん', steps: [{ id: 'p1', icon: '👟', label: 'くつ', min: 2 }] } }, settings: { voice: false, sound: true }, avatar: '🐻', log: {}, stats: {}, junk: 1 });
  await p.fill('#bk-in', old); await p.click('[data-a="bk-in"]'); await p.click('[data-a="bk-in"]');
  const st2 = await state();
  if (!st2.routines.morning.extra || !st2.routines.pickup.promises || !st2.reward || st2.avatar !== '🐻' || 'junk' in st2 || !st2.routines.morning.steps[0].flex) errs.push('old export not filled in: ' + JSON.stringify(st2).slice(0, 200));

  await b.close(); console.log(errs.length ? 'FAIL\n' + errs.join('\n') : 'ALL OK'); process.exit(errs.length ? 1 : 0);
})();
