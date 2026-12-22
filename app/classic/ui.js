// Classic games: the screen. It draws a game's state and turns each tap into an action for the rules in games.js.
// One object is kept on the phone, {game, state, scores, starter}, so a round survives closing the app.
// Two phones play on one board through the game's four digit code: the phone that starts shares, the other joins.
// The whole board travels as one small object, and a move is taken only from a phone that has seen the latest board.
import {GAMES,LIVE,gameById} from './games.js';
import {getRoom,playRoom,pushRoom,ballRoom} from '../share.js';
import {tennisCourt} from './tennis.js';
import {hockeyRink} from './hockey.js';
import {arcade,pixelTitle} from './arcade/runner.js';
import {invaders} from './arcade/invaders.js';
import {starswarm} from './arcade/starswarm.js';
import {brickwall} from './arcade/brickwall.js';
import {missile} from './arcade/missile.js';
import {labyrinth,openMaze} from './arcade/labyrinth.js';
import {pinball,openPinball} from './arcade/pinball.js';
import {cpuMove} from './cpu.js';
// Every solo game starts fresh. Only scored games keep a best score.
const SOLO=[invaders,starswarm,brickwall,missile,labyrinth,pinball];
let mazeGame=null;
let solo=null;

const KEY='between-us-classic';
const $=id=>document.getElementById(id);
const el=(tag,className)=>{const node=document.createElement(tag);if(className)node.className=className;return node;};
const tap=(label,className)=>{const b=el('button',className);b.type='button';b.setAttribute('aria-label',label);return b;};
const clamp=(n,low,high)=>Math.max(low,Math.min(high,n));
const many=(n,one,more)=>`${n} ${n===1?one:more}`;
const art=(inner,className='cg-mark')=>`<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true">${inner}</svg>`;
const WAVES=art('<path d="M3.5 9.3c2.8-3.2 5.7 3.2 8.5 0s5.7 3.2 8.5 0M3.5 15.9c2.8-3.2 5.7 3.2 8.5 0s5.7 3.2 8.5 0"/>');
const RING=art('<circle cx="12" cy="12" r="7.5"/>'),CROSS=art('<path d="M5.5 5.5l13 13M18.5 5.5l-13 13"/>'),DISC=art('<circle cx="12" cy="12" r="7.5"/>','cg-mark full');
// A battleship drawn in pixels and seen from above, eight pixels to a square: a hull with a pointed bow and a rounded stern,
// and gun turrets and a bridge left open along the middle. Seen from above it looks right lying sideways or upright.
// It is cut into one small picture per square, so each square of a ship carries its own piece.
function shipPixels(length){
 const W=length*8,dots=[],stern=[0,2,1,0,0,1,2,0],bow=[0,4,2,0,0,2,4,0];
 // Openings along the middle: a turret near each end, and a bridge in the middle of the longer ships.
 const open=[[4,5],[W-9,W-8]];if(length>=3)open.push([W/2-1,W/2]);if(length>=5){open.push([W/2-9,W/2-8]);open.push([W/2+7,W/2+8]);}
 for(let y=1;y<=6;y++)for(let x=stern[y];x<=W-1-bow[y];x++){
  if((y===3||y===4)&&open.some(([a,b])=>x>=a&&x<=b))continue;
  dots.push([x,y]);
 }
 return dots;
}
const SHIP_ART=new Map();
function shipPiece(ship,cell,n){
 const k=ship.indexOf(cell),upright=ship.length>1&&ship[1]-ship[0]===n,key=`${ship.length}${upright?'v':'h'}${k}`;
 if(!SHIP_ART.has(key)){
  const dots=shipPixels(ship.length).filter(([x])=>x>=k*8&&x<k*8+8).map(([x,y])=>upright?[7-y,x-k*8]:[x-k*8,y]);
  SHIP_ART.set(key,`<svg class="cg-ship" viewBox="0 0 8 8" shape-rendering="crispEdges" aria-hidden="true">${dots.map(([x,y])=>`<rect x="${x}" y="${y}" width="1.03" height="1.03"/>`).join('')}</svg>`);
 }
 return SHIP_ART.get(key);
}
// The eight pictures of Memory pairs, drawn as thin lines.
const star=Array.from({length:10},(_,i)=>{const r=i%2?3.7:9,a=Math.PI*(i/5-.5);return `${i?'L':'M'}${(12+r*Math.cos(a)).toFixed(2)} ${(12.6+r*Math.sin(a)).toFixed(2)}`;}).join('')+'z';
const PICTURES=[
 ['ring','<circle cx="12" cy="12" r="8"/>'],
 ['triangle','<path d="M12 4.2l8.6 14.9H3.4z"/>'],
 ['square','<rect x="4.8" y="4.8" width="14.4" height="14.4"/>'],
 ['star',`<path d="${star}"/>`],
 ['heart','<path d="M12 20.3l-1.2-1.1C6.1 15 3.5 12.6 3.5 9.6a4.1 4.1 0 0 1 4.1-4.1c1.7 0 3.3.8 4.4 2.1 1.1-1.3 2.7-2.1 4.4-2.1a4.1 4.1 0 0 1 4.1 4.1c0 3-2.6 5.4-7.3 9.6L12 20.3z"/>'],
 ['moon','<path d="M20 13.2A8.3 8.3 0 1 1 10.8 4a6.5 6.5 0 0 0 9.2 9.2z"/>'],
 ['cross','<path d="M5 5l14 14M19 5L5 19"/>'],
 ['wave','<path d="M3.5 9.3c2.8-3.2 5.7 3.2 8.5 0s5.7 3.2 8.5 0M3.5 15.9c2.8-3.2 5.7 3.2 8.5 0s5.7 3.2 8.5 0"/>']
].map(([name,inner])=>({name,svg:art(inner,'cg-glyph')}));

