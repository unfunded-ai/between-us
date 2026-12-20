// SI units, positive y downhill. Spin components are angular velocity times radius.
// Free flight is on the inclined plane. The camera projection never sets dynamics.
// One second on the wall clock advances three quarters of a second
// on the table. Keep trajectories and contact resolution at 480 Hz.
export const pace=.75
const R=.0135, G=9.80665, pitch=6.5*Math.PI/180
const downhill=G*Math.sin(pitch), normal=G*Math.cos(pitch)
const hypot=Math.hypot, clamp=(v,l,h)=>Math.max(l,Math.min(v,h))
function at(x,y){
  const s=1120+1.6*(y-500)
  return {x:(x-512)/s, y:2.8*(y-500)/s}
}
function screen(x,y){
  const s=1120*2.8/(2.8-1.6*y)
  return {x:512+s*x,y:500+y*s/2.8,r:s*R}
}
const drainY=at(512,1455).y
export function roll(b,dt,loss=.042){
  // Tangential slip at the floor. A solid sphere has I = 2/5 mR², so its
  // effective mass here is 2/7 m. Use a limiting friction impulse for skid.
  b.vy+=downhill*dt
  const u=b.vx-b.wy, v=b.vy+b.wx, d=hypot(u,v)
  if(d>0){
    const k=d*2/7<=.21*normal*dt?2/7:.135*normal*dt/d
    b.vx-=k*u
    b.vy-=k*v
    b.wx-=2.5*k*v
    b.wy+=2.5*k*u
  }
  if(loss){
    const factor=Math.max(0,1-dt*(loss/Math.max(.001,hypot(b.vx,b.vy))+.018))
    b.vx*=factor
    b.vy*=factor
    b.wx*=factor
    b.wy*=factor
    b.wz*=1-.7*dt
  }
  b.x+=b.vx*dt
  b.y+=b.vy*dt
}

function bat(p,t,side){
  const a=at(...p), b=at(...t)
  const dx=b.x-a.x,dy=b.y-a.y
  return {a,p,side,artLength:hypot(t[0]-p[0],t[1]-p[1]),home:Math.atan2(dy,dx*side),length:hypot(dx,dy),
    art:Math.atan2(t[1]-p[1],(t[0]-p[0])*side),q:0,omega:0}
}
function drive(f,dt,on){
  // A short high-force pulse on pull-in, held at a stop, spring return.
  // Scale the powered stroke only. For the same angular travel,
  // acceleration scales with speed squared and damping with speed.
  const rate=.91
  const a=on ? (1420-460*f.q)*rate*rate-11*rate*f.omega : -385-440*f.q-11*f.omega
  f.omega=clamp(f.omega+a*dt,-21,29*rate)
  f.q+=f.omega*dt
  if(f.q>=.90){f.q=.90;f.omega=0}
  if(f.q<=0){f.q=0;f.omega=0}
  f.dx=f.side*f.length*Math.cos(f.home-f.q)
  f.dy=f.length*Math.sin(f.home-f.q)
}
function offset(f){
  const p=screen(f.a.x+f.dx,f.a.y+f.dy)
  return f.side*(Math.atan2(p.y-f.p[1],(p.x-f.p[0])*f.side)-f.art)
}

