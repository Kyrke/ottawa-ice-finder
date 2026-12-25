const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test')
const p={TextEncoder,URLSearchParams}
vm.runInNewContext(fs.readFileSync('dist/planner.js','utf8'),p)
const rink={kind:'Family',start:'15:00',end:'15:50',min:10,f:{name:'Centre de loisirs, Léonard',address:'101 Main St, Ottawa ON',url:'https://ottawa.ca/'}}
const run=(t,r=rink)=>p.evaluateTrip(r,p.minutes(t),10,10,30,30)
test('arrive partway with exactly 30 minutes remaining',()=>assert.equal(run('14:50').available,30))
test('reject 29 remaining',()=>assert.equal(run('14:51'),null))
test('join underway after short trip',()=>assert.equal(p.evaluateTrip(rink,901,0,0,30,0).available,39))
test('no guessed travel time',()=>assert.equal(run('14:30',{...rink,min:undefined}),null))
test('limit additional wait, calculate latest departure',()=>{assert.equal(run('13:59'),null);assert.equal(p.hhmm(run('14:00').leave),'14:40')})
test('Ottawa time across seasons and date boundaries',()=>{assert.equal(p.utcTime('2026-12-27','20:00'),'20261228T010000Z');assert.equal(p.utcTime('2027-07-11','15:00'),'20270711T190000Z');assert.equal(p.utcTime('2027-03-14','09:00'),'20270314T130000Z')})
test('iCalendar escaping, folding, stable ID and full session',()=>{
 const r={...rink,f:{...rink.f,name:'Léonard, très long '.repeat(8)}}
 const s=p.calendarText(r,'2026-12-27'),lines=s.split('\r\n')
 assert(lines.every(l=>Buffer.byteLength(l)<=75));assert(s.includes('DTSTART:20261227T200000Z'));assert(s.includes('DTEND:20261227T205000Z'))
 assert(s.includes('Léonard\\,'));assert.equal(lines.find(l=>l.startsWith('UID:')),p.calendarText(r,'2026-12-27').split('\r\n').find(l=>l.startsWith('UID:')))
})
test('standalone manifest and iOS icons',()=>{
 const m=JSON.parse(fs.readFileSync('dist/manifest.webmanifest'))
 assert.equal(m.display,'standalone')
 for(const size of [180,192,512])assert.equal(fs.readFileSync('dist/ice-'+size+'.png').readUInt32BE(16),size)
})
vm.runInNewContext(fs.readFileSync('dist/preferences.js','utf8')+'\nfunction day(d){return new Date(d+"T12:00Z")}',p)
const options={date:'2026-12-24',now:840,prep:10,lace:10,minimum:30,immediate:false}
const slot=(changes={})=>({...rink,date:options.date,...changes})
test('extra travel buys more ice, with an explanation',()=>{
 const rows=[slot(),slot({min:18,end:'16:30'})]
 assert.equal(p.rankSkates(rows,options),1)
 assert.match(rows[0].comparison,/40 more min.*8 extra/)
})
test('outbound and return travel count equally',()=>{
 const rows=[slot({min:18,end:'16:05'}),slot()]
 p.rankSkates(rows,options);assert.equal(rows[0].min,10)
})
test('skate now penalizes waiting and uses remaining time',()=>{
 const rows=[slot({available:50}),slot({available:40,start:'14:30'})]
 p.rankSkates(rows,{...options,immediate:true});assert.equal(rows[0].available,40)
})
test('no recommendation without route or sufficient time',()=>{
 const rows=[slot({min:null}),slot({start:'14:00',end:'14:50'})]
 assert.equal(p.rankSkates(rows,options),0);assert.equal(rows.length,2)
})
test('one top pick per day, free breaks ties',()=>{
 const rows=[slot(),slot({date:'2026-12-26'}),slot({free:true})]
 assert.equal(p.rankSkates(rows,options),2);assert(rows[0].free);assert(rows[2].pick)
})