const ME='between-us-classic-me',PAIR='Play on two phones';
// Who plays the six turn games: against the computer (with its level), two players on this phone, or two phones.
// The last choice is kept on the phone, so the next game starts the same way. store.cpu holds the level, or 0 for two players.
const WHO='between-us-classic-who';
let who=(()=>{try{const w=JSON.parse(localStorage.getItem(WHO));if(w&&['computer','one','phones'].includes(w.mode)&&[1,2,3].includes(w.level))return w;}catch{}return {mode:'computer',level:2};})();
const keepWho=()=>{try{localStorage.setItem(WHO,JSON.stringify(who));}catch{}};
let cpuTimer=0;
// The cards the computer has watched being turned in Memory pairs, as anyone at the table could. Cleared for every new deal.
const seen=new Map();let seenDeal='';
// Every opening starts fresh: no board and no score carry over from an earlier session. Same rule as the cards.
try{localStorage.removeItem(KEY);}catch{}
let store=null,host=null,players=['Maya','Leo'],settleTimer=0,guardUntil=0,pick=null,fresh=null;
// remote: this phone has joined another phone's game and shows that board. borrowed: store holds that board, not this phone's own round.
let remote=false,borrowed=false;
const idle=()=>({code:null,seq:-1,dirty:false,force:false,busy:false,fails:0,next:0});
let net=idle();
// This phone's own mark for taking the second seat. It stays the same when the game is closed and opened again.
const myId=(()=>{try{let id=localStorage.getItem('between-us-classic-phone');if(!/^[a-f0-9]{12}$/.test(id||'')){id=[...crypto.getRandomValues(new Uint8Array(6))].map(n=>n.toString(16).padStart(2,'0')).join('');localStorage.setItem('between-us-classic-phone',id);}return id;}catch{return 'c1a551c0a11e';}})();
// A board is used only when it has the right shape, whether it comes from this phone's storage or from the other phone.
function valid(c){
 try{
  const G=gameById(c?.game);
  if(!G||!c.state||typeof c.state!=='object'||!Array.isArray(c.scores)||c.scores.length!==2||!c.scores.every(n=>Number.isInteger(n)&&n>=0)||(c.starter!==0&&c.starter!==1))return null;
  G.status(c.state);
  return {game:c.game,state:c.state,scores:[...c.scores],starter:c.starter,guest:typeof c.guest==='string'&&c.guest?c.guest:null,cpu:[1,2,3].includes(c.cpu)?c.cpu:0};
 }catch{return null;}
}
function readSaved(){try{return valid(JSON.parse(localStorage.getItem(KEY)));}catch{return null;}}
function save(){if(borrowed)return;try{localStorage.setItem(KEY,JSON.stringify(store));}catch{}}
// Back to this phone's own round after following another phone.
function home(){if(borrowed){borrowed=remote=false;store=readSaved();net={...idle(),busy:net.busy};}}
const shown=()=>!$('classic-view').hidden;
const inPlay=id=>!!store&&store.game===id&&store.state.moves>0&&!gameById(id).status(store.state).over;
// The two names from the setup screen. The player who holds this phone comes first and moves first.
function setupNames(){const raw=host.names()||[];return [0,1].map(i=>String(raw[i]??'').trim()||`Player ${i+1}`);}
function seatNames(){
 const two=setupNames();let me=null;try{me=localStorage.getItem(ME);}catch{}
 return me===two[1]&&two[0]!==two[1]?[two[1],two[0]]:two;
}
// Which player this phone is. 'both' while no second phone has joined, 0 on the phone that shares, 1 on the phone that joined, null on a phone that only watches.
function seat(){
 if(remote)return store?.guest===myId?1:null;
 // Against the computer this phone is the first player, and the computer the second.
 if(store?.cpu)return 0;
 return store?.guest&&host?.room()?0:'both';
}
const mayMove=turn=>{const mine=seat();return mine==='both'||mine===turn;};
const cpuTurn=turn=>!!store?.cpu&&!remote&&turn===1;
// The names on the board: against the computer, this phone's player and the Computer.
const namesFor=()=>store?.cpu?[seatNames()[0],'Computer']:seatNames();

// ---- The list of games ----
function openList(){
 if(host.following())return;
 home();
 const body=host.sheet('Arcade & classic games');
 for(const G of [...GAMES,...LIVE]){
  const b=host.button('',()=>{host.closeSheet();start(G.id);});b.dataset.game=G.id;
  const name=el('span');name.textContent=G.name;b.append(name);
  if(inPlay(G.id)){const note=el('span');note.textContent='In play';b.append(note);}
  body.append(b);
 }
 // The arcade games come last, each marked as a game for one player.
 for(const G of SOLO){
  const b=host.button('',()=>{host.closeSheet();startSolo(G);});b.dataset.game=G.id;
  const name=el('span');name.textContent=G.name;const note=el('span','solo-note');note.textContent='1 player';b.append(name,note);
  body.append(b);
 }
}
// An arcade game for one: the whole screen under the name of the app, like Tennis, with no second phone and nothing kept but the best score.
function startSolo(G){
 if(host.following()||((G===labyrinth||G===pinball)&&mazeGame))return;
 home();clearTimeout(settleTimer);clearTimeout(cpuTimer);pick=fresh=null;stopCourts();
 stopSolo();solo=G;host.show();
 $('classic-view').classList.add('ball');
 for(const id in COURTS)$(COURTS[id].stage).hidden=true;
 if(G===labyrinth||G===pinball)mazeGame=(G===labyrinth?openMaze:openPinball)($('classic-view'),()=>$('sheet').open);
 else{$('arc-stage').hidden=false;machine.open(G);}
 nameInHeader(G.name);
}
// While an arcade game is on screen, the header shows that game's name in arcade lettering in place of the words Between Us.
// The card icon stays where it is.
function nameInHeader(name){
 const mark=document.querySelector('.app-header .wordmark');if(!mark)return;
 let words=mark.querySelector('.wordmark-text');
 if(!words){const node=[...mark.childNodes].find(n=>n.nodeType===3&&n.textContent.trim());if(!node)return;words=document.createElement('span');words.className='wordmark-text';words.textContent=node.textContent;node.replaceWith(words);}
 mark.querySelector('.arc-title')?.remove();
 if(name){mark.append(pixelTitle(name));words.hidden=true;}else words.hidden=false;
}
function stopSolo(){if(!solo)return;solo=null;mazeGame?.stop();mazeGame=null;machine.stop();$('arc-stage').hidden=true;nameInHeader(null);}
// Picking the game that is under way returns to it. Picking a finished one starts its next round. Another game starts from nothing.
function start(id){
 const G=gameById(id);if(!G||host.following())return;
 stopSolo();
 home();
 clearTimeout(settleTimer);clearTimeout(cpuTimer);pick=fresh=null;guardUntil=0;
 const guest=store?.guest||null;let resumed=false;
 // A new turn game starts the way the last one was played. The choice is offered again right after.
 const cpu=!G.live&&!guest&&who.mode==='computer'?who.level:0;
 try{
  // A live game such as Tennis starts from nothing every time it is picked.
  if(store?.game!==id||G.live)store={game:id,state:G.create(0),scores:[0,0],starter:0,guest,cpu};
  else if(G.status(store.state).over)nextRound();
  else resumed=true;
 }catch{store={game:id,state:G.create(0),scores:[0,0],starter:0,guest,cpu};}
 players=namesFor();
 save();host.show();render();
 // A game picked here goes out to the other phone as it is. A round that both phones were already playing is first fetched, in case the other phone moved meanwhile.
 net={...idle(),busy:net.busy,force:!(resumed&&guest)};net.dirty=net.force;
 tick();
 // Tennis first asks who plays and how fast the ball is. The code for a second phone is shown after that, if it is wanted.
 if(G.live){store.state={...store.state,speed:liveChoice.speed};render();openStart();return;}
 // A turn game that is not already under way first asks who plays: the computer, two players on this phone, or two phones.
 if(!store.guest&&!resumed)openChoice();
}
function nextRound(){
 store.starter=1-store.starter;store.state=gameById(store.game).create(store.starter);pick=fresh=null;
}
// After anything this phone changes: keep it, and send it on its way to the other phone.
function changed(){save();net.dirty=true;tick();}
// Every move goes through here: the rules answer with a new state, or with the same one when the move is not allowed.
function act(action){
 if(store.game==='memory'&&Number.isInteger(action?.flip))note(store.state,action.flip);
 const G=gameById(store.game),next=G.move(store.state,action);
 if(next===store.state)return;
 store.state=next;pick=null;
 const status=G.status(next);
 if(status.over){if(status.winner!==null)store.scores[status.winner]++;guardUntil=Date.now()+600;}
 fresh=action;render();fresh=null;changed();
}

