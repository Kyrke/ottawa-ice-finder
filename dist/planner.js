let instant=false,showMap=false,map,pins,lastBounds='',oldDate,visibleRows=[]
function minutes(t){return +t.slice(0,2)*60+Number(t.slice(3,5))}
function hhmm(n){return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')}
function evaluateTrip(row,now,prep,lace,minimum,wait){
 if(!Number.isFinite(row.min))return null
 const ready=now+prep+row.min+lace
 const ice=Math.max(ready,minutes(row.start))
 const available=minutes(row.end)-ice
 if(available<minimum||ice-ready>wait)return null
 return {...row,ice,available,leave:Math.max(now+prep,ice-row.min-lace)}
}
function filterTrips(rows){
 const current=local().slice(11,16)
 const prep=+val('prep'),lace=+val('lace'),minimum=+val('minimum'),wait=+val('wait')
 const missing=rows.filter(r=>!Number.isFinite(r.min)).length
 $('nowNote').textContent='Ottawa time '+clock(current)+'. Includes sessions already underway if enough time remains.'+(missing?' Excluding '+missing+' without travel estimates.':'')
 return rows.map(r=>evaluateTrip(r,minutes(current),prep,lace,minimum,wait)).filter(Boolean)
}
function switchMode(next){
 if(instant===next)return
 if(next){oldDate=val('date');$('date').value=today}
 else $('date').value=oldDate||today
 instant=next
 $('days').hidden=!next?false:true
 for(const id of ['date','start','end'])$(id).parentElement.hidden=next
 $('nowSettings').hidden=!next
 $('plan').setAttribute('aria-pressed',!next)
 $('now').setAttribute('aria-pressed',next)
 $('filters').classList.toggle('quick',next)
 render()
}
// Convert the rink's local date and time to UTC, including daylight saving time.
function utcTime(d,t){
 const nominal=Date.parse(d+'T'+t+':00Z')
 const eastern=new Date(nominal).toLocaleString('sv-SE',{timeZone:'America/Toronto'})
 return new Date(nominal*2-Date.parse(eastern.replace(' ','T')+'Z')).toISOString().replace(/[-:]/g,'').split('.')[0]+'Z'
}
function eventInfo(r,d){
 return {title:(r.swim?r.a.name:r.kind+' skate')+' · '+r.f.name,start:utcTime(d,r.start),end:utcTime(d,r.end),
 location:r.f.name+', '+r.f.address+(r.free?', Ottawa, ON':''),
 note:'Check the facility schedule before leaving. This calendar event does not reserve a spot.\n'+r.f.url}
}
function foldLine(line){
 const enc=new TextEncoder()
 let bytes=0,out=''
 for(const c of line){
  const n=enc.encode(c).length
  if(bytes+n>75){out+='\r\n ';bytes=1}
  out+=c;bytes+=n
 }
 return out
}
function calendarText(r,d){
 const e=eventInfo(r,d)
 const esc=t=>t.replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/[,;]/g,'\\$&')
 const stamp=new Date().toISOString().replace(/[-:]/g,'').split('.')[0]+'Z'
 const uid=e.start+'-'+e.title.replace(/[^a-z0-9]/gi,'')+'@ottawaicefinder'
 return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Ottawa Ice Finder//Skating//EN','CALSCALE:GREGORIAN','BEGIN:VEVENT','UID:'+uid,'DTSTAMP:'+stamp,'DTSTART:'+e.start,'DTEND:'+e.end,'SUMMARY:'+esc(e.title),'LOCATION:'+esc(e.location),'DESCRIPTION:'+esc(e.note),'END:VEVENT','END:VCALENDAR',''].map(foldLine).join('\r\n')
}
let previousFile
function openCalendar(r,d){
 const e=eventInfo(r,d)
 $('eventName').textContent=e.title
 $('eventWhen').textContent=fmt(d,{weekday:'long',month:'long',day:'numeric'})+' · '+clock(r.start)+' – '+clock(r.end)+' Ottawa time'
 if(previousFile)URL.revokeObjectURL(previousFile)
 const file=new File([calendarText(r,d)],(r.swim?'swim-':'skate-')+d+'.ics',{type:'text/calendar;charset=utf-8'})
 previousFile=URL.createObjectURL(file)
 $('ical').href=previousFile;$('ical').download=file.name
 $('google').href='https://calendar.google.com/calendar/render?'+new URLSearchParams({action:'TEMPLATE',text:e.title,dates:e.start+'/'+e.end,location:e.location,details:e.note})
 $('shareFile').hidden=!navigator.canShare?.({files:[file]})
 $('shareFile').onclick=async()=>{try{await navigator.share({files:[file],title:e.title})}catch(err){if(err.name!=='AbortError')$('shareFile').hidden=true}}
 $('calendar').showModal()
}
function previewMap(rows){
 visibleRows=rows
 $('mapWrap').hidden=!showMap
 $('toggleMap').setAttribute('aria-pressed',showMap)
 $('toggleMap').textContent=showMap?'Hide map':'Show map'
 if(!showMap)return
 if(!window.L){$('mapText').textContent='Map unavailable. Use the directions in the list below.';return}
 if(!map){
  map=L.map('rinkMap',{scrollWheelZoom:false}).setView([45.4,-75.7],11)
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'})
   .on('tileerror',()=>{$('tileIssue').textContent='Some streets could not load. Use the results list for directions.'}).addTo(map)
  pins=L.layerGroup().addTo(map)
  $('fit').onclick=()=>{lastBounds='';previewMap(visibleRows)}
 }
 map.invalidateSize();pins.clearLayers()
 const groups=new Map(),origin=point?.xy||trips.origins[val('origin')]
 rows.forEach((r,i)=>{
  if(!inside([r.f.longitude,r.f.latitude]))return
  if(!groups.has(r.f.name))groups.set(r.f.name,[])
  groups.get(r.f.name).push([r,i])
 })
 const coords=[[origin[1],origin[0]]]
 L.circleMarker(coords[0],{radius:9,color:'white',weight:3,fillColor:'#dc5625',fillOpacity:1}).addTo(pins).bindTooltip('Starting point')
 let number=0
 for(const [name,items] of groups){
  const f=items[0][0].f,xy=[f.latitude,f.longitude]
  coords.push(xy);number++
  const box=document.createElement('div'),title=document.createElement('strong')
  title.textContent=name;box.append(title)
  for(const [r,i] of items){
   const b=document.createElement('button')
   b.textContent=dayTitle(r.date)+' · '+r.kind+' · '+clock(r.start)+' – '+clock(r.end)
   b.onclick=()=>{const el=$('slot'+i);el.focus({preventScroll:true});el.scrollIntoView({block:'center'})}
   box.append(b)
  }
  const icon=L.divIcon({className:'rinkPin',html:String(number),iconSize:[30,30]})
  L.marker(xy,{icon,title:name,alt:name}).addTo(pins).bindPopup(box,{maxWidth:245})
 }
 $('mapText').textContent=number+(swimming?' pool':' rink')+(number===1?'':'s')+' · Orange marks your start. Tap a pin for times.'
 const key=JSON.stringify(coords)
 if(lastBounds!==key){map.fitBounds(coords,{padding:[30,30],maxZoom:14,animate:false});lastBounds=key}
}
function bindPlanner(){
 $('plan').onclick=()=>switchMode(false)
 $('now').onclick=()=>switchMode(true)
 $('toggleMap').onclick=()=>{showMap=!showMap;lastBounds='';previewMap(visibleRows)}
 $('results').addEventListener('click',e=>{
  const b=e.target.closest('[data-event]')
  if(b)openCalendar(visibleRows[+b.dataset.event],visibleRows[+b.dataset.event].date)
 })
 $('install').onclick=()=>$('installHelp').showModal()
 setInterval(()=>{if((instant||val('sort')==='best'&&val('date')===today)&&!document.hidden&&local().slice(0,10)===today&&!$('calendar').open)render()},60000)
 document.addEventListener('visibilitychange',()=>{if((instant||val('sort')==='best'&&val('date')===today)&&!document.hidden)render()})
}

