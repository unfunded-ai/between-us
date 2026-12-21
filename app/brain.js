// Brain gym: the screens. A game for one player: short puzzles that train thinking around a corner. Three levels. In most
// puzzles you drag sticks or coins with a finger and the game notices by itself when it is solved; in some you pick an answer,
// and in a few you think it through and ask for the answer. Every puzzle has two hints, the answer (shown as a move), and one
// line that names the trick. What you solved is kept on this phone, so a puzzle does not come back.
import {PUZZLES,LEVELS} from './brain-puzzles.js';
import * as R from './brain-logic.js';

const $=id=>document.getElementById(id);
const NS='http://www.w3.org/2000/svg';
const h=(tag,className,text)=>{const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node;};
const s=(tag,attrs,...kids)=>{const node=document.createElementNS(NS,tag);for(const k in attrs)node.setAttribute(k,attrs[k]);node.append(...kids);return node;};
const btn=(className,text,action)=>{const b=h('button',className,text);b.type='button';b.onclick=action;return b;};
const wait=ms=>new Promise(done=>setTimeout(done,ms));
const WORDS=['no','one','two','three','four','five','six','seven','eight','nine','ten'];
const KIND={eq:'Sticks',grid:'Sticks',tri:'Sticks',coins:'Coins',pick:'Look closely',think:'Think it through'};
const KEY='between-us-brain';
const PRAISE=['Well done.','Nicely done.','You saw it.','Good eye.','That is it.'];
let host=null,mem=null,view='levels',live=null;
const later=new Set();

// ---- What is kept on the phone: the level last chosen and, per puzzle, 1 (solved by yourself) or 2 (you looked at the answer).
function recall(){
 try{const d=JSON.parse(localStorage.getItem(KEY));if(d&&typeof d==='object'&&d.done&&typeof d.done==='object'&&!Array.isArray(d.done))return {level:[0,1,2].includes(d.level)?d.level:0,done:d.done};}catch{}
 return {level:0,done:{}};
}
const keep=()=>{try{localStorage.setItem(KEY,JSON.stringify(mem));}catch{}};
const inLevel=l=>PUZZLES.filter(p=>p.level===l);
const solvedIn=l=>inLevel(l).filter(p=>mem.done[p.id]===1).length;
function nextIn(l){
 const open=inLevel(l).filter(p=>!mem.done[p.id]);
 if(open.length&&open.every(p=>later.has(p.id)))for(const p of open)later.delete(p.id);
 return open.find(p=>!later.has(p.id));
}

// ---- The first screen: pick a level.
function showLevels(){
 live=null;view='levels';
 const list=h('div','categories list');
 LEVELS.forEach((name,l)=>{
  const all=inLevel(l).length,solved=solvedIn(l);
  const b=btn('category-choice','',()=>{mem.level=l;keep();showLevels();});b.setAttribute('aria-pressed',String(mem.level===l));
  b.append(h('span','row-name',name),h('span','row-about',solved>=all?`${all} puzzles \u00b7 all solved`:solved?`${all} puzzles \u00b7 ${solved} solved`:`${all} puzzles`));
  list.append(b);
 });
 const intro=h('div','intro');intro.append(h('h1','','Brain gym.'),h('p','','One player. No clock. Pick how hard.'));
 const home=h('main','bg-home');home.append(intro,list,h('p','bg-note','New to these? Start with Easy. Every puzzle has two hints and the answer.'));
 const under=inLevel(mem.level).some(p=>mem.done[p.id])&&!!nextIn(mem.level);
 const foot=h('footer','app-footer');foot.append(btn('primary',under?'Continue':'Start',()=>startLevel(mem.level)),btn('text-button','Back',quit));
 $('brain-view').replaceChildren(home,foot);
}
function startLevel(l){const p=nextIn(l);if(p)showPuzzle(p);else showDone(l);}
function showDone(l){
 live=null;view='done';
 const all=inLevel(l),solved=solvedIn(l),seen=all.length-solved;
 const intro=h('div','intro');intro.append(h('h1','',`${LEVELS[l]} is done.`),h('p','',seen?`You solved ${solved} of ${all.length} yourself.`:`You solved all ${all.length} yourself.`));
 const home=h('main','bg-home');home.append(intro);
 const foot=h('footer','app-footer'),links=h('div','footer-links');
 if(seen)foot.append(btn('primary',seen===1?'Try the other one again':`Try the other ${WORDS[seen]||seen} again`,()=>{for(const p of all)if(mem.done[p.id]!==1)delete mem.done[p.id];keep();startLevel(l);}));
 else if(l<LEVELS.length-1)foot.append(btn('primary',`Go on to ${LEVELS[l+1]}`,()=>{mem.level=l+1;keep();startLevel(l+1);}));
 if(seen&&l<LEVELS.length-1)links.append(btn('pass text-button',`Go on to ${LEVELS[l+1]}`,()=>{mem.level=l+1;keep();startLevel(l+1);}));
 links.append(btn('pass text-button',`Start ${LEVELS[l]} over`,()=>{for(const p of all)delete mem.done[p.id];keep();startLevel(l);}),btn('pass text-button','Levels',showLevels));
 foot.append(links);$('brain-view').replaceChildren(home,foot);
}