// ---- Two phones ----
const wire=()=>({classic:{game:store.game,state:store.state,scores:store.scores,starter:store.starter,names:players,guest:store.guest||null,cpu:store.cpu||0}});
const rank=c=>(c.scores[0]+c.scores[1])*1000+(c.state.moves||0);
// One call to the relay at a time. A call that fails is tried again quietly, a little later each time.
async function tick(){
 if(!host||net.busy||!store||!shown()||document.hidden||Date.now()<net.next)return;
 const following=remote?host.following():null,room=remote?null:host.room(),code=following||room?.code||null;
 if(remote&&!following)return;
 if(code!==net.code){net.code=code;net.seq=-1;}
 if(!code){if(store.guest){store.guest=null;save();render();}return;}
 net.busy=true;
 try{
  if(net.force&&room){
   const sent=JSON.stringify(wire()),r=await pushRoom(room,wire());
   if(r.gone)host.roomGone(room);
   else{net.force=false;net.seq=r.seq;if(JSON.stringify(wire())===sent)net.dirty=false;}
  }else if(net.dirty&&net.seq>=0){
   const sent=JSON.stringify(wire()),r=await playRoom(code,net.seq,wire(),remote?host.client:'');
   if(r.conflict){net.dirty=false;adopt(r.state,r.seq);}
   else if(r.gone){net.dirty=false;if(remote)ended();else host.roomGone(room);}
   else if(r.closed){net.dirty=false;if(!remote)net.force=net.dirty=true;}
   else{net.seq=r.seq;if(JSON.stringify(wire())===sent)net.dirty=false;}
  }else{
   const update=await getRoom(code,remote?host.client:'',net.seq);
   if(update===null){if(remote)ended();else host.roomGone(room);}
   else if(!update.same)adopt(update.state,update.seq);
  }
  net.fails=0;net.next=0;
 }catch{
  net.fails++;net.next=Date.now()+Math.min(8000,1000*net.fails);
  if(net.fails===5)host.toast('Waiting for the Internet…');
 }finally{net.busy=false;}
 if(!net.fails&&(net.force||net.dirty&&net.seq>=0))setTimeout(tick,30);
}
function ended(){remote=false;stopCourts();host.followEnded();}
// The board as the relay holds it. It replaces what this phone shows, unless this phone's own board is the newer one.
function adopt(state,seq){
 const first=net.seq<0;net.seq=seq;
 const c=valid(state?.classic),names=state?.classic?.names;
 if(remote){
  // The other phone went back to its cards: hand the screen back to the card game.
  if(!c){remote=false;host.followUpdate({seq,state});return;}
  take(c,names);
  // The second seat is free: this phone takes it.
  if(!store.guest){store.guest=myId;net.dirty=true;render();}
  return;
 }
 if(!c||c.game!==store.game||(first&&rank(c)<rank(store))){net.force=net.dirty=true;return;}
 const had=store.guest;
 // A live game is decided on the phone that started it. From the other phone only its seat is taken.
 // The one thing either phone may change in the middle of a game is the ball speed: the later choice counts.
 if(gameById(store.game).live){
  store.guest=c.guest;
  if(c.state.g===store.state.g&&(c.state.sv||0)>(store.state.sv||0))store.state={...store.state,speed:c.state.speed,sv:c.state.sv};
  net.dirty=JSON.stringify(c.state)!==JSON.stringify(store.state);save();render();
 }
 else{take(c,null);save();}
 // A second phone that joins takes the computer's place.
 if(store.guest&&store.cpu){store.cpu=0;players=seatNames();save();render();}
 if(!had&&store.guest){if($('sheet').open&&$('sheet-title').textContent===PAIR)host.closeSheet();host.toast('The other phone has joined.');}
 if(had&&!store.guest)host.toast('The other phone has left.');
}
function take(c,names){
 const mark=(g,n)=>JSON.stringify([g.game,g.state,g.scores,g.starter,g.guest||null,n]),same=!!store&&mark(c,names||players)===mark(store,players);
 const wasOver=!!store&&store.game===c.game&&gameById(store.game).status(store.state).over;
 const moved=!!store&&store.game===c.game&&c.state.moves===store.state.moves+1;
 store=c;net.dirty=false;
 if(Array.isArray(names)&&names.length===2&&names.every(n=>typeof n==='string'&&n))players=names.map(n=>n.slice(0,24));
 if(same)return;
 pick=null;
 if(!wasOver&&gameById(c.game).status(c.state).over)guardUntil=Date.now()+600;
 if(!shown())host.show();
 fresh=moved?{}:null;render();fresh=null;
}
// The app hands over a board that arrived from the phone this one has joined.
function follow(update){
 if(!remote){remote=borrowed=true;store=null;pick=fresh=null;clearTimeout(settleTimer);net={...idle(),busy:net.busy,code:host.following()};}
 adopt(update.state,update.seq);
 tick();
}
// When a game starts and no second phone has joined yet, fetch a code and show it. Without the Internet nothing is shown.
async function invite(){
 if(remote||navigator.onLine===false)return;
 const game=store.game;
 try{await host.ensureRoom();}catch{return;}
 tick();
 if(shown()&&!remote&&store?.game===game&&!store.guest&&!$('sheet').open)openCode();
}
async function openCode(){
 if(!host||remote||host.following())return;
 const body=host.sheet(PAIR);let room=host.room();
 if(!room){
  body.append(host.copy('Getting a code…'));
  try{room=await host.ensureRoom();}catch{if($('sheet-title').textContent===PAIR)body.replaceChildren(host.copy('This needs the Internet. Connect and try again.'));return;}
  if($('sheet-title').textContent!==PAIR||!$('sheet').open)return;
  tick();
 }
 body.replaceChildren(host.copy('Say this code out loud, or text it.'));
 const row=el('div','code-row');row.setAttribute('aria-label',`Code ${room.code.split('').join(' ')}`);
 for(const digit of room.code){const box=el('span','code-box');box.textContent=digit;box.setAttribute('aria-hidden','true');row.append(box);}
 const status=host.copy(store?.guest?'The other phone has joined.':'No other phone has joined yet.');status.classList.add('share-status');status.id='classic-pair';status.setAttribute('role','status');
 body.append(row,host.copy('The other player opens Between Us, taps “Join a friend’s game” and types it in.'),status);
 // Which of the two players holds this phone. Remembered on the phone, so it is asked only once.
 const two=setupNames();
 if(two[0]!==two[1]){
  const line=el('div','option-row'),label=el('span'),choice=el('div','segmented cg-me');label.textContent='This phone is';
  const paint=()=>{for(const b of choice.children)b.setAttribute('aria-pressed',String(b.textContent===players[0]));};
  for(const name of two){
   const b=el('button');b.type='button';b.textContent=name;
   b.addEventListener('click',()=>{try{localStorage.setItem(ME,name);}catch{}players=seatNames();paint();if(store){render();changed();}});
   choice.append(b);
  }
  if(!two.includes(players[0]))players=seatNames();
  paint();line.append(label,choice);body.append(line);
 }
 body.append(host.button('Stop sharing',()=>{host.stopShare();host.closeSheet();host.toast('Sharing has stopped.');}));
}

