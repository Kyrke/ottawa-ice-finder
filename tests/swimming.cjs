const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
const api={journey:()=>({}),TextEncoder}
const source=['schedule','planner','app'].map(n=>fs.readFileSync('dist/'+n+'.js','utf8')).join('\n').split('init().catch')[0]
vm.runInNewContext(source.replace('const today=local().slice(0,10)',"const today='2026-12-23'")+
 "\nswimming=true;trips={extra:[]};this.setRows=rows=>data=rows",api)
test('swim categories distinguish waves, slides and restrictions',()=>{
 for(const n of ['lane swim','public swim - women\'s only','public swim 18+','preschool swim','swim 50+','family skate'])assert.equal(api.swimType(n),undefined)
 assert.equal(api.swimType('public swim with no slide'),'Public')
 assert.equal(api.swimType('public swim - with slide'),'Slide')
 assert.equal(api.swimType('wave swim'),'Wave')
 assert.equal(api.swimType('public swim - wave tank and warm pool'),'Public')
})
test('pool snapshot round trip',()=>{
 const d=require('../dist/pools.json'),report=api.cityReport(d)
 assert.ok(report.count>=10)
 assert.equal(report.rows.length,d.activity.length)
 assert.equal(api.cityReport(api.compact(d,report)).rows.length,report.rows.length)
})
const actions=html=>api.poolActions('<ul>'+html+'</ul>','2026-12-25')
function row(html){
 return {swim:true,kind:'Public',start:'12:30',end:'14:00',f:{name:'Pool',address:'Ottawa',url:'https://ottawa.ca/'},a:{weekday:'2026-12-27',name:'public swim'},actions:actions(html)}
}
test('arena cancellations do not cancel swimming and calendar uses swim title',()=>{
 api.setRows([row('<li>December 27<ul><li>All drop-in skating, cancelled</li></ul></li>')])
 const [s]=api.sessions('2026-12-27')
 assert.match(api.calendarText(s,s.date),/SUMMARY:public swim/)
})
test('pool closures, timed cancellations and winter break schedules',()=>{
 assert.ok(api.excluded(row('<li>January 1 to 31<ul><li>The pool and sauna are closed.</li></ul></li>'),'2027-01-15'))
 const r=row('<li>December 27<ul><li>Public swim, 12:30 to 2 pm, cancelled</li></ul></li>')
 assert.ok(api.excluded(r,'2026-12-27'))
 assert.ok(!api.excluded({...r,start:'14:00'},'2026-12-27'))
 const h=row('<li>December 21 to January 3<ul><li>See Winter Break schedule.</li></ul></li>')
 assert.ok(!api.excluded(h,'2026-12-27'))
 h.a.weekday='sunday'
 assert.ok(api.excluded(h,'2026-12-27'))
})