// ---- One puzzle on screen.
function showPuzzle(p){
 view='puzzle';
 const all=inLevel(p.level);
 const info=h('div','turn-info');info.append(h('p','',`${LEVELS[p.level]} \u00b7 Puzzle ${all.indexOf(p)+1} of ${all.length}`),h('p','quiet',KIND[p.kind]));
 const q=h('p','bg-q',p.task||`Move ${WORDS[p.moves]} stick${p.moves>1?'s':''} to make it true.`);
 const goal=h('div','bg-goal'),board=h('div','bg-board'),status=h('p','quiet bg-status'),options=h('div','bg-options'),extra=h('div','bg-extra');
 goal.hidden=options.hidden=true;
 const middle=h('div','bg-middle');middle.append(q,goal,board,status,options,extra);
 const page=h('section','bg-view');page.append(info,middle);
 const foot=h('footer','app-footer');
 $('brain-view').replaceChildren(page,foot);
 const L=live={p,q,board,status,options,extra,goal,foot,phase:'play',hints:0,shown:false,idle:'',game:null};
 L.say=text=>{status.textContent=text||L.idle;};
 L.win=()=>finish(L,true);
 L.notes=p.kind==='eq'?R.eqNotes(p.start,p.answer,p.moves):{};
 L.game=({eq:sticks,grid:sticks,tri:sticks,coins,pick,think})[p.kind](L);
 L.say('');footer(L);
}
function footer(L){
 const foot=L.foot,links=h('div','footer-links');foot.replaceChildren();
 if(L.phase==='show')return;
 if(L.phase==='over'){
  foot.append(btn('primary',nextIn(L.p.level)?'Next puzzle':'Finish',()=>startLevel(L.p.level)));
  if(L.shown)links.append(btn('pass text-button','Try it myself',()=>showPuzzle(L.p)));
  foot.append(links,btn('text-button','Levels',showLevels));return;
 }
 if(L.p.kind==='think')foot.append(btn('primary','I\u2019ve got it',()=>finish(L,true)));
 if(L.hints<2)links.append(btn('pass text-button',L.hints?'Next hint':'Hint',()=>hint(L)));
 if(L.game.reset)links.append(btn('pass text-button','Put it back',()=>{if(L.phase==='play')L.game.reset();}));
 links.append(btn('pass text-button','Show answer',()=>answer(L)));
 foot.append(links,btn('text-button','Levels',showLevels));
}
function hint(L){
 if(L.phase!=='play'||L.hints>=2)return;L.hints++;
 const text=L.hints===1?L.p.hint||L.notes.hint||L.game.first():L.p.hint2||L.game.point();
 const box=h('p','bg-hint');box.append(h('b','',`Hint ${L.hints} of 2`),h('br'),text);L.extra.replaceChildren(box);footer(L);
}
async function answer(L){
 if(L.phase!=='play')return;L.phase='show';L.shown=true;L.extra.replaceChildren();L.say(' ');footer(L);
 await L.game.solve();
 if(live===L)finish(L,false);
}
function finish(L,self){
 if(live!==L||L.phase==='over')return;
 const mine=self&&!L.shown,id=L.p.id;L.phase='over';
 if(mine)mem.done[id]=1;else if(mem.done[id]!==1)mem.done[id]=2;keep();later.delete(id);
 if(L.p.kind==='think'&&!L.shown)L.game.solve();
 L.game.lock?.();L.goal.hidden=true;
 // Solved by yourself: the task gives way to the word Solved with a tick that draws itself, the pieces light up in a wave,
 // and one line says well done and how far you are on this level.
 if(mine&&L.p.kind!=='think'){
  L.q.replaceChildren(s('svg',{viewBox:'0 0 24 24',class:'bg-tick'},s('path',{d:'M4.5 12.5l5 5L19.5 7',pathLength:1})),'Solved.');
  L.q.classList.add('bg-won');L.board.classList.add('won');L.game.cheer?.();
 }
 const word=L.p.kind==='think'?'':L.hints===0?PRAISE[PUZZLES.indexOf(L.p)%PRAISE.length]+' ':L.hints===1?'Got it with one hint. ':'Got it with two hints. ';
 L.idle='';L.say(mine?`${word}${solvedIn(L.p.level)} of ${inLevel(L.p.level).length} solved.`:' ');L.status.hidden=!mine;L.status.classList.toggle('bg-cheer',mine);L.status.parentNode.classList.add('over');
 // A puzzle to think through shows its answer first and the trick under it. All others name the trick first.
 const p=L.p,card=h('div','sample-card bg-card'),trick=p.trick||L.notes.trick,more=p.kind==='pick'?p.explain:p.also?`There is a second way: ${p.also}.`:'';
 if(p.kind==='think')card.append(h('p','sample-example','The answer'),h('p','sample-text',p.answer),h('p','quiet',trick));
 else{card.append(h('p','sample-example','The trick'),h('p','sample-text',trick));if(more)card.append(h('p','quiet',more));}
 L.extra.replaceChildren(card);footer(L);
 // On a short phone the answer may not fit under the picture. Then everything above it takes a little less room.
 const mid=L.status.parentNode;if(mid.scrollHeight>mid.clientHeight+1)mid.parentNode.classList.add('snug');
}

