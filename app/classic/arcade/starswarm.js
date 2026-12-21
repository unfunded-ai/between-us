// Star swarm (1981), stood upright for a phone. The artwork is our own; the rules are the machine's.
// Each stage, 40 aliens fly in along curves in five groups and take their places: 4 commanders, 16 moths, 20 darts.
// Then they break off and dive at you, firing, and fly back to their places. A commander takes two hits.
// You may have two shots in the air at once. Points: dart 50 (100 diving), moth 80 (160 diving), commander 150 (400 diving).
// Three fighters, one more at 20000 and at 70000. Clear all 40 and the next stage comes, a little fiercer.
// The tractor beam: a commander may stop halfway down and shine a beam. A fighter caught in it is taken up and held above the commander.
// Shoot that commander while it is flying (not while it sits in its place) and the captured fighter comes back and docks beside yours:
// a double fighter that fires two shots at once. Shoot the captured fighter itself and it is lost (1000 points).
import {W,WHITE,GREY,LIGHT,DIM,clamp,hitBox} from './runner.js';

const DART=[['...#...#...','....###....','..#######..','.#.#####.#.','#..#.#.#..#'],['...#...#...','....###....','#.#######.#','.#.#####.#.','...#.#.#...']];
const MOTH=[['#.........#','.#..###..#.','..#######..','.##.###.##.','..#######..','.#.......#.'],['...........','##..###..##','..#######..','.##.###.##.','..#######..','#.........#']];
const BOSS=[['..#.....#..','...#####...','.#########.','##.#####.##','###########','#.#.....#.#','..#.....#..'],['..#.....#..','...#####...','.#########.','##.#####.##','###########','.##.....##.','#.........#']];
const FIGHTER=['.....#.....','.....#.....','....###....','.#..###..#.','.#.#####.#.','###########','##.##.##.##','#...#.#...#'];
const BURST=['#...#...#','.#..#..#.','..#...#..','##.....##','..#...#..','.#..#..#.','#...#...#'];
const S=.8,AW=11*S,AH=7*S;
const PACE=[1,1.2,1.45,1.75];
const ART={dart:DART,moth:MOTH,boss:BOSS},PTS={dart:[50,100],moth:[80,160],boss:[150,400]};

const cubic=(p,t)=>{const m=1-t;return {x:m*m*m*p[0].x+3*m*m*t*p[1].x+3*m*t*t*p[2].x+t*t*t*p[3].x,y:m*m*m*p[0].y+3*m*m*t*p[1].y+3*m*t*t*p[2].y+t*t*t*p[3].y};};
const P=(x,y)=>({x,y});

function slotBase(a){
 if(a.r===0)return W/2+(a.c-1.5)*15-AW/2;
 if(a.r<3)return W/2+(a.c-3.5)*14-AW/2;
 return W/2+(a.c-4.5)*13.5-AW/2;
}
const slot=(st,a)=>P(slotBase(a)+Math.sin(st.time*.8)*7,24+a.r*10);

// The five groups and the way each flies in. side: -1 from the left, 1 from the right.
function entryPath(st,kind,side){
 const L=st.L,c=W/2;
 if(kind==='top')return [[P(c+side*14,-10),P(c+side*14,L*.25),P(c+side*62,L*.42),P(c+side*44,L*.56)],[P(c+side*44,L*.56),P(c+side*26,L*.68),P(c-side*4,L*.5),P(c+side*12,L*.38)]];
 return [[P(side<0?-12:W+12,L*.62),P(c-side*30,L*.62),P(c-side*44,L*.34),P(c-side*10,L*.3)],[P(c-side*10,L*.3),P(c+side*20,L*.26),P(c+side*30,L*.46),P(c+side*6,L*.48)]];
}