// A minute on ice offsets a minute travelling in either direction or waiting.
function rankSkates(rows,{date,now,prep,lace,minimum,immediate}){
 const picks=new Map()
 for(const r of rows){
  const travel=r.min
  r.pick=false
  r.score=-Infinity
  if(!Number.isFinite(travel)){r.reason='Travel time unavailable';continue}
  const ready=now+prep+travel+lace
  const start=minutes(r.start)
  const usable=r.available??(minutes(r.end)-Math.max(start,r.date===date?ready:0))
  const wait=immediate?Math.max(0,start-ready):0
  if(usable<minimum){r.reason=usable<=0?'Too late to arrive':usable+' min left on arrival · below your minimum';continue}
  r.usable=usable
  r.delay=wait
  r.score=usable-2*travel-wait
  r.noFee=fee(r).startsWith('Free')||fee(r).startsWith('Play Free')
  r.reason=usable+(r.swim?' min swimming · ~':' min on ice · ~')+(2*travel)+' min round trip'+(wait?' · '+wait+' min before start':'')
 }
 rows.sort((a,b)=>a.date.localeCompare(b.date)||b.score-a.score||Number(b.noFee)-Number(a.noFee)||a.min-b.min||a.start.localeCompare(b.start))
 for(const r of rows){
  if(!Number.isFinite(r.score)||picks.has(r.date))continue
  r.pick=true
  picks.set(r.date,r)
  const nearest=rows.filter(x=>x.date===r.date&&Number.isFinite(x.score)).sort((a,b)=>a.min-b.min)[0]
  if(nearest.min<r.min&&r.usable>nearest.usable){
   r.comparison=(r.usable-nearest.usable)+(r.swim?' more min swimming for ':' more min on ice for ')+(r.min-nearest.min)+' extra min each way compared with '+nearest.f.name+'.'
  }
 }
 return picks.size
}
