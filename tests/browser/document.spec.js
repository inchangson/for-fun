import { lockTitle, lockHint } from '../../site/src/lock-copy.js';
import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { encrypt } from '../../site/src/crypto.js';
const doc=JSON.parse(await readFile('.private/details.json','utf8'));
const password=(await readFile('.private/password.txt','utf8')).trim();
const privateStrings=[];
function collect(v){if(typeof v==='string' && v.length>=4)privateStrings.push(v);else if(Array.isArray(v))v.forEach(collect);else if(v&&typeof v==='object')Object.entries(v).filter(([k])=>k!=='id' && k!=='bytes').forEach(([,x])=>collect(x));}collect(doc);
async function locked(page){
 await expect(page.locator('img,.atlas')).toHaveCount(0);
 expect(await page.evaluate(()=>window.activeImages?.size ?? 0)).toBe(0);
 const text=await page.locator('body').textContent();
 expect(text.includes(password)).toBe(false);
 const remaining=text.replace(lockTitle,'').replace(lockHint,'');
 expect(privateStrings.some(v=>remaining.includes(v))).toBe(false);await expect(page.getByRole('switch')).toHaveAttribute('aria-checked','false');await expect(page.locator('.document')).toHaveCount(0);await expect(page.locator('a[href^="https:"]')).toHaveCount(0);}
