// Run with node --test test/labyrinth.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {DT,SCALE,roll,spawn,slope,sweep,trayTilt} from '../app/classic/arcade/rolling.js';
import {maze,newMaze} from '../app/classic/arcade/mazes.js';

const tray={walls:[],clearance:5,start:[0,0],goal:[1e6,1e6]};
const zero={x:0,y:0};
const near=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,`${a} vs ${b}`);

test('loss-free solid sphere from rest at measured angles',()=>{
 for(const degrees of [0,-5,5,10,30]){
  const ball=spawn(tray);
  for(let i=0;i<120;i++)roll(ball,tray,slope(0,degrees),DT,0,0,0);
  const expected=7.00475*Math.sin(degrees*Math.PI/180);
  near(ball.x/SCALE,expected*.125);near(ball.vx/SCALE,expected*.5);near(ball.y,0);
  if(degrees===10)near(ball.x/SCALE,.152045,1e-6);
 }
 assert.equal(slope(null,0),null);
 near(slope(30,30).x,Math.sqrt(3)/4);near(slope(30,30).y,.5);
 near(slope(30,0,90).x,.5);near(slope(0,30,-90).y,.5);
 near(slope(30,0,180).y,-.5);
});

test('rolling resistance stops without reversing and holds at rest',()=>{
 const ball=spawn(tray);ball.vx=.1*SCALE;
 for(let i=0;i<600;i++)roll(ball,tray,zero,DT,.009,0,0);
 near(ball.x/SCALE,.01/(2*.009*7.00475));near(ball.vx,0);
 for(let i=0;i<600;i++)roll(ball,tray,slope(0,.25));
 near(ball.vx,0);
});

test('swept face, glancing end cap, corner, and goal crossed between frames',()=>{
 const board={...tray,walls:[[10,-10,10,10]]};
 const b=spawn(board);b.vx=6000;b.vy=100;
 roll(b,board,zero,DT,0,.5,0);
 near(b.vx,-3000);near(b.vy,100);near(b.x,-5,1e-6);
 const c=spawn(board);c.x=8;c.y=4;c.vx=-1200;
 roll(c,{...board,walls:[[0,-10,0,0]]},zero,DT,0,.5,0);
 near(c.vx,-552);near(c.vy,864);
 const d=spawn(board);d.vx=d.vy=6000;
 roll(d,{...board,walls:[...board.walls,[-10,10,10,10]]},zero,DT,0,.5,0);
 near(d.vx,-3000);near(d.vy,-3000);
 const e=spawn(tray);e.vx=24000;
 roll(e,{...tray,goal:[50,0]},zero);assert.ok(e.won);
 const f=spawn(board);f.vx=24000;
 roll(f,{...board,goal:[50,0]},zero);assert.ok(!f.won);
});

test('gentle tilts give the same short controllable roll on all four sides',()=>{
 for(const [beta,gamma] of [[0,2],[0,-2],[2,0],[-2,0]]){
  const p=spawn(tray),g=trayTilt(slope(beta,gamma));
  for(let i=0;i<120;i++)roll(p,tray,g);
  const before=Math.hypot(p.x,p.y);
  // About one third of a diameter. Leveling should stop it within 0.2 s.
  assert.ok(before>14&&before<16);
  assert.equal(Math.sign(p.x),Math.sign(gamma));
  assert.equal(Math.sign(p.y),Math.sign(beta));
  for(let i=0;i<48;i++)roll(p,tray,zero);
  near(p.vx,0);near(p.vy,0);
  assert.ok(Math.hypot(p.x,p.y)-before<3);
 }
});

test('a one-degree tilt can ease out of rest in either direction',()=>{
 for(const sign of [-1,1]){
  const p=spawn(tray);
  for(let i=0;i<240;i++)roll(p,tray,trayTilt(slope(0,sign)));
  assert.ok(p.x*sign>8&&p.x*sign<10);near(p.y,0);
 }
});

test('increasing tilt keeps adding downhill acceleration and speed across the full range',()=>{
 for(const angle of [0,90,180,270]){
  let last=0;
  for(const degrees of [1,2,5,10,15,20,30,45,60,75,85,89]){
   const p=spawn(tray),g=trayTilt(slope(0,degrees,angle));
   const radians=degrees*Math.PI/180;
   const drive=7.00475*SCALE*(.75*Math.sin(radians)-.0085*Math.cos(radians));
   for(let i=1;i<=120;i++){
    roll(p,tray,g);
    if(i===1||i===120)near(Math.hypot(p.vx,p.vy),drive*(1-Math.exp(-7*DT*i))/7);
   }
   assert.ok(Math.hypot(p.vx,p.vy)>last);
   last=Math.hypot(p.vx,p.vy);
  }
 }
});

test('steepen a moving board, then ease back to a shallow slope',()=>{
 const p=spawn(tray);
 function hold(degrees){
  const g=trayTilt(slope(0,degrees));
  for(let i=0;i<120;i++)roll(p,tray,g);
  return p.vx;
 }
 const v5=hold(5),v15=hold(15),v30=hold(30),v45=hold(45);
 assert.ok(v15>3*v5 && v30>1.8*v15 && v45>1.35*v30);
 assert.ok(hold(5)<v15);
 near(hold(0),0);
});