// ---- The table: pieces you pick up with a finger and put down. Sticks and coins both lie on it.
const turnTo=(from,to)=>{let d=((to-from)%180+270)%180-90;return from+d;};
function setPose(pc){pc.el.setAttribute('transform',`translate(${pc.x.toFixed(2)} ${pc.y.toFixed(2)}) rotate(${pc.a.toFixed(2)})`);}
function glide(pc,to,ms=170){
 cancelAnimationFrame(pc.raf);
 const from={x:pc.x,y:pc.y,a:pc.a},end=turnTo(pc.a,to.a??pc.a),t0=performance.now();
 return new Promise(done=>{
  const step=now=>{const t=Math.min(1,(now-t0)/ms),e=1-Math.pow(1-t,3);pc.x=from.x+(to.x-from.x)*e;pc.y=from.y+(to.y-from.y)*e;pc.a=from.a+(end-from.a)*e;setPose(pc);if(t<1)pc.raf=requestAnimationFrame(step);else done();};
  pc.raf=requestAnimationFrame(step);
 });
}
// o.pieces, o.locked(), o.lift(piece), o.spots(piece) gives the places it may land, o.land(piece,spot|null), o.reach
// Under a finger the piece rides a little above the touch, so the finger does not hide it.
const RISE=34;
function table(svg,o){
 let held=null;
 const at=e=>new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
 const nearest=(pc,x,y)=>{let best=null,far=o.reach;for(const c of held.spots){const d=Math.hypot(c.x-x,c.y-y)+(c.a!==undefined&&Math.abs(((pc.a-c.a)%180+270)%180-90)>45?.5:0);if(d<far){far=d;best=c;}}return best;};
 svg.addEventListener('pointerdown',e=>{
  if(held||o.locked())return;
  const el=e.target.closest('.bg-piece'),pc=el&&o.pieces.find(x=>x.el===el);if(!pc)return;
  e.preventDefault();try{svg.setPointerCapture(e.pointerId);}catch{}
  cancelAnimationFrame(pc.raf);const p=at(e);
  o.lift(pc);
  held={pc,id:e.pointerId,dx:pc.x-p.x,dy:pc.y-p.y,t0:performance.now(),touch:e.pointerType==='touch',spots:o.spots(pc),spot:null};
  held.spot=nearest(pc,pc.x,pc.y);
  el.classList.add('held');while(el.nextSibling)el.parentNode.insertBefore(el.nextSibling,el);
 });
 svg.addEventListener('pointermove',e=>{
  if(!held||e.pointerId!==held.id)return;
  const p=at(e),pc=held.pc,rise=held.touch?Math.min(RISE,(performance.now()-held.t0)/110*RISE):0;
  const x=p.x+held.dx,y=p.y+held.dy-rise;
  held.spot=nearest(pc,x,y);
  const show=held.spot?held.spot.show||held.spot:null;
  if(show){pc.x=show.x;pc.y=show.y;pc.a=turnTo(pc.a,show.a??pc.a);}else{pc.x=x;pc.y=y;}
  setPose(pc);
 });
 const drop=e=>{
  if(!held||e.pointerId!==held.id)return;
  const {pc,spot}=held;held=null;pc.el.classList.remove('held');
  o.land(pc,spot);
 };
 svg.addEventListener('pointerup',drop);svg.addEventListener('pointercancel',drop);
}
// When a puzzle is solved the pieces light up one after the other, from left to right.
const wave=pieces=>[...pieces].sort((a,b)=>a.x-b.x||a.y-b.y).forEach((pc,i)=>pc.el.style.setProperty('--d',`${i*26}ms`));
function box(points,pad,min=340){
 let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
 for(const p of points){x0=Math.min(x0,p.x);y0=Math.min(y0,p.y);x1=Math.max(x1,p.x);y1=Math.max(y1,p.y);}
 x0-=pad;y0-=pad;x1+=pad;y1+=pad;
 if(x1-x0<min){const m=(min-(x1-x0))/2;x0-=m;x1+=m;}
 return {x:x0,y:y0,w:x1-x0,h:y1-y0,text:`${x0} ${y0} ${x1-x0} ${y1-y0}`};
}

