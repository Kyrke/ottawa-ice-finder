// Separate pool snapshot so arena and pool outages are independent.
const fs=require('node:fs'), vm=require('node:vm'), {execFileSync}=require('node:child_process')
const api={}
vm.runInNewContext(['schedule','app'].map(n=>fs.readFileSync('dist/'+n+'.js','utf8')).join('\n').split('init().catch')[0]+'\nswimming=true;this.date=today',api)
const path='dist/pools.json'
const previous=fs.existsSync(path)?api.cityReport(JSON.parse(fs.readFileSync(path))).rows:[]
const source=process.argv[2]?fs.readFileSync(process.argv[2]):execFileSync('curl',['--proto','=https','--max-time','45','-fsSL','https://data.ottrec.ca/export/latest.json'],{maxBuffer:16000000})
const feed=JSON.parse(source), report=api.cityReport(feed)
const active=previous.filter(r=>r.a.endDate>=api.date)
const issues=api.problems(report,new Map(active.map(r=>[r.f.url,r.f])))
if(report.rows.filter(r=>r.a.endDate>=api.date).length<active.length*.75)issues.push('Active pool schedule lost over 25% of rows')
if(issues.length)throw Error(issues.join(', '))
const fresh=api.compact(feed,report)
api.cityReport(fresh)
fs.writeFileSync(path+'.tmp',JSON.stringify(fresh))
fs.renameSync(path+'.tmp',path)
console.log(report.count,'pools,',fresh.activity.length,'schedule rows')
