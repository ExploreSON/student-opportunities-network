import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const html=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
export const entries=JSON.parse(html('index.html').split('const DATA = ')[1].split('],\n  HUBS = ')[0]+']');
export const courses=JSON.parse(html('qualifications.html').split('const QUALIFICATIONS = ')[1].split('\n];')[0]+']');
const label='Ongoing — no published closing date';
const text=(page,selector)=>page.locator(selector).textContent();
const count=async(page,selector)=>parseInt(await text(page,selector),10);
const active=(x,day)=>x.status==='open'&&(x.ongoingConfirmed||x.deadlineISO>=day)&&(!x.eventEndISO||x.eventEndISO>=day);

export async function counts(page) {
  const day=await page.evaluate(()=>new Date().toLocaleDateString('sv-SE'));
  const open=entries.filter(x=>active(x,day));
  assert.equal(await count(page,'#heroTotal'),entries.length);
  assert.equal(await count(page,'#heroCats'),new Set(entries.map(x=>x.category)).size);
  for(const id of ['#heroOpen','#openN','#count']) assert.equal(await count(page,id),open.length,id);
  assert.equal(await count(page,'#watchN'),entries.length-open.length);
  assert.equal(await count(page,'#heroHubs'),await page.locator('#hubs article').count());
  for(const level of ['district','state','national','international']) {
    assert.equal(await count(page,'[data-level="'+level+'"] b'),open.filter(x=>x.level===level).length,level);
  }
  const picks=await page.locator('#pickCards h3').allTextContents();
  assert(picks.length>0 && picks.every(title=>open.some(x=>x.title===title)));
  assert.ok(await page.locator('#pickCards .deadline-dot.teal').count());
  const urls=await page.locator('a[target="_blank"]').evaluateAll(els=>els.map(a=>[a.protocol,a.rel]));
  assert(urls.length && urls.every(([protocol,rel])=>protocol==='https:'&&rel==='noopener noreferrer'));
  assert.deepEqual(await page.evaluate(()=>[...new Set(DATA.map(x=>x.kind))].sort()),await page.evaluate(()=>[...document.querySelectorAll('#kind option')].slice(1).map(el=>el.value).sort()));
}

