// Lengths are in drawing units. The same 24 cm board fits every screen.
export const WIDTH=562, HEIGHT=978, RADIUS=21, SCALE=WIDTH/.24, DT=1/240;
const G=9.80665*SCALE;
const ROLL=G*5/7; // I = 2mr²/5, so a = g_parallel / (1 + I/mr²).
const RAD=Math.PI/180;
export function slope(beta,gamma,angle=0){
 if(!Number.isFinite(beta)||!Number.isFinite(gamma))return null;
 const b=beta*RAD,g=gamma*RAD,a=angle*RAD;
 const x=Math.cos(b)*Math.sin(g),y=Math.sin(b);
 return {x:x*Math.cos(a)+y*Math.sin(a),y:y*Math.cos(a)-x*Math.sin(a)};
}

// Keep a constant sensitivity across the full incline. The projected force
// grows with sin(tilt), and the normal load that causes friction falls with cos(tilt).
export function trayTilt({x,y}){
 return {x:.75*x,y:.75*y,normal:Math.sqrt(Math.max(0,1-x*x-y*y))};
}

// Sweep a point against a circle. Ignore departures and tangencies.
function cap(x,y,u,v,r){
 const along=x*u+y*v;
 if(along>=0)return Infinity;
 const speed2=u*u+v*v, gap=x*x+y*y-r*r;
 const disc=along*along-speed2*gap;
 if(disc<=0)return Infinity;
 return Math.max(0,gap/(-along+Math.sqrt(disc)));
}

// Minkowski sum of a round-ended wall and the ball. Each segment is
// stored left to right or top to bottom. A hit at t=1 is the end of the step.
export function sweep(x,y,u,v,walls,r){
 let t=Infinity,nx=0,ny=0;
 for(const [a,b,c,d] of walls){
  if(x+Math.max(0,u)<a-r || x+Math.min(0,u)>c+r ||
     y+Math.max(0,v)<b-r || y+Math.min(0,v)>d+r)continue;
  const vertical=a===c;
  const cross=vertical?u:v,dist=vertical?x-a:y-b;
  if(dist*cross<0){
   const f=Math.max(0,(Math.sign(dist)*r-dist)/cross);
   const inside=vertical?y+v*f:x+u*f;
   if(f<t && f<=1 && inside>=(vertical?b:a) && inside<=(vertical?d:c)){
    t=f; nx=vertical?Math.sign(dist):0; ny=vertical?0:Math.sign(dist);
   }
  }
  for(let i=0;i<2;i++){
   const dx=x-(i?c:a),dy=y-(i?d:b);
   const f=cap(dx,dy,u,v,r);
   if(f<t && f<=1){
    t=f; nx=dx+u*f; ny=dy+v*f;
    const length=Math.hypot(nx,ny);
    nx/=length;ny/=length;
   }
  }
 }
 return t<=1?{t,nx,ny}:null;
}
export function spawn(board){
 const [x,y]=board.start;
 return {x,y,vx:0,vy:0,won:false};
}

// The floor resists starting and damps rolling in proportion to speed.
// These are play settings for a lined tray, not measured material constants.
export function roll(ball,board,gravity,dt=DT,resistance=.0085,restitution=.14,drag=7){
 if(ball.won)return;
 const {x:gx,y:gy}=gravity;
 let ax=ROLL*gx,ay=ROLL*gy;
 const loss=ROLL*resistance*(gravity.normal??Math.sqrt(Math.max(0,1-gx*gx-gy*gy)));
 const speed=Math.hypot(ball.vx,ball.vy);
 if(!speed && Math.hypot(ax,ay)<=loss)return;
 // A resting wall supplies the opposing normal force. Remove it before
 // testing friction so pressing into a wall cannot amplify a tiny side tilt.
 for(const [a,b,c,d] of board.walls){
  const x=ball.x-Math.max(a,Math.min(c,ball.x)),y=ball.y-Math.max(b,Math.min(d,ball.y));
  const rr=x*x+y*y;
  if(!rr||rr>(board.clearance+1e-5)**2||ball.vx*x+ball.vy*y>1e-6)continue;
  const inward=Math.min(0,(ax*x+ay*y)/rr);
  ax-=inward*x;ay-=inward*y;
 }
 // Integrate dv/dt = drive - drag*v. Apply rolling friction against
 // the resulting velocity with the same time weight, stopping at zero.
 const decay=Math.exp(-drag*dt),step=drag?-Math.expm1(-drag*dt)/drag:dt;
 let vx=ball.vx*decay+ax*step,vy=ball.vy*decay+ay*step;
 const projected=Math.hypot(vx,vy);
 const keep=projected?Math.max(0,1-loss*step/projected):0;
 vx*=keep;vy*=keep;
 if(!keep && !speed)return;
 // Only integrate until the ball actually stops on level ground.
 const duration=!keep && !ax && !ay && loss?
  Math.min(dt,drag?Math.log1p(drag*speed/loss)/drag:speed/loss):dt;
 let u=(ball.vx+vx)*duration/2,v=(ball.vy+vy)*duration/2;
 ball.vx=vx;ball.vy=vy;
 const [tx,ty]=board.goal;
 // Resolve in time order, then use the rest of the step. Never advance
 // unchecked after exhausting the contact budget in a tight corner.
 for(let i=0;i<10;i++){
  const hit=sweep(ball.x,ball.y,u,v,board.walls,board.clearance);
  const t=hit?hit.t:1;
  if(cap(ball.x-tx,ball.y-ty,u,v,RADIUS)<=t){
   ball.won=true;ball.x=tx;ball.y=ty;ball.vx=ball.vy=0;return;
  }
  ball.x+=u*t;ball.y+=v*t;
  if(!hit)return;
  const {nx,ny}=hit;
  ball.x+=nx*1e-7;ball.y+=ny*1e-7;
  const incoming=Math.min(0,ball.vx*nx+ball.vy*ny);
  const bounce=-incoming>.045*SCALE?restitution:0;
  ball.vx-=(1+bounce)*incoming*nx;ball.vy-=(1+bounce)*incoming*ny;
  const normal=(u*nx+v*ny)*(1+bounce);
  u=(u-normal*nx)*(1-t);v=(v-normal*ny)*(1-t);
 }
}
