import {newMaze} from './mazes.js';
import {WIDTH,HEIGHT,RADIUS,DT,spawn,roll,slope,trayTilt} from './rolling.js';

export const labyrinth={
 id:'labyrinth',name:'Labyrinth',goal:'Roll the white ball into the ring.',
 rules:[
  'Hold your phone nearly flat. Lower one edge to roll that way. Tilt farther to roll faster. Level the phone to slow down and stop.',
  'You can also drag anywhere on the board or use the arrow keys. Release to let the ball coast.',
  'Pick a level from 1 to 4. Higher levels have tighter passages. Restart maze puts the ball back at the start.',
  'Timing starts when the ball moves and pauses while the menu is open or the game is hidden.',
  'After a win, Same maze lets you beat your best on that board. New maze gives you a different board on the same level and your last time to beat.',
  'Open the three dots to start a new maze at any time or pick one of the five routes by number.',
  'Switching levels keeps your place. Changing routes starts that level over. Leaving Labyrinth or reloading clears all four mazes.',
  'Cheat mode shows the way from wherever you are. Tap it again to hide the dots.'
 ]
};

// Store whole tenths so records and comparisons agree with the displayed time.
function clock(tenths){
 const minutes=Math.floor(tenths/600),seconds=Math.floor(tenths/10)%60;
 return minutes+':'+String(seconds).padStart(2,'0')+'.'+tenths%10;
}
const records=new Map();
function bestTime(key){
 try{
  const value=Number(localStorage.getItem(key));
  if(Number.isSafeInteger(value)&&value>0)return Math.min(value,records.get(key)??value);
 }catch{}
 return records.get(key);
}

function dottedPath(points){
 const path=new Path2D();
 path.moveTo(...points[0]);
 for(let i=1;i<points.length-1;i++){
  const [x,y]=points[i],next=points[i+1],prev=points[i-1];
  const radius=Math.min(19,Math.hypot(x-prev[0],y-prev[1])/3,Math.hypot(x-next[0],y-next[1])/3);
  if(radius)path.arcTo(x,y,...next,radius);
  else path.lineTo(x,y);
 }
 path.lineTo(...points.at(-1));
 return path;
}