// ---- Sticks: sums and squares.
const LEN=44,STEP=LEN+22,TALL=LEN*.866;
function sticks(L){
 const p=L.p,eq=p.kind==='eq',tri=p.kind==='tri',take=!eq&&p.mode==='remove';
 const start=eq?R.eqKeys(p.start):tri?new Set(p.tris.flatMap(([i,j,up])=>R.triEdges(i,j,1,!!up))):new Set(p.cells.flatMap(([x,y])=>R.squareEdges(x,y,1)));
 const fits=keys=>tri?R.triOk(keys,p.w,p.h,p.goal):R.gridOk(keys,p.w,p.h,p.goal);
 const goal=eq?R.eqKeys(p.answer):new Set([...start].filter(k=>!p.take.includes(k)).concat(p.put));
 const all=eq?R.eqAllKeys(p.start):tri?R.triAllKeys(p.w,p.h):R.gridAllKeys(p.w,p.h);
 let keys=new Set(start);
 function pose(key){
  if(tri){const [d,i,j]=key.split(','),x=+i+j/2;return d==='a'?{x:(x+.5)*LEN,y:j*TALL,a:0}:d==='b'?{x:(x+.25)*LEN,y:(+j+.5)*TALL,a:60}:{x:(x+.75)*LEN,y:(+j+.5)*TALL,a:120};}
  if(!eq){const [d,x,y]=key.split(',');return d==='h'?{x:(+x+.5)*LEN,y:+y*LEN,a:0}:{x:+x*LEN,y:(+y+.5)*LEN,a:90};}
  const [i,slot]=key.split(':'),x0=+i*STEP,m=x0+LEN/2;
  switch(slot){
   case 'a':return {x:m,y:0,a:0};case 'g':return {x:m,y:LEN,a:0};case 'd':return {x:m,y:2*LEN,a:0};
   case 'f':return {x:x0,y:LEN/2,a:90};case 'b':return {x:x0+LEN,y:LEN/2,a:90};case 'e':return {x:x0,y:1.5*LEN,a:90};case 'c':return {x:x0+LEN,y:1.5*LEN,a:90};
   case 'v':return {x:m,y:LEN,a:90};case 'h1':return {x:m,y:keys.has(`${i}:h2`)?LEN-11:LEN,a:0};default:return {x:m,y:LEN+11,a:0};
  }
 }
 const frame=box([...start,...goal].map(pose),eq?28:LEN*.5+24,eq?340:232);
 if(take){frame.h+=50;frame.text=`${frame.x} ${frame.y} ${frame.w} ${frame.h}`;}
 const svg=s('svg',{viewBox:frame.text}),pieces=[];
 for(const key of start){
  const pc={key,home:key,...pose(key)};
  pc.el=s('g',{class:'bg-piece bg-stick'},s('line',{class:'bg-hit',x1:-LEN/2,x2:LEN/2,y1:0,y2:0}),s('line',{class:'bg-wood',x1:-LEN/2+6,x2:LEN/2-6,y1:0,y2:0}),s('circle',{cx:-LEN/2+6,cy:0,r:4.6}));
  setPose(pc);svg.append(pc.el);pieces.push(pc);
 }
 L.board.append(svg);
 L.idle=take?'Drag a stick away to take it.':'Drag any stick. Put it anywhere.';
 // Sticks that lie in a sign slide into place when their neighbour comes or goes.
 const settle=except=>{for(const x of pieces)if(x.key&&x!==except){const to=pose(x.key);if(Math.abs(to.x-x.x)>.5||Math.abs(to.y-x.y)>.5)glide(x,to);}};
 function lift(pc){
  const k=pc.key;if(!k)return;pc.key=null;keys.delete(k);pc.el.classList.remove('off','glow');
  if(eq&&k.endsWith(':h1')){const two=k.slice(0,-1)+'2',other=pieces.find(x=>x.key===two);if(other){other.key=k;keys.delete(two);keys.add(k);}}
  settle(pc);
 }
 function spots(){
  const out=[];
  for(const key of all){
   if(keys.has(key))continue;
   const i=eq?+key.split(':')[0]:0;
   if(!eq||R.isDigit(p.start[i])){out.push({key,...pose(key)});continue;}
   const slot=key.split(':')[1],has=t=>keys.has(`${i}:${t}`),m=i*STEP+LEN/2;
   if(slot==='v'){if(!has('h2'))out.push({key,x:m,y:LEN,a:90});}
   else if(slot==='h1')out.push({key,x:m,y:LEN,a:0});
   else if(has('h1')&&!has('v'))out.push({key,top:true,x:m,y:LEN-24,a:0,show:{x:m,y:LEN-11,a:0}},{key,x:m,y:LEN+24,a:0,show:{x:m,y:LEN+11,a:0}});
  }
  return out;
 }
 function lay(pc,spot,ms){
  if(spot.top){const one=spot.key.slice(0,-1)+'1',other=pieces.find(x=>x.key===one);other.key=spot.key;pc.key=one;}else pc.key=spot.key;
  keys.add(spot.key);const moving=glide(pc,pose(pc.key),ms);settle(pc);return moving;
 }
 function check(){
  if(L.phase!=='play')return;
  const loose=pieces.filter(x=>!x.key).length,moved=R.movedCount(start,keys),n=WORDS[p.moves];
  if(eq){
   if(!loose&&R.eqTrue(R.eqRead(p.start,keys)))return moved<=p.moves?L.win():L.say(`That is true, but it took ${WORDS[moved]||moved} moves. Only ${n} allowed.`);
  }else if(take){
   if(![...keys].some(k=>!start.has(k))&&fits(keys))return loose===p.moves?L.win():L.say(`Right idea, but take away exactly ${n}.`);
  }else if(!loose&&fits(keys))return moved<=p.moves?L.win():L.say(`That works, but it took ${WORDS[moved]||moved} moves. Only ${n} allowed.`);
  const used=take?loose===p.moves:!loose&&moved===p.moves;
  L.say(!moved?'':used?'Not quite. Tap Put it back and try again.':take?`Taken away ${moved} of ${p.moves}`:moved>p.moves?`Moved ${moved}. Only ${n} allowed.`:`Moved ${moved} of ${p.moves}`);
 }
 table(svg,{pieces,reach:21,locked:()=>L.phase!=='play',lift,spots,
  land(pc,spot){if(spot)lay(pc,spot);else if(take)pc.el.classList.add('off');check();}});
 function reset(ms=260){
  keys=new Set(start);
  for(const pc of pieces){pc.key=pc.home;pc.el.classList.remove('off','glow','held');}
  const all=pieces.map(pc=>glide(pc,pose(pc.key),ms));L.say('');return Promise.all(all);
 }
 const from=[...start].filter(k=>!goal.has(k)),to=[...goal].filter(k=>!start.has(k));
 // Which stick goes where in the answer: a stick stays in its own number or sign when it can.
 const plan=()=>{const left=to.slice();return from.map(f=>{const cell=f.split(':')[0];let j=eq?left.findIndex(t=>t.split(':')[0]===cell):0;if(j<0)j=0;return [f,left.splice(j,1)[0]];}).sort((a,b)=>(a[1]&&a[1].endsWith('h2')?1:0)-(b[1]&&b[1].endsWith('h2')?1:0));};
 return {
  reset,lock(){for(const pc of pieces)pc.el.classList.remove('glow');},cheer(){wave(pieces);},
  point(){reset();for(const pc of pieces)if(from.includes(pc.home))pc.el.classList.add('glow');return from.length>1?'These sticks move.':'This stick moves.';},
  async solve(){
   await reset(200);await wait(350);let n=0;
   for(const [f,t] of plan()){
    if(live!==L)return;
    const pc=pieces.find(x=>x.key===f)||pieces.find(x=>x.home===f);svg.append(pc.el);pc.el.classList.add('held');lift(pc);
    if(t)await lay(pc,{key:t},720);else{pc.el.classList.add('off');await glide(pc,{x:frame.x+frame.w/2+(n-(from.length-1)/2)*30,y:frame.y+frame.h-30,a:90},720);}
    pc.el.classList.remove('held');n++;await wait(260);
   }
  }
 };
}