function newStage(st){
 st.aliens=[];
 const add=(type,r,c)=>st.aliens.push({type,r,c,hp:type==='boss'?2:1,mode:'wait',x:-50,y:-50,seg:0,t:0,path:null});
 for(let c=0;c<4;c++)add('boss',0,c);
 for(let r=1;r<3;r++)for(let c=0;c<8;c++)add('moth',r,c);
 for(let r=3;r<5;r++)for(let c=0;c<10;c++)add('dart',r,c);
 const pick=(f)=>st.aliens.filter(f);
 const groups=[
  {kind:'top',side:-1,list:[...pick(a=>a.r===1&&a.c>=2&&a.c<=5)]},
  {kind:'top',side:1,list:[...pick(a=>a.r===3&&a.c>=3&&a.c<=6)]},
  {kind:'side',side:-1,list:[...pick(a=>a.r===0),...pick(a=>a.r===2&&a.c>=2&&a.c<=5)]},
  {kind:'side',side:1,list:[...pick(a=>a.r<3&&a.type==='moth'&&a.mode==='wait'&&!(a.r===1&&a.c>=2&&a.c<=5)&&!(a.r===2&&a.c>=2&&a.c<=5))]},
  {kind:'top',side:1,list:[...pick(a=>a.r===4).slice(0,10)]},
  {kind:'top',side:-1,list:[...pick(a=>a.r===3&&(a.c<3||a.c>6))]}
 ];
 st.queue=[];let at=1.8;
 for(const gr of groups){gr.list.forEach((a,i)=>st.queue.push({at:at+i*.15,a,kind:gr.kind,side:gr.side}));at+=gr.list.length*.15+1.1;}
 st.clock=0;st.diveTimer=at+1.5;st.banner=2;
}