// ---- Drawing ----
function render(){
 if(!store||solo)return;
 const G=gameById(store.game),state=store.state,status=G.status(state);
 // A live game has the whole screen under the name of the app: its court takes the place of the board, the lines of text and the buttons.
 const live=!!G.live;
 $('classic-view').classList.toggle('ball',live);
 // Each live game has its own court. Only the court of the game on screen is shown and runs.
 for(const id in COURTS){const on=live&&id===store.game;$(COURTS[id].stage).hidden=!on;if(!on)COURTS[id].court.stop();}
 if(live){
  clearTimeout(settleTimer);
  for(const b of $('ball-speed').children)b.setAttribute('aria-pressed',String(Number(b.dataset.speed)===(Number(state.speed)||1)));
  COURTS[store.game].court.sync(state,{seat:seat(),names:players});return;
 }
 const mine=seat();
 // On two phones the phone whose turn it is says so plainly.
 const shotBy=store.game==='battle'&&state.wait&&!status.over?(!G.hit(state,state.turn,state.last)?0:G.sunk(state,1-state.turn).some(ship=>ship.includes(state.last))?2:1):null;
 // The computer's shots land on your own ships, so it says plainly what it did.
 const shot=shotBy===null?null:cpuTurn(state.turn)?['The computer missed','The computer hit a ship','The computer sank a ship'][shotBy]:['Only water. A miss','A hit. Not sunk yet','A ship is sunk'][shotBy];
 $('classic-turn').textContent=status.over?(status.winner===null?'A draw':`${players[status.winner]} wins`):shot?shot:mine===status.turn?'Your turn':`${players[status.turn]}’s turn`;
 $('classic-name').textContent=G.name;
 // Against the computer, beside the game's name: its level, 1 to 3, which may be changed at any time.
 const levels=$('cg-level');levels.hidden=!store.cpu||remote;
 for(const b of levels.children)b.setAttribute('aria-pressed',String(Number(b.dataset.level)===store.cpu));
 // Under the board: who plays which mark, how the round stands, or the one rule worth repeating.
 const count=G.count?.(state),caption=$('classic-caption'),marks=store.game==='tictactoe'?[RING,CROSS]:store.game==='four'?[DISC,RING]:null;
 caption.replaceChildren();
 if(marks)players.forEach((name,i)=>{
  if(i){const dot=el('span');dot.textContent='·';dot.setAttribute('aria-hidden','true');caption.append(dot);}
  const who=el('span','cg-who');who.innerHTML=marks[i];who.append(name);caption.append(who);
 });
 else caption.textContent=store.game==='dots'?`${players[0]} ${many(count[0],'box','boxes')} · ${players[1]} ${many(count[1],'box','boxes')}`
  :store.game==='memory'?`${players[0]} ${many(count[0],'pair','pairs')} · ${players[1]} ${many(count[1],'pair','pairs')}`
  :store.game==='battle'?`Ships left: ${players[0]} ${count[0]} · ${players[1]} ${count[1]}`
  :'Whoever takes the last stick loses';
 // The score: the word Score, and under it the score set out as on television during a football match: name, score in a white box, name.
 const score=$('classic-score');
 score.setAttribute('aria-label',`Score: ${players[0]} ${store.scores[0]} · ${players[1]} ${store.scores[1]}`);
 score.replaceChildren(...scoreParts());
 // Battleships on two phones needs every bit of height for its grid of a hundred squares, so there the ships left and the score
 // sit beside the small grid of your own ships, inside the board, and the usual two lines under the board are left out.
 $('classic-view').classList.toggle('cg-own-battle',store.game==='battle'&&(mine===0||mine===1));
 // Sticks and Battleships are played in two steps: a tap chooses, the main button acts. So a slip of the finger costs nothing.
 const primary=$('classic-primary'),taking=(store.game==='sticks'||store.game==='battle')&&pick&&!status.over;
 primary.textContent=taking?(store.game==='battle'?'Fire':`Take ${many(state.rows[pick.row]-pick.from,'stick','sticks')}`):'New round';
 primary.classList.toggle('resting',mine===null||(!status.over&&!taking));
 draw(state,status);
 clearTimeout(settleTimer);
 // Two cards that do not match show for about a second, then turn back by themselves.
 if(store.game==='memory'&&state.up.length===2&&shown()&&(mayMove(status.turn)||cpuTurn(status.turn)))settleTimer=setTimeout(settle,1100);
 // A shot in Battleships shows what it found for a moment, then the turn passes by itself.
 if(store.game==='battle'&&state.wait&&!status.over&&shown()&&(mayMove(status.turn)||cpuTurn(status.turn)))settleTimer=setTimeout(settle,1700);
 scheduleCpu();
}
// ---- The computer as the other player ----
function note(state,i){const deal=state.cards.join(',');if(deal!==seenDeal){seen.clear();seenDeal=deal;}seen.set(i,state.cards[i]);}
// When it is the computer's turn, it thinks for a moment and moves, as a person across the table would.
function scheduleCpu(){
 clearTimeout(cpuTimer);
 if(!store?.cpu||remote||store.guest||solo||!shown())return;
 const G=gameById(store.game);if(!G||G.live)return;
 const state=store.state,status=G.status(state);
 if(status.over||status.turn!==1||store.game==='memory'&&state.up.length===2||store.game==='battle'&&state.wait)return;
 cpuTimer=setTimeout(cpuStep,store.game==='memory'?(state.up.length?750:900):store.game==='battle'?900:store.game==='sticks'?700:650);
}
function cpuStep(){
 if(!store?.cpu||remote||store.guest||solo||!shown())return;
 // While a pop up lies over the board, the computer waits.
 if($('sheet').open){cpuTimer=setTimeout(cpuStep,400);return;}
 const G=gameById(store.game),state=store.state,status=G.status(state);
 if(status.over||status.turn!==1||store.game==='memory'&&state.up.length===2||store.game==='battle'&&state.wait)return;
 const action=cpuMove(G,state,store.cpu,seen);if(!action)return;
 // In Sticks the computer first shows the sticks it picks, then takes them, as a player does.
 if(store.game==='sticks'){
  pick={row:action.row,from:state.rows[action.row]-action.take};draw(state,status);
  cpuTimer=setTimeout(()=>{if(store?.state===state&&!$('sheet').open)act(action);else{pick=null;render();}},900);
  return;
 }
 act(action);
}
// Before a turn game: who plays. Against the computer, also its level.
function openChoice(){
 if(!host||remote||solo||!store||!shown())return;
 const G=gameById(store.game);if(!G||G.live)return;
 const body=host.sheet(G.name),wrap=el('div','ball-setup'),choices=el('div','categories list'),levels=el('div','categories ball-speeds cg-levels');
 let mode=store.guest?'phones':store.cpu?'computer':who.mode==='computer'?'one':who.mode,level=store.cpu||who.level;
 const heading=text=>{const h=el('h3');h.textContent=text;return h;},levelHead=heading('Level'),note=el('p','quiet ball-note');
 note.textContent='1 is the easiest, 3 the hardest. You can change it during the game.';
 const paint=()=>{
  for(const b of choices.children)b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
  for(const b of levels.children)b.setAttribute('aria-pressed',String(Number(b.dataset.level)===level));
  levelHead.hidden=levels.hidden=note.hidden=mode!=='computer';
 };
 for(const [id,label] of [['computer','Against the computer'],['one','Two players on this phone'],['phones','Two phones']]){const b=host.button(label,()=>{mode=id;paint();},'category-choice');b.dataset.mode=id;choices.append(b);}
 for(const n of [1,2,3]){const b=host.button(String(n),()=>{level=n;paint();},'category-choice');b.dataset.level=n;b.setAttribute('aria-label',`Level ${n}`);levels.append(b);}
 const go=host.button('Start',()=>{who={mode,level};keepWho();applyChoice(mode,level);},'primary');go.id='cg-start';
 paint();wrap.append(heading('Who plays'),choices,levelHead,levels,note,go);body.append(wrap);
}
// The choice takes effect. Changing between the computer and two players clears the board and the score, since they no longer belong together.
function applyChoice(mode,level){
 if(!store||remote)return;
 const G=gameById(store.game),nowCpu=mode==='computer';
 if(nowCpu&&store.guest){host.stopShare();store.guest=null;}
 if(!!store.cpu!==nowCpu){clearTimeout(settleTimer);clearTimeout(cpuTimer);pick=fresh=null;guardUntil=0;store={...store,state:G.create(0),scores:[0,0],starter:0};}
 store.cpu=nowCpu?level:0;players=namesFor();
 host.closeSheet();save();render();changed();
 if(mode==='phones'&&!store.guest)openCode();
}
// The level beside the game's name: a tap changes it at once. The computer plays its next move at the new level.
$('cg-level').addEventListener('click',event=>{
 const b=event.target.closest('button[data-level]');if(!b||!store?.cpu||remote)return;
 const level=Number(b.dataset.level);if(level===store.cpu)return;
 store.cpu=level;who={mode:'computer',level};keepWho();save();render();
});
// While the rules or the list lie over the board, the two cards wait, so the game is found as it was left.
function settle(){
 const waiting=shown()&&(store?.game==='memory'&&store.state.up.length===2||store?.game==='battle'&&store.state.wait);
 if(!waiting)return;
 if($('sheet').open)settleTimer=setTimeout(settle,400);else act({settle:true});
}
// The rules of the game on screen, in a pop up: a small board that plays a short game by itself, then the rules in words.
// Reading them changes nothing in the game.
function openRules(){
 if(solo&&host){const body=host.sheet(solo.name),goal=el('p','cg-goal');goal.textContent=solo.goal;body.append(goal);for(const text of solo.rules)body.append(host.copy(text));return;}
 const G=gameById(store?.game);if(!G||!host)return;
 const body=host.sheet(G.name),goal=el('p','cg-goal'),stage=el('div','cg-demo'),line=el('p','cg-demo-line quiet');
 goal.textContent=G.goal;
 stage.setAttribute('aria-hidden','true');stage.inert=true;line.setAttribute('aria-hidden','true');
 body.append(goal,stage,line);
 for(const text of G.rules)body.append(host.copy(text));
 playDemo(G,stage,line);
}
// The word Score and the score bar: name, score in a white box, name.
function scoreParts(){
 const team=name=>{const t=el('span','cg-team');t.textContent=name;return t;},tally=el('span','cg-tally'),word=el('span','cg-score-word'),bar=el('span','cg-scorebar');
 tally.textContent=`${store.scores[0]} - ${store.scores[1]}`;word.textContent='Score';bar.append(team(players[0]),tally,team(players[1]));
 return [word,bar];
}
// The demo is the game's own script, run through the game's own rules and drawn by the same code as the board, only small.
// It is made for someone who has never played: one beat at a time, and under the board a sentence saying what just happened.
// It has its own state, so the game on screen, its score and what is saved are never touched. It plays in a loop until the sheet closes.
const STEP=3000,QUICK=2300,REST=5000;
// In the demo the two players are called Player 1 and Player 2, and the one who is moving is highlighted.
const DEMO_NAMES=['Player 1','Player 2'];
function sayLine(line,text,mover){
 line.replaceChildren();
 for(const part of text.split(/(\{a\}|\{b\})/)){
  const who=part==='{a}'?0:part==='{b}'?1:null;
  if(who===null){if(part)line.append(part);continue;}
  const name=el('span',who===mover?'cg-mover':'cg-other');name.textContent=DEMO_NAMES[who];line.append(name);
 }
}
let demoTimer=0,demoStage=null;
// Closing the sheet stops the demo at once and takes its little board away.
function stopDemo(){clearTimeout(demoTimer);demoTimer=0;demoStage?.replaceChildren();demoStage=null;}
function playDemo(G,stage,line){
 stopDemo();demoStage=stage;
 // Battleships has a hundred squares, so its demo gets a taller place where the screen allows.
 const beats=G.demo.beats,high=G.id==='battle'?(innerHeight>=800?290:innerHeight>=640?134:112):innerHeight>=640?190:104;let state,step=0,loops=0;
 const show=(beat,mover=null)=>{
  const status=G.status(state);
  stage.style.height=high+'px';
  stage.replaceChildren(picture(G,state,status,stage.clientWidth,high,{fresh:beat?.move??null,pick:beat?.pick??null,letters:['1','2'],seat:G.demo.seat??'both',demo:true,reveal:!!beat?.reveal}));
  if(beat)sayLine(line,beat.say,mover);else line.replaceChildren();
  stage.dataset.step=step;stage.dataset.loops=loops;stage.dataset.over=status.over;
 };
 const next=()=>{
  // The sheet was closed, or now shows something else: stop.
  if(!$('sheet').open||!stage.isConnected||demoStage!==stage){if(demoStage===stage)stopDemo();return;}
  if(step>=beats.length){loops++;step=0;state=G.demo.start();show(null);demoTimer=setTimeout(next,QUICK);return;}
  // The mover is the player whose turn it is before the beat's move. A beat with no move speaks about the player whose turn it still is.
  const settled=()=>{if(state.wait&&!G.status(state).over)state=G.move(state,{settle:true});};
  const beat=beats[step];
  for(const quiet of beat.before||[]){settled();state=G.move(state,quiet);}
  settled();
  const mover=G.status(state).over?null:G.status(state).turn;if(beat.move)state=G.move(state,beat.move);step++;show(beat,mover);
  demoTimer=setTimeout(next,step>=beats.length?Math.max(REST,beat.ms||0):beat.ms||(beat.quick?QUICK:STEP));
 };
 state=G.demo.start();
 // A phone that asks for less motion gets the finished game, standing still, with its last sentence.
 if(matchMedia('(prefers-reduced-motion: reduce)').matches){
  let mover=null;const settled=()=>{if(state.wait&&!G.status(state).over)state=G.move(state,{settle:true});};
  for(const beat of beats){for(const quiet of beat.before||[]){settled();state=G.move(state,quiet);}settled();if(!G.status(state).over)mover=G.status(state).turn;if(beat.move)state=G.move(state,beat.move);}
  step=beats.length;show(beats[beats.length-1],mover);return;
 }
 show(null);demoTimer=setTimeout(next,QUICK);
}
$('sheet').addEventListener('close',stopDemo);$('sheet-close').addEventListener('click',stopDemo);
function draw(state,status){
 // The board gets the room between the game's name and the score, less the line that sits under it.
 const board=$('classic-board'),stage=$('classic-stage'),W=stage.clientWidth,H=stage.clientHeight-24-Math.max(18,$('classic-caption').offsetHeight);
 board.replaceChildren(picture(gameById(store.game),state,status,W,H,{fresh,pick,seat:seat()}));
}
// One way to draw a state, used for the game on screen and for the small demo in the rules.
function picture(G,state,status,W,H,view){
 const made=DRAW[G.id](state,status,W,H,view);
 made.classList.toggle('won',status.over&&status.winner!==null);
 return made;
}
const DRAW={
 tictactoe(state,status,W,H,view){
  const cell=Math.floor(Math.min(104,(W-16)/3,(H-12)/3)),grid=el('div','cg-ttt');grid.style.setProperty('--cell',cell+'px');
  state.cells.forEach((p,i)=>{
   const b=tap(`Square ${i+1}, ${p===null?'empty':players[p]}`);b.dataset.cell=i;
   if(p!==null){b.innerHTML=p?CROSS:RING;if(view.fresh&&state.last===i)b.firstChild.classList.add('cg-new');}
   if(status.line.includes(i))b.classList.add('win');
   grid.append(b);
  });
  if(status.line.length){
   const [a,,c]=status.line,x=i=>i%3+.5,y=i=>Math.floor(i/3)+.5,dx=(x(c)-x(a))*.17,dy=(y(c)-y(a))*.17;
   grid.insertAdjacentHTML('beforeend',`<svg class="cg-strike${view.fresh?' cg-new':''}" viewBox="0 0 3 3" aria-hidden="true"><line x1="${x(a)-dx}" y1="${y(a)-dy}" x2="${x(c)+dx}" y2="${y(c)+dy}"/></svg>`);
  }
  return grid;
 },
 four(state,status,W,H,view){
  const G=gameById('four'),cell=Math.floor(Math.min(50,(W-10)/G.cols,(H-10)/G.rows)),grid=el('div','cg-four');grid.style.setProperty('--cell',cell+'px');
  for(let col=0;col<G.cols;col++){
   const b=tap(`Column ${col+1}`);b.dataset.col=col;
   for(let row=0;row<G.rows;row++){
    const i=row*G.cols+col,p=state.cells[i],slot=el('span','cg-slot');
    if(p!==null)slot.classList.add('p'+p);
    if(status.line.includes(i))slot.classList.add('win');
    if(view.fresh&&state.last===i){slot.classList.add('cg-fall');slot.style.setProperty('--from',-(row+1)*cell+'px');}
    b.append(slot);
   }
   grid.append(b);
  }
  // A line through every winning four, as in tic tac toe. It turns black where it crosses a white disc, so it shows on both kinds.
  if(status.line.length){
   const won=new Set(status.line),has=(r,c)=>r>=0&&r<G.rows&&c>=0&&c<G.cols&&won.has(r*G.cols+c);let lines='';
   for(const i of status.line)for(const [dr,dc] of [[0,1],[1,0],[1,1],[1,-1]]){
    const r=Math.floor(i/G.cols),c=i%G.cols;if(has(r-dr,c-dc))continue;
    let n=1;while(has(r+dr*n,c+dc*n))n++;
    if(n>=4)lines+=`<line x1="${c+.5-dc*.3}" y1="${r+.5-dr*.3}" x2="${c+dc*(n-1)+.5+dc*.3}" y2="${r+dr*(n-1)+.5+dr*.3}"/>`;
   }
   grid.insertAdjacentHTML('beforeend',`<svg class="cg-strike${view.fresh?' cg-new':''}" viewBox="0 0 ${G.cols} ${G.rows}" aria-hidden="true">${lines}</svg>`);
  }
  return grid;
 },
 dots(state,status,W,H,view){
  const n=state.n||gameById('dots').size,pad=20,step=Math.floor(Math.min(80,(W-2*pad)/n,(H-2*pad)/n)),size=n*step+2*pad,reach=clamp(step-24,40,60);
  const wrap=el('div','cg-dots');wrap.style.width=wrap.style.height=size+'px';wrap.style.setProperty('--letter',Math.round(step*.44)+'px');
  wrap.dataset.step=step;wrap.dataset.pad=pad;
  const at=k=>pad+k*step,isNew=(line,index)=>view.fresh&&state.last?.line===line&&state.last.index===index?' cg-new':'';
  let lines='',points='';
  for(let r=0;r<=n;r++)for(let c=0;c<n;c++){const i=r*n+c;lines+=`<line class="${state.h[i]?'on':''}${isNew('h',i)}" x1="${at(c)}" y1="${at(r)}" x2="${at(c+1)}" y2="${at(r)}"/>`;}
  for(let r=0;r<n;r++)for(let c=0;c<=n;c++){const i=r*(n+1)+c;lines+=`<line class="${state.v[i]?'on':''}${isNew('v',i)}" x1="${at(c)}" y1="${at(r)}" x2="${at(c)}" y2="${at(r+1)}"/>`;}
  for(let r=0;r<=n;r++)for(let c=0;c<=n;c++)points+=`<circle cx="${at(c)}" cy="${at(r)}" r="2.5"/>`;
  wrap.innerHTML=`<svg viewBox="0 0 ${size} ${size}" aria-hidden="true">${lines}${points}</svg>`;
  const letters=view.letters||initials();
  state.boxes.forEach((p,i)=>{
   if(p===null)return;
   const box=el('span','cg-box');box.textContent=letters[p];box.dataset.box=i;box.dataset.owner=p;
   Object.assign(box.style,{left:at(i%n)+'px',top:at(Math.floor(i/n))+'px',width:step+'px',height:step+'px'});wrap.append(box);
  });
  const place=(b,x,y)=>Object.assign(b.style,{left:x-reach/2+'px',top:y-reach/2+'px',width:reach+'px',height:reach+'px'});
  for(let r=0;r<=n;r++)for(let c=0;c<n;c++){const i=r*n+c;if(state.h[i])continue;const b=tap(`Line across, row ${r+1}, place ${c+1}`);b.dataset.line='h';b.dataset.index=i;place(b,at(c)+step/2,at(r));wrap.append(b);}
  for(let r=0;r<n;r++)for(let c=0;c<=n;c++){const i=r*(n+1)+c;if(state.v[i])continue;const b=tap(`Line down, row ${r+1}, place ${c+1}`);b.dataset.line='v';b.dataset.index=i;place(b,at(c),at(r)+step/2);wrap.append(b);}
  return wrap;
 },
 memory(state,status,W,H,view){
  const gap=8,across=state.cards.length<=6?3:4,down=Math.ceil(state.cards.length/across);
  const w=Math.floor(Math.min(78,(W-(across-1)*gap)/across)),h=Math.floor(Math.min(w*1.3,(H-(down-1)*gap)/down)),grid=el('div','cg-mem');
  grid.style.setProperty('--w',w+'px');grid.style.setProperty('--h',h+'px');grid.style.setProperty('--gap',gap+'px');grid.style.setProperty('--across',across);
  const turned=view.fresh&&Number.isInteger(view.fresh.flip)?view.fresh.flip:-1;
  state.cards.forEach((picture,i)=>{
   const kept=state.owner[i]!==null,up=state.up.includes(i),face=kept||up;
   const b=tap(`Card ${i+1}, ${face?PICTURES[picture].name:'face down'}${kept?', kept by '+players[state.owner[i]]:''}`);b.dataset.card=i;
   if(face){b.innerHTML=PICTURES[picture].svg;b.classList.add(kept?'kept':'up');}
   if(turned>=0&&face&&(i===turned||(kept&&state.cards[turned]===picture)))b.classList.add('cg-new');
   grid.append(b);
  });
  return grid;
 },
 // Battleships. The large grid is where this player fires: the other player's hidden ships. On two phones each player also sees
 // their own ships below it, with the shots that have landed there. On one phone the large grid is the grid of whoever is firing,
 // and nobody's ships are shown until they are sunk.
 battle(state,status,W,H,view){
  const G=gameById('battle'),n=state.n,own=(view.seat===0||view.seat===1)&&!view.demo,me=view.seat===0||view.seat===1?view.seat:state.turn,foe=1-me;
  const letter=c=>'ABCDEFGHIJKLMNOP'[c%n]+(Math.floor(c/n)+1);
  // With your own ships shown, the two lines under the board are left out, so their room goes to the grid.
  const small=own?(n>8?11:16):0,roomBelow=own?small*n+32:0,label=view.demo?0:22,room=H+(own?22:0);
  const cell=Math.floor(Math.max(18,Math.min(54,(W-8)/n,(room-roomBelow-label)/n))),wrap=el('div','cg-battle');
  const grid=el('div','cg-sea');grid.style.setProperty('--cell',cell+'px');grid.style.setProperty('--n',n);
  const fired=state.shots[me],sunk=G.sunk(state,foe).flat(),over=status.over;
  if(!view.demo){const head=el('p','cg-sea-name');head.textContent=`${players[foe]}’s hidden ships`;wrap.append(head);}
  for(let c=0;c<n*n;c++){
   const shot=fired.includes(c),hit=shot&&G.hit(state,me,c),down=sunk.includes(c),part=state.fleets[foe].find(ship=>ship.includes(c)),shown=(over||view.reveal)&&!shot&&!!part;
   const b=tap(`Square ${letter(c)}, ${down?'sunk ship':hit?'hit':shot?'miss':'not fired at'}`);b.dataset.cell=c;
   if(shot){b.classList.add(down?'sunk':hit?'hit':'miss');b.setAttribute('aria-disabled','true');b.innerHTML=down?shipPiece(part,c,n):hit?CROSS:WAVES;}
   if(shown){b.classList.add('ship');b.innerHTML=shipPiece(part,c,n);}
   if(!shot&&view.pick&&view.pick.cell===c&&!over){b.classList.add('picked');b.setAttribute('aria-label',`Square ${letter(c)}, chosen`);}
   if(shot&&view.fresh&&c===state.last&&state.wait)b.classList.add('cg-new');
   grid.append(b);
  }
  wrap.append(grid);
  if(own){
   const head=el('p','cg-sea-name');head.textContent='Your ships';
   const mini=el('div','cg-sea mine');mini.style.setProperty('--cell',small+'px');mini.style.setProperty('--n',n);mini.setAttribute('role','img');
   const theirs=state.shots[foe],lost=G.sunk(state,me).flat(),hits=theirs.filter(c=>state.fleets[me].some(ship=>ship.includes(c))).length;
   mini.setAttribute('aria-label',`Your ships: ${many(hits,'hit','hits')} taken, ${many(G.count(state)[me],'ship','ships')} left`);
   for(let c=0;c<n*n;c++){
    const d=el('span'),mineShip=state.fleets[me].find(x=>x.includes(c)),ship=!!mineShip,shot=theirs.includes(c);
    if(ship)d.classList.add('ship');
    if(shot)d.classList.add(ship?(lost.includes(c)?'sunk':'hit'):'miss');
    // Your own ships are drawn. A square that has been hit shows a cross on white in place of that piece of the ship.
    d.innerHTML=shot?(ship?CROSS:WAVES):ship?shipPiece(mineShip,c,n):'';
    mini.append(d);
   }
   // Beside your own ships: how many ships each player has left, and the score.
   const row=el('div','cg-battle-row'),left=el('div','cg-battle-mine'),side=el('div','cg-battle-side'),leftWord=el('span','cg-score-word'),leftLine=el('span','cg-left'),count=G.count(state);
   leftWord.textContent='Ships left';leftLine.textContent=`${players[0]} ${count[0]} · ${players[1]} ${count[1]}`;
   left.append(head,mini);side.append(leftWord,leftLine,...scoreParts());row.append(left,side);
   wrap.append(row);
  }
  return wrap;
 },
 sticks(state,status,W,H,view){
  const start=gameById('sticks').start,w=Math.floor(Math.min(46,W/Math.max(...start))),h=Math.floor(Math.min(76,H/start.length)),wrap=el('div','cg-sticks');
  wrap.style.setProperty('--w',w+'px');wrap.style.setProperty('--h',h+'px');
  start.forEach((total,row)=>{
   const line=el('div','cg-row');
   for(let k=0;k<total;k++){
    const gone=k>=state.rows[row],picked=!gone&&!!view.pick&&view.pick.row===row&&k>=view.pick.from;
    const b=tap(`Row ${row+1}, stick ${k+1}${gone?', taken':picked?', chosen':''}`);b.dataset.row=row;b.dataset.stick=k;
    if(gone){b.classList.add('gone');b.setAttribute('aria-disabled','true');}
    if(picked)b.classList.add('picked');
    // The sticks taken by the move just made: the rules demo lets them fade so the eye sees them go.
    if(gone&&view.fresh&&view.fresh.row===row&&k<state.rows[row]+view.fresh.take)b.classList.add('just');
    line.append(b);
   }
   wrap.append(line);
  });
  return wrap;
 }
};
// The letter that marks a box: the first letter of the name, or two letters when both names begin alike.
function initials(){
 const letters=n=>Array.from(n),one=players.map(n=>letters(n)[0].toUpperCase());
 if(one[0]!==one[1])return one;
 const two=players.map(n=>letters(n)[0].toUpperCase()+(letters(n)[1]||'').toLowerCase());
 return two[0]!==two[1]?two:['1','2'];
}

