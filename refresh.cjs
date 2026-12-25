// Run from project root. Each source keeps its previous snapshot on failure.
const fs=require('node:fs'),vm=require('node:vm'),{execFile}=require('node:child_process')
const run=require('node:util').promisify(execFile)
const api={}
vm.runInNewContext(['schedule','app'].map(n=>fs.readFileSync('dist/'+n+'.js','utf8')).join('\n').split('init().catch')[0]+'\nthis.date=today',api)
const city=require('./dist/snapshot.json'),trips=require('./dist/trips.json')
const fetchText=async url=>(await run('curl',['--proto','=https','--proto-redir','=https','-fsSL','--max-time','45','--retry','1',url],{maxBuffer:16000000})).stdout
function write(file,obj){fs.writeFileSync(file+'.tmp',JSON.stringify(obj));fs.renameSync(file+'.tmp',file)}
async function updateCity(){
 const d=JSON.parse(await fetchText('https://data.ottrec.ca/export/latest.json'))
 const report=api.cityReport(d)
 const expected=new Map(api.cityReport(city).rows.filter(r=>r.a.endDate>=api.date).map(r=>[r.f.url,r.f]))
 const issues=api.problems(report,expected)
 if(issues.length||report.count<5)throw Error(issues.join(', ')||'Unexpected loss of City coverage')
 const fresh=api.compact(d,report)
 api.cityReport(fresh)
 write('dist/snapshot.json',fresh)
 console.log('City',report.count,'rinks',fresh.activity.length,'entries')
}
async function updateArena(f){
 const parsed=api.readSheet(await fetchText(f.url.split('/edit')[0]+'/export?format=csv'),f.name)
 if(parsed.through<api.date||parsed.updated<f.updated)throw Error('Old schedule')
 Object.assign(f,parsed,{checked:api.stamp()})
 console.log(f.name,f.times.length,'sessions through',f.through)
}
Promise.allSettled([updateCity(),...trips.extra.map(updateArena)]).then(results=>{
 if(results.slice(1).some(x=>x.status==='fulfilled'))write('dist/trips.json',trips)
 results.forEach((r,i)=>{if(r.status==='rejected'){
  console.error(i?trips.extra[i-1].name:'City',String(r.reason).slice(0,300))
  process.exitCode=1
 }})
})
