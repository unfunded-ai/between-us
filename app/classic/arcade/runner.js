// The arcade runner: the one piece the four one-player arcade games share.
// It owns the screen, the loop, the slider, the Fire button, the level row, the score and the "Game over" line.
// A game is a plain object: {id, name, controls:'slider'|'aim', create(level,L), step(state,dt,input), draw(state,g)}.
// It looks like Tennis: black, white and grey blocks of whole units, 160 units across.

export const W=160,GREY='#6e6e6e',WHITE='#fff',LIGHT='#d0d0d0',DIM='#3a3a3a';
const DIGITS=['111101101101111','010110010010111','111001111100111','111001111001111','101101111001001','111100111001111','111100111101111','111001001001001','111101111101111','111101111001111'];
export const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export const hitBox=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
// Best scores stay on this phone. If the phone refuses storage, the game simply has no best score.
const BEST='between-us-arcade-best';
const readBest=()=>{try{return JSON.parse(localStorage.getItem(BEST))||{};}catch{return {};}};
const saveBest=b=>{try{localStorage.setItem(BEST,JSON.stringify(b));}catch{}};

export function arcade({canvas,slider,fire,levels,startOver,over,result,again,covered=()=>false}){
 const ctx=canvas.getContext('2d'),knob=slider.querySelector('.ball-knob'),track=slider.querySelector('.ball-track');
 const fireBox=fire.closest('.arc-fire')||fire;
 let game=null,state=null,level=1,L=0,raf=0,last=0,u=1,ratio=1,waiting=false;
 // The start screen, as on the arcade machines: the name, how to play, the points, and Play. A tap anywhere skips it.
 const intro=document.createElement('div');intro.className='ball-over arc-over arc-intro';intro.hidden=true;over.parentNode.append(intro);
 function showIntro(G){
  intro.replaceChildren();
  const name=document.createElement('p');name.className='arc-big';name.textContent=G.name;
  const list=document.createElement('ul');list.className='arc-how';
  for(const text of G.intro||[]){const li=document.createElement('li');li.textContent=text;list.append(li);}
  const play=document.createElement('button');play.type='button';play.className='primary';play.textContent='Play';
  const skip=document.createElement('p');skip.className='arc-small';skip.textContent='Tap anywhere to start';
  intro.append(name,list,play,skip);intro.hidden=false;waiting=true;
 }
 intro.addEventListener('click',()=>{if(!waiting)return;waiting=false;intro.hidden=true;last=performance.now();});
 const input={x:.5,shots:0,aim:null,aiming:false};

 // ---- Drawing helpers, in units ----
 const g={
  get waiting(){return waiting;},
  get W(){return W;},get L(){return L;},
  clear(){ctx.fillStyle='#000';ctx.fillRect(0,0,canvas.width,canvas.height);},
  block(x,y,w,h,c){if(c)ctx.fillStyle=c;const X=Math.round(x*u),Y=Math.round(y*u);ctx.fillRect(X,Y,Math.max(1,Math.round((x+w)*u)-X),Math.max(1,Math.round((y+h)*u)-Y));},
  sprite(rows,x,y,c,s=1){ctx.fillStyle=c;for(let j=0;j<rows.length;j++){const r=rows[j];for(let i=0;i<r.length;i++)if(r[i]==='#')g.block(x+i*s,y+j*s,s,s);}},
  number(n,x,y,size,c){ctx.fillStyle=c;for(const f of String(Math.max(0,Math.floor(n)))){const d=DIGITS[+f];for(let i=0;i<15;i++)if(d[i]==='1')g.block(x+(i%3)*size,y+Math.floor(i/3)*size,size,size);x+=4*size;}},
  numWidth:(n,size)=>String(Math.max(0,Math.floor(n))).length*4*size-size,
  line(x0,y0,x1,y1,c,w=.7){ctx.strokeStyle=c;ctx.lineWidth=w*u;ctx.beginPath();ctx.moveTo(x0*u,y0*u);ctx.lineTo(x1*u,y1*u);ctx.stroke();},
  dots(x0,y0,x1,y1,c,s=.6){const n=Math.ceil(Math.hypot(x1-x0,y1-y0)/1.1);ctx.fillStyle=c;for(let i=0;i<=n;i++){const t=n?i/n:0;g.block(x0+(x1-x0)*t,y0+(y1-y0)*t,s,s);}},
  disc(x,y,r,c){ctx.fillStyle=c;ctx.beginPath();ctx.arc(x*u,y*u,Math.max(0,r)*u,0,Math.PI*2);ctx.fill();},
  text(t,x,y,size,c,align='center'){ctx.fillStyle=c;ctx.font=`${size*u}px Georgia,"Times New Roman",serif`;ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(t,x*u,y*u);},
  ring(x,y,r,c,w=.8){ctx.strokeStyle=c;ctx.lineWidth=w*u;ctx.beginPath();ctx.arc(x*u,y*u,Math.max(0,r)*u,0,Math.PI*2);ctx.stroke();}
 };

 // ---- Size: the court takes the shape of the screen ----
 function size(){
  const box=canvas.getBoundingClientRect();if(!box.width||!box.height)return;
  ratio=Math.min(3,window.devicePixelRatio||1);
  const w=Math.round(box.width*ratio),h=Math.round(box.height*ratio);
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  u=canvas.width/W;const fresh=W*box.height/box.width;
  // A running game keeps its court length; a new game takes the screen's.
  if(!L||!state)L=fresh;
  if(state)draw();
 }
 function draw(){if(!state||!canvas.width)return;game.draw(state,g);}

 // ---- The loop ----
 const visible=()=>canvas.offsetParent!==null&&!document.hidden;
 function frame(now){
  raf=0;if(!state)return;
  if(!visible()){return;}
  const dt=Math.min(.05,Math.max(0,(now-last)/1000));last=now;
  if(!covered()&&!state.over&&!waiting){
   // Two half steps per picture, so fast shots are judged finely.
   game.step(state,dt/2,input);game.step(state,dt/2,input);input.shots=0;
   if(state.over)finish();
  }
  draw();raf=requestAnimationFrame(frame);
 }
 function run(){if(!raf&&state&&visible()){last=performance.now();raf=requestAnimationFrame(frame);}}
 function halt(){cancelAnimationFrame(raf);raf=0;}

 // ---- Game over and the best score ----
 function finish(){
  const best=readBest(),old=best[game.id]||0,score=Math.floor(state.score);
  if(score>old){best[game.id]=score;saveBest(best);}
  result.innerHTML='';
  const a=document.createElement('p');a.className='arc-big';a.textContent=state.title||'Game over';
  const b=document.createElement('p');b.className='arc-small';
  b.textContent=score>old&&old>0?`Score ${score} · a new best`:`Score ${score} · Best ${Math.max(score,old)}`;
  result.append(a,b);over.hidden=false;
 }
 function newGame(){
  over.hidden=true;intro.hidden=true;waiting=false;size();L=W*canvas.height/canvas.width||L;
  input.shots=0;input.aim=null;input.aiming=false;
  state=game.create(level,L);state.score=state.score||0;state.over=false;
  draw();halt();run();
 }

 // ---- The slider, as in Tennis ----
 const place=()=>{knob.style.left=(input.x*100)+'%';slider.setAttribute('aria-valuenow',Math.round(input.x*100));};
 const moveTo=x=>{const box=track.getBoundingClientRect();if(!box.width)return;input.x=clamp((x-box.left)/box.width,0,1);place();};
 slider.addEventListener('pointerdown',e=>{slider.setPointerCapture(e.pointerId);slider.classList.add('held');moveTo(e.clientX);e.preventDefault();});
 slider.addEventListener('pointermove',e=>{if(slider.hasPointerCapture(e.pointerId))moveTo(e.clientX);});
 for(const n of ['pointerup','pointercancel','lostpointercapture'])slider.addEventListener(n,()=>slider.classList.remove('held'));
 slider.addEventListener('keydown',e=>{const w=e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0;if(!w)return;input.x=clamp(input.x+w*.05,0,1);place();e.preventDefault();});

 // ---- The Fire button ----
 fire.addEventListener('pointerdown',e=>{input.shots++;fire.classList.add('held');e.preventDefault();});
 for(const n of ['pointerup','pointercancel','pointerleave'])fire.addEventListener(n,()=>fire.classList.remove('held'));

 // ---- Aiming on the court: the crosshair floats above the fingertip, so the finger never hides it ----
 const LIFT=58; // screen points between the fingertip and the crosshair
 const aimAt=e=>{const box=canvas.getBoundingClientRect();if(!box.width)return;const k=W/box.width;
  input.aim={x:clamp((e.clientX-box.left)*k,2,W-2),y:clamp((e.clientY-box.top-LIFT)*k,4,L-24)};};
 canvas.addEventListener('pointerdown',e=>{if(game?.controls!=='aim'||!state||state.over)return;canvas.setPointerCapture(e.pointerId);input.aiming=true;aimAt(e);e.preventDefault();});
 canvas.addEventListener('pointermove',e=>{if(input.aiming&&canvas.hasPointerCapture(e.pointerId))aimAt(e);});
 for(const n of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(n,()=>{input.aiming=false;});

 // ---- Level row and Start over ----
 function paintLevels(){for(const b of levels.querySelectorAll('[data-level]'))b.setAttribute('aria-pressed',String(Number(b.dataset.level)===level));}
 levels.addEventListener('click',e=>{const b=e.target.closest('[data-level]');if(!b)return;level=Number(b.dataset.level);paintLevels();if(state&&!state.over)state.level=level;});
 startOver.addEventListener('click',()=>{if(game)newGame();});
 again.addEventListener('click',()=>{if(game)newGame();});

 new ResizeObserver(size).observe(canvas);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)run();});

 return {
  // Open a game. Each opening is a fresh game at level 1, as the app starts everything fresh.
  open(G){
   halt();state=null;over.hidden=true;game=G;level=1;paintLevels();input.x=.5;place();
   slider.hidden=G.controls!=='slider';fireBox.hidden=G.controls!=='aim';
   requestAnimationFrame(()=>{L=0;newGame();showIntro(G);});
  },
  stop(){halt();state=null;game=null;over.hidden=true;intro.hidden=true;waiting=false;},
  // Start over: the same game begins again from nothing, at the level in use.
  restart(){if(game)newGame();},
  game:()=>game,
  // For the checks: what the game holds at this moment.
  peek:()=>state,input,
  step:(dt)=>{if(state&&!state.over){game.step(state,dt,input);if(state.over)finish();}draw();}
 };
}