// ---- Coins on a honeycomb of places you cannot see.
const DIA=56,ROW=DIA*.866;
function coins(L){
 const p=L.p,pose=k=>{const [q,r]=k.split(',').map(Number);return {x:(q+r/2)*DIA,y:r*ROW};};
 const start=new Set(p.start);let keys=new Set(start);
 const reachable=[...p.start,...p.answer].map(pose),frame=box(reachable,DIA*.5+16,270);
 const places=[];
 for(let r=-8;r<=12;r++)for(let q=-12;q<=12;q++){const k=`${q},${r}`,at=pose(k);if(at.x>frame.x-DIA&&at.x<frame.x+frame.w+DIA&&at.y>frame.y-DIA*1.5&&at.y<frame.y+frame.h+DIA*1.5)places.push(k);}
 const svg=s('svg',{viewBox:frame.text}),pieces=[];
 for(const key of p.start){
  const pc={key,home:key,...pose(key),a:0};
  pc.el=s('g',{class:'bg-piece bg-coin'},s('circle',{class:'rim',r:DIA/2-2}),s('circle',{class:'in',r:DIA/2-9}));
  setPose(pc);svg.append(pc.el);pieces.push(pc);
 }
 L.board.append(svg);L.idle='Drag a coin. Put it anywhere.';
 // The small picture of what it should become.
 const t=p.target.map(pose),tb=box(t,DIA*.6,0);
 const small=s('svg',{viewBox:tb.text,width:Math.round(tb.w/5),height:Math.round(tb.h/5)},...t.map(c=>s('circle',{cx:c.x,cy:c.y,r:DIA/2-5})));
 L.goal.append(small,h('span','','It should end like this.'));L.goal.hidden=false;
 function check(){
  if(L.phase!=='play')return;
  const loose=pieces.filter(x=>!x.key).length,moved=R.movedCount(start,keys);
  if(!loose&&R.coinsOk([...keys],p.target))return moved<=p.moves?L.win():L.say(`That is the shape, but it took ${WORDS[moved]||moved} moves. Only ${WORDS[p.moves]} allowed.`);
  L.say(!moved?'':!loose&&moved===p.moves?'Not quite. Tap Put it back and try again.':moved>p.moves?`Moved ${moved}. Only ${WORDS[p.moves]} allowed.`:`Moved ${moved} of ${p.moves}`);
 }
 const lift=pc=>{if(pc.key){keys.delete(pc.key);pc.key=null;}pc.el.classList.remove('glow');};
 table(svg,{pieces,reach:DIA*.62,locked:()=>L.phase!=='play',lift,
  spots:()=>places.filter(k=>!keys.has(k)).map(key=>({key,...pose(key)})),
  land(pc,spot){if(spot){pc.key=spot.key;keys.add(spot.key);glide(pc,pose(spot.key));}check();}});
 function reset(ms=260){
  keys=new Set(start);for(const pc of pieces){pc.key=pc.home;pc.el.classList.remove('glow','held');}
  const all=pieces.map(pc=>glide(pc,pose(pc.key),ms));L.say('');return Promise.all(all);
 }
 const from=p.start.filter(k=>!p.answer.includes(k)),to=p.answer.filter(k=>!start.has(k));
 return {
  reset,lock(){for(const pc of pieces)pc.el.classList.remove('glow');},cheer(){wave(pieces);},
  first:()=>{const stay=p.start.length-from.length;return stay===1?'One coin never moves.':`${WORDS[stay][0].toUpperCase()+WORDS[stay].slice(1)} of the coins never move.`;},
  point(){reset();for(const pc of pieces)if(from.includes(pc.home))pc.el.classList.add('glow');return from.length>1?'These coins move.':'This coin moves.';},
  async solve(){
   await reset(200);await wait(350);
   for(let i=0;i<from.length;i++){
    if(live!==L)return;
    const pc=pieces.find(x=>x.key===from[i]);svg.append(pc.el);pc.el.classList.add('held');lift(pc);pc.key=to[i];keys.add(to[i]);
    await glide(pc,pose(to[i]),760);pc.el.classList.remove('held');await wait(260);
   }
  }
 };
}