// Polyline of the trough center, with each knot's projected position and
// physical lift above the surface. Arc length, gravity and rolling resistance
// determine travel time. A short shot can reverse before the crest.
function track(points){
  const knots=points.map(([x,y,z=0])=>{
    const p=at(x,y+z*1100)
    return {...p,z,h:z*Math.cos(pitch)-p.y*Math.sin(pitch)}
  })
  let length=0
  for(let i=0;i<knots.length;i++){
    const a=knots[i-1],b=knots[i]
    if(i){
      const l=hypot(b.x-a.x,b.y-a.y,b.z-a.z)
      a.l=l
      a.slope=(b.h-a.h)/l
      length+=l
    }
    b.s=length
  }
  return {knots,length}
}
function ride(b,path,mode,v){
  b.path=path
  b.mode=mode
  b.s=0
  b.join=mode==='ramp'?b.x-path.knots[0].x:0
  b.k=0
  b.speed=v
  b.z=0
}
function transit(b,dt){
  const {knots,length}=b.path
  b.speed+=dt*(-G*5/7*knots[b.k].slope-(b.mode==='launch' ? .115 : .48)*b.speed)
  b.s+=dt*b.speed
  while(b.k<knots.length-2 && b.s>knots[b.k+1].s)b.k++
  while(b.k>0 && b.s<knots[b.k].s)b.k--
  const a=knots[b.k],c=knots[b.k+1], t=clamp((b.s-a.s)/a.l,0,1)
  b.x=a.x+(c.x-a.x)*t+b.join*Math.max(0,1-b.s/.13)
  b.y=a.y+(c.y-a.y)*t
  b.z=a.z+(c.z-a.z)*t
  if(b.s<0 || b.s>=length){
    b.vx=(c.x-a.x)/a.l*b.speed
    b.vy=(c.y-a.y)/a.l*b.speed
    b.wx=-b.vy
    b.wy=b.vx
    b.wz=0
    b.mode='free'
    b.path=null
    b.z=0
    b.idle=0
    return true
  }
  return false
}

