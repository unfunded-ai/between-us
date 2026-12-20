import { Engine, pace } from './physics/engine.mjs'
import { Sound } from './audio/sound.mjs'
import { View, previewScore } from './render.mjs'

const $=id=>document.getElementById(id)
// Inside Between Us (index.html?inside) the Between Us menu replaces Pause, Home and Sound, and Between Us keeps the offline copy.
const inside=new URLSearchParams(location.search).has('inside')
if(inside)document.documentElement.classList.add('inside')
const names={rocket:'Rocket Club',orbital:'Orbital'}
const view=new View(), sheet=$('sheet')
const format=n=>n.toLocaleString('en-US')
const key='pinball.personal.v1'
let records={rocket:0,orbital:0,muted:false}, storage=true
try{
 const data=JSON.parse(localStorage.getItem(key))
 if(data)for(const k of Object.keys(records))if(typeof data[k]===typeof records[k])records[k]=data[k]
}catch{storage=false}
function showBests(){
 for(const button of document.querySelectorAll('[data-table]')){
  const id=button.dataset.table, canvas=button.querySelector('canvas')
  const best=Number.isSafeInteger(records[id])&&records[id]>=0?records[id]:0
  canvas.setAttribute('aria-label','Best '+format(best))
  previewScore(canvas,id,best)
 }
}
showBests()
function store(){
 try{localStorage.setItem(key,JSON.stringify(records))}
 catch{storage=false;$('status').textContent='Scores last only until you close this game.'}
}
let engine,audio,table,g,phase='home',last=0,remainder=0,paused=false,loading=false
let impulse=[0,0],inputs=[false,false],pointers=new Map(),charge=null,notice='',until=0
const dt=1/480
function dialog(title,message,choices){
 sheet.querySelector('h2').textContent=title
 $('message').innerHTML=message
 $('choices').replaceChildren()
 for(const [label,fn] of choices){
  const b=document.createElement('button')
  b.textContent=label;b.onclick=()=>{sheet.close();fn()};$('choices').append(b)
 }
 if(!sheet.open)sheet.showModal()
}
sheet.oncancel=e=>{e.preventDefault();$('choices').firstElementChild.click()}
function help(back){
 dialog('How to play',`<p><b>Launch.</b> Tap Launch ball, or drag down on the table and let go. Pull farther for a stronger shot.</p>
 <p><b>Flip.</b> Tap anywhere on the left or right half. Use both thumbs together. Hold to catch a slow ball, then release and tap to aim.</p>
 ${inside?'<p><b>Menu.</b> Tap the three dots at the top to pause, start over, change table or turn the sound off.</p>':'<p><b>Home.</b> Tap the house below Pause to choose a table. During a game, tap Keep playing to cancel or Go home to end the round.</p>'}
 <p><b>Rocket Club.</b> Knock down the four stars on the right. Each pays 2,000 once. Clear all four for an extra 10,000, then 25,000, then 50,000 each time. The stars pop back up after each bonus. Spin the wheel on the left for extra points.</p>
 <p><b>Orbital.</b> Aim at the circled arrows in the center and on the right. Complete each ramp to turn its arrow into a check. Get both for three-ball multiball, then repeat for jackpots. The printed 2× to 8× lights are decorative.</p>
 <p>Three turns per game. Lose a ball in the first ten seconds and you get one automatic save for that turn.</p>`,[['Got it',back]])
}
function scores(message=''){
 dialog('Best scores',`<p>Rocket Club <b>${format(records.rocket)}</b></p><p>Orbital <b>${format(records.orbital)}</b></p><p>${message||'Your best scores stay on this device. Save a copy to take them to another device.'}</p>`,[['Back',()=>{}],['Save a copy',backup],['Load scores',()=>{$('restore').click()}]])
}
function backup(){
 const url=URL.createObjectURL(new Blob([JSON.stringify({pinball:1,rocket:records.rocket,orbital:records.orbital})],{type:'application/json'}))
 const a=document.createElement('a');a.download='Pinball scores.json';a.href=url;document.body.append(a);a.click();a.remove()
 setTimeout(()=>URL.revokeObjectURL(url),60000)
}
$('restore').onchange=async e=>{
 const f=e.target.files[0];e.target.value=''
 if(!f)return
 try{
  if(f.size>4096)throw Error()
  const copy=JSON.parse(await f.text())
  if(copy.pinball!==1||!Object.keys(names).every(k=>Number.isSafeInteger(copy[k])&&copy[k]>=0&&copy[k]<1e12))throw Error()
  for(const k of Object.keys(names))records[k]=Math.max(records[k],copy[k])
  store();showBests();scores(storage?'Kept the higher score for each table.':'Scores loaded for this session only.')
 }catch{scores('Choose a Pinball scores file. Your scores are unchanged.')}
}
$('help').onclick=()=>help(()=>{})
$('scores').onclick=()=>scores()
function mute(){
 records.muted=!records.muted;store();soundState()
 if(!records.muted)audio.unlock()
}
function soundState(){
 audio.mute(records.muted)
 $('waves').setAttribute('d',records.muted?'M16 10l5 5m0-5l-5 5':'M16 9q3 3 0 6M19 6q6 6 0 12')
 $('sound').setAttribute('aria-label',records.muted?'Turn on sound':'Mute sound')
}
$('sound').onclick=mute
function select(){
 showBests()
 clearInput();audio?.destroy();audio=null;g=null;engine=null
 paused=false;phase='home';$('home').hidden=false;$('play').hidden=true
}
function freeze(){
 clearInput();paused=true;audio.update(0);audio.mute(true);paint()
 store()
}
function pause(){
 if(!g||paused||phase==='over')return
 freeze()
 pausedMenu()
}
function untouched(){return phase==='ready' && g.turn===1}
$('goHome').onclick=()=>{
 if(!g||paused||phase==='over')return
 if(untouched())return select()
 freeze()
 confirmEnd(false,true)
}
function pausedMenu(){
 dialog('Paused',`<p style="text-align:center">${names[table]} · Ball ${g.turn} of 3<br><b>${format(g.score)} points</b></p>`,
 [['Resume',resume],['How to play',()=>help(pausedMenu)],['Start over',()=>confirmEnd(true)],['Change table',()=>untouched()?select():confirmEnd(false)]])
}
function confirmEnd(again,home=false){
 const action=again?'Start over':home?'Go home':'Choose a table'
 const saved=storage?'Your best score will stay.':'Scores last only until you close this game.'
 dialog(home?'Go home?':'End this game?',`<p>You’ll end this round of ${names[table]}. ${saved}</p>`,[['Keep playing',resume],[action,again?newGame:select]])
}
function resume(){
 soundState();audio.unlock();last=0;paused=false;clearInput();layout()
}
$('pause').onclick=pause
function clearInput(){
 pointers.clear();impulse=[0,0];charge=null;inputs=[false,false]
 for(const id of ['left','right'])$(id).classList.remove('held')
 $('launch').style.removeProperty('--charge')
}
function event(type,x,y,value){
 const speed=['flipper','wall'].includes(type)?Math.min(1,.1+value/2):1
 audio.play(type,x,speed,value)
 view.effect(type,x,y,value,g.time)
 if(type==='drain'){
  if(value>0||g.extra.length)return
  clearInput();audio.update(0)
  phase='between';g.next=g.time+1.12
  if(g.time<g.saveUntil){
   g.saveUntil=0;g.retry=true;show('Ball saved',1.8);audio.play('save')
  }else show(g.turn===3?'Game over':'Ball '+(g.turn+1)+' up next',1.1)
  return
 }
 let points=0
 switch(type){
 case 'search':show('Ball freed',1);break
 case 'bumper':points=500;break
 case 'sling':points=100;break
 case 'lane':points=1000;break
 case 'spinner':points=2500;show('Spin +2,500',.75);break
 case 'target':
  points=2000
  if(table==='orbital')g.targets|=1<<value
  const bank=table==='rocket'?engine.down:g.targets
  if(bank===15){
   g.targets=0
   const award=[10000,25000,50000][Math.min(2,g.sets++)]
   points+=award;show('Bonus +'+format(award),1.6);audio.play('bonus')
  }else show(table==='rocket'?'+2,000 · '+ones(bank)+'/4 stars':'Rockets '+ones(bank)+' of 4',1.1)
  break
 case 'ramp':
  points=5000
  if(g.extra.length||engine.balls.length>1){
   points+=50000;audio.play('bonus');show('Jackpot +50,000',1.5)
  }else{
   g.ramps|=1<<value
   if(g.ramps===3){
    g.ramps=0;g.saveUntil=0;g.extra.push(g.time+.32,g.time+1.18)
    audio.play('multiball');show('Multiball!',2)
   }else show(value?'Right ramp complete':'Center complete',1.5)
  }
  break
 }
 if(points){
  g.score+=points
  if(g.score>records[table])records[table]=g.score
 }
}
function ones(mask){return mask.toString(2).replaceAll('0','').length}
function show(text,seconds){notice=text;until=g.time+seconds}
function newGame(){
 clearInput();soundState();audio.unlock()
 engine=new Engine(table,event)
 g={score:0,turn:1,time:0,targets:0,ramps:0,sets:0,extra:[],retry:false,saveUntil:0,startBest:records[table]}
 paused=false;phase='ready';last=0;remainder=0;until=0;view.events=[];paint()
}
async function openTable(which){
 if(loading)return
 loading=true;table=which;audio=new Sound(table);soundState();audio.unlock()
 $('status').textContent='Opening '+names[which]+'…'
 try{
  $('play').classList.toggle('space',table==='orbital')
  await view.open(table)
  $('home').hidden=true;$('play').hidden=false
  view.resize();newGame();layout()
  $('status').textContent='';if(navigator.serviceWorker?.controller)document.body.dataset.offline='ready'
 }catch(err){
  console.error(err);select();$('status').textContent='Reconnect and open the table again.'
 }finally{loading=false}
}
for(const button of document.querySelectorAll('[data-table]'))button.onclick=()=>openTable(button.dataset.table)
function serve(strength=.72){
 if(phase!=='ready'||paused)return
 audio.unlock();clearInput();engine.launch(strength);audio.play('launch',910)
 phase='live';last=0;g.saveUntil=g.time+10*pace;show('Tap anywhere left or right',2.4)
 paint()
}
$('launch').onclick=()=>serve()
function end(){
 phase='over';audio.play('over');store()
 dialog(g.score>g.startBest?'New best!':'Game over',`<p style="text-align:center">${names[table]}<br><b style="font-size:28px">${format(g.score)}</b><br>Best ${format(records[table])}</p>`,[['Play again',newGame],['Choose a table',select]])
}
function step(){
 g.time+=dt
 if(g.extra.length&&g.time>=g.extra[0]){
  g.extra.shift();engine.launch(g.extra.length?.62:.94);audio.play('launch',950)
 }
 engine.step(dt,inputs[0]||impulse[0]>g.time,inputs[1]||impulse[1]>g.time)
 if(phase==='between'&&g.time>=g.next){
  store()
  if(g.retry){g.retry=false;engine.launch(.58);phase='live';audio.play('launch',950)}
  else if(g.turn===3)end()
  else{g.turn++;phase='ready';until=0}
 }
}
function set(id,text){const e=$(id);if(e.textContent!==text)e.textContent=text}
function paint(){
 const ready=phase==='ready'
 $('launch').hidden=!ready;$('hands').hidden=ready
 set('turn','Ball '+g.turn+' / 3')
 set('best','Best '+format(records[table]))
 let goal=table==='rocket'?'Stars on right · '+ones(engine.down)+'/4':(engine.balls.length>1||g.extra.length?'Ramps for jackpots':g.ramps===1?'1/2 · Aim right':g.ramps===2?'1/2 · Aim center':'0/2 · Aim at circled arrows')
 if(ready)goal=charge?'Release to launch':'Tap or pull down'
 else if(until>g.time)goal=notice
 else if(g.time<g.saveUntil && (table==='rocket'||!g.ramps))goal=(g.saveUntil-g.time>4*pace?'Hold a flipper to catch':'Ball save · '+Math.ceil((g.saveUntil-g.time)/pace)+'s left')
 set('goal',goal)
 const position=engine.view()
 view.draw(position,g.score,g.targets,g.ramps,g.time,ready)
 const b=position.balls[0]
 if(!paused)audio.update(b?.speed||0,b?.x)
}
function loop(ms){
 requestAnimationFrame(loop)
 if(!g||paused||phase==='over'||phase==='ready')return
 if(last && ms-last>2200)last=ms
 remainder+=last?Math.min(.1,(ms-last)/1000)*pace:0;last=ms
 while(remainder>=dt&&phase!=='over'&&phase!=='ready'){step();remainder-=dt}
 paint()
}
function hold(id,side){
 if(phase!=='live'||paused)return
 pointers.set(id,side)
 if(!inputs[side]){
  inputs[side]=true;impulse[side]=g.time+.032;audio.play('flip',side?815:210)
  $(side?'right':'left').classList.add('held')
 }
}
function lift(id){
 if(!pointers.has(id))return
 const side=pointers.get(id);pointers.delete(id)
 if(!Array.from(pointers.values()).includes(side)){
  inputs[side]=false;audio.play('release',side?815:210)
  $(side?'right':'left').classList.remove('held')
 }
}
const play=$('play')
// Suppress the iOS long-press loupe without interrupting pointer capture.
$('hands').addEventListener('touchstart',e=>e.preventDefault(),{passive:false})
play.oncontextmenu=e=>e.preventDefault()
play.onpointerdown=e=>{
 if(paused||!g||e.button!==0||e.target.closest('#pause,#goHome,#sound'))return
 e.preventDefault()
 play.setPointerCapture(e.pointerId)
 if(phase==='ready'){
  if(!charge){charge={id:e.pointerId,start:e.clientY,d:0,button:!!e.target.closest('#launch,#cabinet')};paint()}
 }else hold(e.pointerId,e.clientX<innerWidth/2?0:1)
}
play.onpointermove=e=>{
 if(!charge||charge.id!==e.pointerId)return
 charge.d=Math.max(0,Math.min(1,(e.clientY-charge.start)/Math.min(150,innerHeight*.16)))
 $('launch').style.setProperty('--charge',charge.d*100+'%')
}
function release(e){
 if(charge?.id===e.pointerId){
  const {d,button}=charge;clearInput()
  if(e.type==='pointerup'&&(button||d>.05))serve(d>.05?d:.72)
  else if(g)paint()
 }
 lift(e.pointerId)
}
for(const type of ['pointerup','pointercancel','lostpointercapture'])play.addEventListener(type,release)
document.addEventListener('keydown',e=>{
 if(!g||sheet.open||e.repeat)return
 if(e.key==='Escape'||e.key==='p')pause()
 if(e.key===' '){e.preventDefault();serve()}
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();hold(e.key,e.key==='ArrowLeft'?0:1)}
})
document.addEventListener('keyup',e=>lift(e.key))
function layout(){
 const landscape=innerWidth>innerHeight
 $('rotate').hidden=!landscape
 if(landscape&&g&&phase==='live')pause()
 if(g&&!landscape){view.resize();paint()}
}
function interrupt(){
 if(!g)return
 store()
 if(phase!=='over'&&!paused)pause()
}
window.addEventListener('resize',layout)
window.addEventListener('pagehide',interrupt)
window.addEventListener('blur',()=>{clearInput();if(document.hidden)interrupt()})
document.addEventListener('visibilitychange',()=>{if(document.hidden)interrupt()})
layout()
requestAnimationFrame(loop)
// What Between Us asks of the game from its own menu.
window.pinballHost={
 table:()=>g?names[table]:null,
 pause(){if(g&&!paused&&phase!=='over')freeze()},
 resume(){if(g&&paused&&phase!=='over'&&!sheet.open)resume()},
 restart(){if(g){if(sheet.open)sheet.close();newGame()}},
 home(){if(sheet.open)sheet.close();if(g||phase!=='home')select()},
 muted:()=>records.muted,
 sound(){records.muted=!records.muted;store();if(audio)soundState()}
}
if(!inside&&'serviceWorker' in navigator){
 navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(()=>{
  if(storage&&!loading)$('status').textContent='';document.body.dataset.offline='ready'
 }).catch(()=>{$('status').textContent='Connect to finish saving for offline play.'})
}

