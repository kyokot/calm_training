// Account backup: with a stand-in for the platform's db and user capabilities, the state survives the
// browser storage being wiped (as the Claude app can do on restart), logs from two devices merge, and
// nothing is pushed over the account before it has been read.
const { chromium } = require('playwright');
const path = require('path');
const out = process.argv[2] || require('os').tmpdir();
const url = process.argv[3] || 'file://' + path.resolve(__dirname, '..', 'index.html');
// The stand-in keeps its documents under a localStorage key the app never touches, so wiping the app's
// key leaves the "account" intact. `mockFail` makes the first read come back unconfirmed.
const MOCK = () => {
  const K = '__mockdb';
  const all = () => JSON.parse(localStorage.getItem(K) || '{}');
  const put = (p, b) => { const a = all(); a[p] = b; localStorage.setItem(K, JSON.stringify(a)); window.__writes = (window.__writes || 0) + 1; };
  let reads = 0;
  const db = {
    collection: c => ({
      get: async () => {
        reads++;
        if (localStorage.getItem('__mockCacheFirst') && reads === 1) return { docs: [], size: 0, empty: true, metadata: { fromCache: true, hasPendingWrites: false } };
        const a = all(), docs = Object.keys(a).filter(p => p.startsWith(c + '/')).map(p => ({ id: p.slice(c.length + 1), exists: true, data: () => a[p], metadata: { fromCache: false } }));
        return { docs, size: docs.length, empty: !docs.length, metadata: { fromCache: false, hasPendingWrites: false } };
      },
      doc: id => ({ set: async b => put(c + '/' + id, JSON.parse(JSON.stringify(b))) })
    })
  };
  const user = { id: async () => 'viewer-1' };
  window.claude = { use: name => new Promise(r => setTimeout(() => r(name === 'db' ? db : name === 'user' ? user : null), 50)) };
};
(async () => {
  const b = await chromium.launch(); const errs = [];
  const ctx = await b.newContext({ viewport: { width: 400, height: 800 } });
  await ctx.addInitScript(MOCK);
  const page = async () => {
    const p = await ctx.newPage(); p.setDefaultTimeout(8000);
    p.on('pageerror', e => errs.push('pageerror: ' + e.message));
    await p.addLocatorHandler(p.locator('.cel'), async o => { while (await o.isVisible()) await o.click(); }, { noWaitAfter: true });
    await p.clock.install({ time: new Date('2026-12-09T07:00:00') });
    await p.goto(url); await p.waitForTimeout(300);
    return p;
  };
  const account = p => p.evaluate(() => JSON.parse(localStorage.getItem('__mockdb') || '{}'));
  const finish = async (p, k) => {
    await p.click(`[data-a="start"][data-k="${k}"]`);
    if (await p.$('[data-p="0"]')) await p.click('[data-p="0"]');
    for (let g = 0; g < 40; g++) { const t = await p.$('[data-a="w-skip"], [data-a="w-ready"], [data-a="pickunit"], [data-a="x-no"], [data-a="stepdone"]'); if (!t) break; await t.click(); }
    await p.click('[data-f="2"]'); await p.click('[data-a="help"][data-v="0"]'); await p.click('[data-a="home"]');
  };

  // 1. a fresh visit pushes nothing until something happens
  let p = await page();
  if (Object.keys(await account(p)).length) errs.push('pushed starter data on load');
  // 2. finish two routines and pick a companion: the account gets main + this month's log
  await finish(p, 'morning'); await finish(p, 'evening'); await finish(p, 'pickup');
  await p.click('[data-a="stickers"]'); await p.click('details[data-acc="av"] > summary'); await p.click('[data-a="avatar"][data-v="🐻"]');
  await p.clock.fastForward(2000); await p.waitForTimeout(200);
  let acc = await account(p);
  if (!acc['data/users/viewer-1/main'] || !acc['data/users/viewer-1/log-2026-12']) errs.push('account docs: ' + Object.keys(acc));
  const stickers = await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('junbi-v1')); return JSON.stringify(Object.values(s.log)[0]); });
  // the parent screen says where it is saved
  await p.click('[data-a="home"]');
  const g = await p.$('#parent-gate'); await g.scrollIntoViewIfNeeded(); const bb = await g.boundingBox();
  await p.mouse.move(bb.x + 20, bb.y + 20); await p.mouse.down(); await p.clock.fastForward(1500); await p.mouse.up();
  if (!/アカウントにも保存しています/.test(await p.textContent('#sync-st'))) errs.push('status: ' + await p.textContent('#sync-st'));
  await p.screenshot({ path: `${out}/y-parent.png`, fullPage: true });
  await p.close();

  // 3. the app restarts with its browser storage wiped: everything comes back from the account
  p = await page();
  await p.evaluate(() => localStorage.removeItem('junbi-v1')); await p.reload(); await p.waitForTimeout(500);
  const back = await p.evaluate(() => JSON.parse(localStorage.getItem('junbi-v1') || 'null'));
  if (!back || back.avatar !== '🐻' || JSON.stringify(Object.values(back.log)[0]) !== stickers) errs.push('not restored: ' + JSON.stringify(back && { avatar: back.avatar, log: back.log }).slice(0, 300));
  if (!/ぜんぶで 3まい/.test(await p.textContent('#app'))) errs.push('home after restore: ' + (await p.textContent('#app')).slice(0, 100));
  await p.close();

  // 4. another device with its own older log: days are merged, never dropped
  p = await page();
  await p.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('junbi-v1'));
    s.log = { '2026-11-30': { pickup: { onTime: true, at: 1, total: 60, st: ['🦖'] } } }; s.savedAt = 1; s.avatar = '🦊';
    localStorage.setItem('junbi-v1', JSON.stringify(s));
  });
  await p.reload(); await p.clock.fastForward(2000); await p.waitForTimeout(300);
  const merged = await p.evaluate(() => JSON.parse(localStorage.getItem('junbi-v1')));
  if (!merged.log['2026-11-30'] || !merged.log['2026-12-09'] || merged.avatar !== '🐻') errs.push('merge: ' + JSON.stringify({ days: Object.keys(merged.log), avatar: merged.avatar }));
  acc = await account(p);
  if (!acc['data/users/viewer-1/log-2026-11']) errs.push('merged month not pushed back');
  await p.close();

  // 5. an unconfirmed first read: nothing is pushed over the account, and the data still comes back
  p = await page();
  await p.evaluate(() => { localStorage.setItem('__mockCacheFirst', '1'); localStorage.removeItem('junbi-v1'); window.__writes = 0; });
  await p.reload(); await p.waitForTimeout(300);
  await p.click('[data-a="stickers"]'); await p.click('[data-a="home"]'); // a harmless tap before the account answers
  if (await p.evaluate(() => window.__writes || 0)) errs.push('wrote before the account was read');
  await p.clock.fastForward(16000); await p.waitForTimeout(500);
  const later = await p.evaluate(() => JSON.parse(localStorage.getItem('junbi-v1') || 'null'));
  if (!later || Object.keys(later.log).length !== 2) errs.push('retry did not restore: ' + JSON.stringify(later && Object.keys(later.log)));
  await p.close();

  await b.close(); console.log(errs.length ? 'FAIL\n' + errs.join('\n') : 'ALL OK'); process.exit(errs.length ? 1 : 0);
})();
