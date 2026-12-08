// Speech: capture what is handed to the speech engine and check readings that the engine gets wrong.
const { chromium } = require('playwright');
const path = require('path');
const url = process.argv[3] || 'file://' + path.resolve(__dirname, '..', 'index.html');
(async () => {
  const b = await chromium.launch(); const errs = [];
  const ctx = await b.newContext({ viewport: { width: 400, height: 800 } });
  const p = await ctx.newPage(); p.setDefaultTimeout(6000); await p.addLocatorHandler(p.locator('.cel'), async o => { while (await o.isVisible()) await o.click(); }, { noWaitAfter: true }); // tap away the celebration
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  await p.addInitScript(() => {
    window.__said = [];
    window.SpeechSynthesisUtterance = function (t) { this.text = t; };
    Object.defineProperty(window, 'speechSynthesis', { value: { speak: u => window.__said.push(u.text), cancel() {}, getVoices: () => [] } });
  });
  await p.clock.install({ time: new Date('2026-12-03T19:00:00') });
  await p.goto(url);
  await p.click('[data-a="start"][data-k="evening"]');
  for (let g = 0; g < 40; g++) { const t = await p.$('[data-a="pickunit"], [data-a="x-no"], [data-a="stepdone"]'); if (!t) break; await t.click(); }
  const said = await p.evaluate(() => window.__said);
  if (!said.length) errs.push('nothing spoken');
  if (said.some(t => /はいる/.test(t))) errs.push('はいる still sent to the engine: ' + said.filter(t => /はいる/.test(t)).join(' / '));
  if (!said.some(t => /おふとんに入る/.test(t))) errs.push('bed step not spoken as 入る: ' + said.join(' / '));
  if (!/おふとんに はいる/.test(await p.evaluate(() => localStorage.getItem('junbi-v1')))) errs.push('label changed');
  await b.close(); console.log(errs.length ? 'FAIL\n' + errs.join('\n') : 'ALL OK'); process.exit(errs.length ? 1 : 0);
})();