test('near-flat jitter cannot start a roll and a sustained slope has a steady speed',()=>{
 const p=spawn(tray);
 for(let i=0;i<1200;i++)roll(p,tray,trayTilt(slope(.55*Math.sin(i),.6*Math.cos(i))));
 near(p.x,0);near(p.y,0);
 const g=trayTilt(slope(0,5));
 for(let i=0;i<480;i++)roll(p,tray,g);
 const speed=p.vx;
 assert.ok(speed>130&&speed<135);
 for(let i=0;i<2400;i++)roll(p,tray,g);
 near(p.vx,speed,.001);
});

test('settle at a corner, hold against a wall, then inch along it',()=>{
 const corner={...tray,clearance:34,walls:[[60,-200,60,60],[-200,60,60,60]]};
 const p=spawn(corner);
 for(let i=0;i<480;i++)roll(p,corner,trayTilt(slope(4,4)));
 near(p.x,26,1e-5);near(p.y,26,1e-5);
 for(let i=0;i<720;i++)roll(p,corner,trayTilt(slope(-.5,6)));
 near(p.x,26,1e-5);near(p.y,26,1e-5);
 for(let i=0;i<120;i++)roll(p,corner,trayTilt(slope(-2,4)));
 near(p.x,26,1e-5);assert.ok(p.y>11&&p.y<20);
 for(let i=0;i<60;i++)roll(p,corner,zero);
 near(p.vx,0);near(p.vy,0);
});

function clear(b,p){
 for(const [x,y,a,c] of b.walls){
  const dist=Math.hypot(p.x-Math.max(x,Math.min(p.x,a)),p.y-Math.max(y,Math.min(p.y,c)));
  assert.ok(dist>=b.clearance-1e-5,'penetration '+dist);
 }
}

for(let level=1;level<=4;level++){
 test('level '+level+' cycles through five distinct boards and paths at the same difficulty',()=>{
  const boards=Array.from({length:5},()=>newMaze(level));
  const distinct=f=>new Set(boards.map(b=>JSON.stringify(f(b)))).size;
  assert.equal(distinct(b=>b.goal),5);
  assert.equal(distinct(b=>b.walls),5);
  assert.equal(distinct(b=>b.route(spawn(b)).slice(1,-1)),5);
  assert.equal(distinct(b=>[b.weight,b.clearance,b.nodes.length]),1);
  assert.deepEqual(newMaze(level).walls,boards[0].walls);
  assert.deepEqual(newMaze(level,3).walls,boards[3].walls);
  assert.deepEqual(newMaze(level).walls,boards[4].walls);
 });
 for(let run=0;run<5;run++){
  const b=maze(level,run);
  test('level '+level+' route '+(run+1)+' requires a detour and can be rolled to the ring',()=>{
   const [x,y]=b.start;
   const origin=b.nodes.find(n=>n.p[0]===x&&n.p[1]===y);
   // These are shortest corridor distances. The old opener took only nine steps.
   assert.ok(origin.steps>=[17,19,25,27][level-1]);
   assert.ok(b.route({x,y}).length-2>=9);
   assert.ok(sweep(x,y,b.goal[0]-x,b.goal[1]-y,b.walls,b.clearance));
   for(const {p:[x,y],steps} of b.nodes){
    assert.ok(Number.isFinite(steps));clear(b,{x,y});
    const path=b.route({x,y});assert.deepEqual(path.at(-1),b.goal);
    for(let i=1;i<path.length;i++){
     const [a,c]=path[i-1],[u,v]=path[i];
     assert.equal(sweep(a,c,u-a,v-c,b.walls,b.clearance),null);
    }
   }
   // A feedback controller can only tilt. Never set ball position or speed.
   const p=spawn(b);
   for(const [x,y] of b.route(p).slice(1)){
    for(let i=0;i<1200&&!p.won;i++){
     const u=(x-p.x)*.007-p.vx*.00065,v=(y-p.y)*.007-p.vy*.00065;
     const k=Math.max(1,Math.hypot(u,v)/.15);
     roll(p,b,trayTilt({x:u/k,y:v/k}));clear(b,p);
     if(Math.hypot(p.x-x,p.y-y)<3 && Math.hypot(p.vx,p.vy)<10)break;
    }
   }
   assert.ok(p.won);
  });
 }
 const b=maze(level);
 test('level '+level+' remains contained through rapid direction changes',()=>{
  const p=spawn(b);
  for(let i=0;i<24000;i++){
   if(p.won)Object.assign(p,spawn(b));
   const t=Math.floor(i/103);
   roll(p,b,slope(43*Math.cos(t*1.89),47*Math.sin(t*2.57)));
   clear(b,p);
   if(!(i%19))assert.deepEqual(b.route(p).at(-1),b.goal);
  }
 });
}