// ---- Taps ----
// In Dots and boxes a finger lands near a line, not on it. The line nearest to the touch is the one that is drawn.
function nearestLine(event,b){
 const own={line:b.dataset.line,index:Number(b.dataset.index)},wrap=b.closest('.cg-dots');
 if(!event.detail||!wrap)return own;
 const n=store.state.n||gameById('dots').size,box=wrap.getBoundingClientRect(),step=Number(wrap.dataset.step),pad=Number(wrap.dataset.pad);
 const u=(event.clientX-box.left-pad)/step,v=(event.clientY-box.top-pad)/step;
 const acrossRow=clamp(Math.round(v),0,n),downCol=clamp(Math.round(u),0,n);
 const near=Math.abs(v-acrossRow)<=Math.abs(u-downCol)?{line:'h',index:acrossRow*n+clamp(Math.floor(u),0,n-1)}:{line:'v',index:clamp(Math.floor(v),0,n-1)*(n+1)+downCol};
 return store.state[near.line][near.index]?own:near;
}
$('classic-board').addEventListener('click',event=>{
 const b=event.target.closest('button');if(!b||!store||!shown())return;
 const state=store.state,d=b.dataset,mine=seat();
 // A phone that only watches can not play. On two phones each player moves only on their own phone, in their own turn.
 if(mine===null)return;
 // While two cards that do not match are showing, a tap from either player turns them back at once.
 if(store.game==='memory'&&state.up.length===2){act({settle:true});return;}
 if(!mayMove(gameById(store.game).status(state).turn))return;
 if(store.game==='tictactoe')act({cell:Number(d.cell)});
 else if(store.game==='four')act({col:Number(d.col)});
 else if(store.game==='dots')act(nearestLine(event,b));
 else if(store.game==='memory')act({flip:Number(d.card)});
 else if(store.game==='battle'){
  // The first tap only chooses a square. The main button fires at it. Tapping another square moves the choice, tapping the same one lets go.
  const cell=Number(d.cell);if(state.wait||d.cell===undefined||state.shots[state.turn].includes(cell))return;
  pick=pick&&pick.cell===cell?null:{cell};render();
 }
 else if(store.game==='sticks'){
  // The first tap only chooses: that stick and all to its right. The main button takes them. Tapping the same stick again lets go.
  const row=Number(d.row),k=Number(d.stick);if(k>=state.rows[row])return;
  pick=pick&&pick.row===row&&pick.from===k?null:{row,from:k};render();
 }
});
$('classic-primary').addEventListener('click',()=>{
 if(!store||!shown())return;
 const G=gameById(store.game);
 // Just after a round ends the button does nothing for a moment, so a quick second tap can not sweep the result away.
 if(G.status(store.state).over){if(seat()===null||Date.now()<guardUntil)return;nextRound();render();changed();}
 else if(store.game==='sticks'&&pick&&mayMove(store.state.turn))act({row:pick.row,take:store.state.rows[pick.row]-pick.from});
 else if(store.game==='battle'&&pick&&!store.state.wait&&mayMove(store.state.turn))act({cell:pick.cell});
});
$('classic-rules').addEventListener('click',openRules);
$('classic-others').addEventListener('click',()=>{if(host&&!remote)openList();});
function leaveGame(){
 clearTimeout(settleTimer);clearTimeout(cpuTimer);pick=null;if(!host)return;
 if(solo){stopSolo();host.leave();return;}
 stopCourts();
 if(!remote){host.leave();return;}
 // The phone that joined gives its seat back before it goes, so the other phone knows at once.
 if(store?.guest===myId&&net.code&&net.seq>=0){const last=wire();last.classic.guest=null;playRoom(net.code,net.seq,last,host.client).catch(()=>{});}
 remote=false;host.leaveFollow();
}
$('classic-leave').addEventListener('click',leaveGame);
new ResizeObserver(()=>{if(store&&shown()&&!gameById(store.game).live){const G=gameById(store.game);draw(store.state,G.status(store.state));}}).observe($('classic-stage'));