// The game's name in blocky arcade lettering, for the header while an arcade game is on screen.
// Our own 5 by 7 pixel letters, in the manner of the machines' screen text.
const GLYPHS={A:'.###.#...##...#######...##...##...#',B:'####.#...##...#####.#...##...#####.',C:'.###.#...##....#....#....#...#.###.',D:'####.#...##...##...##...##...#####.',
E:'######....#....####.#....#....#####',G:'.###.#...##....#.####...##...#.####',I:'#####..#....#....#....#....#..#####',K:'#...##..#.#.#..##...#.#..#..#.#...#',
L:'#....#....#....#....#....#....#####',M:'#...###.###.#.##.#.##...##...##...#',N:'#...###..##.#.##..###...##...##...#',O:'.###.#...##...##...##...##...#.###.',
P:'####.#...##...#####.#....#....#....',R:'####.#...##...#####.#.#..#..#.#...#',S:'.#####....#.....###.....#....#####.',T:'#####..#....#....#....#....#....#..',
U:'#...##...##...##...##...##...#.###.',V:'#...##...##...##...##...#.#.#...#..',H:'#...##...##...#######...##...##...#',W:'#...##...##...##.#.##.#.##.#.#.#.#.',Y:'#...##...#.#.#...#....#....#....#..'};
export function pixelTitle(text){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');let x=0,cells='';
 for(const ch of text.toUpperCase()){
  if(ch===' '){x+=4;continue;}
  const g=GLYPHS[ch];if(!g){x+=6;continue;}
  for(let i=0;i<35;i++)if(g[i]==='#')cells+=`<rect x="${x+i%5}" y="${Math.floor(i/5)}" width="1.02" height="1.02"/>`;
  x+=6;
 }
 const w=Math.max(1,x-1);
 svg.setAttribute('viewBox',`0 0 ${w} 7`);svg.setAttribute('class','arc-title');svg.setAttribute('role','img');svg.setAttribute('aria-label',text);
 svg.style.aspectRatio=`${w} / 7`;svg.innerHTML=`<g fill="currentColor">${cells}</g>`;
 return svg;
}