export function openMaze(parent,covered){
 const stage=document.createElement('div');
 stage.className='ball-stage labyrinth';
 stage.innerHTML=`
  <div class="maze-area">
   <canvas aria-label="Labyrinth. Roll the white ball into the ring." role="img"></canvas>
   <div class="maze-clock" hidden><span>Time <b></b></span><span class="maze-target"></span></div>
   <div class="maze-intro">
    <div role="status">
     <h1>Labyrinth</h1>
     <div class="maze-result" hidden>
      <strong></strong>
      <div class="maze-best"></div>
      <div class="maze-compare"></div>
     </div>
    </div>
    <p></p>
    <div class="maze-actions">
     <button class="primary maze-same" type="button" hidden>Same maze</button>
     <button class="primary maze-play" type="button">Play</button>
    </div>
   </div>
   <span class="maze-hint" role="status" hidden></span>
  </div>
  <div class="maze-controls">
   <div role="group" aria-label="Level"><span>level</span>
    ${[1,2,3,4].map(l=>`<button data-level="${l}" aria-label="Level ${l}">${l}</button>`).join('')}
   </div>
   <button class="maze-cheat" aria-pressed="false">Cheat mode</button>
   <button class="maze-reset">Restart maze</button>
  </div>`;
 parent.append(stage);
 const get=q=>stage.querySelector(q),canvas=get('canvas'),ctx=canvas.getContext('2d');
 const intro=get('.maze-intro'),play=get('.maze-play'),cheat=get('.maze-cheat'),hint=get('.maze-hint');
 const timer=get('.maze-clock'),time=get('.maze-clock b'),target=get('.maze-target');
 const last=new Map();
 let elapsed=0,shown=-1,recordKey,challenge;
 function showTime(){
  const tenths=Math.floor(elapsed/100);
  if(shown!==tenths){shown=tenths;time.textContent=clock(tenths);}
 }
 const lifetime=new AbortController(),options={signal:lifetime.signal};
 const sensor=window.DeviceOrientationEvent;
 const phone=sensor && window.isSecureContext && matchMedia('(pointer: coarse)').matches;
 const flat={x:0,y:0},keys=new Set();
 let board,ball,level,frame,prev=0,debt=0,drag=null,tilt=flat,guide=false;
 let entered=false,reading=false,checking=false,tipTimer,sensorTimer,art;
 get('p').innerText=phone?'Hold your phone nearly flat.\nTilt gently to roll the ball into the ring.\nOr drag and hold anywhere to steer.':
  'Roll the white ball into the ring.\nHold an arrow key or drag and hold.\nRelease to coast.';

 function draw(){
  const scale=canvas.width/WIDTH;
  ctx.setTransform(scale,0,0,scale,0,0);
  ctx.clearRect(0,0,WIDTH,HEIGHT);
  ctx.lineCap=ctx.lineJoin='round';

  ctx.strokeStyle=ctx.fillStyle='#fff';
  if(guide && !ball.won){
   ctx.setLineDash([.01,19]);ctx.lineWidth=7;
   ctx.stroke(dottedPath(board.route(ball)));ctx.setLineDash([]);
   // Leave clean air around the solid marble and the hollow ring.
   ctx.fillStyle='#000';
   for(const [x,y] of [board.goal,[ball.x,ball.y]]){
    ctx.beginPath();ctx.arc(x,y,RADIUS+7,0,Math.PI*2);ctx.fill();
   }
   ctx.fillStyle='#fff';
  }
  ctx.strokeStyle='#999';ctx.lineWidth=board.weight;ctx.stroke(art);
  ctx.strokeStyle='#fff';
  ctx.beginPath();ctx.arc(...board.goal,21,0,Math.PI*2);ctx.lineWidth=5;ctx.stroke();
  ctx.beginPath();ctx.arc(ball.x,ball.y,RADIUS,0,Math.PI*2);ctx.fill();
 }
 function resize(){
  const box=canvas.getBoundingClientRect();
  canvas.width=Math.round(box.width*devicePixelRatio);
  canvas.height=Math.ceil(canvas.width*HEIGHT/WIDTH);draw();
 }
 function clearInput(){
  keys.clear();drag=null;prev=debt=0;
 }
 // Keep the whole board with a parked ball so its destination never changes.
 const parked=new Map();
 function select(l,restart=false,chosen){
  if(ball&&!ball.won&&l!==level)parked.set(level,{board,ball:{...ball,vx:0,vy:0},elapsed});
  const saved=parked.get(l);
  level=l;
  if(!restart)board=saved?.board??newMaze(l,chosen);
  ball=saved?.ball??spawn(board);
  elapsed=saved?.elapsed??0;
  recordKey='between-us-labyrinth-best-v1-'+level+'-'+board.index;
  const prior=last.get(level);
  challenge=prior&&prior.index!==board.index?prior.time:bestTime(recordKey);
  target.textContent=challenge?'To beat '+clock(challenge):'';
  timer.hidden=!entered;showTime();
  parked.delete(l);clearInput();
  art=new Path2D();
  for(const [x,y,a,b] of board.walls){
   art.moveTo(x,y);art.lineTo(a,b);
  }
  stage.querySelectorAll('[data-level]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.level===l));
  intro.hidden=entered;draw();
 }
 function finish(){
  clearInput();
  const result=Math.max(1,Math.round(elapsed/100));
  const previous=bestTime(recordKey);
  const best=previous?Math.min(previous,result):result;
  if(best!==previous){
   records.set(recordKey,best);
   try{localStorage.setItem(recordKey,String(best));}catch{}
  }
  last.set(level,{index:board.index,time:result});
  timer.hidden=true;
  get('h1').textContent='Maze complete';
  get('.maze-result').hidden=false;
  get('.maze-result strong').textContent=clock(result);
  get('.maze-best').textContent=result>best?'Best on this maze · '+clock(best):
   previous&&result<previous?'New best on this maze':'';
  const delta=challenge-result;
  get('.maze-compare').textContent=!challenge?'':!delta?'You matched your target':
   Math.abs(delta)/10+(Math.abs(delta)===10?' second ':' seconds ')+(delta>0?'faster':'slower')+' than your target';
  get('p').textContent='Level '+level+' · Route '+(board.index+1);
  get('.maze-same').hidden=false;
  play.textContent='New maze';
  intro.hidden=false;hint.hidden=true;play.focus({preventScroll:true});
 }
 function tip(text){
  hint.textContent=text;hint.hidden=false;
  clearTimeout(tipTimer);tipTimer=setTimeout(()=>hint.hidden=true,3500);
 }
 function orientation(e){
  const g=slope(e.beta,e.gamma,screen.orientation?.angle??window.orientation??0);
  if(!g)return;
  if(!reading){reading=true;clearTimeout(sensorTimer);hint.hidden=true;}
  // Ignore face-down samples (also reported by some laptops). Every
  // face-up sample steers immediately, even on launch or after rotation.
  tilt=Math.abs(e.beta)>90?flat:trayTilt(g);
 }
 async function begin(){
  if(checking)return;
  if(entered){select(level);return;}
  checking=true;
  if(phone){
   try{
    // iOS requires this call synchronously in the Play gesture.
    if(sensor.requestPermission && await sensor.requestPermission()!=='granted')throw Error();
    if(lifetime.signal.aborted)return;
    window.addEventListener('deviceorientation',orientation,options);
    sensorTimer=setTimeout(()=>{if(!reading)tip('No tilt detected. Drag on the board to roll.');},1600);
   }catch{
    if(lifetime.signal.aborted)return;
    tip('Tilt is off. Drag on the board to roll.');
   }
  }
  entered=true;checking=false;intro.hidden=true;timer.hidden=false;clearInput();
 }
 function dismissHint(){
  clearTimeout(sensorTimer);clearTimeout(tipTimer);
  hint.hidden=true;
 }
 function key(e){
  const code=e.key.toLowerCase();
  if(!['arrowup','arrowdown','arrowleft','arrowright','w','s','a','d'].includes(code))return;
  if(e.type==='keyup'){keys.delete(code);return;}
  if(covered()||!intro.hidden||e.metaKey||e.ctrlKey||e.altKey)return;
  e.preventDefault();dismissHint();keys.add(code);
 }
 function input(){
  if(!keys.size&&!drag)return tilt;
  const held=(a,b)=>Number(keys.has(a)||keys.has(b));
  const x=drag?drag.x:held('arrowright','d')-held('arrowleft','a');
  const y=drag?drag.y:held('arrowdown','s')-held('arrowup','w');
  const s=.083/Math.max(1,Math.hypot(x,y));
  return {x:x*s,y:y*s};
 }
 function tick(now){
  frame=requestAnimationFrame(tick);
  if(covered()||!intro.hidden||document.hidden){clearInput();return;}
  const ms=prev?Math.max(0,now-prev):0;
  debt+=Math.min(.1,ms/1000);
  prev=now;
  const x=ball.x,y=ball.y,g=input();
  while(debt+1e-10>=DT && !ball.won){roll(ball,board,g);debt=Math.max(0,debt-DT);}
  // Measure active wall time even on slow frames. Exclude the unused part
  // of the final frame after the ball reaches the ring.
  if(elapsed||x!==ball.x||y!==ball.y){
   elapsed+=ms-(ball.won?debt*1000:0);
   showTime();
  }
  if(x!==ball.x||y!==ball.y||ball.won)draw();
  if(ball.won)finish();
 }
 canvas.onpointerdown=e=>{
  if(drag||e.button!==0)return;
  dismissHint();canvas.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,a:e.clientX,b:e.clientY,x:0,y:0};
 };
 canvas.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return;
  drag.x=(e.clientX-drag.a)/45;drag.y=(e.clientY-drag.b)/45;
 };
 canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=e=>{
  if(drag?.id===e.pointerId)drag=null;
 };
 window.addEventListener('keydown',key,options);window.addEventListener('keyup',key,options);
 window.addEventListener('blur',clearInput,options);
 document.addEventListener('visibilitychange',()=>{
  clearInput();tilt=flat;
 },options);
 stage.querySelectorAll('[data-level]').forEach(b=>b.onclick=()=>{
  if(+b.dataset.level!==level)select(+b.dataset.level);
 });
 cheat.onclick=()=>{guide=!guide;cheat.setAttribute('aria-pressed',guide);draw();};
 const restart=()=>select(level,true);
 get('.maze-reset').onclick=restart;
 get('.maze-same').onclick=restart;
 play.onclick=begin;
 select(1);resize();
 const observer=new ResizeObserver(resize);observer.observe(canvas);
 frame=requestAnimationFrame(tick);
 return {restart,
  get title(){return 'Level '+level+' · Route '+(board.index+1);},
  routes(close){
   const choices=document.createDocumentFragment();
   const caption=document.createElement('div');
   caption.className='maze-route-label';
   caption.textContent='Choose a route';
   if(entered&&!ball.won){
    const paused=document.createElement('span');
    paused.textContent='Paused at '+clock(shown);
    caption.append(paused);
   }
   const row=document.createElement('div');
   row.className='maze-routes';
   const action=(label,onClick)=>{
    const b=document.createElement('button');b.textContent=label;b.type='button';
    b.onclick=()=>{close();onClick();};row.append(b);return b;
   };
   action('New maze',()=>select(level));
   for(let i=0;i<board.count;i++){
    const b=action(i+1,()=>{if(i!==board.index)select(level,false,i);});
    b.setAttribute('aria-label','Route '+(i+1));
    b.setAttribute('aria-pressed',i===board.index);
   }
   choices.append(caption,row);
   return choices;
  },
  stop(){
  lifetime.abort();cancelAnimationFrame(frame);clearTimeout(tipTimer);clearTimeout(sensorTimer);
  observer.disconnect();stage.remove();
 }};
}
