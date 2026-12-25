// Run with node --test tests/schedules.cjs. Use the frozen holiday feed so dates stay reproducible.
const {test}=require('node:test'), assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm')
const feed=require('./holiday.json'),trips=require('./holiday-trips.json')
const script=['schedule','app'].map(n=>fs.readFileSync('dist/'+n+'.js','utf8')).join('\n').split('init().catch')[0]
function setup(){
 const el={},document={addEventListener(){},getElementById(id){return el[id]??={classList:{toggle(){}}}}}
 const c={document,journey:()=>({}),setInterval(){},fetch:async()=>{throw Error('offline')},AbortSignal}
 vm.runInNewContext(script.replace('const today=local().slice(0,10)',"const today='2026-12-24'")+'\n;globalThis.setup=(f,t)=>{data=normalize(f);trips=t};globalThis.report=health;render=()=>{};stamp=()=>"2026-12-24 20:00"',c)
 c.setup(feed,structuredClone(trips))
 return c
}
const app=setup()
const at=(date,name)=>app.sessions(date).filter(x=>x.f.name.startsWith(name))
for(const [date,arena,first] of [['2026-12-27','Howard Darwin',13],['2026-12-28','Bernard Grandmaître',13],['2026-12-29','Jack Charron',12],['2027-01-02','Osgoode',12],['2026-12-29','Bell Centennial',14],['2026-12-31','Manotick',13]]){
 test(arena+' holiday pair',()=>{
  const rows=at(date,arena)
  for(const [i,kind] of ['Family','Public'].entries())assert.equal(rows.filter(r=>r.kind===kind&&r.start===first+i+':00'&&r.end===first+i+':50').length,1)
 })
}
test('Boxing Day closures preserve Ray Friel special',()=>{
 const rows=app.sessions('2026-12-26');assert.equal(rows.length,1);assert.match(rows[0].f.name,/Ray Friel/);assert.equal(rows[0].end,'13:00')
})
test('Christmas uncertainty separated',()=>{assert(at('2026-12-25','Fred Barrett')[0].uncertain);assert(!app.sessions('2026-12-25').some(r=>!r.uncertain))})
test('cancellation only affects the intended Tuesday',()=>{assert.equal(at('2026-12-29','Nepean Sportsplex').length,0);assert.equal(at('2027-01-05','Nepean Sportsplex').length,1)})
test('weekday construction leaves weekend skates',()=>{assert.equal(at('2027-01-02','Tom Brown').length,2);assert(!at('2027-01-07','J.A. Dulude').some(r=>r.start==='12:00'))})
test('winter break replaces weekly listings',()=>assert.equal(at('2026-12-27','Canterbury').length,0))
test('duplicate entry rules require verification',()=>assert(at('2027-01-02','Bernard Grandmaître')[0].conflict))
test('21-day comparison, no duplicate slots or adult or outdoor activities',()=>{
 let n=0
 for(let i=1;i<=21;i++){
  const rows=app.sessions(app.plus(i,'2026-12-24')).filter(r=>!r.uncertain)
  const seen=new Set()
  for(const r of rows){
   assert(['Family','Public'].includes(r.kind));assert(!/Tubman/.test(r.f.name));assert(r.start<r.end)
   const k=r.f.name+r.start;assert(!seen.has(k),k);seen.add(k);n++
  }
 }
 assert.equal(n,280)
})
const csv='Example Sensplex - Public Skating Schedule,,,\nUPDATED:,8-Dec-26,,AGE RESTRICTION: None\nDate,Rink,Duration,Event Time\n3-Jan-27,NO PUBLIC SKATING,,\n4-Jan-27,A,1,1:00 PM - 1:50 PM'
test('Sensplex cancellation and 12-hour clock',()=>{const s=app.readSheet(csv,'Example Sensplex');assert.equal(s.times.length,1);assert.equal(s.times[0].join('/'),'2027-01-04/13:00/13:50')})
test('changed age restriction rejected',()=>assert.throws(()=>app.readSheet(csv.replace('None','18+'),'Example Sensplex')))
test('invalid dates and malformed pages rejected',()=>{assert.throws(()=>app.readSheet(csv.replace('4-Jan','31-Feb'),'Example Sensplex'));assert.throws(()=>app.readSheet('<html/>','Example Sensplex'));assert.throws(()=>app.cityReport({...feed,activity:[]}))})
test('all four feeds offline preserve schedules and show warnings',async()=>{
 const c=setup();c.startRefresh(feed);await new Promise(resolve=>setImmediate(resolve))
 assert.equal(c.report.size,4);assert([...c.report.values()].every(r=>r.warning));assert.equal(c.sessions('2026-12-27').length,29)
 assert(c.sessions('2027-01-03').some(r=>r.f.name==='Cavanagh Sensplex'))
})
test('Canterbury community centre closure leaves arena holiday skates intact',()=>{
 for(const date of ['2026-12-28','2026-12-30'])assert(at(date,'Canterbury').some(x=>x.start==='12:00'))
})
test('paragraph cancellation only removes the named session type',()=>{
 const actions=app.notices('<p>January 4, 2027, family skating cancelled</p>','2026-12-24')
 const row={actions,f:{name:'Example'},kind:'Family'}
 assert(app.excluded(row,'2027-01-04'));assert(!app.excluded({...row,kind:'Public'},'2027-01-04'))
})
test('range spanning new year with punctuation',()=>{
 const dates=app.noticeDates('Sunday, December 20, to Sunday, January 3','2026-12-24')
 assert.equal(dates.length,15);assert.equal(dates.at(-1),'2027-01-03')
})
test('feed changes flag missing and stale facilities by name',()=>{
 const report=app.cityReport(feed)
 const issues=app.problems({...report,rows:[{f:{name:'Old arena',scrapedAt:'2026-12-18'},a:{endDate:'2027-01-01'}}]},new Map([['lost',{name:'Lost rink'}]]))
 assert(issues.includes('Lost rink missing'));assert(issues.some(x=>x.startsWith('Old arena last updated')))
})
test('bad weekday and date formats rejected',()=>{
 for(const field of ['weekday','endDate']){
  const d=structuredClone(feed)
  d.activity.forEach(a=>a[field]='changed')
  assert.throws(()=>app.cityReport(d))
 }
})
test('packaged feed and compacted copy agree on listed sessions',()=>{
 const d=require('../dist/snapshot.json'),report=app.cityReport(d)
 assert.equal(report.rows.length,app.cityReport(app.compact(d,report)).rows.length)
})
