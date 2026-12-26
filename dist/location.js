// Store only a user-selected home point. Lookups and route matrices stay in memory.
let point=null,home=null,searchId=0,cache=new Map(),lastRequest=0,timer
const inside=([x,y])=>Number.isFinite(x)&&Number.isFinite(y)&&x>=-76.55&&x<=-75.05&&y>=44.86&&y<=45.72
const homeKey='iceHomeV2'
function message(s){$('locationMessage').textContent=s}
function clearSearch(){
 searchId++
 $('choices').replaceChildren()
 message('')
}
function homeButtons(){
 $('useHome').hidden=$('forget').hidden=!home
 $('saveHome').hidden=!point||!!home&&home.xy.join()===point.xy.join()
 $('saveHome').textContent=home?'Replace saved home':'Save as home'
}
function activate(p){
 clearSearch()
 point=p
 $('address').value=''
 $('origin').hidden=!!p
 $('selected').hidden=!p
 $('locationName').textContent=p?.label||''
 homeButtons()
 render()
}
function matches(q,items){
 const number=q.match(/^\d+\b/)?.[0]
 return items.filter(i=>i.geometry?.type==='Point'&&inside(i.geometry.coordinates)&&(!number||i.title.split(' ')[0]===number))
 .map(i=>({label:i.title.replace(', City Of Ottawa, Ontario',', Ottawa'),xy:i.geometry.coordinates}))
 .filter((p,i,list)=>list.findIndex(x=>x.label===p.label)===i).slice(0,6)
}
const streetTypes={avenue:'ave',av:'ave',street:'st',drive:'dr',road:'rd',crescent:'cres',private:'priv',court:'crt',ct:'crt',circle:'cir',place:'pl',terrace:'terr',boulevard:'blvd',heights:'hts',trail:'trl',gate:'gt',square:'sq',driveway:'drwy',parkway:'pky',pkwy:'pky',park:'pk',lane:'lane',ln:'lane',west:'w',east:'e',north:'n',south:'s'}
function roadKey(s){
 return s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[’'.]/g,'').replace(/[^a-z0-9]+/g,' ').trim().split(' ').map(w=>Object.hasOwn(streetTypes,w)?streetTypes[w]:w).join(' ')
}
function civicQuery(s){
 const clean=s.replace(/^(?:unit\s*)?\d+\s*-\s*(?=\d)/i,'').split(',')[0]
 .replace(/\s+(?:apt|unit|suite|#)\s*[\w-]+.*$/i,'')
 .replace(/\s+[a-z]\d[a-z]\s*\d[a-z]\d$/i,'').replace(/\s+(?:ON|Ontario|Canada)$/i,'')
 .replace(/\s+(Ottawa|Nepean|Kanata|Barrhaven|Orl[eé]ans|Gloucester|Stittsville)$/i,'')
 return clean.trim().match(/^(\d+)([a-z]?)\s+(.+)$/i)
}
async function localAddresses(m){
 const number=Number(m[1]),key=roadKey(m[3])
 const [roads,group]=await Promise.all(['roads',number%64].map(id=>get('addresses/'+id+'.json')))
 const found=[]
 for(const [i,x,y,qual] of group[number]||[]){
  const [en,fr,root]=roads[i]
  if(m[2]&&qual.toLowerCase()!==m[2].toLowerCase())continue
  if(![en,fr,root].some(name=>key&&roadKey(name)===key))continue
  const p={label:number+qual+' '+en+', Ottawa',xy:[x/1e5,y/1e5]}
  if(inside(p.xy))found.push(p)
 }
 return found
}

async function lookup(e){
 e.preventDefault()
 clearSearch()
 const id=searchId,q=val('address').trim(),code=q.toUpperCase().replace(/\s/g,'')
 if(!q)return
 message('Looking up your starting point…')
 try{
  let options=[]
  const civic=civicQuery(q)
  if(/^[A-Z]\d[A-Z](\d[A-Z]\d)?$/.test(code)){
   const coords=code.length===6&&(await get('addresses/postal.json'))[code]
   if(coords){
    options=[{label:code.slice(0,3)+' '+code.slice(3)+' · postal code centre (approx.)',xy:coords.map(x=>x/1e5)}]
   }else{
   const area=code.slice(0,3)
   const z=await get('https://api.zippopotam.us/ca/'+area)
   options=z.places.map(p=>({label:area+' area · '+p['place name']+' (approx.)',xy:[+p.longitude,+p.latitude]})).filter(p=>inside(p.xy))
   }
  }else if(civic){
   options=await localAddresses(civic)
  }else if(/^\d/.test(q)){
   message('Enter a house number followed by the street name.')
   return
  }else{
   const term=q.replace(/\s+(&|@)\s+/g,' and ')+(/\bottawa\b/i.test(q)?'':' Ottawa')
   options=matches(q,await get('https://www.geolocator.api.geo.ca/geolocation/en/locate?q='+encodeURIComponent(term)))
  }
  if(id!==searchId)return
  message(options.length?'Choose a starting point to update your routes.':'No nearby match. Try a street number and full street name, or GPS.')
  for(const p of options){
   let b=document.createElement('button')
   b.type='button';b.textContent=p.label;b.onclick=()=>activate(p)
   $('choices').append(b)
  }
 }catch{if(id===searchId)message('The address service could not load. Try again, use GPS or choose a neighbourhood.')}
}
function bindLocation(){
 try{let h=JSON.parse(localStorage.getItem(homeKey));if(h&&Array.isArray(h.xy)&&inside(h.xy)&&typeof h.label==='string')home=h}catch{}
 homeButtons()
 $('search').onsubmit=lookup
 $('address').oninput=clearSearch
 $('address').onchange=null
 $('usePreset').onclick=()=>activate(null)
 $('useHome').onclick=()=>{activate(home);try{localStorage.setItem('iceAutoHome','yes')}catch{}}
 $('forget').onclick=()=>{
  try{localStorage.removeItem(homeKey);localStorage.removeItem('iceAutoHome')}catch{return message('Unable to clear browser storage.')}
  if(point&&point.xy.join()===home.xy.join())activate(null)
  cache.clear();home=null;homeButtons();message('Saved home removed from this browser.')
 }
 $('saveHome').onclick=()=>{
  try{localStorage.setItem(homeKey,JSON.stringify(point));localStorage.setItem('iceAutoHome','yes');home=point;homeButtons();message('Home saved in this browser. Routes will load automatically on your next visit.')}
  catch{message('Storage unavailable. Your starting point works for this visit.')}
 }
 $('gps').onclick=()=>{
  clearSearch()
  const id=searchId
  if(!navigator.geolocation)return message('GPS unavailable. Enter a street address instead.')
  message('Waiting for location permission and GPS…')
  navigator.geolocation.getCurrentPosition(({coords:c})=>{
   if(id!==searchId)return
   const xy=[c.longitude,c.latitude]
   if(!inside(xy))return message('Outside the Ottawa area. Enter an Ottawa address instead.')
   activate({xy,label:'GPS location · accuracy ±'+Math.round(c.accuracy)+' m'})
  },()=>{if(id===searchId)message('Could not get your location. Allow location access or enter an address.')},{timeout:12000,maximumAge:30000,enableHighAccuracy:true})
 }
 $('retry').onclick=()=>{cache.delete(routeKey());render()}
}
function direct(a,b){
 const rad=Math.PI/180
 const h=Math.sin((a[1]-b[1])*rad/2)**2+Math.cos(a[1]*rad)*Math.cos(b[1]*rad)*Math.sin((a[0]-b[0])*rad/2)**2
 return 12742*Math.asin(Math.sqrt(h))
}
const routeKey=()=>(point?.xy||trips.origins[val('origin')]).map(x=>x.toFixed(4)).join(',')+'|'+mode
function journey(f){
 const dest=[f.longitude,f.latitude]
 const path=(point||swimming)?cache.get(routeKey())?.routes?.get(f.name):trips.routes[val('origin')]?.[f.name]?.[mode]
 if(path)return {km:path[0],min:path[1]}
 if(!inside(dest))return {}
 return {km:direct(point?.xy||trips.origins[val('origin')],dest),straight:true}
}
async function fetchRoutes(key,facilities){
 const [start,m]=key.split('|')
 const entry={routes:new Map(),pending:true}
 cache.set(key,entry)
 lastRequest=Date.now()
 try{
  const coords=[start,...facilities.map(f=>f.longitude+','+f.latitude)].join(';')
  const matrix=await get('https://routing.openstreetmap.de/routed-'+m+'/table/v1/'+m+'/'+coords+'?sources=0&annotations=duration,distance')
  if(matrix.code!=='Ok')throw Error()
  facilities.forEach((f,i)=>{
   const metres=matrix.distances[0][i+1],seconds=matrix.durations[0][i+1]
   if(Number.isFinite(metres)&&Number.isFinite(seconds))entry.routes.set(f.name,[metres/1000,Math.max(1,Math.round(seconds/60))])
  })
 }catch{entry.failed=true}
 entry.pending=false
 if((point||swimming)&&key===routeKey())render()
}
function updateRoutes(){
 clearTimeout(timer)
 $('retry').hidden=true
 $('routeNote').textContent=''
 if(!point&&!swimming)return
 const key=routeKey(),entry=cache.get(key)
 if(!entry){
  const fs=[...new Map([...data.map(r=>r.f),...trips.extra].map(f=>[f.name,f])).values()].filter(f=>inside([f.longitude,f.latitude]))
  timer=setTimeout(()=>fetchRoutes(key,fs),Math.max(150,1100+lastRequest-Date.now()))
 }
 if(!entry||entry.pending)$('routeNote').textContent='Calculating routes… Showing straight-line distances for now.'
 else if(entry.failed||!entry.routes.size){
  $('retry').hidden=false
  $('routeNote').textContent='Routing unavailable. Distances are straight-line estimates. Travel times are unavailable.'
 }
}