async function backup(page,qual) {
  const [btn,file,key,format,container,nav,reset]=qual?
    ['#qualExport','#qualFile','son-sscc-qualifications-saved-v1','SON-qualifications','#qualCards','#qualSavedNav','#qualReset']:
    ['#exportSaved','#savedFile','son-sscc-saved-v1','SON-shortlist','#cards','#savedNav','#clear'];
  const download=page.waitForEvent('download');
  await page.locator(btn).click();
  const path=await (await download).path();
  const payload=JSON.parse(readFileSync(path,'utf8'));
  assert.equal(payload.format,format);
  assert.equal(payload.ids.length,1);
  await page.reload();
  await page.locator(nav).click();
  const star=page.locator(container+' button[data-save]').first();
  assert.equal(await star.getAttribute('data-save'),payload.ids[0]);
  assert.equal(await star.getAttribute('aria-pressed'),'true');
  await star.click();
  assert.equal(await page.locator(container+' article').count(),0);
  await page.locator(file).setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{"format":"wrong","ids":[]}')});
  await page.waitForFunction(q=>document.querySelector(q).textContent.includes('valid SON'),qual?'#qualToast':'#toast');
  assert.deepEqual(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key),[]);
  await page.locator(file).setInputFiles(path);
  await star.waitFor();
  assert.equal(await star.getAttribute('aria-pressed'),'true');
  assert.deepEqual(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key),payload.ids);
  await page.locator(reset).click();
}
export async function opportunityControls(page) {
  await backup(page,false);
  await page.click('#next');
  assert.match(await text(page,'#pageLabel'),/^Page 2 /);
  await page.click('#prev');
  assert.match(await text(page,'#pageLabel'),/^Page 1 /);
  const local=page.locator('[data-level="district"]');
  await local.focus();
  await page.keyboard.press('Enter');
  assert.equal(await local.getAttribute('aria-pressed'),'true');
  assert(await local.evaluate(b=>document.activeElement===b));
  await page.selectOption('#category','Community & volunteering');
  await page.selectOption('#kind','Volunteering / participation');
  await page.selectOption('#cost','unknown');
  await page.fill('#q','youth hills');
  assert.equal(await count(page,'#count'),1);
  assert.equal(await text(page,'#cards h3'),'Hills Youth Army');
  assert.equal(await text(page,'#cards .deadline-line strong'),label);
  assert.equal(await page.locator('#cards .deadline-dot.teal').count(),1);
  await page.locator('#cards summary').focus();
  await page.keyboard.press('Space');
  assert(await page.locator('#cards details').evaluate(d=>d.open));
  await page.click('#cards [data-save]');
  assert(await page.locator('#cards details').evaluate(d=>d.open));
  await page.click('#savedNav');
  assert.equal(await page.locator('#cards .deadline-dot.teal').count(),1);
  await page.click('[data-mode=watch]');
  assert.equal(await page.locator('#cards .deadline-dot.teal').count(),0);
  await page.click('#clear');
  await page.fill('#q','__no_such_entry__');
  await page.click('#emptyReset');
  for (const sort of ['alpha','deadline','new']) {
    await page.selectOption('#sort',sort);
    const found=await page.locator('#cards [data-save]').evaluateAll(els=>els.map(el=>el.dataset.save));
    const expected=await page.evaluate(sort=>{
      const date=new Date().toLocaleDateString('sv-SE');
      const key=x=>sort==='deadline'?x.deadlineISO||'9999':x.added||'';
      return DATA.filter(x=>x.status==='open'&&(!x.deadlineISO||x.deadlineISO>=date)&&(!x.eventEndISO||x.eventEndISO>=date))
        .sort((a,b)=>(sort==='alpha'?0:key(a).localeCompare(key(b))*(sort==='new'?-1:1))||a.title.localeCompare(b.title))
        .slice(0,18).map(x=>x.id);
    },sort);
    assert.deepEqual(found,expected,sort);
  }
  await page.click('#clear');
  const quote=await text(page,'#dailyQuote');
  await page.click('#quoteNext');
  assert.notEqual(await text(page,'#dailyQuote'),quote);
  await page.selectOption('#year',{index:1});
  await page.fill('#interest','Drama');
  await page.fill('#feedbackText','Check this listing');
  for(const form of ['request','feedback']) {
    const selector='#'+form+'Form';
    await page.locator(selector+' button[type=submit], '+selector+' button:not([type])').first().click();
    const output=page.locator('#'+form+'Output');
    assert(await output.isVisible());
    assert((await output.inputValue()).includes(form==='request'?'Drama':'Check this listing'));
    await page.click('[data-copy="'+form+'Output"]');
    assert(await page.locator('[data-email="'+form+'Output"]').isVisible());
    await page.click(selector+' button[type=reset]');
    assert.equal(await output.isVisible(),false);
    assert.equal(await output.inputValue(),'');
  }
}
export async function courseControls(page) {
  assert.equal(await count(page,'#qualTotal'),courses.length);
  assert.equal(await count(page,'#qualFree'),courses.filter(x=>x.price==='free').length);
  assert.equal(await count(page,'#qualProviderN'),new Set(courses.map(x=>x.provider)).size);
  assert.equal(await count(page,'#qualCategories'),new Set(courses.map(x=>x.category)).size);
  await page.click('#qualNext');
  assert.match(await text(page,'#qualPageLabel'),/^Page 2 /);
  await page.click('#qualPrev');
  const item=courses.find(x=>x.id==='qual-ol-ai-fluency');
  for(const [field,value] of [['Category',item.category],['Delivery',item.delivery],['Type',item.type],['Cost',item.price]])
    await page.selectOption('#qual'+field,value);
  await page.fill('#qualQuery','AI fluency');
  assert.equal(await count(page,'#qualCount'),1);
  await page.click('#qualCards summary');
  await page.click('#qualCards [data-save]');
  assert(await page.locator('#qualCards details').evaluate(d=>d.open));
  assert.equal(await page.getAttribute('#qualCards a','href'),item.url);
  assert.equal(await page.getAttribute('#qualCards a','rel'),'noopener noreferrer');
  await backup(page,true);
  await page.fill('#qualQuery','NSW White Card');
  assert.equal(await page.getAttribute('#qualCards a','href'),'index.html#support');
  await page.fill('#qualQuery','__no_such_course__');
  await page.click('#qualEmptyReset');
  assert.equal(await count(page,'#qualCount'),courses.length);
}
export async function calendar(browser,base,errors) {
  const context=await browser.newContext({timezoneId:'Australia/Sydney'});
  const p=await context.newPage();
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(6000);
  await p.clock.install({time:new Date('2026-12-12T23:58:00+11:00')});
  await p.clock.pauseAt(new Date('2026-12-12T23:59:30+11:00'));
  await p.goto(base);
  assert(await p.isVisible('#tour'));
  await p.keyboard.press('Escape');
  assert(!await p.isVisible('#tour'));
  await counts(p);
  const samples=await p.evaluate(()=>{
    const x=DATA.find(x=>x.id==='1027');
    const base={...x,ongoingConfirmed:false,deadline:'Confirmed'};
    const cases=['2027-01-03','2027-01-02','2026-12-20','2026-12-19','2026-12-13','2026-12-12','2026-12-11'];
    return [
      cases.map(deadlineISO=>deadlineInfo({...base,deadlineISO}).colour),
      [x,base,{...x,status:'watch'},{...x,status:'upcoming'},{...x,eventEndISO:'2026-12-11'},
       {...base,deadlineISO:'2027-02-29'},{...x,checked:''},{...x,url:''},{...x,deadlineISO:'2027-02-01'}].map(statusOf),
      [costOf({cost:'No fee stated'}),costOf({cost:'Free to enter'}),costOf({cost:'A$10'}),costOf({cost:'Fee waiver'})]
    ];
  });
  assert.deepEqual(samples,[['green','orange','orange','red','red','red','grey'],
    ['ongoing','watch','watch','upcoming','archive','watch','watch','watch','watch'],['unknown','free','paid','funded']]);
  // Stay on a saved entry across midnight. Only the production interval updates the DOM.
  const x=entries.find(x=>x.id==='67');
  await p.fill('#q',x.title);
  await p.locator('#cards button[data-save]').first().evaluate(el=>el.click());
  await p.clock.fastForward(61000);
  assert.equal(await text(p,'#cards .deadline-line small'),'Closes today');
  await p.clock.fastForward(86400000);
  assert.equal(await count(p,'#count'),0);
  assert.equal(await count(p,'#heroOpen'),entries.filter(x=>active(x,'2026-12-14')).length);
  await p.locator('#savedNav').evaluate(el=>el.click());
  assert.equal(await text(p,'#cards .deadline-line small'),'Archived round');
  await p.locator('#clear').evaluate(el=>el.click());
  const colour=id=>p.locator('[data-save="'+id+'"]').evaluate(b=>{
    const dot=b.closest('article').querySelector('.deadline-dot');
    return [dot.className,getComputedStyle(dot).backgroundColor];
  });
  await p.fill('#q',entries.find(x=>x.id==='20').title);
  assert.deepEqual(await colour('20'),['deadline-dot green','rgb(35, 122, 67)']);
  await p.clock.fastForward(86400000);
  assert.deepEqual(await colour('20'),['deadline-dot orange','rgb(196, 91, 11)']);
  await p.clock.fastForward(14*86400000);
  assert.deepEqual(await colour('20'),['deadline-dot red','rgb(198, 40, 40)']);
  await p.clock.fastForward(17*86400000);
  assert.equal(await count(p,'#count'),0);
  await p.locator('[data-mode=watch]').evaluate(el=>el.click());
  assert.deepEqual(await colour('20'),['deadline-dot grey','rgb(119, 119, 139)']);
  for (const [id,hint] of [['17','Availability unconfirmed'],['1025','Upcoming round'],['act-yimo27','Archived round']]) {
    await p.fill('#q',entries.find(x=>x.id===id).title);
    assert.equal(await text(p,'#cards .deadline-line small'),hint);
  }
  await p.locator('#clear').evaluate(el=>el.click());
  assert.equal(await p.locator('#pickCards a[href="'+entries.find(x=>x.id==='75').url+'"]').count(),0);
  await counts(p);
  await context.close();
}
