import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';

const pages = {};
for (const name of ['index.html','qualifications.html']) {
  pages[name] = readFileSync(new URL('../' + name, import.meta.url), 'utf8');
}
const errors = [], warnings = [];
for (const [name,s] of Object.entries(pages)) {
  if (!s.toLowerCase().startsWith('<!doctype html>')) errors.push(name + ': missing doctype');
  if (!s.includes('content="noindex, nofollow"')) errors.push(name + ': school link-only indexing policy missing');
  const html=s.split('<script>')[0];
  if (/Website v1\.3|Qualifications edition: 2 December 2026|Opportunity edition: 2 December 2026|opportunity edition • Website v1\.3/i.test(html)) errors.push(name + ': edition metadata still shown');
  const ids=[...s.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
  if (new Set(ids).size!==ids.length) errors.push(name + ': duplicate element IDs');
  for (const m of s.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)) {
    if (!m[1].trim()) continue;
    try {new Script(m[1], {filename:name});} catch(e) {errors.push(name + ': invalid JS ' + e.message);}
  }
  for (const m of s.matchAll(/\$\('([^']+)'\)/g)) if (!ids.includes(m[1])) errors.push(name + ': missing selector ' + m[1]);
  for (const m of html.matchAll(/\bhref="([^"]+)"/g)) {
    const href=m[1];
    if (!href.startsWith('#')&&!/^(index|qualifications)\.html(?:#|$)/.test(href)) continue;
    const parts=href.split('#');
    if (!parts[1]) continue;
    const target=pages[parts[0]||name];
    if (!target||!target.includes('id="'+parts[1]+'"')) errors.push(name + ': broken anchor ' + href);
  }
}
const s=pages['index.html'],q=pages['qualifications.html'];
const oi=s.indexOf('const DATA = ')+13;
const op=JSON.parse(s.slice(oi,s.indexOf('],\n  HUBS = ',oi)+1));
const qi=q.indexOf('const QUALIFICATIONS = ')+23;
const quals=JSON.parse(q.slice(qi,q.indexOf('\n];',qi)+2));
for(const [name,list] of [['opportunities',op],['qualifications',quals]]) {
  if(new Set(list.map(x=>x.id)).size!==list.length) errors.push(name+': duplicate listing IDs');
  for(const x of list) {
    if(!x.id||!x.title) errors.push(name+': missing required fields');
    if(x.url&&!/^https?:\/\//.test(x.url)) errors.push(name+': invalid link in '+x.id);
  }
}
// Fail closed for ambiguous applications, broken calendar data and unsafe links.
const hubs = JSON.parse(s.split('],\n  HUBS = ')[1].split('];')[0]+']');
const validDay = value => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value+'T00:00:00Z');
  return Number.isFinite(+d) && d.toISOString().slice(0,10)===value;
};
function safeURL(value) {
  try {
    const url = new URL(value);
    return url.protocol==='https:' && url.hostname.includes('.') &&
      !url.username && !url.password && !url.port &&
      !/[\s<>"\\]/.test(value) && !/^(localhost|127\.|0\.|10\.|192\.168\.|169\.254\.)/.test(url.hostname) &&
      ![...url.searchParams.keys()].some(k=>/^(utm_|trk$|access_token$|password$)/i.test(k));
  } catch { return false; }
}
assert(!validDay('2027-02-29') && validDay('2028-02-29'));
for(const u of ['javascript:alert(1)','//host','http://example.com','https://user:pass@example.com','https://127.0.0.1']) assert(!safeURL(u));
for (const [name,body] of Object.entries(pages)) {
  const head=body.split('</head>')[0];
  assert.match(head,/<meta name="robots" content="noindex, nofollow">/);
  assert.match(head,/<meta name="referrer" content="no-referrer">/);
  assert.doesNotMatch(body,/<(?:script|iframe|img)\b[^>]*\bsrc=["'](?:https?:)?\/\//i,name);
  assert.doesNotMatch(body,/mailto:[^?]|[\w.-]+@[\w.-]+\.[a-z]{2,}/i,name);
  for(const m of body.matchAll(/<a\b[^>]+target="_blank"[^>]*>/g))
    assert.match(m[0],/rel="noopener noreferrer"/);
}
function required(x,keys) {
  for (const key of keys) assert(typeof x[key]==='string'&&x[key].trim(),x.id+' missing '+key);
  assert.match(x.id,/^[a-z0-9-]{1,200}$/);
  if (x.url) assert(safeURL(x.url),x.id+' unsafe URL');
}
for (const list of [op,quals]) {
  const normalized=list.map(x=>x.title.toLowerCase().replace(/\s+/g,' ').trim());
  assert.equal(normalized.length,new Set(normalized).size,'duplicate title');
}
for(const [title,,url] of hubs) assert(safeURL(url),title+' unsafe URL');
for(const x of op) {
  required(x,['id','title','level','category','kind','status','source','description','who','cost','deadline','origin']);
  assert(['district','state','national','international'].includes(x.level),x.id);
  assert(['open','watch','archive','upcoming'].includes(x.status),x.id);
  for (const field of ['deadlineISO','eventEndISO','checked','added'])
    if (x[field]) assert(validDay(x[field]),x.id+' invalid '+field);
  if (!x.url) assert(x.status!=='open'&&x.review,x.id+' missing source explanation');
  if (x.ongoingConfirmed) {
    assert.equal(x.status,'open');
    assert.equal(x.ongoingConfirmed,true);
    assert.equal(x.deadlineISO,'');
    assert.equal(x.deadline,'Ongoing — no published closing date');
  }
  if (x.status==='open') {
    required(x,['checked','url']);
    assert(x.ongoingConfirmed||validDay(x.deadlineISO),x.id+' needs participation evidence or a date');
    if (!x.ongoingConfirmed) assert(!/not stated|not published|not confirmed|cutoff date used for archiving|ongoing|check organiser/i.test(x.deadline),x.id);
    if (x.eventEndISO) assert(x.eventEndISO>=x.checked,x.id+' ended before review');
  }
}
for (const x of quals) {
  required(x,['id','title','provider','category','description','duration','delivery','award','type','availability','eligibility','cost','relevance','checked']);
  assert(['paid','unknown','free'].includes(x.price));
  assert.equal(typeof x.staffOnly,'boolean');
  assert(x.url||x.staffOnly,x.id+' missing URL');
  assert(Number.isFinite(Date.parse(x.checked)),x.id+' invalid check date');
  if (x.provider.includes('OpenLearn')&&!x.staffOnly) {
    assert.match(x.eligibility,/13\+/);
    assert.match(x.award,/No academic credit/);
  }
}

for(const id of ['1019','1020','v383','64','v13-harmony-song','school-mq-ideas-2027','school-harmony-film-2027','school-anzac-awards-2027'])
  if(!op.some(x=>x.id===id)) errors.push('Missing verified listing '+id);
for(const x of op) if(x.status==='open'&&x.deadlineISO&&x.deadlineISO<new Date().toISOString().slice(0,10))
  warnings.push(x.id+': source status still open; client date logic must archive');
console.log('Opportunities:',op.length,'Qualifications:',quals.length,'Past-dated source statuses:',warnings.length);
if (warnings.length) console.log('Sample dates requiring organiser review:',warnings.slice(0,10).join(', '));
if(errors.length) {console.error(errors.join('\n')); process.exitCode=1;} else console.log('Static smoke checks passed.');
