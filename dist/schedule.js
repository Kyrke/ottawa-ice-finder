// Convert dated, nested list items in City notices into exceptions.
// Unrecognized text is retained in the rink notice for verification.
const months='January February March April May June July August September October November December'.split(' ')
const pad=n=>String(n).padStart(2,'0')
function iso(y,m,d){
 const t=new Date(Date.UTC(+y,+m-1,+d))
 if(t.getUTCMonth()+1!==+m||t.getUTCDate()!==+d)throw Error('bad date')
 return t.toISOString().slice(0,10)
}
function noticeDates(line,ref){
 const names=months.join('|')
 const m=line.replace(/,\s+(?=to |through |and )/gi,' ').match(new RegExp('^(?:(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),? +)?('+names+') (\\d{1,2})\\b(?:,? (20\\d\\d))?(?: +(and|to|through|–|-) +(?:[A-Za-z]+day,? +)?(?:('+names+') +)?(\\d{1,2})\\b(?:,? (20\\d\\d))?)?','i'))
 if(!m)return []
 const ix=s=>months.findIndex(n=>n.toLowerCase()===s.toLowerCase())+1
 const month=ix(m[1]),diff=month-Number(ref.slice(5,7))
 const year=Number(m[3]||(+ref.slice(0,4)+(diff>6?-1:diff< -6?1:0)))
 const from=iso(year,month,m[2]),last=m[5]?ix(m[5]):month
 if(!m[6])return [from]
 const to=iso(m[7]||year+Number(last<month),last,m[6])
 if(m[4].toLowerCase()==='and')return [from,to]
 const range=[]
 for(let d=from;d<=to&&range.length<100;d=plus(1,d))range.push(d)
 return range
}
function time24(token,suffix){
 if(token.toLowerCase()==='noon')return '12:00'
 const m=token.match(/^(\d{1,2})(?::(\d\d))? *(am|pm)?$/i)
 if(!m||+m[1]>12||+m[1]<1||+m[2]>=60)throw Error('bad time')
 return pad(+m[1]%12+((m[3]||suffix).toLowerCase()==='pm'?12:0))+':'+(m[2]||'00')
}
function notices(html,ref){
 const actions=[]
 // Multi-use complexes publish separate hours for non-arena spaces.
 const relevant=html.split(/(?=<h[2-6]\b)/i).filter(section=>!/^<h[2-6][^>]*>(?:<[^>]+>)*\s*(?:Community Centre|Pool|Fitness Centre)\s*<\//i.test(section)).join('')
 const text=relevant.replace(/<p[^>]*>/gi,'<li>').replace(/<\/p>/gi,'</li>').replace(/<\/?(?:span|strong|em|b|a)\b[^>]*>/gi,'').replace(/&nbsp;|\s+/g,' ')
 for(const li of text.matchAll(/<li[^>]*>([^<]+)(?:<ul[^>]*>([\s\S]*?)<\/ul>)?\s*<\/li>/gi)){
  const title=li[1].trim(),body=(li[2]||'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ')
  let dates
  try{dates=noticeDates(title,ref)}catch{continue}
  if(!dates.length)continue
  const all=title+' '+body
  if(/all drop.in (?:skating|ice sports)[^.;]{0,35}cancel|all programs cancel|facility is closed|,\s*closed\b/i.test(all))actions.push({dates,closed:true})
  const canceled=all.match(/\b(public|family) skat(?:e|ing)\s*[,–:-]?\s*(?:is |has been )?cancelled/i)
  if(canceled)actions.push({dates,kind:/family/i.test(canceled[1])?'Family':'Public',cancel:true})
  if(/see (?:winter break|holiday|march break|summer|special) schedule/i.test(all))actions.push({dates,replace:true})
  for(const m of all.matchAll(/\b(family|public) skat(?:e|ing)\s*(\(Play Free\))?\s*[,:-]?\s*(noon|\d{1,2}(?::\d\d)?(?: *(?:am|pm))?)\s*(?:to|–|-)\s*(\d{1,2}(?::\d\d)?) *(am|pm)(\s*,?\s*cancel(?:l)?ed)?/ig)){
   let start,end
   try{start=time24(m[3],m[5]);end=time24(m[4],m[5]);if(start>end&&m[5].toLowerCase()==='pm'&&!/pm/i.test(m[3]))start=time24(m[3],'am')}catch{continue}
   if(start>=end)continue
   actions.push({dates,start,end,kind:/family/i.test(m[1])?'Family':'Public',playFree:!!m[2],cancel:!!m[6]})
  }
 }
 return actions
}
function excluded(r,d){
 const {f,a,start,kind,actions}=r
 if(actions.some(x=>x.dates.includes(d)&&(x.closed||x.replace&&a?.weekday!==d&&!r.special||x.cancel&&(!x.start||x.start===start)&&(kind===x.kind||kind==="Slide"&&x.kind==="Public"))))return true
 // Two construction notices do not use the dated list format.
 if(/Tom Brown/.test(f.name)&&d>='2026-12-19'&&d<'2027-02-01'&&start<'16:00'&&day(d).getUTCDay()%6&&/daytime programs cancelled/i.test(r.notice))return true
 if(/Dulude/.test(f.name)&&d>='2027-01-07'&&day(d).getUTCDay()===4&&start==='12:00'&&/changed from Public Skating to Hockey/i.test(r.notice))return true
 return false
}
function decodeDate(s){
 const m=s.trim().match(/^(\d{1,2})-([a-z]{3})-(\d{2}|\d{4})$/i)
 if(!m)throw Error('date format')
 const month=months.findIndex(n=>n.toLowerCase().startsWith(m[2].toLowerCase()))+1
 return iso(m[3].length===2?2000+Number(m[3]):Number(m[3]),month,m[1])
}
function readSheet(csv,name){
 if(!csv.includes(name)||!/age restriction:\s*none/i.test(csv)||!csv.includes('Event Time'))throw Error('Unrecognized schedule')
 const updated=decodeDate(csv.match(/UPDATED:?,\s*([^,\r\n]+)/i)?.[1]||'')
 const rows=new Map()
 let through='',count=0
 for(const line of csv.split(/\r?\n/)){
  if(!/^\s*"?\d/.test(line))continue
  const fields=line.replaceAll('"','').split(',')
  const d=decodeDate(fields[0]),t=fields.at(-1).trim()
  if(!t&&!fields.slice(1).join('').trim())continue
  count++;if(d>through)through=d
  if(/no public skating|cancelled|canceled/i.test(line))continue
  const range=t.split(/\s*[-–]\s*/)
  if(range.length!==2||!range.every(x=>/[ap]m$/i.test(x)))throw Error('unknown hours')
  const [start,end]=range.map(x=>time24(x))
  if(start>=end)throw Error('backwards time')
  rows.set(d+start,[d,start,end])
 }
 if(!count)throw Error('missing rows')
 return {updated,through,times:[...rows.values()]}
}

// Keep pool and arena notices separate at multi-use facilities.
function swimType(name){
 if(name==='wave swim')return 'Wave'
 if(name==='leisure swim')return 'Leisure'
 if(/^public swim(?: -)? with slide$/.test(name))return 'Slide'
 if(/^public swim(?: with no slide| - (?:25 ?m(?:etre)?|therapeutic|shared|leisure|warm) pool(?: only)?| - wave tank and warm pool)?$/.test(name))return 'Public'
}
function poolActions(html,ref){
 const actions=[]
 const sections=html.split(/(?=<h[2-6]\b)/i).filter(s=>!/^<h[2-6][^>]*>(?:<[^>]+>)*\s*(?:Arena|Community Centre|Fitness Centre|Ice Rink)\b/i.test(s))
 const text=sections.join('').replace(/<\/?(?:span|strong|em|b|a)\b[^>]*>/gi,'').replace(/&nbsp;|\s+/g,' ')
 for(const m of text.matchAll(/<(?:li|p)\b[^>]*>([^<]+)(?:<ul[^>]*>([\s\S]*?)<\/ul>)?\s*<\/(?:li|p)>/gi)){
  let dates
  try{dates=noticeDates(m[1].trim(),ref)}catch{continue}
  if(!dates.length)continue
  for(const part of [m[1],...(m[2]||'').split(/<li[^>]*>/i)]){
   const line=part.replace(/<[^>]+>/g,' ').trim()
   if(/s\s*ee (winter break|march break|holiday|summer|special) schedule/i.test(line))actions.push({dates,replace:true})
   if(/,\s*closed\b|(?:facility|the pool(?: and sauna)?) (?:is|are) closed(?! at)|all (?:swims|aquatic programs|programs) cancel/i.test(line))actions.push({dates,closed:true})
   const cancel=line.match(/\b(public|wave|leisure) swim\b.*cancel(?:l)?ed/i)
   if(cancel){
    const t=line.match(/(noon|\d{1,2}(?::\d\d)?(?: *(?:am|pm))?)\s*(?:to|–|-)\s*\d{1,2}(?::\d\d)? *(am|pm)/i)
    actions.push({dates,cancel:true,kind:swimType(cancel[1].toLowerCase()+' swim'),start:t?time24(t[1],t[2]):null})
   }
  }
 }
 return actions
}
