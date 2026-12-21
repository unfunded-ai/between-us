// City shield (1980), stood upright for a phone. The artwork is our own; the rules are the machine's.
// Missiles fall on six cities and three launch sites. Drag anywhere on the screen: the crosshair floats above your
// fingertip. Tap Fire: the nearest site with missiles left fires at the crosshair. The burst destroys any falling missile it touches.
// Each site holds 10 missiles a wave. 25 points a missile. After a wave: 5 points for each missile left, 100 for each city standing,
// times the wave's multiplier (x1 for waves 1 and 2, up to x6). A new city at every 10000. Lose all six cities and the game is over.
// From the second wave, bombers and satellites cross the sky and drop missiles of their own: 100 points each.
// From the sixth wave come smart bombs, which dodge round the edge of a burst: catch them squarely, 125 points each.
import {W,WHITE,GREY,LIGHT,clamp} from './runner.js';

const CITY=['..#....#..','.##.#..##.','####.#####','##########'];
const RUBBLE=['..........','..........','.#..#...#.','##.###.###'];
const MOUND=['....#####....','..#########..','#############'];
const SITES=[8,80,152],CITIES=[24,38,52,98,112,126];
const PACE=[1,1.25,1.5,1.8];
const GROW=.45,HOLD=.35,FADE=.45,RADIUS=11;
// Our own drawings: a bomber with swept wings, and a satellite with two panels.
const BOMBER=['......##......','.....####.....','##############','.....####.....','...########...'];
const SATELLITE=['##..###..##','##.#####.##','###########','##.#####.##','##..###..##'];
const DIAMOND=['.#.','###','.#.'];

const mult=wave=>Math.min(6,Math.ceil(wave/2));
function newWave(st){
 st.sites=SITES.map(x=>({x,ammo:10,up:true}));
 st.enemy=[];st.mine=[];st.booms=[];
 st.toSend=Math.min(30,6+st.wave*2);st.sendTimer=1.4;st.bonus=null;st.banner=1.8;
 st.flyers=[];st.later=[];st.flyTimer=5+Math.random()*4;
}

