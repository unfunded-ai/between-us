// Air hockey. You are at the bottom, the other player at the top. Your mallet goes wherever your finger goes (it sits just above the fingertip, in view), anywhere in your
// own half, up to the middle line. The puck leaves the mallet as hard as it is hit. A goal at each end, 30% of the back wall
// (measured from a photo of a tournament table). First to 7. Mallets and puck are smooth and round; the walls, the line and the
// numbers are the same big square pixels as in Tennis.
// The first half of this file is plain arithmetic and touches no screen. The second half draws the table and follows the finger.
//
// On two phones each phone draws the table from its own end. The phone in whose half the puck is, is in charge of the puck:
// it alone moves it, and it alone says when the puck has gone into its own goal. At the middle line it hands the puck over.
// In the far half this phone only shows where the other phone says the puck is.
import {clamp,DIGITS} from './tennis.js';

// The puck is true to the table: a 3.25 inch puck on a playing surface about 45 inches wide is 7% of the width.
export const W=160,WALL=2,GOAL=48,MALLET=13,PUCK=5.6,TARGET=7;
// How far above the fingertip the middle of the mallet sits, so the mallet is seen and not covered by the finger.
export const GRIP=18;
// The puck keeps most of its speed off a wall and off a mallet, slows a little as it glides, and has a top speed so the eye can follow it.
export const BOUNCE=.9,KICK=.85,GLIDE=.28,TOP=420;
// A finger crosses the whole table in a blink, far faster than an arm crosses a real one. So the puck takes only this share of
// the speed of a mallet moved by a finger: a medium push sends it down the table in about a second, not in a blink.
export const DRIVE=.5;
const POST0=(W-GOAL)/2,POST1=(W+GOAL)/2;
export const inMouth=x=>x>POST0&&x<POST1;
// Where a mallet may be: its own half, up to the middle line. half: 1 the near half (bottom), -1 the far half (top).
export function keepIn(x,y,L,half){
 return {x:clamp(x,WALL+MALLET,W-WALL-MALLET),y:half>0?clamp(y,L/2+MALLET,L-WALL-MALLET):clamp(y,WALL+MALLET,L/2-MALLET)};
}
function slow(p){const v=Math.hypot(p.vx,p.vy);if(v>TOP){p.vx*=TOP/v;p.vy*=TOP/v;}}
// The puck against one mallet. A mallet that stands still is a wall. A mallet that moves gives the puck its own speed on top,
// or the share m.drive of it (a mallet under a finger, see DRIVE).
export function strike(p,m){
 const dx=p.x-m.x,dy=p.y-m.y,gap=Math.hypot(dx,dy),reach=MALLET+PUCK;
 if(gap>=reach)return false;
 const nx=gap?dx/gap:0,ny=gap?dy/gap:(m.y>p.y?-1:1);
 p.x=m.x+nx*reach;p.y=m.y+ny*reach;
 const share=m.drive??1,closing=(p.vx-(m.vx||0)*share)*nx+(p.vy-(m.vy||0)*share)*ny;
 if(closing<0){p.vx-=(1+KICK)*closing*nx;p.vy-=(1+KICK)*closing*ny;slow(p);}
 return true;
}
// The puck against the walls. Each end wall has the goal in its middle: there the puck goes through, and the two ends of the wall
// beside the goal turn it aside like the corner of a post. Returns 1 when the puck is wholly in the near goal, -1 in the far goal, else 0.
export function walls(p,L){
 if(p.x<WALL+PUCK){p.x=WALL+PUCK;p.vx=Math.abs(p.vx)*BOUNCE;}
 else if(p.x>W-WALL-PUCK){p.x=W-WALL-PUCK;p.vx=-Math.abs(p.vx)*BOUNCE;}
 for(const end of [-1,1]){
  const line=end<0?WALL:L-WALL,past=end<0?line-p.y:p.y-line;
  if(past<=-PUCK)continue;
  if(!inMouth(p.x)){if(end<0){p.y=line+PUCK;p.vy=Math.abs(p.vy)*BOUNCE;}else{p.y=line-PUCK;p.vy=-Math.abs(p.vy)*BOUNCE;}continue;}
  for(const post of [POST0,POST1]){
   const dx=p.x-post,dy=p.y-line,gap=Math.hypot(dx,dy);
   if(gap<PUCK&&gap>0){const nx=dx/gap,ny=dy/gap,into=p.vx*nx+p.vy*ny;p.x=post+nx*PUCK;p.y=line+ny*PUCK;if(into<0){p.vx-=(1+BOUNCE)*into*nx;p.vy-=(1+BOUNCE)*into*ny;}}
  }
  if(past>PUCK)return end;
 }
 return 0;
}
// Moves the puck for t seconds in small steps, so a fast puck never jumps through a mallet. mallets: [{x,y,vx,vy,px,py}] where
// px,py is where the mallet was at the start of this time, so a fast swipe meets the puck on its way.
export function glide(p,t,L,mallets=[]){
 const steps=Math.max(1,Math.ceil(t*(TOP+700)/3)),h=t/steps;
 for(let i=1;i<=steps;i++){
  p.x+=p.vx*h;p.y+=p.vy*h;
  const ease=Math.exp(-GLIDE*h);p.vx*=ease;p.vy*=ease;
  for(const m of mallets){const f=i/steps;strike(p,{x:m.px+(m.x-m.px)*f,y:m.py+(m.y-m.py)*f,vx:m.vx,vy:m.vy,drive:m.drive});}
  const goal=walls(p,L);if(goal)return goal;
 }
 return 0;
}
// The same table seen from the other end.
export const turn=(p,L)=>({x:W-p.x,y:L-p.y,vx:-(p.vx||0),vy:-(p.vy||0)});

