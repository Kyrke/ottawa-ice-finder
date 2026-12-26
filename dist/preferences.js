let shortcut='',onlyStars=false,stars=new Set()
const prefs=['distance','limit','type','sort','prep','lace','minimum','wait']
const starKey=f=>f.url.split('/edit')[0]
const starred=f=>stars.has(starKey(f))
function savePrefs(){
 try{
  localStorage.setItem('icePrefs',JSON.stringify([val('origin'),mode]))
  localStorage.setItem((swimming?'poolFilters':'iceFilters'),JSON.stringify(Object.fromEntries(prefs.map(k=>[k,val(k)]))))
 }catch{}
}
function pick(key){
 shortcut=shortcut===key?'':key
 let d=today,start='00:00',end='24:00'
 if(shortcut==='school'){start='15:00';end='18:00'}
 if(shortcut==='night')start='18:00'
 if(shortcut==='morning'){d=plus(1);end='12:00'}
 if(shortcut==='weekend')d=plus(day(today).getUTCDay()===0?0:6-day(today).getUTCDay())
 if(shortcut)$('date').value=d
 $('start').value=start;$('end').value=end
 render()
}
function bindPrefs(){
 try{
  const saved=JSON.parse(localStorage.getItem((swimming?'poolFilters':'iceFilters'))||'{}')
  for(const k of prefs)if([...$(k).options].some(o=>o.value===saved[k]))$(k).value=saved[k]
  stars=new Set(JSON.parse(localStorage.getItem((swimming?'poolStars':'iceStars'))||'[]'))
  if(localStorage.getItem('iceAutoHome')==='yes'&&home)activate(home)
 }catch{}
 $('shortcuts').onclick=e=>{if(e.target.dataset.pick)pick(e.target.dataset.pick)}
 for(const k of ['start','end','date'])$(k).onchange=()=>{if(k==='date'||shortcut!=='weekend')shortcut='';render()}
 $('stars').onclick=()=>{onlyStars=!onlyStars;render()}
 $('results').addEventListener('click',e=>{
  const b=e.target.closest('[data-star]')
  if(!b)return
  const f=visibleRows[+b.dataset.star].f,key=starKey(f)
  if(stars.has(key))stars.delete(key);else stars.add(key)
  try{localStorage.setItem((swimming?'poolStars':'iceStars'),JSON.stringify([...stars]))}catch{$('starHint').textContent='Favourites will last for this visit only.'}
  render()
  const target=$('results').querySelector('[data-star="'+b.dataset.star+'"]')||$('stars')
  target.focus({preventScroll:true})
 })
}
function toolsState(){
 savePrefs()
 $('shortcuts').hidden=instant
 for(const b of $('shortcuts').children)b.setAttribute('aria-pressed',shortcut===b.dataset.pick)
 $('stars').textContent='★ Favourites only'+(stars.size?' · '+stars.size:'')
 $('stars').setAttribute('aria-pressed',onlyStars)
 $('starHint').textContent=onlyStars&&!stars.size?'Tap Favourites only again, then star a facility to save it.':''
}
function fee(r){
 if(r.swim)return 'Check pool rates'
 if(r.free)return 'Free · Sensplex'
 const weekday=day(r.date).getUTCDay()
 if(r.playFree||/play free/i.test(r.a?.rawActivity||'')||weekday===6&&r.date.startsWith('2026'))return 'Play Free · child + adult'
 if(weekday===0)return 'Check Sunday Play Free eligibility'
 return r.date.startsWith('2026')?'~$7 for two · family rate':'Check current City rate'
}
function dayTitle(d){return fmt(d,{weekday:'short',month:'short',day:'numeric'})}