setInterval(tick,1000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick();});

// ---- Tennis and Air hockey ----
// The courts. A court asks for the game's code when it has something to say to the other phone, and stands still against the computer while a pop up is open.
const lends={code:()=>(remote?host?.following():host?.room()?.code)||null,send:ballRoom,toast:text=>host?.toast(text),covered:()=>$('sheet').open};
const COURTS={
 tennis:{stage:'ball-stage',canvas:'ball-canvas',court:tennisCourt({canvas:$('ball-canvas'),slider:$('ball-slider'),over:$('ball-over'),result:$('ball-result'),again:$('ball-again'),...lends})},
 hockey:{stage:'puck-stage',canvas:'puck-canvas',court:hockeyRink({canvas:$('puck-canvas'),over:$('puck-over'),result:$('puck-result'),again:$('puck-again'),...lends})}
};
function stopCourts(){for(const id in COURTS)COURTS[id].court.stop();}
// The arcade machine: one screen shared by the four games for one player. It stands still while the menu or another pop up is open.
const machine=arcade({canvas:$('arc-canvas'),slider:$('arc-slider'),fire:$('arc-fire'),levels:$('arc-levels'),startOver:$('arc-restart'),over:$('arc-over'),result:$('arc-result'),again:$('arc-again'),covered:()=>$('sheet').open});
const liveShown=()=>!solo&&shown()&&!!store&&!!gameById(store.game)?.live;
// Before a game: who plays, and how fast the ball is. The choice is kept while the app stays open and starts again at every opening.
let liveChoice={mode:'computer',speed:1};
function openStart(){
 // For a turn game, Who plays in the menu opens its own choice: the computer, or two players.
 if(host&&!remote&&!solo&&store&&shown()&&!gameById(store.game)?.live){openChoice();return;}
 if(!host||remote||!liveShown())return;
 const G=gameById(store.game),body=host.sheet(G.name),wrap=el('div','ball-setup'),who=el('div','categories list'),speeds=el('div','categories ball-speeds');
 // With a second phone already joined, two phones is what is offered first.
 let mode=store.guest?'phones':liveChoice.mode,speed=liveChoice.speed;
 const heading=text=>{const h=el('h3');h.textContent=text;return h;};
 const paint=()=>{for(const b of who.children)b.setAttribute('aria-pressed',String(b.dataset.mode===mode));for(const b of speeds.children)b.setAttribute('aria-pressed',String(Number(b.dataset.speed)===speed));};
 for(const [id,label] of [['computer','Against the computer'],['phones','Two phones']]){const b=host.button(label,()=>{mode=id;paint();},'category-choice');b.dataset.mode=id;who.append(b);}
 for(const n of [1,2,3,4]){const b=host.button(String(n),()=>{speed=n;paint();},'category-choice');b.dataset.speed=n;b.setAttribute('aria-label',`Ball speed ${n}`);speeds.append(b);}
 const note=el('p','quiet ball-note');note.textContent='1 is the slowest, 4 the fastest.';
 const go=host.button('Start',()=>{liveChoice={mode,speed};begin(mode,speed);},'primary');go.id='ball-start';
 // Air hockey has no ball speed to choose: the puck goes as hard as it is hit.
 paint();wrap.append(heading('Who plays'),who);if(G.speeds)wrap.append(heading('Ball speed'),speeds,note);wrap.append(go);body.append(wrap);
}
// Start: the choice becomes the state both phones share, with a new stamp, and the first ball is served.
function begin(mode,speed){
 if(remote||!liveShown())return;
 store.state={...store.state,mode,speed,sv:Date.now(),g:Date.now(),L:Math.round(COURTS[store.game].court.length()*100)/100};
 host.closeSheet();render();changed();
 if(mode==='phones'&&!store.guest)openCode();
}
// The four numbers under the slider change the ball speed at any time, on either phone. The speed in use is the white circle.
$('ball-speed').addEventListener('click',event=>{
 const b=event.target.closest('button');if(!b||!liveShown()||(remote&&seat()!==1))return;
 if(b.id==='ball-restart'){COURTS.tennis.court.restart();return;}
 const speed=Number(b.dataset.speed);if(speed===Number(store.state.speed))return;
 store.state={...store.state,speed,sv:Date.now()};liveChoice={...liveChoice,speed};render();changed();
});
// Start over under the Air hockey table: the game begins again at 0 to 0.
$('puck-restart').addEventListener('click',()=>{if(liveShown()&&!(remote&&seat()!==1))COURTS.hockey.court.restart();});
// A court with no game on it: a tap brings the choices back.
for(const id in COURTS)$(COURTS[id].canvas).addEventListener('click',()=>{if(!remote&&liveShown()&&store.game===id&&COURTS[id].court.idle()&&!$('sheet').open)openStart();});

// The one door from the app. It hands over its sheet, button and note helpers, the players' names, how to show and leave this screen,
// and the game's code for several phones. It gets back: open the list, show the code, take a board that came from the other phone,
// and for a live game, whose two links live in the app's menu: is one showing, the list of other games, and the way out.
// Start over, from the app's menu: this game begins again from nothing, with the score at 0 to 0. The other phone sees it too.
function startOver(){
 if(solo&&shown()){(mazeGame||machine).restart();return;}
 if(!store||!shown()||!host)return;
 const G=gameById(store.game);
 if(G.live){if(!(remote&&seat()!==1))COURTS[store.game].court.restart();return;}
 if(seat()===null)return;
 clearTimeout(settleTimer);pick=fresh=null;guardUntil=0;
 store={...store,state:G.create(0),scores:[0,0],starter:0};
 save();render();changed();
}
export function classicGames(app){host=app;return {open:openList,code:openCode,follow,ball:liveShown,solo:()=>!!solo&&shown(),maze:()=>mazeGame,others:()=>{if(host&&!remote)openList();},leave:leaveGame,rules:openRules,setup:openStart,restart:startOver,phones:()=>!solo&&!!store&&!store.cpu&&(!liveShown()||store.state.mode==='phones')};}