// ---- Pictures for the puzzles without anything to drag.
function picture(f){
 const fit=(g,x,y,w,hh,min=250)=>{if(w<min){x-=(min-w)/2;w=min;}return s('svg',{viewBox:`${x} ${y} ${w} ${hh}`,class:'bg-still'},g);};
 const stick=(x1,y1,x2,y2,cls='')=>{const n=Math.hypot(x2-x1,y2-y1),ux=(x2-x1)/n,uy=(y2-y1)/n,ax=x1+ux*6,ay=y1+uy*6;return s('g',{class:`bg-stick ${cls}`},s('line',{class:'bg-wood',x1:ax,y1:ay,x2:x2-ux*6,y2:y2-uy*6}),s('circle',{cx:ax,cy:ay,r:4.6}));};
 const coin=(x,y,cls='')=>s('g',{class:`bg-coin ${cls}`,transform:`translate(${x} ${y})`},s('circle',{class:'rim',r:21}),s('circle',{class:'in',r:15}));
 if(f.type==='squares'){
  const across=f.w||f.n,down=f.h||f.n,c=Math.min(64,232/Math.max(across,down)),w=across*c,tall=down*c,g=s('g',{class:'bg-lines'});
  for(let i=0;i<=down;i++)g.append(s('line',{x1:0,y1:i*c,x2:w,y2:i*c}));
  for(let i=0;i<=across;i++)g.append(s('line',{x1:i*c,y1:0,x2:i*c,y2:tall}));
  return fit(g,-16,-16,w+32,tall+32);
 }
 if(f.type==='tris'){
  const n=f.n,c=Math.min(84,236/n),t=c*.866,g=s('g',{class:'bg-lines'}),at=(i,j)=>[(i+j/2)*c,j*t];
  for(const key of R.triPicture(n)){const [d,i,j]=key.split(',').map((v,k)=>k?+v:v),[x1,y1]=at(d==='c'?i+1:i,j),[x2,y2]=d==='a'?at(i+1,j):at(i,j+1);g.append(s('line',{x1,y1,x2,y2}));}
  return fit(g,n*c/2-16,-16,n*c+32,n*t+32);
 }
 if(f.type==='cubes'){
  const U=30,V=15,Z=33,at=(x,y,z)=>[(x-y)*U,(x+y)*V-z*Z],g=s('g',{class:'bg-cubes'}),H=f.heights,order=[],seen=[];
  const face=(cls,...pts)=>{const xy=pts.map(q=>at(...q));seen.push(...xy);return s('polygon',{class:cls,points:xy.map(q=>q.join(',')).join(' ')});};
  for(let i=0;i<H.length;i++)for(let j=0;j<H[i].length;j++)for(let k=0;k<H[i][j];k++)order.push([i,j,k]);
  order.sort((a,b)=>(a[0]+a[1])-(b[0]+b[1])||a[2]-b[2]);
  for(const [i,j,k] of order)g.append(face('top',[i,j,k+1],[i+1,j,k+1],[i+1,j+1,k+1],[i,j+1,k+1]),face('left',[i,j+1,k],[i+1,j+1,k],[i+1,j+1,k+1],[i,j+1,k+1]),face('right',[i+1,j,k],[i+1,j+1,k],[i+1,j+1,k+1],[i+1,j,k+1]));
  const b=box(seen.map(([x,y])=>({x,y})),18);return fit(g,b.x,b.y,b.w,b.h);
 }
 if(f.type==='glasses'){
  const g=s('g',{class:'bg-glasses'});
  f.full.forEach((full,i)=>{const x=i*48,one=s('g',{class:f.mark?.includes(i)?'mark':''});
   if(full)one.append(s('polygon',{class:'water',points:`${x+3.4},18 ${x+30.6},18 ${x+27},56 ${x+7},56`}));
   one.append(s('polyline',{points:`${x+1},0 ${x+7},56 ${x+27},56 ${x+33},0`}));g.append(one);});
  return fit(g,-20,-30,314,116);
 }
 if(f.type==='cross'){
  const g=s('g',{}),d=47;
  g.append(coin(-d,0),coin(d,0),coin(0,-d),coin(0,0),coin(0,d));
  if(f.stack)g.append(s('circle',{class:'bg-ghost',cy:2*d,r:21}),coin(6,-7,'top'));else g.append(coin(0,2*d));
  return fit(g,-90,-78,180,212);
 }
 if(f.type==='six'){const g=s('g',{});for(let i=0;i<6;i++)g.append(stick(i*34-85,34,i*34-85,-34));return fit(g,-120,-70,240,140);}
 if(f.type==='pyramid'){
  const A=[-112,62],B=[44,98],C=[112,34],P=[0,-100],g=s('g',{});
  g.append(stick(...A,...C,'dim'),stick(...B,...C),stick(...P,...C),stick(...A,...B),stick(...P,...A),stick(...P,...B));
  return fit(g,-140,-120,280,240);
 }
 if(f.type==='dots'){
  const g=s('g',{}),d=64;
  if(f.lines)g.append(s('polyline',{class:'bg-pen',pathLength:1,points:`0,${2*d} 0,${-d} ${3*d},${2*d} 0,${2*d} ${2*d},0`}));
  for(let i=0;i<3;i++)for(let j=0;j<3;j++)g.append(s('circle',{class:'bg-dot',cx:i*d,cy:j*d,r:6.5}));
  return fit(g,-104,-d-22,336,3*d+44);
 }
 return s('svg',{});
}
function pick(L){
 const p=L.p;L.board.append(picture(p.fig));L.options.hidden=false;
 const buttons=p.options.map(v=>{const b=btn('category-choice bg-option',String(v),()=>{
  if(L.phase!=='play')return;
  if(v===p.right){b.setAttribute('aria-pressed','true');L.win();}else{b.disabled=true;L.say('Not that one. Look again.');}});L.options.append(b);return b;});
 const right=buttons[p.options.indexOf(p.right)];
 return {
  point(){buttons.filter(b=>b!==right&&!b.disabled).slice(0,2).forEach(b=>{b.disabled=true;});return 'Two wrong answers are crossed out.';},
  lock(){for(const b of buttons)if(b!==right)b.disabled=true;},
  async solve(){await wait(250);right.setAttribute('aria-pressed','true');await wait(450);}
 };
}
function think(L){
 const p=L.p;
 if(p.fig)L.board.append(picture(p.fig));else{L.board.hidden=true;L.board.parentNode.classList.add('plain');}
 return {async solve(){if(!p.after)return wait(250);const after=picture(p.after);after.classList.add('bg-in');L.board.replaceChildren(after);await wait(p.after.lines?2600:700);}};
}