export const missile={
 id:'missile',name:'City shield',controls:'aim',
 intro:['Drag anywhere to aim. Tap Fire to shoot.', 'Your burst destroys every missile it touches.', 'Aim a little ahead of a falling missile.', 'Watch for bombers, satellites and smart bombs.'],
 goal:'Protect your six cities from the falling missiles.',
 rules:['Drag your finger anywhere on the screen. The crosshair floats above your fingertip, so you can always see it.','Tap Fire. The nearest launch site sends a missile to the crosshair, and its burst destroys every falling missile it touches.','Fire a little ahead of a falling missile, so it runs into the burst.','Each site has 10 missiles a wave. Missiles and cities left over at the end of a wave earn a bonus.','From the second wave, bombers and satellites cross the sky and drop missiles. Shoot them down for 100 points.','From the sixth wave come smart bombs, small diamonds that dodge round a burst. Catch them squarely.','You get a new city at every 10000 points. When all six cities are gone, the game is over.'],
 create(level,L){
  const st={level,L,score:0,wave:1,cities:CITIES.map(x=>({x,up:true})),nextCity:10000,aim:{x:W/2,y:L*.45},end:0};
  newWave(st);return st;
 },
 step(st,dt,input){
  const L=st.L,ground=L-14,pace=PACE[st.level-1]||1;
  st.banner-=dt;
  if(input.aim)st.aim={...input.aim};
  st.aim.y=Math.min(st.aim.y,ground-12);
  // Between waves: the bonus is counted, then the next wave.
  if(st.bonus){st.bonus.t-=dt;if(st.bonus.t<=0){
   if(!st.cities.some(c=>c.up)){st.over=true;return;}
   st.wave++;newWave(st);}return;}
  // Fire: from the nearest site that still stands and has missiles.
  for(let i=0;i<input.shots;i++){
   const ready=st.sites.filter(s=>s.up&&s.ammo>0);if(!ready.length)break;
   const s=ready.reduce((a,b)=>Math.abs(b.x-st.aim.x)<Math.abs(a.x-st.aim.x)?b:a);
   s.ammo--;st.mine.push({x0:s.x,y0:ground-3,x:s.x,y:ground-3,tx:st.aim.x,ty:st.aim.y,v:s.x===80?190:150});
  }
  // The enemy sends its missiles in small volleys.
  st.sendTimer-=dt;
  if(st.toSend>0&&st.sendTimer<=0){
   const n=Math.min(st.toSend,2+Math.floor(Math.random()*Math.min(4,1+st.wave)));
   for(let i=0;i<n;i++)launch(st,Math.random()*W,0,null);
   st.toSend-=n;st.sendTimer=(2.6+Math.random()*1.6)/Math.sqrt(pace);
  }
  // Bombers and satellites, from the second wave, while the wave still has missiles to send.
  if(st.wave>=2){
   st.flyTimer-=dt;
   if(st.flyTimer<=0&&st.toSend>0&&!st.flyers.length){
    const right=Math.random()<.5,sat=Math.random()<.4;
    st.flyers.push({x:right?W+8:-16,y:L*(.18+Math.random()*.16),vx:(right?-1:1)*(13+st.wave*.8)*Math.sqrt(pace),sat,drop:1.5+Math.random()*1.5,w:sat?11:14});
    st.flyTimer=8+Math.random()*6;
   }
   for(const f of st.flyers){
    f.x+=f.vx*dt;f.drop-=dt;
    if(f.drop<=0&&st.toSend>0&&f.x>6&&f.x<W-20){launch(st,f.x+f.w/2,f.y+5,null);st.toSend--;f.drop=2+Math.random()*2;}
    if(f.x<-20||f.x>W+12)f.gone=true;
   }
  }
  // Your missiles fly to the crosshair's spot and burst there.
  for(const m of st.mine){const dx=m.tx-m.x,dy=m.ty-m.y,d=Math.hypot(dx,dy),go=m.v*dt;
   if(d<=go){m.gone=true;st.booms.push({x:m.tx,y:m.ty,t:0,mine:true});}else{m.x+=dx/d*go;m.y+=dy/d*go;}}
  st.mine=st.mine.filter(m=>!m.gone);
  // Falling missiles. Some split in three on the way down from the second wave.
  const speed=(6+st.wave*1.1)*pace;
  for(const e of st.enemy){
   const dx=e.tx-e.x0,dy=e.ty-e.y0,d=Math.hypot(dx,dy);e.p+=speed*dt/d;
   if(e.smart){
    // A smart bomb steps aside from the edge of a burst it is about to touch.
    for(const b of st.booms){const r=radius(b),gap=Math.hypot(e.x-b.x,e.y-b.y);if(gap>r+.5&&gap<r+7){e.off=(e.off||0)+(e.x>=b.x?1:-1)*38*dt;}}
    e.off=clamp(e.off||0,-40,40);
   }
   e.x=clamp(e.x0+dx*e.p+(e.off||0),1,W-1);e.y=e.y0+dy*e.p;
   if(e.split&&e.y>=e.split){e.split=null;const k=1+Math.floor(Math.random()*2);for(let i=0;i<k;i++)launch(st,e.x,e.y,e);}
   if(e.p>=1){e.gone=true;st.booms.push({x:e.tx,y:e.ty,t:0,mine:false});strike(st,e.tx);}
  }
  // Bursts grow, hold and fade. Any falling missile inside one is destroyed.
  for(const b of st.booms){
   b.t+=dt;const r=radius(b);
   if(b.t>GROW+HOLD+FADE)b.gone=true;
   for(const e of st.enemy)if(!e.gone&&Math.hypot(e.x-b.x,e.y-b.y)<=r+.5){e.gone=true;st.score+=(e.smart?125:25)*mult(st.wave);}
   for(const f of st.flyers)if(!f.gone&&r>0&&Math.abs(f.x+f.w/2-b.x)<=r+f.w/2-1&&Math.abs(f.y+2.5-b.y)<=r+2){f.gone=true;st.score+=100*mult(st.wave);st.later.push({x:f.x+f.w/2,y:f.y+2.5});}
  }
  // A bomber or satellite that is hit bursts too.
  for(const q of st.later)st.booms.push({x:q.x,y:q.y,t:0,mine:true});st.later=[];
  st.booms=st.booms.filter(b=>!b.gone);st.enemy=st.enemy.filter(e=>!e.gone);st.flyers=st.flyers.filter(f=>!f.gone);
  if(st.score>=st.nextCity){st.nextCity+=10000;const down=st.cities.find(c=>!c.up);if(down)down.up=true;}
  // The wave is over when the last missile has fallen and the last burst has faded.
  if(st.toSend<=0&&!st.enemy.length&&!st.booms.length&&!st.mine.length&&!st.flyers.length){
   const ammo=st.sites.reduce((n,s)=>n+(s.up?s.ammo:0),0),cities=st.cities.filter(c=>c.up).length,m=mult(st.wave);
   st.score+=(ammo*5+cities*100)*m;
   if(st.score>=st.nextCity){st.nextCity+=10000;const down=st.cities.find(c=>!c.up);if(down)down.up=true;}
   st.bonus={t:cities?2.6:1.6,ammo,cities,m};
  }
 },
 draw(st,g){
  const L=st.L,ground=L-14;g.clear();
  g.number(st.score,4,4,2,WHITE);
  g.text(`×${mult(st.wave)}`,W-6,9,6,GREY,'right');
  for(const e of st.enemy){if(e.smart){g.sprite(DIAMOND,e.x-1.5,e.y-1.5,Math.floor(st.wave*7+e.y)%2?WHITE:LIGHT,1);continue;}g.dots(e.x0,e.y0,e.x,e.y,'#5a5a5a');g.block(e.x-.4,e.y-.4,1,1,WHITE);}
  for(const f of st.flyers)g.sprite(f.sat?SATELLITE:BOMBER,f.x,f.y,f.sat?LIGHT:WHITE,1);
  for(const m of st.mine){g.dots(m.x0,m.y0,m.x,m.y,WHITE,.65);
   g.block(m.tx-2,m.ty-.3,1.4,.6,LIGHT);g.block(m.tx+.6,m.ty-.3,1.4,.6,LIGHT);g.block(m.tx-.3,m.ty-2,.6,1.4,LIGHT);g.block(m.tx-.3,m.ty+.6,.6,1.4,LIGHT);}
  for(const b of st.booms){const r=radius(b);g.disc(b.x,b.y,r,b.mine?'#5a5a5a':'#4a4a4a');g.disc(b.x,b.y,r*.8,b.mine?LIGHT:'#9a9a9a');g.disc(b.x,b.y,r*.55,WHITE);}
  // Ground, the three sites with their missiles, and the cities.
  g.block(0,ground,W,14,GREY);
  for(const s of st.sites){g.sprite(MOUND,s.x-6.5,ground-3,GREY);
   for(let i=0;i<(s.up?s.ammo:0);i++){const row=i<4?0:i<7?1:i<9?2:3,col=i<4?i:i<7?i-4:i<9?i-7:0,n=[4,3,2,1][row];
    g.block(s.x-n*1.2+col*2.4+.5,ground+2+row*2.4,1.4,1.6,WHITE);}}
  for(const c of st.cities)g.sprite(c.up?CITY:RUBBLE,c.x,ground-4,c.up?WHITE:'#4a4a4a');
  // The crosshair.
  const a=st.aim;
  if(!g.waiting){g.block(a.x-4,a.y-.35,3,.7,WHITE);g.block(a.x+1,a.y-.35,3,.7,WHITE);g.block(a.x-.35,a.y-4,.7,3,WHITE);g.block(a.x-.35,a.y+1,.7,3,WHITE);}
  if(st.banner>0&&!st.bonus&&!g.waiting)g.text(`Wave ${st.wave}`,W/2,L*.42,9,WHITE);
  if(st.bonus&&!st.over){const b=st.bonus;
   g.text('Bonus',W/2,L*.36,9,WHITE);
   g.text(`${b.ammo} missiles · ${b.cities} cities`,W/2,L*.36+12,5.5,LIGHT);
   if(b.m>1)g.text(`×${b.m}`,W/2,L*.36+21,5.5,GREY);}
 }
};

function radius(b){return b.t<GROW?RADIUS*b.t/GROW:b.t<GROW+HOLD?RADIUS:RADIUS*Math.max(0,1-(b.t-GROW-HOLD)/FADE);}
// A falling missile picks a target: a city still standing, or a site.
function launch(st,x,y,parent){
 const L=st.L,ground=L-14,targets=[...st.cities.filter(c=>c.up).map(c=>c.x+5),...st.sites.filter(s=>s.up).map(s=>s.x)];
 const tx=targets.length?targets[Math.floor(Math.random()*targets.length)]:Math.random()*W;
 const smart=!parent&&y<=0&&st.wave>=6&&Math.random()<.18;
 st.enemy.push({x0:x,y0:Math.max(y,14),x,y:Math.max(y,14),tx,ty:ground-1,p:0,smart,split:!smart&&!parent&&st.wave>=2&&Math.random()<.22?L*(.3+Math.random()*.2):null});
}
// A missile lands: whatever stands where it lands is destroyed.
function strike(st,x){
 for(const c of st.cities)if(c.up&&x>=c.x-1&&x<=c.x+11)c.up=false;
 for(const s of st.sites)if(s.up&&Math.abs(x-s.x)<=6){s.up=false;s.ammo=0;}
}
