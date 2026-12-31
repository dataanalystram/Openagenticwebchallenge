import puppeteer from 'puppeteer-core';
const out = process.argv[2];
const px = process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY;
const u = new URL(px);
const b = await puppeteer.launch({executablePath:'/workspace/work/chromelibs/chrome.sh', headless:'new',
  args:['--no-sandbox',`--proxy-server=${u.protocol}//${u.host}`,'--ignore-certificate-errors','--window-size=1280,720']});
const p = await b.newPage();
if (u.username) await p.authenticate({username:decodeURIComponent(u.username),password:decodeURIComponent(u.password)});
await p.setViewport({width:1280,height:720});
const sleep = ms => new Promise(r=>setTimeout(r,ms));
await p.goto('https://openlist.somarajuramprasadie.workers.dev/', {waitUntil:'networkidle2', timeout:60000});
await p.waitForSelector('#ns-input', {timeout:30000});
// set the key before recording (placeholder; the real key is added on the wire)
await p.evaluate(() => {
  const k = document.querySelector('#ns-key');
  k.value = 'otk_v1_eu_' + 'a'.repeat(32);
  k.dispatchEvent(new Event('input', {bubbles:true}));
  k.dispatchEvent(new Event('change', {bubbles:true}));
  document.querySelector('#ns-apply').click();
});
await sleep(4000);
await p.waitForSelector('#ns-msgs', {timeout:30000});
await sleep(1500);
await p.evaluate(() => { const d=[...document.querySelectorAll('details')].find(x=>x.querySelector('#ns-key')); if (d) d.open=false;
  (document.querySelector('#ns-msgs')||document.querySelector('#ns-input')).scrollIntoView({block:'center'}); window.scrollBy(0,-120); });
await sleep(800);
const rec = await p.screencast({path: out});
await sleep(1500);
await p.click('#ns-input');
await p.type('#ns-input', 'I have a medical card and live in Limerick, Eircode V94. Which GPs can take me?', {delay:35});
await sleep(600);
await p.click('#ns-send');
const t0 = Date.now(); let lastAct = Date.now(); let allowed = 0;
while (Date.now() - t0 < 170000) {
  await sleep(1000);
  const btn = await p.$('.ns-consent-actions button[data-d="allow"]');
  if (btn) { await sleep(1200); await btn.click().catch(()=>{}); allowed++; lastAct = Date.now(); continue; }
  const st = await p.evaluate(() => ({busy: document.querySelector('#ns-status')?.classList.contains('busy'),
     n: document.querySelectorAll('#ns-msgs .ns-msg').length, txt: document.querySelector('#ns-status-text')?.textContent||''}));
  await p.evaluate(() => { const m=document.querySelector('#ns-msgs'); m.scrollTop=m.scrollHeight; });
  if (st.busy) lastAct = Date.now();
  if (!st.busy && Date.now() - lastAct > 7000 && allowed > 0) break;
  if (!st.busy && Date.now() - lastAct > 25000) break;
}
await sleep(3000);
await rec.stop();
const final = await p.evaluate(() => [...document.querySelectorAll('#ns-msgs .ns-msg')].map(e=>e.innerText.slice(0,300)).join('\n---\n'));
console.log('allowed', allowed, 'secs', Math.round((Date.now()-t0)/1000));
console.log(final.slice(-2500));
await p.screenshot({path: out.replace(/\.webm$/,'-end.png')});
await b.close();