async function open(page){await page.getByRole('switch').click();await page.getByLabel('비밀번호',{exact:true}).fill(password);await page.getByRole('button',{name:'열기 ↗',exact:true}).click();await expect(page.getByRole('switch')).toHaveAttribute('aria-checked','true');}
// Close before Playwright's failure snapshot capture; never attach decrypted DOM.
test.afterEach(async({page})=>{await page.close();});
test('locked shell, password failure, all navigation, OFF, reload and storage',async({page})=>{
 const errors=[];page.on('pageerror',()=>errors.push(true));await page.goto('/');await locked(page);
 await page.getByRole('switch').click();await page.getByLabel('비밀번호',{exact:true}).fill('wrong-password');await page.getByRole('button',{name:'열기 ↗',exact:true}).click();await expect(page.locator('#unlock-error')).not.toBeEmpty();await locked(page);await page.getByRole('button',{name:'닫기',exact:true}).click();
 await open(page);
 for(let i=0;i<doc.pages.length;i++){
  await page.locator('#navigation a').nth(i).click();
  await expect.poll(async()=>await page.locator('h1').textContent()===doc.pages[i].title).toBe(true);
  await expect(page.locator('#navigation [aria-current="page"]')).toHaveCount(1);
  expect(await page.title()).toBe('비공개 자료');
 }
 await page.goBack();await expect(page.locator('.document')).toHaveCount(1);
 expect(await page.evaluate(()=>localStorage.length+sessionStorage.length)).toBe(0);
 expect(await page.locator('#password').inputValue()==='').toBe(true);
 await page.getByRole('switch').click();await locked(page);await open(page);await page.reload();await locked(page);
 expect(errors.length).toBe(0);
});
test('pending unlock cancellation, lifecycle, malformed and modified envelopes',async({page})=>{
 await page.goto('/');let release;const gate=new Promise(r=>release=r);
 await page.route('**/private.enc.json',async r=>{await gate;await r.continue();});
 await page.getByRole('switch').click();await page.getByLabel('비밀번호',{exact:true}).fill(password);await page.getByRole('button',{name:'열기 ↗',exact:true}).click();await page.getByRole('button',{name:'닫기',exact:true}).click();release();await page.waitForTimeout(1200);await locked(page);
 await page.unroute('**/private.enc.json');await open(page);
 await page.evaluate(()=>dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true})));await locked(page);
 await open(page);await page.evaluate(()=>dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));await locked(page);
 const envelope=JSON.parse(await readFile('site/public/private.enc.json','utf8'));
 envelope.ciphertext=(envelope.ciphertext[0]==='A'?'B':'A')+envelope.ciphertext.slice(1);
 for(const body of [envelope,{version:9},await encrypt({version:1,pages:[]},password)]){
  await page.route('**/private.enc.json',r=>r.fulfill({contentType:'application/json',body:JSON.stringify(body)}));
  await page.getByRole('switch').click();await page.getByLabel('비밀번호',{exact:true}).fill(password);await page.getByRole('button',{name:'열기 ↗',exact:true}).click();await expect(page.locator('#unlock-error')).not.toBeEmpty();await locked(page);await page.getByRole('button',{name:'닫기',exact:true}).click();await page.unroute('**/private.enc.json');
 }
});
test('literal text rendering and no external requests before or after unlock',async({page})=>{
 const external=[];page.on('request',r=>{if(!r.url().startsWith('http://127.0.0.1:4173/'))external.push(true);});
 const fixture=structuredClone(doc);fixture.pages[0].intro='<img src=x onerror="window.injected=true">';
 const body=await encrypt(fixture,password);
 await page.route('**/private.enc.json',r=>r.fulfill({contentType:'application/json',body:JSON.stringify(body)}));
 await page.goto('/');await open(page);expect(await page.locator('.document img').evaluateAll(images=>images.every(img=>img.src.startsWith('blob:')))).toBe(true);expect(await page.evaluate(()=>window.injected===undefined)).toBe(true);expect(await page.locator('.document').textContent().then(x=>x.includes('<img src=x'))).toBe(true);expect(external.length).toBe(0);
});
test('mobile layout, keyboard dialog and opaque routes',async({page})=>{
 await page.goto('/');await page.getByRole('switch').focus();await page.keyboard.press('Enter');await expect(page.locator('#password')).toBeFocused();await page.keyboard.press('Escape');await locked(page);
 for(const width of [1440,768,390,320]){
  await page.setViewportSize({width,height:900});await page.goto('/');await locked(page);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);await open(page);
  for(let i=0;i<doc.pages.length;i++){await page.locator('#navigation a').nth(i).click();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);expect(/^#\/[a-f0-9]{32}$/.test(new URL(page.url()).hash)).toBe(true);}
 }
});
test('static subpath build, unlock and private-source exclusion',async({page})=>{
 const server=createServer(async(req,res)=>{try{const requested=decodeURIComponent(new URL(req.url,'http://localhost').pathname);if(!requested.startsWith('/for-fun/')){res.writeHead(404).end();return;}const file=path.resolve('dist',requested.slice('/for-fun/'.length)||'index.html');if(!file.startsWith(path.resolve('dist')+path.sep)){res.writeHead(403).end();return;}const body=await readFile(file);res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'})[path.extname(file)]||'application/octet-stream');res.end(body);}catch{res.writeHead(404).end();}});
 await new Promise(resolve=>server.listen(4175,'127.0.0.1',resolve));
 try{await page.goto('http://127.0.0.1:4175/for-fun/');await locked(page);await open(page);await page.locator('#navigation a').nth(doc.pages.length-1).click();await expect(page.locator('.document')).toHaveCount(1);await page.reload();await locked(page);for(const p of ['.private/details.json','.private/password.txt','src/trip.json'])expect((await page.request.get('http://127.0.0.1:4175/for-fun/'+p)).status()).toBe(404);}finally{await new Promise(r=>server.close(r));}
});

test('chapters, stops, filtered directory and return links',async({page})=>{
 await page.goto('/');await open(page);
 const days=doc.pages.filter(p=>p.layout==='timeline');
 await expect(page.locator('.chapter')).toHaveCount(days.length);
 for(const [index,day] of days.entries()){
  await page.locator('.chapter').nth(index).click();
  const items=day.sections.flatMap(s=>s.items);
  await expect(page.locator('.timeline .card')).toHaveCount(items.length);
  for(const [i,item] of items.entries()){
   const card=page.locator('.timeline .card').nth(i);
   await expect(card.locator('.summary-lines p')).toHaveCount(item.lines.length);
   await expect(card.locator('.source-link')).toHaveCount(item.links.length);
   for(const [j,ref] of (item.refs||[]).entries()){
    await card.locator('.related-link').nth(j).click();
    const selected=page.locator('.selected');
    await expect.poll(async()=>await selected.getAttribute('id')===ref.target).toBe(true);
    await page.locator('.filters select').selectOption({index:1});
    expect(await page.locator('.mapping .card:visible').count()>0).toBe(true);
    await page.locator('.filters select').selectOption({index:0});
    await page.locator('.filters input').fill('no-match-000');
    await expect(page.locator('.mapping .card:visible')).toHaveCount(0);
    await page.locator('.filters input').clear();
    await selected.locator('.related-link').click();
    await expect.poll(async()=>await selected.getAttribute('id')===item.id).toBe(true);
    await expect(selected).toBeInViewport();
   }
  }
  await page.locator('#navigation a').first().click();
 }
 await page.getByRole('switch').click();await locked(page);
});

test('private images decode locally and map URLs expire on navigation and lock',async({page})=>{
 const requests=[];
 page.on('request',r=>{
  const url=new URL(r.url());
  if(url.protocol!=='blob:' && url.origin!=='http://127.0.0.1:4173') requests.push(true);
 });
 await page.addInitScript(()=>{
  const create=URL.createObjectURL.bind(URL),revoke=URL.revokeObjectURL.bind(URL);
  window.activeImages=new Set();
  URL.createObjectURL=blob=>{
   const url=create(blob);
   window.activeImages.add(url);
   return url;
  };
  URL.revokeObjectURL=url=>{window.activeImages.delete(url);revoke(url);};
 });
 await page.goto('/');await locked(page);await open(page);
 for(const [index,section] of doc.pages.entries()){
  await page.locator('#navigation a').nth(index).click();
  await expect.poll(()=>page.locator('h1').evaluate((el,title)=>el.textContent===title,section.title)).toBe(true);
  const photos=section.sections.flatMap(s=>s.items).filter(i=>i.photo).length;
  const count=Number(!!section.photo)+photos+(section.maps?.length||0)+
    (index===0?doc.pages.filter(p=>p.layout==='timeline'&&p.photo).length:0);
  await expect(page.locator('img')).toHaveCount(count);
  expect(await page.evaluate(async()=>{
   try {
    await Promise.all(Array.from(document.images,img=>img.decode()));
    return [...document.images].every(img=>img.naturalWidth && window.activeImages.has(img.src)) &&
     new Set(Array.from(document.images,img=>img.src)).size===window.activeImages.size;
   } catch {return false;}
  })).toBe(true);
  if(section.photo){
   await page.locator('.credits summary').click();
   expect(await page.locator('.credits a').evaluateAll(links=>links.every(l=>l.protocol==='https:'&&l.rel.includes('noreferrer')))).toBe(true);
  }
  for(const button of await page.locator('.map-preview').all()){
   await button.click();
   await expect(page.locator('.atlas img')).toBeVisible();
   await page.locator('.atlas-tools button').first().click();
   await expect(page.locator('.atlas-view.large')).toHaveCount(1);
   await page.keyboard.press('Escape');
   await expect(page.locator('.atlas')).toHaveCount(0);
  }
 }
 const target=doc.pages.findIndex(p=>p.maps?.length);
 if(target>=0){
  await page.setViewportSize({width:320,height:700});
  await page.locator('#navigation a').nth(target).click();
  await page.locator('.map-preview').first().click();
  expect(await page.evaluate(()=>document.querySelector('.atlas').scrollWidth<=innerWidth)).toBe(true);
  await page.locator('.atlas-tools button').nth(1).click();
  await locked(page);
 }
 expect(requests.length).toBe(0);
});

test('image decode errors preserve the article and navigation',async({page})=>{
 await page.addInitScript(()=>{URL.createObjectURL=()=> 'data:image/webp;base64,AA==';});
 await page.goto('/');await open(page);
 await expect(page.locator('.document img')).toHaveCount(0);
 await expect(page.locator('.document h1')).toBeVisible();
 await page.locator('#navigation a').last().click();
 await expect(page.locator('.document img')).toHaveCount(0);
 await page.getByRole('switch').click();await locked(page);
});
