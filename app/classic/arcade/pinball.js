// Pinball for one player: two tables, Rocket Club and Orbital. The game itself lives in ../../pinball/ and runs in a frame here,
// under the arcade heading. The three dots of Between Us take over Pause, Home and Sound.
export const pinball={
 id:'pinball',name:'Pinball',goal:'Keep the ball in play and beat your best score.',
 rules:[
  'Choose a table. Rocket Club is the classic diner. Orbital is the space table with ramps and multiball.',
  'Launch. Tap Launch ball, or drag down on the table and let go. Pull farther for a stronger shot.',
  'Flip. Tap anywhere on the left or right half. Use both thumbs together. Hold to catch a slow ball, then release and tap to aim.',
  'Rocket Club. Knock down the four stars on the right. Each pays 2,000 once. Clear all four for an extra 10,000, then 25,000, then 50,000 each time. Spin the wheel on the left for extra points.',
  'Orbital. Aim at the circled arrows in the center and on the right. Complete both ramps for three-ball multiball, then repeat for jackpots.',
  'Three turns per game. Lose a ball in the first ten seconds and you get one automatic save for that turn.',
  'The three dots pause the game. From there you can start over, change table or turn the sound off. Your best score for each table stays on this phone.'
 ]
};

export function openPinball(parent,covered){
 const stage=document.createElement('div');
 stage.className='ball-stage pinball-stage';
 const frame=document.createElement('iframe');
 frame.title='Pinball';frame.src='./pinball/index.html?inside';
 frame.setAttribute('allow','autoplay');
 stage.append(frame);parent.append(stage);
 const host=()=>{try{return frame.contentWindow?.pinballHost;}catch{return null;}};
 // While the Between Us menu is open the table stands still. Closing the menu lets it run again.
 let was=false;
 const watch=setInterval(()=>{
  const now=!!covered();
  if(now===was)return;
  was=now;
  if(now)host()?.pause();else host()?.resume();
 },120);
 return {
  get title(){return host()?.table()||'Pinball';},
  restartLabel:'Start over',
  leaveNote:'This round ends. Your best scores stay.',
  restart(){host()?.restart();},
  routes(close){
   const box=document.createDocumentFragment();
   const row=(label,fn)=>{const b=document.createElement('button');b.type='button';b.className='menu-action';b.textContent=label;b.onclick=fn;box.append(b);};
   if(host()?.table())row('Change table',()=>{close();host()?.home();});
   row(host()?.muted()?'Turn sound on':'Turn sound off',()=>{host()?.sound();close();});
   return box;
  },
  stop(){clearInterval(watch);stage.remove();}
 };
}