// ---- The table on the screen ----
const GREY='#6e6e6e',WHITE='#fff',PAUSE=1100,LISTEN=90;
const finite=n=>typeof n==='number'&&Number.isFinite(n);

export function hockeyRink({canvas,over,result,again,code,send,toast,covered}){
 const ctx=canvas.getContext('2d');
 // me: 0 on the phone that started, 1 on the phone that joined. phase: idle, pause (the puck lies still before play), play, over.
 // owner: who is in charge of the puck. Against the computer that is always this phone.
 const S={mode:null,L:0,own:0,me:0,names:['Player 1','Player 2'],g:0,live:false,scores:[0,0],
  mallet:{x:W/2,y:0,vx:0,vy:0,px:W/2,py:0,drive:DRIVE},far:{x:W/2,y:0,vx:0,vy:0,px:W/2,py:0},farAim:{x:W/2,y:0},finger:null,
  puck:null,phase:'idle',owner:'me',timer:0,rest:0,
  // Two phones: the number of the latest event and the latest event this phone made. shown: the puck as drawn while the other phone has it.
  k:0,out:null,told:null,slip:{x:0,y:0},nagAt:0,
  // The computer: how far off its aim is at the moment.
  off:0,offIn:0,skill:.4};
 let raf=0,last=0,beatTimer=0,listening=false,saying=false,more=false,fails=0,gone=false;
 const phones=()=>S.mode==='phones',visible=()=>canvas.offsetParent!==null,mine=()=>S.scores[S.me],theirs=()=>S.scores[1-S.me];
 const home=()=>{Object.assign(S.mallet,{x:W/2,y:S.L*.82,vx:0,vy:0,px:W/2,py:S.L*.82});Object.assign(S.far,{x:W/2,y:S.L*.18,vx:0,vy:0,px:W/2,py:S.L*.18});S.farAim={x:W/2,y:S.L*.18};S.finger=null;};

 // ---- The game ----
 // The puck is laid down, still, in the half of the player who is to hit it.
 function serve(to){
  S.owner=phones()?to:'me';S.puck={x:W/2,y:to==='me'?S.L*.68:S.L*.32,vx:0,vy:0};S.phase='pause';S.timer=PAUSE;S.told=null;S.slip={x:0,y:0};
  showOver(false);
 }
 function newGame(){
  S.scores=[0,0];
  // Against the computer the first puck is yours. On two phones it falls to one of the two by chance.
  serve(phones()&&Math.random()<.5?'far':'me');
  if(phones())author('serve');
 }
 // The puck went into a goal: end 1 is this phone's own goal, -1 the far one. The player who let it in gets the next puck.
 function goal(end){
  const loser=end>0?S.me:1-S.me,winner=1-loser;
  S.scores[winner]++;
  if(S.mode==='computer')S.skill=clamp(S.skill+(winner===S.me?.07:-.1),0,1);
  if(S.scores[winner]>=TARGET){S.phase='over';S.puck=null;showOver(true);if(phones())author('over');}
  else{serve(loser===S.me?'me':'far');if(phones())author('serve');}
 }
 // The computer keeps between the puck and its goal, and comes out to hit a puck that is in its half. How quick and how sure it is
 // follows the player: every goal the player scores makes it a little quicker, every goal it scores makes it slower by a little more.
 // So it settles where the player scores somewhat more than half of the goals: a real game, and beatable.
 function computer(dt){
  const m=S.far,p=S.puck,pace=105+85*S.skill;
  S.offIn-=dt;if(S.offIn<=0){S.off=(Math.random()*2-1)*(13-7*S.skill);S.offIn=.5+Math.random();}
  let tx=W/2,ty=WALL+MALLET+14,speed=pace*.8;
  if(p&&S.phase==='play'){
   if(p.y<S.L/2+2){
    speed=pace;
    // A puck that has got behind the mallet is fetched by going round it, not by pushing it into the goal.
    if(p.y<m.y-2){tx=Math.abs(m.x-p.x)<MALLET+PUCK+2?p.x+(p.x<W/2?1:-1)*(MALLET+PUCK+6):m.x;ty=p.y-MALLET;}
    else{tx=p.x+S.off;ty=p.y-5;}
   }else tx=clamp(W/2+(p.x-W/2)*.55+S.off*.5,POST0,POST1);
  }
  const dx=tx-m.x,dy=ty-m.y,gap=Math.hypot(dx,dy),go=Math.min(gap,speed*dt),spot=keepIn(m.x+(gap?dx/gap*go:0),m.y+(gap?dy/gap*go:0),S.L,-1);
  m.vx=(spot.x-m.x)/dt;m.vy=(spot.y-m.y)/dt;m.x=spot.x;m.y=spot.y;
 }
 function step(dt){
  if(!dt)return;
  if(S.rest>0){S.rest-=dt;return;}
  // The mallet is where the finger is. Its speed is taken from how far it came since the last picture.
  const m=S.mallet;m.px=m.x;m.py=m.y;
  if(S.finger){const spot=keepIn(S.finger.x,S.finger.y,S.L,1);m.x=spot.x;m.y=spot.y;}
  m.vx=m.vx*.45+(m.x-m.px)/dt*.55;m.vy=m.vy*.45+(m.y-m.py)/dt*.55;
  const quick=Math.hypot(m.vx,m.vy);if(quick>700){m.vx*=700/quick;m.vy*=700/quick;}
  const f=S.far;f.px=f.x;f.py=f.y;
  if(S.mode==='computer')computer(dt);
  else if(phones()){f.x+=(S.farAim.x-f.x)*Math.min(1,dt*16);f.y+=(S.farAim.y-f.y)*Math.min(1,dt*16);}
  if(S.phase==='pause'){S.timer-=dt*1000;if(S.timer<=0)S.phase='play';}
  S.slip.x*=Math.exp(-dt*12);S.slip.y*=Math.exp(-dt*12);
  if(!S.puck||(S.phase!=='play'&&S.phase!=='pause'))return;
  const p=S.puck;
  if(S.owner==='me'){
   // While the puck lies still before play, a mallet can already set it going.
   const end=glide(p,dt,S.L,phones()?[m]:[m,f]);
   if(S.phase==='pause'&&(p.vx||p.vy))S.phase='play';
   // A puck held against a wall stops the mallet: the mallet does not ride over it.
   if(!end)for(const who of phones()?[m]:[m,f]){const dx=who.x-p.x,dy=who.y-p.y,gap=Math.hypot(dx,dy);if(gap&&gap<MALLET+PUCK-.5){who.x=p.x+dx/gap*(MALLET+PUCK);who.y=p.y+dy/gap*(MALLET+PUCK);}}
   if(end){if(phones()&&end<0){p.y=WALL+PUCK;p.vy=Math.abs(p.vy);}else{goal(end);return;}}
   // Over the middle line and still going: the other phone takes charge of it.
   if(phones()&&p.y<S.L/2-1&&p.vy<0){S.owner='far';S.told=null;author('cross');}
  }else{
   // The other phone has the puck. Until it says where the puck is, the puck is shown going on, slowly. Then it follows what that phone says.
   if(S.told){glide(S.told,dt,S.L);if(S.told.y>S.L/2)S.told.y=S.L/2;p.x+=(S.told.x-p.x)*Math.min(1,dt*14);p.y+=(S.told.y-p.y)*Math.min(1,dt*14);}
   else{glide(p,dt*.5,S.L);if(p.y>S.L/2){p.y=S.L/2;p.vy=0;}}
   if(!S.nagAt)S.nagAt=performance.now();
  }
 }

 // ---- Two phones ----
 const out4=p=>{const w=S.me?turn(p,S.L):p;return [w.x,w.y,w.vx||0,w.vy||0].map(n=>Math.round(n*10)/10);};
 const in4=a=>{const p={x:a[0],y:a[1],vx:a[2],vy:a[3]};return S.me?turn(p,S.L):p;};
 function author(kind){
  S.k++;
  S.out={g:S.g,k:S.k,kind,s:[...S.scores],to:S.owner==='me'?S.me:1-S.me,b:S.puck?out4(S.puck):[0,0,0,0]};
  say();
 }
 const wellFormed=e=>!!e&&e.g===S.g&&Number.isInteger(e.k)&&e.k>0&&['serve','cross','over'].includes(e.kind)&&(e.to===0||e.to===1)
  &&Array.isArray(e.s)&&e.s.length===2&&e.s.every(n=>Number.isInteger(n)&&n>=0&&n<=TARGET)&&Array.isArray(e.b)&&e.b.length===4&&e.b.every(finite);
 function receive(message){
  if(!message||message.g!==S.g)return;
  if(Array.isArray(message.p)&&message.p.every(finite)){const spot=in4([message.p[0],message.p[1],0,0]);S.farAim=keepIn(spot.x,spot.y,S.L,-1);}
  const event=message.ev;
  if(wellFormed(event)){
   const ownAtSeen=!!S.out&&S.out.k===S.k;
   if(event.k>S.k||(event.k===S.k&&ownAtSeen&&S.me===1)){
    if(event.k===S.k)S.out=null;
    S.k=event.k;S.scores=[...event.s];S.told=null;S.nagAt=0;
    if(event.kind==='over'){S.phase='over';S.puck=null;showOver(true);}
    else{
     const was=S.puck,puck=in4(event.b);
     S.owner=event.to===S.me?'me':'far';
     if(event.kind==='cross'){
      // The puck comes over the middle line toward this phone. It is drawn on from where it was shown, so it does not jump.
      if(S.owner==='me'){puck.y=Math.max(puck.y,S.L/2);puck.vy=Math.abs(puck.vy);if(was)S.slip={x:was.x-puck.x,y:was.y-puck.y};}
      S.phase='play';
     }else{S.phase='pause';S.timer=PAUSE;S.slip={x:0,y:0};}
     S.puck=puck;showOver(false);
    }
   }
  }
  // Where the other phone says the puck is, while it has it.
  if(S.owner==='far'&&message.e===S.k&&Array.isArray(message.q)&&message.q.length===4&&message.q.every(finite)&&S.puck){S.told=in4(message.q);S.nagAt=0;}
 }
 const word=()=>({g:S.g,k:S.out?S.out.k:0,e:S.k,ev:S.out,p:out4(S.mallet).slice(0,2),q:S.owner==='me'&&S.puck&&S.phase!=='over'?out4(S.puck):null});
 const talking=()=>S.live&&phones()&&!gone&&visible();
 async function beat(){
  clearTimeout(beatTimer);
  if(!talking()||listening)return;
  if(document.hidden){beatTimer=setTimeout(beat,400);return;}
  const room=code();if(!room){beatTimer=setTimeout(beat,300);return;}
  listening=true;
  const g=S.g;
  try{
   const answer=await send(room,S.me,word(),LISTEN,S.k);
   fails=0;
   if(answer.gone)gone=true;else if(g===S.g&&S.live)receive(answer.other);
  }catch{if(++fails===12)toast('Waiting for the Internet…');}
  finally{listening=false;}
  beatTimer=setTimeout(beat,fails?Math.min(1200,150*fails):0);
 }
 async function say(){
  if(!talking())return;
  if(saying){more=true;return;}
  const room=code();if(!room)return;
  saying=true;
  const g=S.g;
  try{const answer=await send(room,S.me,word(),0,S.k);if(answer.gone)gone=true;else if(g===S.g&&S.live)receive(answer.other);}
  catch{}
  finally{saying=false;}
  if(more){more=false;say();}
 }

 // ---- Drawing ----
 function size(){
  const box=canvas.getBoundingClientRect();if(!box.width||!box.height)return;
  const ratio=Math.min(3,window.devicePixelRatio||1),w=Math.round(box.width*ratio),h=Math.round(box.height*ratio);
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  S.own=W*box.height/box.width;
  if(!S.L||(S.phase==='idle'&&!(phones()&&S.me===1))){S.L=S.own;home();}
  draw();
 }
 function draw(){
  const cw=canvas.width,ch=canvas.height;if(!cw||!S.L)return;
  const u=cw/W,v=ch/S.L,X=n=>Math.round(n*u),Y=n=>Math.round(n*v);
  const block=(x,y,w,h,down=0)=>{const top=Y(y)+Math.round(down*u);ctx.fillRect(X(x),top,X(x+w)-X(x),Y(y)+Math.round((down+h)*u)-top);};
  ctx.fillStyle='#000';ctx.fillRect(0,0,cw,ch);
  const mid=Math.round(S.L/2);
  ctx.fillStyle=GREY;
  for(let x=4;x<W-6;x+=8)block(x,mid-1,4,2);
  const number=(n,y,bright)=>{
   const text=String(clamp(n,0,99)),size=6,width=text.length*3*size+(text.length-1)*size;let x=Math.round((W-width)/2);
   ctx.fillStyle=bright?WHITE:GREY;
   for(const figure of text){const d=DIGITS[Number(figure)];for(let i=0;i<15;i++)if(d[i]==='1')block(x+(i%3)*size,y,size,size,Math.floor(i/3)*size);x+=4*size;}
  };
  const ended=S.phase==='over';
  number(theirs(),mid-16-30,ended&&theirs()>mine());number(mine(),mid+16,ended&&mine()>theirs());
  // The walls, with the goal open in the middle of each end.
  ctx.fillStyle=WHITE;
  const wall=X(WALL),g0=X(POST0),g1=X(POST1);
  ctx.fillRect(0,0,wall,ch);ctx.fillRect(cw-wall,0,wall,ch);
  ctx.fillRect(0,0,g0,wall);ctx.fillRect(g1,0,cw-g1,wall);ctx.fillRect(0,ch-wall,g0,wall);ctx.fillRect(g1,ch-wall,cw-g1,wall);
  // Mallets and puck are round and smooth.
  const disc=(x,y,r,colour)=>{ctx.fillStyle=colour;ctx.beginPath();ctx.arc(x*u,y*v,r*u,0,Math.PI*2);ctx.fill();};
  const mallet=m=>{disc(m.x,m.y,MALLET,WHITE);disc(m.x,m.y,MALLET*23/32,'#000');disc(m.x,m.y,MALLET*20/32,WHITE);disc(m.x,m.y,MALLET*12/32,'#000');disc(m.x,m.y,MALLET*9/32,WHITE);};
  if(S.puck&&!(S.phase==='pause'&&S.timer>PAUSE-350))disc(S.puck.x+S.slip.x,S.puck.y+S.slip.y,PUCK,WHITE);
  if(S.phase!=='over'){mallet(S.far);mallet(S.mallet);}
 }
 function showOver(on){
  if(over.hidden===!on)return;
  if(on){
   const won=mine()>theirs();
   result.textContent=`${S.names[won?S.me:1-S.me]} wins`;
   const box=canvas.getBoundingClientRect(),unit=box.height/S.L,top=(S.L/2+46)*unit,bottom=(S.L-WALL-6)*unit;
   over.style.top=top+'px';over.style.height=Math.max(0,bottom-top)+'px';
  }
  over.hidden=!on;
 }
 function frame(now){
  raf=0;
  if(!visible()){halt();return;}
  const dt=Math.min(.05,Math.max(0,(now-last)/1000));last=now;
  // Against the computer the game stands still while the menu or another pop up lies over it.
  if(!(S.mode==='computer'&&covered()))step(dt);else S.rest=.5;
  if(phones()&&S.live&&S.owner==='far'&&S.nagAt&&performance.now()-S.nagAt>4000){S.nagAt=performance.now()+60000;toast('Waiting for the other phone…');}
  draw();raf=requestAnimationFrame(frame);
 }
 function run(){if(!raf&&visible()){last=performance.now();raf=requestAnimationFrame(frame);}if(S.live&&phones())beat();}
 function halt(){cancelAnimationFrame(raf);raf=0;clearTimeout(beatTimer);}

 // ---- The finger ----
 let held=null;
 const spot=event=>{const box=canvas.getBoundingClientRect();return {x:(event.clientX-box.left)/box.width*W,y:(event.clientY-box.top)/box.height*S.L};};
 // The mallet is never under the finger, where it could not be seen: it sits just above the fingertip. A finger put on or beside
 // the mallet keeps the hold it took (GRIP), a finger put anywhere else brings the mallet to sit above it.
 let grip={x:0,y:-GRIP};
 const above=event=>{const at=spot(event);return {x:at.x+grip.x,y:at.y+grip.y};};
 canvas.addEventListener('pointerdown',event=>{if(held!==null||S.phase==='idle'||S.phase==='over')return;held=event.pointerId;canvas.setPointerCapture(held);
  const at=spot(event),dx=S.mallet.x-at.x,dy=S.mallet.y-at.y;grip=Math.hypot(dx,dy)<MALLET*2.6?{x:clamp(dx,-8,8),y:clamp(dy,-24,-14)}:{x:0,y:-GRIP};
  S.finger=above(event);event.preventDefault();});
 canvas.addEventListener('pointermove',event=>{if(event.pointerId===held)S.finger=above(event);});
 for(const name of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(name,event=>{if(event.pointerId===held){held=null;S.finger=null;}});
 again.addEventListener('click',()=>{if(S.phase==='over'&&(S.mode==='computer'||S.live))newGame();});
 new ResizeObserver(size).observe(canvas);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&visible()){last=performance.now();run();}});

 function reset(){S.scores=[0,0];S.puck=null;S.phase='idle';S.owner='me';S.told=null;S.rest=0;S.nagAt=0;S.slip={x:0,y:0};held=null;if(S.L)home();showOver(false);}
 // seat: 'both' with no second phone, 0 on the phone that started, 1 on the phone that joined, null on a phone that only watches.
 function sync(state,{seat,names}){
  const mode=state?.mode==='computer'||state?.mode==='phones'?state.mode:null,g=finite(state?.g)?state.g:0;
  const me=seat===1?1:0,live=mode==='phones'&&(seat===0||seat===1),playing=mode==='computer'?seat!==1&&seat!==null:live;
  const changed=g!==S.g||mode!==S.mode||me!==S.me||live!==S.live;
  S.names=mode==='computer'?[names[0],'The computer']:[...names];
  if(changed){
   halt();reset();
   if(g!==S.g){S.k=0;S.out=null;}
   S.mode=mode;S.g=g;S.me=me;S.live=live;gone=false;fails=0;
   size();
   S.L=me===1&&finite(state?.L)&&state.L>=120&&state.L<=700?state.L:S.own||S.L;home();
   if(playing&&g&&(mode==='computer'||me===0))newGame();
  }
  size();run();
 }
 function stop(){halt();reset();S.mode=null;S.g=0;S.live=false;S.k=0;S.out=null;}
 // For the checks: what the table holds at this moment.
 canvas.peek=()=>({grip:{...grip},mode:S.mode,phase:S.phase,owner:S.owner,me:S.me,live:S.live,scores:[...S.scores],mine:mine(),theirs:theirs(),mallet:{...S.mallet},far:{...S.far},puck:S.puck&&{...S.puck},L:S.L,k:S.k});
 // Start over: the game begins again at 0 to 0. On two phones either player may do it.
 const restart=()=>{if(S.phase!=='idle'&&(S.mode==='computer'||S.live))newGame();};
 return {sync,stop,restart,length:()=>S.own||S.L,idle:()=>S.phase==='idle'};
}