export const starswarm={
 id:'starswarm',name:'Star swarm',controls:'slider',
 intro:['Slide to move. Your fighter fires by itself.', 'Shoot all 40 aliens. Commanders take two hits.', 'Caught in a tractor beam? Shoot that commander while it flies to get a double fighter.', 'Diving aliens are worth more.'],
 goal:'Shoot down all 40 aliens to clear the stage.',
 rules:['Slide the white circle under the screen to move your fighter left and right. It fires by itself, two shots at a time.','The aliens fly in along curves and take their places. Then they dive at you and fire on the way down.','The big commanders at the top take two hits.','Aliens are worth more while they dive. A commander shot while diving is worth 400.','A commander may stop halfway down and shine a tractor beam. If your fighter is caught in it, it is taken up and held above the commander.','Shoot that commander while it is flying, not while it sits in its place, and your fighter comes back and docks beside you. Two fighters fire two shots at once.','You have three fighters, one more at 20000 and at 70000. Each stage that is cleared brings a fiercer one.'],
 create(level,L){
  const st={level,L,score:0,lives:3,extras:0,stage:1,time:0,px:W/2-5.5,dead:0,shots:[],bombs:[],booms:[],fireWait:0,pause:0,
   captured:null,lifting:null,rescue:null,dual:false,
   stars:Array.from({length:42},()=>({x:Math.random()*W,y:Math.random()*L,v:6+Math.random()*14,b:Math.random()<.3}))};
  newStage(st);return st;
 },
 step(st,dt,input){
  const L=st.L,py=L-18,pace=(PACE[st.level-1]||1)*(1+Math.min(.5,(st.stage-1)*.08));
  st.time+=dt;st.clock+=dt;st.banner-=dt;
  for(const s of st.stars){s.y+=s.v*dt;if(s.y>L){s.y=0;s.x=Math.random()*W;}}
  st.booms=st.booms.filter(b=>(b.t-=dt)>0);
  if(st.pause>0){st.pause-=dt;if(st.pause<=0){st.stage++;newStage(st);}return;}
  // Your fighter follows the slider.
  const wide=st.dual?22:11,target=3+input.x*(W-6-wide);
  if(st.dead>0){st.dead-=dt;if(st.dead<=0){if(st.lives<=0){st.over=true;return;}st.bombs=[];}}
  else st.px+=clamp(target-st.px,-125*dt,125*dt);
  st.px=clamp(st.px,3,W-3-wide);
  // A captured fighter rises into the beam, then hangs above its commander.
  if(st.lifting){const f=st.lifting,b=f.boss,tx=b.x-1,ty=b.y-8;f.x+=(tx-f.x)*Math.min(1,dt*2.2);f.y+=Math.max(-60*dt,ty-f.y);
   if(Math.abs(f.y-ty)<1.5){st.lifting=null;if(b.mode!=='dead')st.captured={boss:b};}}
  // A rescued fighter comes down and docks beside yours.
  if(st.rescue){const f=st.rescue;f.y+=55*dt;f.x+=((st.px+11)-f.x)*Math.min(1,dt*3);
   if(f.y>=py){st.rescue=null;if(st.dead<=0&&!st.dual){st.dual=true;if(st.px>W-3-22)st.px=W-3-22;}}}
  // Groups fly in.
  for(const q of st.queue)if(!q.done&&st.clock>=q.at){q.done=true;const a=q.a;if(a.mode==='dead')continue;a.mode='enter';a.path=entryPath(st,q.kind,q.side);a.seg=0;a.t=0;}
  const homeSeg=(a,from)=>{const s=slot(st,a);return [from,P(from.x,from.y+(s.y>from.y?10:-10)),P(s.x,s.y+22),s];};
  for(const a of st.aliens){
   if(a.mode==='wait'||a.mode==='dead')continue;
   if(a.mode==='home'){const s=slot(st,a);a.x=s.x;a.y=s.y;continue;}
   if(a.mode==='beam'){beamStep(st,a,dt,py);continue;}
   const speed=a.mode==='dive'?.62*pace:.85;
   a.t+=dt*speed;
   if(a.t>=1){
    a.t-=1;a.seg++;
    if(a.seg>=a.path.length){
     if(a.mode==='dive'){
      // Off the bottom: back in at the top, and home to its place.
      a.mode='return';a.path=[homeSeg(a,P(a.x,-10))];a.seg=0;a.t=0;
     }else if(a.mode==='enter'&&!a.homing){a.homing=true;a.path=[homeSeg(a,P(a.x,a.y))];a.seg=0;a.t=0;}
     else{a.mode='home';a.homing=false;continue;}
    }
   }
   const seg=a.path[a.seg];
   // The last stretch home aims at the place as it sways.
   if(a.mode==='return'||a.homing)seg[3]=slot(st,a);
   const p=cubic(seg,clamp(a.t,0,1));a.x=p.x;a.y=p.y;
   // Divers fire as they come down.
   if(a.mode==='dive'&&a.fire&&a.y>a.fire.y&&st.dead<=0){const n=a.fire.n;a.fire=null;
    for(let i=0;i<n;i++){const v=72*pace,t=Math.max(.4,(py-a.y)/v);st.bombs.push({x:a.x+AW/2,y:a.y+AH,vx:clamp((st.px+5.5-a.x-AW/2)/t,-28,28)+(i?6:0),vy:v});}}
   // A diver that meets your fighter takes it with it.
   if(st.dead<=0&&a.mode==='dive'){const hit=struck(st,{x:a.x+1,y:a.y+1,w:AW-2,h:AH-2},py);if(hit){kill(st,a,false);hurt(st,hit,py);}}
  }
  // Attacks begin once the stage has flown in.
  const alive=st.aliens.filter(a=>a.mode!=='dead');
  if(!alive.length&&st.queue.every(q=>q.done)){st.pause=2.6;st.banner=0;return;}
  st.diveTimer-=dt;
  if(st.diveTimer<=0&&st.dead<=0){
   st.diveTimer=Math.max(.6,(2.4-.15*st.stage)/pace)*(.7+Math.random()*.6);
   const home=alive.filter(a=>a.mode==='home');
   const diving=alive.filter(a=>a.mode==='dive').length;
   if(home.length&&diving<2+st.level){
    const bosses=home.filter(a=>a.type==='boss');
    const lead=bosses.length&&Math.random()<.3?bosses[Math.floor(Math.random()*bosses.length)]:home[Math.floor(Math.random()*home.length)];
    const side=lead.x<W/2?-1:1;
    // Now and then a commander goes down alone to shine its tractor beam, when no fighter is held and yours is single.
    if(lead.type==='boss'&&!st.captured&&!st.lifting&&!st.rescue&&!st.dual&&!alive.some(a=>a.mode==='beam')&&Math.random()<.45){beamDive(st,lead,py);return;}
    const team=[lead];
    // A commander brings up to two moths from beneath it.
    if(lead.type==='boss')for(const m of home.filter(a=>a.type==='moth'&&a.r===1&&Math.abs(slotBase(a)-slotBase(lead))<16).slice(0,2))team.push(m);
    team.forEach((a,i)=>dive(st,a,side,i?(i===1?-10:10):0,py));
   }
  }
  // Your shots: two in the air at most, fired on their own.
  if(st.dead<=0){st.fireWait-=dt;if(st.shots.length<(st.dual?4:2)&&st.fireWait<=0){st.shots.push({x:st.px+5,y:py-3});if(st.dual)st.shots.push({x:st.px+16,y:py-3});st.fireWait=.24;}}
  for(const s of st.shots){
   s.y-=240*dt;if(s.y<8){s.gone=true;continue;}
   const box={x:s.x,y:s.y,w:1,h:4};
   if(st.captured){const b=st.captured.boss;if(hitBox(box,{x:b.x-1,y:b.y-8,w:11,h:8})){s.gone=true;st.captured=null;st.score+=1000;st.booms.push({x:b.x-1,y:b.y-8,t:.5,big:true});continue;}}
   for(const a of alive)if(a.mode!=='wait'&&hitBox(box,{x:a.x,y:a.y,w:AW,h:AH})){s.gone=true;a.hp--;if(a.hp<=0)kill(st,a,true);break;}
  }
  st.shots=st.shots.filter(s=>!s.gone);
  for(const b of st.bombs){b.x+=b.vx*dt;b.y+=b.vy*dt;if(b.y>L)b.gone=true;
   else if(st.dead<=0){const hit=struck(st,{x:b.x-.5,y:b.y,w:1.5,h:2.5},py);if(hit){b.gone=true;hurt(st,hit,py);}}}
  st.bombs=st.bombs.filter(b=>!b.gone);
  const extras=(st.score>=20000)+(st.score>=70000);if(extras>st.extras){st.lives+=extras-st.extras;st.extras=extras;}
 },
 draw(st,g){
  const L=st.L,py=L-18;g.clear();
  for(const s of st.stars)g.block(s.x,s.y,.6,.6,s.b?GREY:DIM);
  g.number(st.score,4,4,2,WHITE);
  for(let i=0;i<Math.min(5,Math.max(0,st.lives-1));i++)g.sprite(FIGHTER,W-4-(i+1)*9+1,5,GREY,.7);
  const frame=Math.floor(st.time/.35)%2;
  for(const a of st.aliens){if(a.mode==='wait'||a.mode==='dead')continue;
   const c=a.type==='boss'?(a.hp<2?'#9a9a9a':WHITE):a.type==='moth'?LIGHT:GREY;
   g.sprite(ART[a.type][frame],a.x,a.y,c,S);}
  // The tractor beam: a widening cone of light below the commander, drawn in bands.
  for(const a of st.aliens)if(a.mode==='beam'&&a.stage==='hold'){const cx=a.x+AW/2,top=a.y+AH+1,bot=py+8,n=22;
   for(let i=0;i<n;i++){const y0=top+(bot-top)*i/n,half=2+BEAM*(i+1)/n;const lit=(i+Math.floor(st.time*10))%4;g.block(cx-half,y0,half*2,(bot-top)/n*.45,lit===0?WHITE:lit===1?LIGHT:'#6e6e6e');}}
  if(st.captured){const b=st.captured.boss;g.sprite(FIGHTER,b.x-1,b.y-8,'#9a9a9a',.9);}
  if(st.lifting)g.sprite(FIGHTER,st.lifting.x,st.lifting.y,'#9a9a9a',.9);
  if(st.rescue)g.sprite(FIGHTER,st.rescue.x,st.rescue.y,WHITE);
  for(const b of st.booms)g.sprite(BURST,b.x,b.y,Math.floor(b.t*10)%2?GREY:WHITE,b.big?1.3:1);
  if(st.dead<=0&&st.pause<=0){g.sprite(FIGHTER,st.px,py,WHITE);if(st.dual)g.sprite(FIGHTER,st.px+11,py,WHITE);}
  for(const s of st.shots)g.block(s.x,s.y,1,4,WHITE);
  for(const b of st.bombs)g.block(b.x,b.y,1,2.5,LIGHT);
  if(st.banner>0&&!g.waiting)g.text(`Stage ${st.stage}`,W/2,L*.55,9,WHITE);
  if(st.pause>0)g.text('Stage cleared',W/2,L*.55,9,WHITE);
 }
};