// ---- From the three dots: how it works, and every puzzle of a level at a glance.
function rules(){
 const body=host.sheet('How Brain gym works');
 for(const text of ['Drag a stick or a coin with your finger and let go where you want it. It clicks into place by itself.','The game sees it when you have solved a puzzle. There is nothing to press.','Stuck? Every puzzle has two hints and then the answer. Nothing counts against you and there is no clock.','What you solved is kept on this phone, so a puzzle does not come back.'])body.append(host.copy(text));
}
function puzzles(l){
 const body=host.sheet(`${LEVELS[l]}: all puzzles`),grid=h('div','bg-nums');
 inLevel(l).forEach((p,i)=>grid.append(btn('bg-num'+(mem.done[p.id]===1?' mine':mem.done[p.id]?' seen':'')+(live&&live.p===p?' here':''),String(i+1),()=>{host.closeSheet();showPuzzle(p);})));
 body.append(grid,host.copy('White: solved by you. Grey: you looked at the answer. Tap a number to open that puzzle.'));
}
const levelNow=()=>live?live.p.level:mem.level;
function quit(){live=null;view='levels';host.leave();}
// The one door from the app. It hands over its pop up helpers, and how to show and how to leave this screen.
export function brainGym(app){
 host=app;mem=recall();
 return {
  open(){mem=recall();later.clear();host.show();showLevels();},
  shown:()=>!$('brain-view').hidden,
  inPuzzle:()=>view==='puzzle'&&!!live,
  canReset:()=>!!(live&&live.game.reset&&live.phase==='play'),
  reset(){if(live&&live.phase==='play')live.game.reset?.();},
  skip(){if(!live)return;const l=live.p.level;later.add(live.p.id);startLevel(l);},
  levels:showLevels,
  level:()=>LEVELS[levelNow()],
  again(){if(live)showPuzzle(live.p);},
  rules,
  puzzles(){puzzles(levelNow());},
  restartLevel(){const l=levelNow();for(const p of inLevel(l))delete mem.done[p.id];keep();later.clear();startLevel(l);},
  show(id){const p=PUZZLES.find(x=>x.id===id);if(p)showPuzzle(p);},
  forget(){mem={level:mem.level,done:{}};keep();later.clear();showLevels();},
  quit
 };
}
