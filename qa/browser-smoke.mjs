import assert from 'node:assert/strict';
import { readFileSync, mkdirSync } from 'node:fs';
import http from 'node:http';
import { chromium } from 'playwright';

const files = {
  '/': 'index.html', '/index.html': 'index.html',
  '/qualifications.html': 'qualifications.html'
};
const server = http.createServer((req,res)=>{
  const path = files[new URL(req.url,'http://localhost').pathname];
  if (!path) {res.writeHead(404);res.end('Not found');return;}
  const body=readFileSync(new URL('../'+path,import.meta.url));
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
  res.end(body);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true});
const errors=[];
mkdirSync('qa-artifacts',{recursive:true});
try {
 for(const viewport of [
   {name:'desktop',width:1440,height:900},
   {name:'tablet',width:820,height:1180},
   {name:'mobile',width:390,height:844}
 ]) {
   const context=await browser.newContext({viewport:{width:viewport.width,height:viewport.height}});
   await context.addInitScript(()=>{try{localStorage.setItem('son-sscc-tour-v1',JSON.stringify(true))}catch{}});
   const page=await context.newPage();
   page.on('pageerror',e=>errors.push(viewport.name+': '+e.message));
   await page.goto(base+'/index.html',{waitUntil:'load'});
   assert.equal((await page.locator('#heroTotal').innerText()).trim(),'434');
   assert.ok((await page.locator('#cards article').count())>0,'Opportunity cards rendered');
   const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth);
   if (overflow>8) errors.push(viewport.name+': opportunity page horizontal overflow '+overflow+'px');
   if(viewport.name!=='tablet') await page.screenshot({path:'qa-artifacts/opportunities-'+viewport.name+'.png',fullPage:true});
   await page.locator('#q').fill('Macquarie University Ideas Challenge 2027');
   assert.ok((await page.locator('#cards h3').allTextContents()).some(t=>t.includes('Ideas Challenge')),'New opportunity is searchable');
   const bookmark=page.locator('#cards button[data-save]').first();
   await bookmark.click();
   assert.equal(await page.locator('#cards button[data-save]').first().getAttribute('aria-pressed'),'true');
   await page.goto(base+'/qualifications.html',{waitUntil:'load'});
   assert.ok((await page.locator('#qualCards article').count())>0,'Qualification cards rendered');
   await page.locator('#qualQuery').fill('Introduction to bookkeeping and accounting');
   assert.ok((await page.locator('#qualCards h3').allTextContents()).some(t=>t.includes('bookkeeping')),'New qualification is searchable');
   await page.locator('#qualQuery').fill('');
   const qOverflow=await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth);
   if(qOverflow>8) errors.push(viewport.name+': qualifications horizontal overflow '+qOverflow+'px');
   if(viewport.name!=='tablet') await page.screenshot({path:'qa-artifacts/qualifications-'+viewport.name+'.png',fullPage:true});
   if (viewport.name==='desktop') {
     await page.goto(base+'/index.html',{waitUntil:'load'});
     const tourOpen=page.locator('#tourOpen');
     if(await tourOpen.count()) {
       await tourOpen.click();
       assert.equal(await page.locator('#tour').isVisible(),true);
       await page.locator('#tourNext').click();
       await page.locator('#tourSkip').click();
       assert.equal(await page.locator('#tour').isVisible(),false);
     } else errors.push('Tour replay control not found');
   }
   await context.close();
 }
} finally {await browser.close();await new Promise(resolve=>server.close(resolve))}
if(errors.length){console.error(errors.join('\n'));process.exitCode=1}
else console.log('Browser smoke checks passed at desktop, tablet and mobile widths; screenshots saved.');
