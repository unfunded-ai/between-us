const back=document.querySelector('#room'), front=document.querySelector('#active')
const ctx=front.getContext('2d'), cabinet=document.querySelector('#cabinet')
const tau=2*Math.PI
const tables=[
 {pivot:[[168,1256],[854,1256]],caps:[[360,614],[647,615],[503,709]],score:[361,298,315,58],
 bats:['M130 1268 Q138 1219 185 1231 L433 1342 Q452 1349 447 1379 L442 1404 Q439 1436 409 1431 L160 1331 Q122 1319 130 1268Z',
 'M894 1268 Q886 1219 839 1231 L591 1342 Q572 1349 577 1379 L582 1404 Q585 1436 615 1431 L864 1331 Q902 1319 894 1268Z'],
 patch:'M100 1229L210 1214L437 1231L584 1231L850 1209L918 1234L895 1370L629 1450L535 1403L467 1403L408 1450L115 1355Z'},
 {pivot:[[210,1265],[812,1265]],caps:[[667,627],[746,601],[757,658]],score:[353,297,323,55],
 bats:['M157 1289Q164 1233 220 1243L446 1352Q467 1360 465 1384L462 1405Q458 1430 428 1424L185 1341Q157 1331 157 1289Z',
 'M865 1289Q858 1233 802 1243L576 1352Q555 1360 557 1384L560 1405Q564 1430 594 1424L837 1341Q865 1331 865 1289Z'],
 patch:'M127 1230L238 1210L395 1250L447 1190L565 1190L615 1250L795 1212L895 1229L856 1368L589 1435L430 1435L144 1354Z'}
]
const assets=new Map()
function load(url){
 if(!assets.has(url))assets.set(url,new Promise((res,rej)=>{
  let im=new Image();im.onload=()=>res(im);im.onerror=rej;im.src=url
 }))
 return assets.get(url)
}
function circle(c,x,y,r){c.beginPath();c.arc(x,y,r,0,tau)}
function glow(x,y,r,color,amount){
 ctx.save()
 ctx.globalCompositeOperation='lighter'
 ctx.globalAlpha=Math.max(0,Math.min(amount,1))
 const g=ctx.createRadialGradient(x,y,0,x,y,r)
 g.addColorStop(0,color);g.addColorStop(1,color+'00')
 ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);ctx.restore()
}
// Precompute the normal and reflection of a polished steel sphere. A narrow
// lamp reflection moves with its position. No repeated paint texture on steel.
function sphere(cool){
 const s=document.createElement('canvas');s.width=s.height=128
 const c=s.getContext('2d'),im=c.createImageData(128,128)
 for(let j=0;j<128;j++)for(let i=0;i<128;i++){
  const x=(i-63.5)/63,y=(j-63.5)/63,rr=x*x+y*y
  if(rr>=1)continue
  const z=Math.sqrt(1-rr),u=x*z*2,v=y*z*2,w=z*z*2-1
  // Reflect a curved canopy, paired lights and the cabinet's coloured trim.
  const sky=Math.max(0,-v+.24*w)
  const rim=(1-z)**3
  const light=Math.exp(-((x+.30)**2*42+(y+.50)**2*80))*1.6+
    Math.exp(-((x-.46)**2*140+(y+.30)**2*65))*.95
  const trim=Math.exp(-((Math.abs(u)-.83)**2*126+(v-.24)**2*9))
  const field=Math.max(0,v-.15)*(.16+.26*z+.105*Math.sin(11*u))
  const steel=.045+.66*sky**1.55+.30*rim+.14*(1-z)+.08*Math.max(0,w)
  const rgb=[steel+field+trim*.57,steel*1.03+field*(cool?.68:.58)+trim*.37,
    steel*1.13+field*(cool?1.16:.24)+trim*(cool?1:.16)]
  for(let k=0;k<3;k++)im.data[(j*128+i)*4+k]=255*(rgb[k]+light)
  im.data[(j*128+i)*4+3]=Math.min(255,(1-rr)*9000)
 }
 c.putImageData(im,0,0)
 return s
}
const digits=['1111100011000110001100011000111111','00100011000010000100001000010001110','01110100010000100010001000100011111','11110000010000101110000010000111110','00010001100101010010111110001000010','11111100001111000001000011000101110','01110100001000011110100011000101110','11111000010001000100010000100001000','01110100011000101110100011000101110','01110100011000101111000010000101110']
digits[0]='01110100011000110001100011000101110'
export function previewScore(canvas,table,score){
 display(canvas.getContext('2d'),tables[Number(table==='orbital')].score,score)
}
function display(c,rect,score){
 const [x,y,w,h]=rect
 c.fillStyle='#170903';c.fillRect(x,y,w,h)
 const str=score.toLocaleString('en-US'), n=str.replaceAll(',','').length*6+(str.length-str.replaceAll(',','').length)*2
 const sz=Math.min(5.7,(w-14)/n)
 let left=x+(w-n*sz)/2+sz
 const top=y+h/2-3*sz
 c.save()
 c.shadowColor='#ff6c00';c.shadowBlur=7;c.fillStyle='#ffbb39'
 for(const a of str){
  if(a===','){c.fillRect(left,top+sz*6,sz*.78,sz*1.4);left+=sz*2;continue}
  const pattern=digits[Number(a)]
  for(let d=0;d<35;d++)if(pattern[d]==='1'){
    circle(c,left+d%5*sz,top+Math.floor(d/5)*sz,sz*.42);c.fill()
  }
  left+=sz*6
 }
 c.restore()
}
// Original star faces descend through individual slots in the metal base.
// Keep the printed plate and screws still. The ball always draws in front.
function drawStars(src,view,time){
 const rise=Math.min(1,(time-view.raisedAt)/.105)
 if(!view.down && rise>=1)return
 ctx.save()
 ctx.transform(1,.205,-.035,1,678,695)
 const rail=ctx.createLinearGradient(0,-1,0,90)
 for(const [p,col] of [[0,'#532910'],[.025,'#f6bd75'],[.045,'#966031'],[.07,'#382414'],
   [.3,'#211b13'],[.8,'#131411'],[.95,'#080908'],[1,'#ad6b39']])rail.addColorStop(p,col)
 ctx.beginPath();ctx.roundRect(-1,-2,181,91,7)
 ctx.fillStyle=rail;ctx.fill()
 for(let i=0;i<4;i++){
  const u=2+i*43.8
  // A recessed amber insert sits behind each raised blade.
  ctx.fillStyle='#100e0a';ctx.fillRect(u+2,10,37,65)
  for(let j=14;j<75;j+=6){
   ctx.fillStyle='#39332b';ctx.fillRect(u+4,j,33,1.4)
   ctx.fillStyle='#090806';ctx.fillRect(u+4,j+2,33,2)
  }
  const lamp=ctx.createRadialGradient(u+19,38,1,u+20,40,13)
  for(const [p,c] of [[0,'#fffad1'],[.33,'#ffcf52'],[.6,'#ec730e'],[.7,'#5a210c'],
    [.8,'#20130e'],[.88,'#dfaa61'],[1,'#241808']])lamp.addColorStop(p,c)
  ctx.fillStyle=lamp;circle(ctx,u+20,40,13);ctx.fill()
  ctx.fillStyle='#070604';ctx.beginPath();ctx.roundRect(u,79,42,9,3);ctx.fill()
  ctx.fillStyle='#b97540';ctx.fillRect(u+2,87,38,1)
  ctx.fillStyle='#49301f';ctx.fillRect(u+2,82,38,3)
  const t=Math.min(1,(time-view.dropTime[i])/.085)
  const depth=view.down&(1<<i)?t*t:1-rise*(2-rise)
  if(depth>=1)continue
  ctx.save()
  ctx.beginPath();ctx.rect(u-1,-2,43.8,88);ctx.clip()
  ctx.setTransform(1,0,0,1,-3.08*depth,88*depth)
  ctx.drawImage(src,0,0)
  ctx.restore()
 }
 ctx.restore()
}
export class View{
 async open(table){
  this.i=Number(table==='orbital');this.art=tables[this.i];this.events=[]
  this.ball=sphere(this.i)
  this.clips=this.art.bats.map(path=>new Path2D(path))
  ;[this.src,this.empty,this.room]=await Promise.all(['src','empty','room'].map(prefix=>load('./media/'+prefix+this.i+'.png')))
  this.resize()
 }
 resize(){
  if(!this.src)return
  const host=cabinet.parentElement,style=getComputedStyle(host)
  const width=host.clientWidth,height=host.clientHeight-parseFloat(style.paddingTop)-parseFloat(style.paddingBottom)
  const h=Math.floor(Math.min(width*1.5,height-102))
  if(h<1)return
  cabinet.style.height=h+'px'
  front.style.width=h*2/3+'px'
  const margin=Math.max(0,(width/h*1536-1024)/2)
  back.width=Math.round(1024+2*margin);back.height=1536
  const c=back.getContext('2d'),m=(back.width-1024)/2
  c.translate(m,0)
  c.fillStyle='#110d0d';c.fillRect(-m,0,back.width,1536)
  c.drawImage(this.src,0,0)
  // Preserve the full board at a single scale. Extend only outside the side walls.
  if(m>0){
   for(const right of [false,true]){
    c.save()
    if(right){c.translate(1024,0);c.scale(-1,1)}
    const mix=this.i?193:203, edge=this.i?216:223, bottom=this.i?716:760
    // Extend the floor at the vanishing point, without duplicating the board.
    const fy=376, end=bottom+(bottom-fy)*m/edge
    const rail=new Path2D()
    rail.moveTo(-m,0);rail.lineTo(mix,0);rail.lineTo(edge,fy)
    rail.lineTo(0,bottom);rail.lineTo(-m,end);rail.closePath()
    c.save();c.clip(rail)
    if(right){c.translate(edge-m,0);c.scale(-1,1)}
    c.drawImage(this.room,right?1024-edge:0,0,edge,fy,-m,0,edge+m,fy)
    c.drawImage(this.room,right?1024-edge:0,fy,edge,bottom-fy,-m,fy,edge+m,end-fy)
    c.restore()
    const trim=c.createLinearGradient(-m,0,1,0)
    trim.addColorStop(0,'#08080b');trim.addColorStop(.26,'#151218');trim.addColorStop(.91,'#241c1d');trim.addColorStop(.97,'#715748');trim.addColorStop(1,'#211916')
    c.fillStyle=trim;c.beginPath();c.moveTo(-m,end);c.lineTo(0,bottom);c.lineTo(0,1536);c.lineTo(-m,1536);c.fill()
    c.beginPath();c.moveTo(0,bottom);c.lineTo(-m,end);c.strokeStyle=this.i?'#a1afc3':'#c6a68b';c.lineWidth=3;c.stroke()
    c.restore()
   }
  }
  // Only the area exposed by moving the original bats and ball requires the empty plate.
  c.save();c.clip(new Path2D(this.art.patch));c.drawImage(this.empty,0,0);c.restore()
  this.score=undefined
 }
 effect(kind,x,y,index,t){
  if(!['bumper','target','spinner','sling','lane','ramp','bonus'].includes(kind))return
  if(kind==='bumper')[x,y]=this.art.caps[index]
  this.events.push({x,y,t,kind})
 }
 draw(view,score,targets,ramps,time,ready){
  if(!this.src)return
  if(score!==this.score){
   display(back.getContext('2d'),this.art.score,score);this.score=score
  }
  ctx.clearRect(0,0,1024,1536)
  if(!this.i)drawStars(this.src,view,time)
  else for(let i=0;i<4;i++)if(targets&1<<i){
    glow(278+34*i,782-13*i,48,'#66cdff',.83)
  }
  if(this.i&&view.balls.length<2)for(let i=0;i<2;i++){
   // Indicators sit on the existing insert rows, below the ramp entries.
   const done=Boolean(ramps&1<<i), color=done?'#89ffc8':i?'#ff94e6':'#8be8ff'
   const x=i?689:510, y=i?798:743
   glow(x,y,42,color,done?.38:.3+.14*Math.sin(time*5))
   ctx.save();ctx.translate(x,y);circle(ctx,0,0,20)
   ctx.fillStyle='#091126';ctx.fill()
   ctx.lineWidth=2;ctx.strokeStyle=color;ctx.stroke()
   ctx.beginPath();ctx.lineWidth=5;ctx.lineCap='round';ctx.lineJoin='round'
   if(done){ctx.moveTo(-10,0);ctx.lineTo(-3,7);ctx.lineTo(10,-8)}
   else {ctx.moveTo(-9,0);ctx.lineTo(0,-10);ctx.lineTo(9,0);ctx.moveTo(0,-9);ctx.lineTo(0,10)}
   ctx.stroke();ctx.restore()
  }
  this.events=this.events.filter(e=>time-e.t<.21)
  for(const e of this.events)glow(e.x,e.y,e.kind==='bonus'?220:90,this.i?'#8bdeff':'#ffae37',1-(time-e.t)/.21)
  if(!this.i)for(let i=0;i<4;i++){
   const age=time-view.dropTime[i]
   const x=696+i*44
   if(age<0||age>.78)continue
   ctx.save()
   ctx.globalAlpha=Math.min(1,(.78-age)*5)
   ctx.font='bold 34px system-ui';ctx.textAlign='center';ctx.lineWidth=6
   ctx.strokeStyle='#210d04';ctx.fillStyle='#ffe6a4'
   ctx.strokeText('+2,000',x,679-52*age);ctx.fillText('+2,000',x,679-52*age)
   ctx.restore()
  }
  for(let i=0;i<2;i++){
   const [x,y]=this.art.pivot[i]
   ctx.save();ctx.translate(x,y);ctx.rotate(i?view.right:view.left);ctx.translate(-x,-y)
   ctx.save();ctx.translate(0,12);ctx.fillStyle='#100300a8';ctx.shadowColor='#090000';ctx.shadowBlur=11;ctx.fill(this.clips[i]);ctx.restore()
   ctx.clip(this.clips[i]);ctx.drawImage(this.src,0,0);ctx.restore()
  }
  const balls=ready?[{x:this.i?504:512,y:this.i?1255:1282,r:40}]:view.balls
  for(const {x,y,r,mode} of balls){
   ctx.save();ctx.translate(x,y)
   const radius=r*1.06
   // Let the printed surface show through a soft contact shadow.
   ctx.save()
   ctx.translate(radius*.06,radius*.84)
   ctx.scale(1,.37)
   const falloff=ctx.createRadialGradient(0,0,0,0,0,radius*1.08)
   falloff.addColorStop(0,'#0e0703ad')
   falloff.addColorStop(.56,'#10080362')
   falloff.addColorStop(1,'#110b0600')
   ctx.fillStyle=falloff
   ctx.fillRect(-radius*1.1,-radius*1.1,radius*2.2,radius*2.2)
   ctx.restore()
   if(this.i && y<950){
    // Give the steel a dark edge against the bright metal upper lanes.
    ctx.shadowColor='#030412';ctx.shadowBlur=radius*.54
    circle(ctx,0,0,radius*1.13);ctx.fillStyle='#070813';ctx.fill()
   }
   ctx.shadowBlur=0;ctx.drawImage(this.ball,-radius,-radius,2*radius,2*radius)
   circle(ctx,0,0,radius*.97);ctx.lineWidth=Math.max(1,radius*.044);ctx.strokeStyle=this.i?'#ffffff':'#f7fcffca';ctx.stroke()
   circle(ctx,(x/1024-.5)*radius*.48,-.47*radius,.094*radius)
   ctx.fillStyle='#fff';ctx.shadowColor='white';ctx.shadowBlur=radius*.16;ctx.fill()
   ctx.restore()
   if(this.i && mode==='free' && y<890){
    ctx.save();circle(ctx,x,y,radius+2);ctx.clip()
    for(const d of ['M212 519 Q260 544 770 744 Q846 772 846 830','M220 489 Q280 516 790 714 Q875 746 873 833','M161 724 L583 523','M170 756 L595 556']){
     const rail=new Path2D(d);ctx.strokeStyle='#231421';ctx.lineWidth=8;ctx.stroke(rail);ctx.strokeStyle='#edd5bb';ctx.lineWidth=3;ctx.stroke(rail)
    }
    ctx.restore()
   }
  }
 }
}
