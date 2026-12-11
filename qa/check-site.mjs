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
for(const id of ['1019','1020','v383','64','v13-harmony-song','school-mq-ideas-2027','school-harmony-film-2027','school-anzac-awards-2027'])
  if(!op.some(x=>x.id===id)) errors.push('Missing verified listing '+id);
for(const x of op) if(x.status==='open'&&x.deadlineISO&&x.deadlineISO<new Date().toISOString().slice(0,10))
  warnings.push(x.id+': source status still open; client date logic must archive');
console.log('Opportunities:',op.length,'Qualifications:',quals.length,'Past-dated source statuses:',warnings.length);
if (warnings.length) console.log('Sample dates requiring organiser review:',warnings.slice(0,10).join(', '));
if(errors.length) {console.error(errors.join('\n')); process.exitCode=1;} else console.log('Static smoke checks passed.');
