const $=id=>document.getElementById(id), val=id=>$(id).value
const escapeText=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const local=()=>new Date().toLocaleString('sv-SE',{timeZone:'America/Toronto'})
const today=local().slice(0,10), day=d=>new Date(d+'T12:00Z')
function plus(i,d=today){return new Date(+day(d)+86400000*i).toISOString().slice(0,10)}
const fmt=(d,opt)=>day(d).toLocaleDateString('en-US',{...opt,timeZone:'UTC'})
const clock=s=>(+s.slice(0,2)%12||12)+s.slice(2,5)+(+s.slice(0,2)<12?' am':' pm')
const safe=s=>/^https:\/\//.test(s)?escapeText(s):'#'
var swimming=typeof location!=='undefined' && new URLSearchParams(location.search).get('activity')==='swim'
let mode='car',data,trips,base=today
function normalize(d){
 const notes=new Map(d.html.map(h=>[h.id,h.html.replace(/<[^>]*>/g,' ').replace(/&nbsp;|\s+/g,' ').trim()]))
 const raw=new Map(d.html.map(h=>[h.id,h.html]))
 const parsed=new Map()
 const facilities=new Map(d.facility.map(f=>[f.url,f]))
 const rows=[]
 for(const a of d.activity){
  if(swimming?!swimType(a.name):!['public skate','family skate','skate - family'].includes(a.name))continue
  const f=facilities.get(a.facilityUrl)
  if(!f||/jim tubman|outdoor/i.test(f.name))continue
  let notice=[...new Set([a.exceptionsHtmlId,f.specialHoursHtmlId,f.notificationsHtmlId].map(id=>notes.get(id)).filter(Boolean))].join(' • ')
  const ids=[a.exceptionsHtmlId,f.specialHoursHtmlId,f.notificationsHtmlId]
  const actions=ids.flatMap(id=>{
   let key=id+'|'+f.scrapedAt
   if(!parsed.has(key))parsed.set(key,(swimming?poolActions:notices)(raw.get(id)||'',f.scrapedAt))
   return parsed.get(key)
  })
  rows.push({f,a,notice,actions,swim:swimming,kind:swimming?swimType(a.name):a.name.includes('family')?'Family':'Public',start:a.startTime,end:a.endTime})
 }
 return rows
}
function sessions(d){
 const weekday=fmt(d,{weekday:'long'}).toLowerCase()
 let out=new Map()
 function add(r){
  if(d<today||d===today&&r.end<=local().slice(11,16))return

  const key=[r.f.name,r.start,r.swim?r.a.name:r.kind].join('|')
  if(!r.free&&excluded(r,d))return
  const old=out.get(key)
  if(old&&!old.special&&r.special)return
  if(old?.a&&r.a&&old.a.reservationRequired!==r.a.reservationRequired)r={...r,conflict:true}
  const uncertain=!r.free&&!r.special&&r.a.weekday!==d&&['12-25','01-01'].includes(d.slice(5))
  out.set(key,{...r,date:d,uncertain,...journey(r.f)})
 }
 for(const r of data){
  const a=r.a
  if(a.weekday===d||a.weekday===weekday&&a.startDate<=d&&d<=a.endDate)add(r)
  for(const x of r.actions)if(x.start&&!x.cancel&&x.dates.includes(d)){
   add({...r,a:null,special:true,...x})
  }
 }
 if(!swimming)for(const f of trips.extra)for(const [date,start,end] of f.times)if(date===d)add({f,start,end,kind:'Public',free:true})
 return [...out.values()]
}
function card(r,index){
 const {f,a,notice,kind,start,end,km,min}=r
 const url='https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(f.address+(r.free?', Ottawa, ON':''))+'&travelmode='+(mode==='bike'?'bicycling':'driving')
 const apple='https://maps.apple.com/?daddr='+encodeURIComponent(f.address+(r.free?', Ottawa, ON':''))+'&dirflg='+(mode==='bike'?'b':'d')
 const access=r.free?'Free · Unsupervised':r.playFree?'Play Free':r.special?'Added session':a?.reservationRequired||r.conflict?'Check facility rules':'Scheduled'
 const timing=r.ice==null?'':'<p class="nowTime">Leave by '+clock(hhmm(r.leave))+' · Ready '+clock(hhmm(r.ice))+' · '+r.available+' min</p>'
 const reasons=r.reason?'<div class="verdict">'+(r.pick?'<strong>Top pick</strong> ':'')+escapeText(r.reason)+(r.comparison?'<div>'+escapeText(r.comparison)+'</div>':'')+'</div>':''
 return `<article class="${r.pick?'topPick':''}" id=slot${index} tabindex="-1"><div class=time>${clock(start)} – ${clock(end)}<small>${access}</small></div>
 <div class=place><button class=star data-star="${index}" aria-label="Favourite ${escapeText(f.name)}" aria-pressed="${starred(f)}">${starred(f)?'★':'☆'}</button><h3>${escapeText(f.name)}</h3><div class=meta>${escapeText(f.address.split(',')[0])}</div><span class="tag ${kind==='Family'?'family':''}">${r.swim?escapeText(a.name[0].toUpperCase()+a.name.slice(1)):kind+' skate'}</span><span class=cost>${fee(r)}</span>${timing}${reasons}
 ${notice?'<details><summary>Facility notices</summary><p>'+escapeText(notice)+'</p></details>':''}</div>
 <div class=trip>${km==null?'Route unavailable':'<b>'+km.toFixed(1)+' km</b><br><small>'+(r.straight?'Straight line':'~'+min+' min '+(mode==='car'?'drive':'ride'))+'</small>'}</div>
 <div class=actions><a class=btn target=_blank rel=noopener href="${url}">Google Maps</a><a target=_blank rel=noopener href="${apple}">Apple Maps</a><a target=_blank rel=noopener href="${safe(f.url)}">Schedule</a><button class=addEvent data-event="${index}">Add to calendar</button></div></article>`
}
function render(){
 if(!data||!val('date'))return
 toolsState()
 const d=val('date'),weekend=!instant&&shortcut==='weekend'
 const dates=weekend&&day(d).getUTCDay()===6?[d,plus(1,d)]:[d]
 for(let id of ['car','bike']){$(id).classList.toggle('on',mode===id);$(id).setAttribute('aria-pressed',mode===id)}
 if(weekend)base=today;else if(d<base||d>plus(6,base))base=d
 $('days').innerHTML=Array.from({length:7},(_,i)=>{
  let t=plus(i,base)
  return `<button data-day="${t}" aria-pressed="${dates.includes(t)}" class="${dates.includes(t)?'on':''}">${t===today?'Today':fmt(t,{weekday:'short'})}<strong>${fmt(t,{month:'short',day:'numeric'})}</strong></button>`
 }).join('')
 updateRoutes()
 const listed=dates.flatMap(sessions),sort=val('sort')
 const best=sort==='best'
 $('why').hidden=!best
 $('recommend').setAttribute('aria-pressed',best)
 $('recommend').textContent=best?'✓ Best options':'Best options'
 $('rankNote').textContent=''
 const all=listed.filter(r=>!r.uncertain)
 $('uncertain').innerHTML=listed.filter(r=>r.uncertain).map(r=>'<p>'+dayTitle(r.date)+' · Holiday hours unconfirmed. Check <a target=_blank rel=noopener href="'+safe(r.f.url)+'">'+escapeText(r.f.name)+'</a> before relying on its regular '+clock(r.start)+' session.</p>').join('')
 if((point||swimming)&&(instant||val('limit')!=='999')&&all.length&&all.every(r=>r.min==null)){
  previewMap([])
  const entry=cache.get(routeKey())
  $('count').textContent=fmt(d,{weekday:'short',month:'short',day:'numeric'})
  $('results').innerHTML=!entry||entry.pending?'<div class=blank>Checking which facilities are within your travel time…</div>':'<div class=blank>Travel times are unavailable. <button id=withoutLimit>Show distances without a time limit</button></div>'
  if($('withoutLimit'))$('withoutLimit').onclick=()=>{$('limit').value='999';switchMode(false);render()}
  return
 }
 const candidates=instant?filterTrips(all):all
 const rows=candidates.filter(r=>(!onlyStars||starred(r.f))&&(val('limit')==='999'||r.min!=null&&r.min<=+val('limit'))&&(instant||r.start>=val('start')&&r.end<=val('end'))&&(!val('type')||r.kind===val('type')||r.kind==='Slide'&&val('type')==='Public')&&(val('distance')==='999'||r.km!=null&&r.km<=+val('distance')))
 if(best){
  const picks=rankSkates(rows,{date:today,now:minutes(local().slice(11,16)),prep:+val('prep'),lace:+val('lace'),minimum:+val('minimum'),immediate:instant})
  if(rows.length&&!picks)$('rankNote').textContent='No trips with known travel times and enough activity time.'
 }else rows.sort((a,b)=>a.date.localeCompare(b.date)||(sort==='time'?0:(a[sort]??Infinity)-(b[sort]??Infinity))||(instant?a.ice-b.ice:0)||a.start.localeCompare(b.start)||a.km-b.km)
 $('count').textContent=(weekend?'This weekend':dayTitle(d))+' · '+rows.length+' session'+(rows.length===1?'':'s')
 previewMap(rows)
 $('results').innerHTML=weekend?dates.map(date=>{
  const cards=rows.map((r,i)=>r.date===date?card(r,i):'').join('')
  return '<h3 class=dayHead>'+dayTitle(date)+'</h3>'+(cards||'<p class=meta>'+(date<today?'Day has passed.':'No matching sessions.')+'</p>')
 }).join(''):rows.map(card).join('')
 if(!rows.length){
  let next
  const until=horizon();for(let i=dates.length;plus(i,d)<=until;i++)if(sessions(plus(i,d)).some(r=>!r.uncertain)){next=plus(i,d);break}
  if(instant){
   $('results').innerHTML='<div class=blank><h3>No matching sessions right now</h3><p>Try a longer wait or a shorter session.</p><button id=upcoming>See '+(all.length?'today’s schedule':next?fmt(next,{weekday:'short',month:'short',day:'numeric'})+' schedule':'full schedule')+'</button></div>'
   $('upcoming').onclick=()=>{oldDate=all.length?today:next||today;switchMode(false);reset()}
   return
  }
  $('results').innerHTML='<div class=blank>'+(val('start')>=val('end')?'Choose an end time after the start time.':all.length?'No sessions match these filters.':''+(d>horizon()?'Schedules haven’t been posted this far ahead.':'No sessions listed for the selected dates.')+'')+'<br>'+(all.length?'<button id=clear>Clear filters</button>':next?'<button id=next>Show all on '+fmt(next,{weekday:'short',month:'short',day:'numeric'})+'</button>':'Try another date or check the official schedules below.')+'</div>'
  if($('clear'))$('clear').onclick=reset
  if($('next'))$('next').onclick=()=>{$('date').value=next;reset()}
 }

}
function reset(){shortcut='';onlyStars=false;for(let k of ['start','end','type','distance','limit','sort'])$(k).selectedIndex=0;render()}
async function get(url,cache='default'){let res=await fetch(url,{cache,signal:AbortSignal.timeout(15000)});if(!res.ok)throw Error();return res.json()}
let working=false,checked=0
const health=new Map()
function showHealth(){
 const warnings=[...health.values()].filter(s=>s.warning)
 if(data&&trips)$('coverage').textContent='Latest City schedule ends '+cityEnd()+'. Coverage varies by facility. Ottawa local time.'
 $('health').classList.toggle('warn',!!warnings.length)
 $('healthTitle').textContent=(working?'Checking schedules…':warnings.length?warnings.map(w=>w.name).join(', ')+' · check source':'Schedule sources · '+health.size+' checked')+' · Check facility notices'
 $('sources').innerHTML=[...health.values()].map(s=>'<p><a target=_blank rel=noopener href="'+safe(s.url)+'">'+escapeText(s.name)+'</a> · '+escapeText(s.info)+'</p>').join('')
 $('refresh').disabled=working
}
function healthRow(name,url,info,warning=false){health.set(name,{name,url,info,warning});showHealth()}
function cityReport(d){
 const rows=normalize(d)
 if(!rows.length||!d.attribution?.length||!rows.every(r=>/^([01]\d|2[0-3]):[0-5]\d$/.test(r.start)&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(r.end)&&r.start<r.end&&r.f.scrapedAt&&r.a.startDate&&r.a.endDate&&r.a.weekday))throw Error('bad schedule')
 const rinks=new Map(rows.map(r=>[r.f.url,r.f]))
 const oldest=[...rinks.values()].map(f=>f.scrapedAt).sort()[0]
 if(!rows.every(r=>[r.a.startDate,r.a.endDate].every(d=>/^20\d\d-\d\d-\d\d$/.test(d)&&day(d).toISOString().startsWith(d))&&/^20\d\d-\d\d-\d\d$/.test(r.f.scrapedAt.slice(0,10))&&r.a.startDate<=r.a.endDate&&/^(monday|tuesday|wednesday|thursday|friday|saturday|sunday|20\d\d-\d\d-\d\d)$/.test(r.a.weekday)))throw Error('unexpected date or weekday')
 const errors=(d.error||[]).filter(e=>swimming?rinks.has(e.facilityUrl)&&!/failed to parse blank time range/.test(e.error):rinks.has(e.facilityUrl)||/skat|arena/i.test(e.error))
 return {rows,oldest,errors,count:rinks.size}
}
function cityEnd(){return data.flatMap(r=>[r.a.endDate,...r.actions.flatMap(a=>a.dates)]).sort().at(-1)||today}
function horizon(){return [cityEnd(),...trips.extra.map(f=>f.through)].sort().at(-1)}
function problems(report,expected){
 const present=new Map(report.rows.map(r=>[r.f.url,r.f]))
 const alerts=[]
 if(swimming&&report.count<Math.max(10,expected.size*.8))alerts.push('Pool coverage dropped')
 for(const [url,f] of expected)if(!present.has(url))alerts.push(f.name+' missing')
 for(const f of present.values())if(f.scrapedAt<plus(-1))alerts.push(f.name+' last updated '+f.scrapedAt)
 for(const e of report.errors)alerts.push((present.get(e.facilityUrl)?.name||'City')+' schedule warning')
 if(report.count<5)alerts.push('Unexpected loss of City coverage')
 if(!report.rows.some(r=>r.a.endDate>=today))alerts.push('schedule expired')
 return [...new Set(alerts)]
}
function compact(d,report){
 const activity=report.rows.map(r=>r.a)
 const facility=[...new Map(report.rows.map(r=>[r.f.url,r.f])).values()]
 const ids=new Set(report.rows.flatMap(r=>[r.a.exceptionsHtmlId,r.f.specialHoursHtmlId,r.f.notificationsHtmlId]))
 return {activity,facility,html:d.html.filter(h=>ids.has(h.id)),attribution:d.attribution,checked:stamp()}
}
function stamp(){return local().slice(0,16)}
function startRefresh(snap){
 const city='City via OttRec',url='https://ottrec.ca/schedules/'+(swimming?'swimming':'skating')
 let lastCity='Saved '+(snap.checked||'2026-12-24')
 const cacheName=swimming?'swim-city-v1':'ice-city-v4'
 try{
  const cached=JSON.parse(localStorage.getItem(cacheName))
  if(cached?.checked&&cached.checked>(snap.checked||'2026-12-24')){
   data=cityReport(cached.feed).rows
   lastCity='Last fetched '+cached.checked
   $('credit').textContent=cached.feed.attribution.map(a=>a.text).join(' · ')
  }
 }catch{}
 const baseline=cityReport(snap)
 const expected=new Map([...baseline.rows,...data].filter(r=>r.a.endDate>=today).map(r=>[r.f.url,r.f]))
 if(!$('credit').textContent)$('credit').textContent=snap.attribution.map(a=>a.text).join(' · ')
 for(const f of trips.extra){
  try{const saved=JSON.parse(localStorage.getItem('rink-v4-'+f.name));if(Array.isArray(saved?.times)&&saved.checked>(f.checked||'2026-12-24')&&saved.through)Object.assign(f,{times:saved.times,checked:saved.checked,through:saved.through,updated:saved.updated})}catch{}
 }
 async function refresh(){
  if(working)return
  if(stamp().slice(0,10)!==today){location.reload();return}
  working=true;showHealth()
  const loadCity=async()=>{
   try{
    const d=await get('https://data.ottrec.ca/export/latest.json','no-cache')
    const report=cityReport(d)
    const alerts=problems(report,expected)
    if(alerts.length){
     healthRow(city,url,'Using '+lastCity+' · verify times · '+alerts.join(' · '),true)
     return
    }
    data=report.rows
    $('credit').textContent=d.attribution.map(a=>a.text).join(' · ')
    lastCity='Fetched '+stamp()+' · '+report.count+(swimming?' pools':' indoor rinks')+' · oldest source date '+report.oldest
    if(!alerts.length)try{
     const feed=compact(d,report)
     localStorage.setItem(cacheName,JSON.stringify({feed,checked:stamp()}))
    }catch{}
    healthRow(city,url,[lastCity,...alerts].join(' · '),!!alerts.length)
   }catch{healthRow(city,url,'Refresh failed · '+lastCity+' · verify times',true)}
  }
  const loadArena=async f=>{
   try{
    const endpoint=f.url.split('/edit')[0]+'/export?format=csv'
    const res=await fetch(endpoint,{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(20000)})
    if(!res.ok)throw Error()
    const parsed=readSheet(await res.text(),f.name)
    if(parsed.through<today||parsed.updated<f.updated)throw Error('expired')
    const record={...parsed,checked:stamp()}
    Object.assign(f,record)
    try{localStorage.setItem('rink-v4-'+f.name,JSON.stringify(record))}catch{}
    healthRow(f.name,f.url,'Fetched '+record.checked+' · sheet updated '+parsed.updated+' · through '+parsed.through)
   }catch{
    healthRow(f.name,f.url,'Refresh failed · last saved '+(f.checked||'2026-12-24')+' · through '+f.through+' · verify times',true)
   }
  }
  await Promise.allSettled([loadCity(),...trips.extra.map(loadArena)].map(p=>p.then(render)))
  working=false;checked=Date.now();showHealth();render()
 }
 $('refresh').onclick=refresh
 const check=()=>{if(!document.hidden&&(Date.now()-checked>=3600000||stamp().slice(0,10)!==today))refresh()}
 document.addEventListener('visibilitychange',check)
 setInterval(check,60000)
 render();refresh()
}
async function init(){
 let snap
 ;[snap,trips]=await Promise.all([get(swimming?'pools.json':'snapshot.json'),get('trips.json')])
 if(swimming){
  trips.extra=[]
  document.title='Swimming · Ottawa Ice Finder'
  document.querySelector('header p').textContent='Indoor public, leisure and wave swims'
  $('now').textContent='Swim now'
  $('type').replaceChildren(...[['All swims',''],['Public','Public'],['Leisure','Leisure'],['Wave','Wave'],['With slide','Slide']].map(([n,v])=>new Option(n,v)))
  document.querySelector('.savedRow details').innerHTML='<summary>Pool details</summary><p>Wave and slide filters use the session description. Check the pool schedule for admission, supervision rules and equipment closures.</p>'
  $('why').innerHTML='<summary>How it works</summary><p>Swim time minus round-trip travel and, in Swim now, waiting time. Trips need a known travel time and enough time to swim.</p>'
  $('rinkMap').setAttribute('aria-label','Map of matching pools')
  document.querySelector('footer p:nth-of-type(2)').innerHTML='Check pool notices before leaving. <a href="https://ottrec.ca/schedules/swimming">OttRec swimming schedules</a> include City listings.'
  $('nowSettings').querySelector('h3').textContent='Where can I swim now?'
  $('lace').parentElement.firstChild.textContent='At the pool'
  $('minimum').parentElement.firstChild.textContent='Min swim'
 }
 $(swimming?'swimTab':'iceTab').setAttribute('aria-current','page')
 for(const n of Object.keys(trips.origins))$('origin').add(new Option(n,n))
 try{let [n,m]=JSON.parse(localStorage.icePrefs);if(trips.routes[n])$('origin').value=n;if(m==='bike')mode=m}catch{}
 for(let k of ['start','end']){
  $(k).add(new Option('Any time',k==='start'?'00:00':'24:00'))
  for(let i=10;i<48;i++){const s=String(Math.floor(i/2)).padStart(2,'0')+':'+(i%2?'30':'00');$(k).add(new Option(clock(s),s))}
 }
 for(let n of [2,5,10,15,20,25,40,60])$('distance').add(new Option(n+' km',n))
 $('date').min=today;$('date').value=today
 data=normalize(snap)
 for(let i=0;i<14;i++)if(sessions(plus(i)).some(r=>!r.uncertain)){$('date').value=plus(i);break}
 document.querySelectorAll('input,select').forEach(e=>e.onchange=render)
 let previousSort='time'
 $('recommend').onclick=()=>{
  if(val('sort')==='best')$('sort').value=previousSort
  else{previousSort=val('sort');$('sort').value='best'}
  render()
 }
 bindLocation();bindPlanner();bindPrefs()
 $('days').onclick=e=>{let b=e.target.closest('button');if(b){shortcut='';$('date').value=b.dataset.day;render()}}
 for(const m of ['car','bike'])$(m).onclick=()=>{mode=m;render()}
 $('reset').onclick=()=>{switchMode(false);for(const id of ['prep','lace','minimum','wait'])$(id).value=['prep','lace'].includes(id)?'10':'30';base=today;$('date').value=today;reset()}
 startRefresh(snap)
}
init().catch(()=>{$('count').textContent='Unable to load schedules. Please reload.'})