export class Engine {
  constructor(table,emit=()=>{}){
    const orbital=this.orbital=table==='orbital'
    this.emit=emit
    this.balls=[]
    this.time=0
    this.serial=0
    this.bats=orbital?
      [bat([210,1265],[442,1369],1),bat([812,1265],[578,1369],-1)]:
      [bat([168,1256],[425,1353],1),bat([854,1256],[599,1353],-1)]
    for(const f of this.bats)drive(f,0,false)
    this.edges=[]
    const edge=(aa,bb,r=.002,e=.68,type='wall',index=0)=>{
      const a=at(...aa),b=at(...bb), dx=b.x-a.x,dy=b.y-a.y
      const h=r+R
      this.edges.push({x:a.x,y:a.y,dx,dy,inv:1/(dx*dx+dy*dy||1),
        x0:Math.min(a.x,b.x)-h,x1:Math.max(a.x,b.x)+h,
        y0:Math.min(a.y,b.y)-h,y1:Math.max(a.y,b.y)+h,
        r,e,type,index,ready:0})
    }
    function wall(...points){
      for(let i=1;i<points.length;i++)edge(points[i-1],points[i])
    }
    const rim=orbital?[[214,570],[255,530],[333,489],[424,474],[602,474],[694,493],[773,545],[817,614]]:
      [[211,586],[247,544],[312,519],[409,506],[596,506],[689,518],[763,545],[805,580]]
    wall(...rim)
    for(const side of [1,-1]){
      const mirror=([x,y])=>[side===1?x:1024-x,y]
      const [x,y]=side===1?rim[0]:[1024-rim.at(-1)[0],rim.at(-1)[1]]
      const pivot=orbital?[210,1265]:[168,1256]
      wall(...[[x,y],[143,705],[100,813],[61,944],[35,1090],[34,1153],
        [53,1185],[97,1212]].map(mirror))
      edge(mirror([41,1154]),mirror([97,1212]),.007,.47)
      edge(mirror([68,1180]),mirror(pivot),.016,.42)
      wall(...[pivot,[140,1352],[352,1450],[444,1462]].map(mirror))
      const top=mirror(orbital?[215,932]:[192,942])
      const inside=mirror(orbital?[277,1078]:[254,1105])
      const outside=mirror(orbital?[178,1047]:[147,1070])
      edge(top,inside,.006,.8,'sling',side===1?0:1)
      wall(inside,outside,top)
    }
    const pops=orbital?[[664,643],[746,598],[758,687]]:[[360,643],[643,643],[505,741]]
    pops.forEach((p,i)=>edge(p,p,orbital ? .019 : .034,.77,'bumper',i))
    this.down=0
    this.dropTime=Array(4).fill(-Infinity)
    this.raisedAt=-Infinity
    this.bank=this.edges.length
    for(let i=0;i<4;i++){
      const x=orbital?279+34*i:696+44*i, y=orbital?796-13*i:779+9*i
      const d=orbital?17:22
      edge([x-d,y+(orbital?6.5:-4.5)],[x+d,y-(orbital?6.5:-4.5)],.004,.54,'target',i)
    }
    if(orbital){
      wall([152,687],[248,696],[378,721],[397,750])
      this.ramps=[
        track([[500,711],[500,654,.018],[496,598,.044],[474,555,.077],
               [408,520,.09],[337,507,.092],[273,505,.09],[241,520,.09],
               [263,542,.085],[505,627,.076],[781,735,.072],[830,765,.072],
               [871,810,.064],[897,903,.035],[925,975,.014],[922,1040]]),
        track([[692,777],[685,732,.028],[680,666,.055],[691,597,.069],
               [726,551,.081],[730,506,.085],[687,482,.092],[645,479,.093],
               [611,503,.092],[574,551,.086],[373,630,.077],[174,732,.057],
               [124,780,.049],[86,881,.022],[84,970,.008],[98,1040]])
      ]
      this.shooter=track([[987,1152],[934,934],[860,727],[794,578],[758,540],[700,513],[624,501],[559,507],[490,532]])
    }else{
      for(const x of [390,450,506,566,627])edge([x,555],[x,565],.003,.52)
      edge([136,715],[164,781],.005)
      edge([240,756],[240,756],.005)
      wall([118,779],[132,837],[78,901])
      wall([906,779],[892,837],[946,901])
      // Solid rail behind the slots. A knocked-down star no longer blocks the ball.
      wall([850,793],[674,756],[742,733],[861,686])
      this.shooter=track([[988,1145],[953,967],[884,748],[805,598],[779,565],[737,549],[680,534],[621,527],[558,523],[542,525]])
    }
  }
  launch(power=.75){
    const p=this.shooter.knots[0]
    const b={id:++this.serial,x:p.x,y:p.y,z:0,vx:0,vy:0,wx:0,wy:0,wz:0,
      idle:0,anchorX:p.x,anchorY:p.y,wallReady:0,spinnerReady:0,laneReady:0,
      batReady:0, rampReady:0, tries:0}
    ride(b,this.shooter,'launch',1.66+clamp(power,0,1)*1.27)
    this.balls.push(b)
  }
  // Project the distance from the physical rubber onto the upper edge
  // of the painted bat. The ball centre sits above the playfield plane.
  ballView(b){
    const p=screen(b.x,b.y)
    let height=.42*p.r
    if(!b.path && p.y>1000){
      for(const f of this.bats){
        const x=b.x-f.a.x,y=b.y-f.a.y
        const t=clamp((x*f.dx+y*f.dy)/(f.length*f.length),0,1)
        const gap=hypot(x-t*f.dx,y-t*f.dy)-(.016-.007*t+R)
        if(gap>R*2 || (x*f.dy-y*f.dx)*f.side<=0)continue
        const angle=f.art+f.side*offset(f)
        const along=(p.x-f.p[0])*f.side*Math.cos(angle)+(p.y-f.p[1])*Math.sin(angle)
        if(along< -.5*p.r || along>f.artLength+12)continue
        const distance=(p.x-f.p[0])*f.side*Math.sin(angle)-(p.y-f.p[1])*Math.cos(angle)
        const rubber=(this.orbital?26:29)-12*t
        const required=(rubber+p.r*1.06+Math.max(0,gap)*p.r/R-distance)/Math.cos(angle)
        const blend=clamp(1-gap/(2*R),0,1)*clamp((f.artLength+12-along)/28,0,1)
        height+=(required-height)*blend
      }
    }
    return {...p,y:p.y-b.z*1100-height,id:b.id,mode:b.mode,
      speed:pace*(b.path?Math.abs(b.speed):hypot(b.vx,b.vy))}
  }
  view(){
    return {down:this.down,dropTime:this.dropTime.slice(),raisedAt:this.raisedAt,
      left:offset(this.bats[0]),right:offset(this.bats[1]),
      balls:this.balls.map(b=>this.ballView(b))}
  }
  hit(b,type,value){
    const p=screen(b.x,b.y)
    this.emit(type,p.x,p.y,value)
  }
  // Resolve a moving or stationary contact in its own frame. Unit mass.
  // The tangential impulse is limited by Coulomb friction. Bat recoil
  // accounts for the effective inertia at the actual point of impact.
  contact(b,dx,dy,r,e,type,index,c,f=null){
    const m=hypot(dx,dy)
    if(m>=r+R || m<1e-10)return
    const nx=dx/m,ny=dy/m
    const depth=r+R-m
    b.x+=nx*depth
    b.y+=ny*depth
    let vx=b.vx,vy=b.vy,ix=0,iy=0,lever=0
    if(f){
      ix=b.x-nx*R-f.a.x
      iy=b.y-ny*R-f.a.y
      const w=-f.omega*f.side
      vx+=w*iy
      vy-=w*ix
      lever=ix*ny-iy*nx
    }
    const vn=vx*nx+vy*ny
    if(vn>=0)return
    const rubber=f || type==='sling'
    const active=(type==='bumper'||type==='sling') && this.time>=c.ready &&
      (type==='bumper'||-vn>.13)
    const invI=f && f.q>0 && f.q<.90 ? 46 : 0
    const j=-(1+(-vn<.085?0:e))*vn/(1+invI*lever*lever)
    const vt=vy*nx-vx*ny-b.wz
    const grip=(rubber ? .46 : .18)*j
    const jt=clamp(-vt*2/7,-grip,grip)
    b.vx+=j*nx-jt*ny
    b.vy+=j*ny+jt*nx
    b.wz-=2.5*jt
    if(f){
      f.omega+=invI*f.side*(j*lever+jt*(ix*nx+iy*ny))
      if(-vn>.18 && b.batReady<=this.time){
        b.batReady=this.time+.06
        this.hit(b,'flipper',-vn)
      }
    }else if(active){
      const add=Math.max(0,(type==='bumper'?1.68:1.35)-vn-j)
      b.vx+=nx*add
      b.vy+=ny*add
      c.ready=this.time+.095
      this.hit(b,type,index)
    }else if(type==='target' && -vn>.15 && c.ready<=this.time){
      if(this.orbital)c.ready=this.time+.075
      else{
        this.down|=1<<index
        this.dropTime[index]=this.time
        if(this.down===15)this.resetAt=this.time+1.3
      }
      this.hit(b,type,index)
    }else if(-vn>.17 && this.time>=b.wallReady){
      b.wallReady=this.time+.04
      this.hit(b,'wall',-vn)
    }
  }
  surfaces(b){
    for(const s of this.edges){
      if(b.x<s.x0||b.x>s.x1||b.y<s.y0||b.y>s.y1)continue
      if(s.type==='target' && this.down&(1<<s.index))continue
      const x=b.x-s.x,y=b.y-s.y
      const t=clamp((x*s.dx+y*s.dy)*s.inv,0,1)
      this.contact(b,x-t*s.dx,y-t*s.dy,s.r,s.e,s.type,s.index,s)
    }
    for(const f of this.bats){
      const x=b.x-f.a.x,y=b.y-f.a.y
      if(Math.abs(y)>.15 || Math.abs(x)>.175)continue
      const t=clamp((x*f.dx+y*f.dy)/(f.length*f.length),0,1)
      this.contact(b,x-t*f.dx,y-t*f.dy,.016-.007*t,.72,'flipper',0,null,f)
    }
  }
  switches(b,prev,dt){
    const p=screen(b.x,b.y)
    if(this.orbital){
      if(b.vy<-.50 && this.time>b.rampReady){
        const lane=(p.x>412 && p.x<579 && prev.y>=711 && p.y<711)?0:
          (p.x>625 && p.x<810 && prev.y>=777 && p.y<777)?1:-1
        if(lane>=0){
          const v=hypot(b.vx,b.vy)*.93
          ride(b,this.ramps[lane],'ramp',v)
          b.which=lane
        }
      }
    }else{
      if(p.x>163 && p.x<245 && (p.y-770)*(prev.y-770)<=0 &&
        this.time>b.spinnerReady && Math.abs(b.vy)>.06){
        b.spinnerReady=this.time+.08
        this.hit(b,'spinner',Math.abs(b.vy))
        b.vy*=.91
      }
      if(p.x>388 && p.x<624 && (p.y-557)*(prev.y-557)<=0 &&
        b.laneReady<this.time){
        this.hit(b,'lane',Math.floor((p.x-388)/59))
        b.laneReady=this.time+.15
      }
    }
    // A ball search is only triggered after real stagnation, never for
    // a ball cradled on an energized bat. No score or change of turn.
    if(hypot(b.x-b.anchorX,b.y-b.anchorY)>.05 || (p.y>1070 &&
       this.bats[b.x<0 ? 0 : 1].q>.65)){
      b.idle=0
      b.anchorX=b.x
      b.anchorY=b.y
      b.tries=0
    }else if((b.idle+=dt)>2.2){
      b.idle=0
      this.hit(b,'search',b.tries)
      if(++b.tries>=2){
        ride(b,this.shooter,'launch',2.31)
        b.tries=0
      }else{
        b.vy=-.91
        b.vx=b.x>0?-.26:.26
      }
    }
  }
  resetBank(){
    // Wait until all four slots are clear before lifting any target.
    for(const b of this.balls){
      if(b.path)continue
      for(let i=0;i<4;i++){
        const s=this.edges[this.bank+i]
        if(b.x>=s.x0 && b.x<=s.x1 && b.y>=s.y0 && b.y<=s.y1)return
      }
    }
    this.down=0
    this.raisedAt=this.time
  }
  step(dt,left,right){
    this.time+=dt
    if(this.down===15 && this.time>=this.resetAt)this.resetBank()
    drive(this.bats[0],dt,left)
    drive(this.bats[1],dt,right)
    for(let i=this.balls.length-1;i>=0;i--){
      const b=this.balls[i]
      if(b.path){
        const ramp=b.mode==='ramp'
        if(transit(b,dt)){
          b.rampReady=this.time+.22
          if(ramp && b.s>0)this.hit(b,'ramp',b.which)
        }
        continue
      }
      const prev=screen(b.x,b.y)
      roll(b,dt)
      this.surfaces(b)
      if(b.y>drainY){
        this.balls.splice(i,1)
        this.hit(b,'drain',this.balls.length)
        continue
      }
      this.switches(b,prev,dt)
    }
    for(let i=0;i<this.balls.length;i++){
      const a=this.balls[i]
      if(a.path)continue
      for(let j=i+1;j<this.balls.length;j++){
        const b=this.balls[j]
        if(b.path)continue
        const dx=b.x-a.x,dy=b.y-a.y
        const d=hypot(dx,dy)
        if(d>=2*R || d<1e-10)continue
        const nx=dx/d,ny=dy/d, p=R-d/2
        a.x-=nx*p
        a.y-=ny*p
        b.x+=nx*p
        b.y+=ny*p
        const v=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny
        if(v<0){
          const j=-.975*v
          a.vx-=j*nx
          a.vy-=j*ny
          b.vx+=j*nx
          b.vy+=j*ny
          if(-v>.11)this.hit(a,'wall',-v)
        }
      }
    }
  }
}