function dive(st,a,side,offset,py){
 const L=st.L,s=P(a.x,a.y),px=st.px+5.5;
 a.mode='dive';a.seg=0;a.t=0;
 a.path=[
  [s,P(s.x+side*6,s.y-14),P(s.x+side*24,s.y-8),P(s.x+side*20+offset,s.y+14)],
  [P(s.x+side*20+offset,s.y+14),P(px+side*34+offset,L*.42),P(px-side*24+offset,L*.74),P(clamp(px-side*6+offset,4,W-12),L+12)]
 ];
 a.fire=Math.random()<.75?{y:L*(.3+Math.random()*.2),n:Math.random()<.35?2:1}:null;
}
function kill(st,a,byShot){
 const diving=a.mode==='dive'||a.mode==='return'||a.mode==='enter'||a.mode==='beam';
 // The commander that holds a captured fighter: shot while flying, the fighter is set free; shot in its place, the fighter is lost.
 if(st.captured&&st.captured.boss===a){if(diving&&byShot&&st.lives>0)st.rescue={x:a.x-1,y:a.y-8};st.captured=null;}
 if(st.lifting&&st.lifting.boss===a)st.lifting=null;
 if(byShot)st.score+=PTS[a.type][diving?1:0];
 a.mode='dead';st.booms.push({x:a.x,y:a.y,t:.35,big:a.type==='boss'});
}
function lose(st,py){st.lives--;st.dead=2;st.shots=[];st.dual=false;st.booms.push({x:st.px,y:py,t:1.4,big:true});}
const BEAM=13;
// Which of your fighters a box touches: 'left' (or the only one), 'right' (the docked one), or null.
function struck(st,box,py){
 if(hitBox(box,{x:st.px+1,y:py+1,w:9,h:7}))return 'left';
 if(st.dual&&hitBox(box,{x:st.px+12,y:py+1,w:9,h:7}))return 'right';
 return null;
}
// A hit on a double fighter takes only the half that was hit. A hit on a single fighter takes it.
function hurt(st,which,py){
 if(st.dual){st.dual=false;st.booms.push({x:which==='left'?st.px:st.px+11,y:py,t:.8,big:true});if(which==='left')st.px+=11;return;}
 lose(st,py);
}
// A commander flies down alone, stops above your row and shines its beam for a while, then flies home.
function beamDive(st,a,py){
 const L=st.L,s=P(a.x,a.y),x=clamp(st.px+5.5-AW/2+(Math.random()*30-15),6,W-6-AW),y=L*.5;
 a.mode='beam';a.stage='go';a.t=0;a.seg=0;a.hold=0;
 a.path=[[s,P(s.x,s.y-12),P(x,y-40),P(x,y)]];
}
function beamStep(st,a,dt,py){
 if(a.stage==='go'){a.t+=dt*.55;const p=cubic(a.path[0],clamp(a.t,0,1));a.x=p.x;a.y=p.y;if(a.t>=1){a.stage='hold';a.hold=3.2;}return;}
 if(a.stage==='hold'){
  a.hold-=dt;
  // A single fighter under the beam is caught and taken up.
  if(st.dead<=0&&!st.dual&&!st.captured&&!st.lifting&&a.hold<2.9&&Math.abs((st.px+5.5)-(a.x+AW/2))<BEAM-2){
   st.lifting={x:st.px,y:py,boss:a};st.lives--;st.dead=st.lives>0?4:2.5;st.shots=[];a.hold=Math.min(a.hold,1.2);
  }
  if(a.hold<=0&&!(st.lifting&&st.lifting.boss===a)){a.stage='back';a.t=0;const s=slot(st,a);a.path=[[P(a.x,a.y),P(a.x,a.y-30),P(s.x,s.y+30),s]];}
  return;
 }
 a.t+=dt*.6;a.path[0][3]=slot(st,a);const p=cubic(a.path[0],clamp(a.t,0,1));a.x=p.x;a.y=p.y;
 if(a.t>=1){a.mode='home';a.stage=null;}
}
