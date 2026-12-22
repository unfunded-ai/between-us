import {CATEGORIES,createGame,drawCard,previousCard,currentCard,remainingMs,markUndo,canUndo,undoDraw,isAction,timerSeconds,changeCategories} from './game.js';
import {createRoom,pushRoom,beatRoom,stopRoom,getRoom} from './share.js';
import {makeDeck,shuffleDeck,drawFromDeck,liftCover,setQuestion,revealQuestion} from './motion.js';
import {parseBackup} from './backup.js';
import {classicGames} from './classic/ui.js';
import {mysteryForTwo} from './mystery.js';
import {brainGym} from './brain.js';

const $=id=>document.getElementById(id);
const KEY='between-us-v1';
const defaults={players:['Maya','Leo'],categories:[],answerSeconds:60,guess:false,chime:true,large:false,oneReader:false};
let data={version:1,settings:{...defaults},game:null,recent:[],saved:[],own:[]};
let catalog=[],busy=false,offlineReady=false,toastTimeout,audioContext,storageWarning=false;
let draft,customTime=false,revealRun=0,tapGuardUntil=0,wakeLock=null,awake=false,drawing=false;
let pushTimer=null,followers=0,shareOffline=false,follow=null;
const actionNow=()=>isAction(currentCard(data.game));
try{
 const stored=JSON.parse(localStorage.getItem(KEY));
 if(stored?.version===1){
  data={...data,...stored,settings:{...defaults,...stored.settings}};
  for(const key of ['recent','saved','own'])if(!Array.isArray(data[key]))data[key]=[];
  if(!Array.isArray(data.settings.players)||data.settings.players.length<2||data.settings.players.length>6)data.settings.players=[...defaults.players];
  if(!Array.isArray(data.settings.categories))data.settings.categories=[...defaults.categories];
  data.settings.categories=data.settings.categories.filter(id=>CATEGORIES.some(c=>c.id===id));
  if(!Number.isFinite(data.settings.answerSeconds)||data.settings.answerSeconds<0||data.settings.answerSeconds>1800)data.settings.answerSeconds=60;
  if(data.game&&(!Array.isArray(data.game.deck)||!Array.isArray(data.game.history)||!Array.isArray(data.game.settings?.players)))data.game=null;
 }
}catch{data.game=null;}
const deckLayers=makeDeck($('deck'));
function persist(){queuePush();try{localStorage.setItem(KEY,JSON.stringify(data));}catch{if(!storageWarning){storageWarning=true;toast('Your browser could not save this game. Keep this page open to continue.');}}}
function toast(text){clearTimeout(toastTimeout);$('toast').textContent=text;$('toast').hidden=false;toastTimeout=setTimeout(()=>$('toast').hidden=true,4500);}
const categoryName=id=>CATEGORIES.find(c=>c.id===id)?.label||'Your cards';
function button(text,action,className='menu-action'){
 const b=document.createElement('button');b.type='button';b.className=className;b.textContent=text;b.addEventListener('click',action);return b;
}
// Guess me cards name the person being guessed. Away from a game, the card reads "your partner".
function fillName(text,name){
 if(!text||!text.includes('{name'))return text;
 const who=name||'your partner';
 return text.replace(/\{name's\}/g,who+'’s').replace(/\{name\}/g,who).replace(/^your partner/,'Your partner');
}
function shownText(entry){return fillName(entry.follow?entry.card.follow:entry.card.q,entry.card.category==='guess'?data.game.settings.players[entry.turn]:null);}
function subhead(text){const h=document.createElement('h3');h.textContent=text;return h;}
function copy(text){const p=document.createElement('p');p.className='copy';p.textContent=text;return p;}
function closeSheet(){if($('sheet').open)$('sheet').close();}
function sheet(title){$('sheet').classList.remove('top');$('sheet-title').textContent=title;$('sheet-content').replaceChildren();if(!$('sheet').open)$('sheet').showModal();return $('sheet-content');}
function actionRow(parent,actions){const row=document.createElement('div');row.className='actions';actions.forEach(([label,handler,affirm])=>row.append(button(label,handler,affirm?'affirm':'')));parent.append(row);}
function confirmAction(title,message,action,label='Confirm'){
 const body=sheet(title);body.append(copy(message));actionRow(body,[['Cancel',closeSheet], [label,()=>{closeSheet();action();},true]]);
}
// Guess my answer. 0 = not in use on this card, 1 = the asker guesses, 2 = the other player answers.
// With a timer each step gets its own timer. The line shows only while a timer waits to be started.
function guessStep(entry){
 const game=data.game;
 if(!entry||!game?.settings.guess||isAction(entry)||entry.card.category==='riddles'||entry.card.category==='guess')return 0;
 return game.history[game.view]?.step===2?2:1;
}
function placeGuess(){
 const guess=$('guess-label');if(guess.hidden||$('question-face').hidden)return;
 // Halfway between the question and the first control under it: the timer, Undo, or the button.
 const top=id=>$(id).hidden?Infinity:$(id).getBoundingClientRect().top;
 const below=Math.min(top('timer'),top('undo'),$('primary').getBoundingClientRect().top),above=$('question').getBoundingClientRect().bottom;
 guess.style.top=(above+below)/2-$('game-view').getBoundingClientRect().top+'px';
}
function renderGuess(){
 if(follow)return;
 const guess=$('guess-label'),entry=currentCard(data.game),step=guessStep(entry),timer=data.game?.timer;
 const show=!!step&&!$('question-face').hidden&&!$('game-view').hidden&&(!timer||timer.state==='idle');
 if(show){
  const names=data.game.settings.players,asker=names[entry.turn],answerer=names[(entry.turn+1)%names.length];
  guess.textContent=!timer?`${asker} guesses first. Then ${answerer} answers.`:step===1?`${asker} guesses first.`:`Now ${answerer} answers.`;
 }
 guess.hidden=!show;placeGuess();
}
function answerStep(){
 const game=data.game;game.history[game.view].step=2;game.undo=null;resetTimer();persist();updateTimer();renderControls();
}
function fitQuestion(){
 if($('question-face').hidden||$('game-view').hidden)return;
 const q=$('question'),area=$('question-face');
 let size=data.settings.large?42:36;
 q.style.fontSize=size+'px';
 const room=(follow?!$('guess-label').hidden:guessStep(currentCard(data.game)))?70:8;
 while(size>17&&(q.scrollHeight>area.clientHeight-room||q.scrollWidth>area.clientWidth)){size-=.5;q.style.fontSize=size+'px';}
 placeGuess();
}
function setView(game){
 $('setup-view').hidden=game;$('setup-footer').hidden=game;
 $('game-view').hidden=!game;$('game-footer').hidden=!game;
 $('classic-view').hidden=true;$('mystery-view').hidden=true;$('brain-view').hidden=true;
}
function showSetup(){
 stopAlarm();
 closeSheet();draft=structuredClone(data.settings);draft.categories=[];customTime=![0,30,60,120,180].includes(draft.answerSeconds);
 $('setup-error').hidden=true;setView(false);renderSetup();showStep('players');
}
// Classic games: tic tac toe and the like, for two players. The games live in classic/. Here the app only lends its helpers, swaps the screen,
// and shares its four digit code, so a second phone that joins plays on the same board.
const classicShown=()=>!$('classic-view').hidden;
const classic=classicGames({sheet,closeSheet,button,copy,toast,names:()=>draft.players,
 show(){for(const id of ['setup-view','setup-footer','game-view','game-footer','mystery-view','brain-view'])$(id).hidden=true;$('classic-view').hidden=false;},
 leave(){setView(false);queuePush();},
 room:()=>follow?null:data.share||null,
 following:()=>follow?.code||null,
 get client(){return clientId;},
 async ensureRoom(){if(!data.share){data.share=await createRoom();followers=0;shareOffline=false;persist();}return data.share;},
 stopShare(){const room=data.share;data.share=null;followers=0;clearTimeout(pushTimer);persist();if(room)stopRoom(room);},
 roomGone(room){if(data.share===room){data.share=null;followers=0;persist();}},
 followUpdate(update){setView(true);applyFollow(update);},
 followEnded(){leaveFollow('The game on the other phone has ended.');},
 leaveFollow(){leaveFollow();}});
function rowPart(cls,text){const span=document.createElement('span');span.className=cls;span.textContent=text;return span;}
// On every row of the card game page: a small picture of a card. A tap on it shows one sample card of that kind, without choosing the row.
const CARD_ICON='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5.5" y="2.5" width="13" height="19" rx="2.2"/><path d="M8.6 8h6.8M8.6 11.5h6.8M8.6 15h4.2"/></svg>';
const BOARD_ART='<svg class="sample-board" viewBox="0 0 90 90" aria-hidden="true"><path d="M30 4v82M60 4v82M4 30h82M4 60h82"/><circle cx="15" cy="15" r="8.5"/><circle cx="45" cy="45" r="8.5"/><path d="M68 8l14 14M82 8L68 22M8 68l14 14M22 68L8 82"/></svg>';
function sampleIcon(label,ids){
 const icon=document.createElement('span');icon.className='row-sample';icon.innerHTML=CARD_ICON;icon.setAttribute('role','button');icon.setAttribute('aria-label',`Show a sample of ${label==='♥︎'?'these cards':label}`);
 icon.addEventListener('click',event=>{event.stopPropagation();event.preventDefault();openSample(label,ids);});
 return icon;
}
function openSample(label,ids){
 const body=sheet(label==='♥︎'?'A sample':label),card=document.createElement('div'),example=document.createElement('p'),kind=document.createElement('p'),text=document.createElement('p');
 // Above the sample: the word Example, small and in italics, so nobody takes the sample for the card they are about to play.
 card.className='sample-card';example.className='sample-example';example.textContent='Example';kind.className='sample-kind';text.className='sample-text';card.append(example,kind,text);body.append(card);
 // Classic games is not a deck of cards: its sample is a small board and the names of the games.
 if(!ids){example.remove();kind.textContent='Small games for one or two';card.insertAdjacentHTML('beforeend',BOARD_ART);text.textContent='Tic tac toe, four in a row, dots and boxes, memory pairs, sticks, Battleships, Tennis, Air hockey, Alien rows, Star swarm, Brick wall, City shield, Labyrinth and Pinball.';text.classList.add('small');return;}
 // Mystery for two: its sample is one clue from a case.
 if(ids==='mystery'){kind.textContent='A clue from a case';text.textContent='“I carried glasses through the back room at 9:40. The blue painting was still there.”';return;}
 // Brain gym: its sample is one puzzle in words.
 if(ids==='brain'){kind.textContent='A puzzle';text.textContent='6 + 4 = 4, laid with sticks. Move one stick to make it true.';return;}
 const pool=catalog.filter(c=>ids.includes(c.category));let last=null;
 const show=()=>{
  if(!pool.length){kind.textContent='';text.textContent='The cards are still loading. Try again in a moment.';return;}
  let pick;do{pick=pool[Math.floor(Math.random()*pool.length)];}while(pool.length>1&&pick===last);last=pick;
  kind.textContent=ids.length>1?(CATEGORIES.find(c=>c.id===pick.category)?.label||''):'';kind.hidden=!kind.textContent;
  text.textContent=fillName(pick.q,pick.category==='guess'?(String(draft.players[0]||'').trim()||'Maya'):null);
 };
 show();
 if(pool.length>1)body.append(button('Show another',show));
}
// Setup is two pages: who plays and for how long, then which cards.
function showStep(step){
 const cards=step==='cards';
 $('step-players').hidden=cards;$('step-cards').hidden=!cards;
 $('to-cards').hidden=cards;$('begin').hidden=!cards;$('to-players').hidden=!cards;
 $('resume').hidden=!data.game;document.querySelector('#setup-footer .footer-links').hidden=cards;
 $('setup-view').scrollTo(0,0);
}
// A custom time that is out of range is caught here, on the page where it is typed, so the message shows beside it.
function timeOK(){
 const t=draft.answerSeconds,bad=customTime&&($('custom-minutes').value.trim()===''||!Number.isFinite(t)||t<0||(t>0&&t<15)||t>1800);
 $('setup-error').textContent=bad?'Type 0 for Untimed, or a time from 0.25 (15 seconds) to 30 minutes.':'';$('setup-error').hidden=!bad;
 if(bad)$('custom-minutes').focus();return !bad;
}
$('to-cards').onclick=()=>{if(timeOK())showStep('cards');};$('to-players').onclick=()=>showStep('players');
function renderSetup(){
 for(const b of $('player-count').children)b.setAttribute('aria-pressed',String(Number(b.dataset.count)===draft.players.length));
 $('player-names').replaceChildren();
 draft.players.forEach((name,i)=>{
  const input=document.createElement('input');input.type='text';input.value=name;input.maxLength=24;input.autocomplete='off';input.setAttribute('aria-label',`Player ${i+1} name`);
  input.addEventListener('input',()=>{draft.players[i]=input.value;});$('player-names').append(input);
 });
 $('categories').replaceChildren();
 CATEGORIES.forEach(c=>{
  const b=button('',()=>{draft.categories=draft.categories.includes(c.id)?draft.categories.filter(id=>id!==c.id):[...draft.categories,c.id];renderCategories();},'category-choice');
  b.dataset.category=c.id;b.setAttribute('aria-pressed',String(draft.categories.includes(c.id)));b.append(rowPart('row-name',c.label),rowPart('row-about',c.description),sampleIcon(c.label,[c.id]));$('categories').append(b);
 });
 // Classic games is not a kind of card. Its row opens the list of small games, and it is never chosen like the rows above it.
 const games=button('',()=>classic.open(),'category-choice');games.dataset.classic='true';
 games.append(rowPart('row-name','Arcade & classic games'),rowPart('row-about','Tic tac toe and more'),sampleIcon('Arcade & classic games',null));$('categories').append(games);
 // Mystery for two is not a kind of card either. Its row opens the list of cases.
 const cases=button('',()=>mystery.open(),'category-choice');cases.dataset.mystery='true';
 cases.append(rowPart('row-name','Mystery for two'),rowPart('row-about','Solve it by talking'),sampleIcon('Mystery for two','mystery'));$('categories').append(cases);
 // Brain gym is a game for one. Its row opens the levels.
 const gym=button('',()=>brain.open(),'category-choice');gym.dataset.brain='true';
 gym.append(rowPart('row-name','Brain gym'),rowPart('row-about','Puzzles · 1 player'),sampleIcon('Brain gym','brain'));$('categories').append(gym);
 for(const b of $('time-options').children)b.setAttribute('aria-pressed',String(customTime?b.dataset.seconds==='custom':Number(b.dataset.seconds)===draft.answerSeconds));
 $('custom-time').hidden=!customTime;$('custom-minutes').value=String(draft.answerSeconds/60||3);
 $('reader-option').checked=!!draft.oneReader;$('guess-option').checked=!!draft.guess;$('chime-option').checked=!!draft.chime;$('large-option').checked=!!draft.large;
 renderCategories();
}
function renderCategories(){
 if(draft.categories.length)$('setup-error').hidden=true;
 for(const b of $('categories').children){
  if(b.dataset.classic||b.dataset.mystery||b.dataset.brain)continue;
  b.setAttribute('aria-pressed',String(draft.categories.includes(b.dataset.category)));
 }
}
$('player-count').addEventListener('click',e=>{
 const n=Number(e.target.dataset.count);if(!n)return;
 draft.players=Array.from({length:n},(_,i)=>draft.players[i]||`Player ${i+1}`);renderSetup();
});
$('time-options').addEventListener('click',e=>{
 if(!e.target.dataset.seconds)return;customTime=e.target.dataset.seconds==='custom';
 if(!customTime)draft.answerSeconds=Number(e.target.dataset.seconds);else if(!draft.answerSeconds)draft.answerSeconds=180;
 renderSetup();if(customTime)$('custom-minutes').focus();
});
$('custom-minutes').addEventListener('input',()=>draft.answerSeconds=Math.round(Number($('custom-minutes').value)*60));
for(const [id,key] of [['reader-option','oneReader'],['guess-option','guess'],['chime-option','chime'],['large-option','large']])$(id).onchange=()=>draft[key]=$(id).checked;

function resetTimer(){
 if(!data.game)return;
 const seconds=timerSeconds(currentCard(data.game),data.game.settings);
 data.game.timer=seconds?{remaining:seconds*1000,startedAt:null,state:'idle'}:null;
}
function timerLabel(ms){const seconds=Math.ceil(ms/1000);return `${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;}
// The timer sound: a seamless loop of the maker's own music that plays until it is stopped.
// The file carries a short lead-in and lead-out copy of the loop so decoder padding can never be heard at the loop point.
const ALARM={url:'./sounds/alarm.mp3',lead:.3,length:16};
let alarmBuffer=null,alarmLoading=null,alarmSource=null,alarmGain=null,alarmWanted=false;
function loadAlarm(){return null;
 if(alarmBuffer||alarmLoading||!audioContext)return alarmLoading;
 alarmLoading=fetch(ALARM.url).then(r=>r.arrayBuffer()).then(data=>new Promise((done,fail)=>audioContext.decodeAudioData(data,done,fail))).then(buffer=>{alarmBuffer=buffer;}).catch(()=>{alarmLoading=null;});
 return alarmLoading;
}
function unlockAudio(){
 if(!data.settings.chime)return;
 try{
  if(navigator.audioSession)navigator.audioSession.type='playback';
  audioContext ||= new (window.AudioContext||window.webkitAudioContext)();audioContext.resume().catch(()=>{});loadAlarm();
 }catch{}
}
function tone(){
 try{const at=audioContext.currentTime,o=audioContext.createOscillator(),gain=audioContext.createGain();o.type='sine';o.frequency.value=660;gain.gain.setValueAtTime(.001,at);gain.gain.exponentialRampToValueAtTime(.12,at+.02);gain.gain.exponentialRampToValueAtTime(.001,at+.7);o.connect(gain);gain.connect(audioContext.destination);o.start(at);o.stop(at+.75);}catch{}
}
function playAlarm(){
 if(!alarmWanted||alarmSource||!alarmBuffer)return;
 try{
  alarmGain=audioContext.createGain();alarmGain.gain.value=1;alarmGain.connect(audioContext.destination);
  alarmSource=audioContext.createBufferSource();alarmSource.buffer=alarmBuffer;alarmSource.loop=true;alarmSource.loopStart=ALARM.lead;alarmSource.loopEnd=ALARM.lead+ALARM.length;
  alarmSource.connect(alarmGain);alarmSource.start(0,ALARM.lead);
 }catch{alarmSource=null;}
 updateTimer();
}
function ring(){
 if(!data.settings.chime||!audioContext)return;
 alarmWanted=true;audioContext.resume().catch(()=>{});
 if(alarmBuffer)playAlarm();else{const loading=loadAlarm();if(loading)loading.then(()=>{if(alarmBuffer)playAlarm();else if(alarmWanted)tone();});else tone();}
}
function stopAlarm(){
 alarmWanted=false;
 if(!alarmSource)return false;
 const source=alarmSource,gain=alarmGain;alarmSource=alarmGain=null;
 try{const at=audioContext.currentTime;gain.gain.setValueAtTime(gain.gain.value,at);gain.gain.linearRampToValueAtTime(0,at+.3);source.stop(at+.35);}catch{try{source.stop();}catch{}}
 return true;
}
// While a timer runs the phone is asked to stay awake, so the sound can be heard when time is up.
function keepAwake(){
 const want=(!!follow||data.game?.timer?.state==='running'&&(actionNow()||!!data.settings.chime)||!!alarmSource)&&!document.hidden;
 if(want===awake)return;awake=want;
 try{
  if(want)navigator.wakeLock?.request('screen').then(lock=>{if(awake)wakeLock=lock;else lock.release().catch(()=>{});}).catch(()=>{awake=false;});
  else{wakeLock?.release().catch(()=>{});wakeLock=null;}
 }catch{awake=false;}
}
function updateTimer(){
 if(follow){
  const shown=follow.timer;keepAwake();
  if(!shown||shown.state==='idle'){$('timer').hidden=true;return;}
  const left=shown.state==='running'?Math.max(0,shown.endsAt-Date.now()):shown.remaining;
  $('timer').hidden=false;$('timer').textContent=shown.state==='done'||(shown.state==='running'&&!left)?'Time’s up':`${timerLabel(left)}${shown.state==='paused'?' · paused':''}`;
  $('timer').classList.toggle('paused',shown.state==='paused');$('timer').classList.toggle('done',shown.state==='done');
  return;
 }
 const timer=data.game?.timer;keepAwake();
 if(!timer||!currentCard(data.game)){$('timer').hidden=true;return;}
 const remaining=remainingMs(timer);
 if(timer.state==='running'&&remaining===0){
  if(guessStep(currentCard(data.game))===1){answerStep();ring();updateTimer();return;}
  timer.state='done';timer.remaining=0;timer.startedAt=null;persist();ring();renderControls();
 }
 const ringing=timer.state==='idle'&&!!alarmSource;
 $('timer').hidden=timer.state==='idle'&&!ringing;
 $('timer').textContent=timer.state==='done'||ringing?(alarmSource?'Time’s up · tap to stop':'Time’s up'):`${timerLabel(remaining)}${timer.state==='paused'?' · paused':''}`;
 $('timer').classList.toggle('paused',timer.state==='paused');$('timer').classList.toggle('done',timer.state==='done');
 $('timer').setAttribute('aria-label',timer.state==='running'?'Pause timer':timer.state==='paused'?'Resume timer':alarmSource?'Stop the sound':'Restart timer');
 placeGuess();
}
function renderControls(){
 const game=data.game,entry=currentCard(game);
 $('primary').disabled=busy;$('pass').disabled=busy||!entry;$('menu-button').disabled=busy;
 $('pass').style.visibility=entry?'visible':'hidden';
 const hasFollow=!!entry&&entry.card.category!=='riddles'&&!!entry.card.follow;
 $('deeper-link').hidden=!hasFollow;$('deeper-link').disabled=busy;
 if(hasFollow)$('deeper-link').textContent=entry.follow?(entry.card.action?(entry.card.category==='challenges'?'Back to the challenge':'Back to the action'):'Back to the question'):'Go a little deeper';$('pass').textContent=entry?.card.category==='riddles'?(entry.follow?'Back to the riddle':'Show the answer'):isAction(entry)?(entry.card.category==='challenges'?'Pass this challenge':'Pass this action'):'Pass this question';
 const canDraw=game&&(game.cursor<game.deck.length||game.view<game.history.length-1);
 const stepOne=guessStep(entry)===1&&!!game.timer&&game.timer.state!=='idle';
 const label=!entry?'Draw a card':game.timer?.state==='idle'?'Start timer':stepOne?`${game.settings.players[(entry.turn+1)%game.settings.players.length]}’s turn`:canDraw?'Draw a card':'New game';
 $('primary').classList.toggle('next',!!entry&&label==='Draw a card');
 $('undo').hidden=!entry||!canUndo(game);$('undo').textContent=game?.undo?.pass?'Undo pass':'Undo draw';
 $('primary').textContent=busy?(entry?'Revealing…':drawing?'Drawing…':'Shuffling…'):label;
 renderGuess();
}
function renderGame(){
 if(!data.game)return;setView(true);
 const entry=currentCard(data.game);
 $('game-notice').textContent='';
 if(!entry){$('turn-label').textContent='A new conversation';$('category-label').textContent='';$('guess-label').hidden=true;$('deck').hidden=false;$('question-face').hidden=true;}
 else{
  const names=data.game.settings.players,asker=names[entry.turn],answerer=names[(entry.turn+1)%names.length];
  const action=isAction(entry),cat=entry.card.category;
  const one=!!data.game.settings.oneReader;
  $('turn-label').textContent=cat==='guess'?`${answerer} guesses ${asker}`:action?(one?`${answerer}’s ${cat==='challenges'?'challenge':'dare'}`:`${asker} ${cat==='challenges'?'challenges':'dares'} ${answerer}`):one?`${answerer}’s turn`:`${asker} asks, ${answerer} answers`;
  $('category-label').textContent=entry.follow?(cat==='riddles'?'The answer':'A little deeper'):categoryName(cat);
  $('deck').hidden=true;$('question-face').hidden=false;
  setQuestion($('question'),shownText(entry));renderGuess();fitQuestion();
 }
 updateTimer();renderControls();
}
// Start over, from the menu: the same players, cards and time, shuffled again, back at the first card.
async function startOver(){
 if(busy||!data.game||!catalog.length)return;
 try{stopAlarm();data.game=createGame([...catalog,...data.own],data.game.settings,data.recent);data.settings=structuredClone(data.game.settings);persist();closeSheet();busy=true;renderGame();unlockAudio();await shuffleDeck(deckLayers);}
 catch(error){toast(error.message);}
 finally{busy=false;renderControls();persist();}
}
async function beginGame(e){
 e?.preventDefault();if(busy||!catalog.length)return;
 // Return on the keyboard while still on the first page moves on to the cards page.
 if($('step-cards').hidden){if(timeOK())showStep('cards');return;}
 if(!draft.categories.length){
  const body=sheet('Choose your game');body.append(copy('Pick at least one kind of card before you begin.'));
  actionRow(body,[['OK',()=>{closeSheet();$('categories').scrollIntoView({block:'center',behavior:'smooth'});},true]]);return;
 }
 try{
  if(customTime&&(!Number.isFinite(draft.answerSeconds)||draft.answerSeconds<0||(draft.answerSeconds>0&&draft.answerSeconds<15)||draft.answerSeconds>1800))throw Error('Type 0 for Untimed, or a time from 0.25 (15 seconds) to 30 minutes.');
  data.game=createGame([...catalog,...data.own],draft,data.recent);
  data.settings=structuredClone(data.game.settings);persist();closeSheet();busy=true;renderGame();unlockAudio();
  await shuffleDeck(deckLayers);
 }catch(error){$('setup-error').textContent=error.message;$('setup-error').hidden=false;}
 finally{busy=false;renderControls();persist();}
}
$('setup-form').addEventListener('submit',beginGame);
async function nextCard(pass=false){
 if(busy||!data.game||follow)return;
 stopAlarm();
 let settle=null;
 if(!currentCard(data.game)&&data.game.cursor<data.game.deck.length&&!$('deck').hidden){
  busy=drawing=true;renderControls();
  try{settle=await drawFromDeck(deckLayers);}finally{busy=drawing=false;}
 }
 const undo=currentCard(data.game)?markUndo(data.game):null;
 const entry=drawCard(data.game,{pass});
 if(!entry){settle?.();renderControls();toast('You’ve reached the end of this deck. Start a new game to reshuffle.');return;}
 if(undo)undo.pass=!!pass;data.game.undo=undo;
 resetTimer();
 data.recent=[...data.recent.filter(id=>id!==entry.card.id),entry.card.id].slice(-180);
 const run=++revealRun;
 busy=true;renderGame();settle?.();persist();
 try{await revealQuestion([...$('question').children]);}finally{if(run===revealRun){busy=false;renderControls();persist();}}
}
function undoAdvance(){
 stopAlarm();
 if(!data.game||!undoDraw(data.game)){renderControls();return;}
 revealRun++;busy=false;renderGame();persist();
}
$('undo').onclick=undoAdvance;
function startTimer(){
 const timer=data.game?.timer;if(!timer)return;
 data.game.undo=null;tapGuardUntil=Date.now()+700;
 stopAlarm();unlockAudio();timer.state='running';timer.startedAt=Date.now();persist();updateTimer();renderControls();
}
$('primary').onclick=()=>{
 if(busy||Date.now()<tapGuardUntil)return;
 const game=data.game;if(!currentCard(game)){nextCard();return;}
 if(game.timer?.state==='idle'){startTimer();return;}
 if(guessStep(currentCard(game))===1&&game.timer){stopAlarm();answerStep();return;}
 if(game.cursor>=game.deck.length&&game.view===game.history.length-1){showSetup();return;}
 nextCard();
};
$('deeper-link').onclick=()=>{if(!busy&&currentCard(data.game))deeper();};
$('pass').onclick=()=>{if(busy)return;if(currentCard(data.game)?.card.category==='riddles')deeper();else nextCard(true);};
$('timer').onclick=()=>{
 if(follow)return;
 const timer=data.game?.timer;if(!timer||busy)return;
 if(stopAlarm()){updateTimer();return;}
 if(timer.state==='running'){timer.remaining=remainingMs(timer);timer.startedAt=null;timer.state=timer.remaining?'paused':'done';}
 else if(timer.state==='paused'){unlockAudio();timer.startedAt=Date.now();timer.state='running';}
 else{resetTimer();startTimer();}
 persist();updateTimer();renderControls();
};
$('resume').onclick=()=>{closeSheet();try{renderGame();}catch{data.game=null;persist();showSetup();}};
setInterval(updateTimer,250);
let hiddenAt=0;const AWAY_MS=30*60*1000;
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){awake=false;wakeLock=null;stopAlarm();hiddenAt=Date.now();}
 updateTimer();persist();
 if(!document.hidden&&hiddenAt&&Date.now()-hiddenAt>=AWAY_MS&&!follow&&!data.share){hiddenAt=0;location.reload();}
});
window.addEventListener('pagehide',persist);
new ResizeObserver(fitQuestion).observe($('card-area'));
document.fonts.ready.then(fitQuestion);

async function deeper(){
 stopAlarm();
 const entry=data.game.history[data.game.view];entry.follow=!entry.follow;delete entry.step;data.game.undo=null;resetTimer();closeSheet();
 const run=++revealRun;busy=true;renderGame();persist();
 try{await revealQuestion([...$('question').children]);}finally{if(run===revealRun){busy=false;renderControls();}}
}
function saveCurrent(){
 const entry=currentCard(data.game);if(!entry)return;
 if(!data.saved.some(c=>c.id===entry.card.id)){data.saved.push({...entry.card});persist();}
 closeSheet();toast('Question saved.');
}
// ---- Change categories in the middle of a game ----
function openCategories(){
 if(!data.game)return;
 const body=sheet('Change categories');let chosen=[...data.game.settings.categories];
 body.append(copy('Add or take away categories. Cards you have already played stay played.'));
 const grid=document.createElement('div');grid.className='categories';
 CATEGORIES.forEach(c=>{
  const b=button(c.label,()=>{chosen=chosen.includes(c.id)?chosen.filter(id=>id!==c.id):[...chosen,c.id];b.setAttribute('aria-pressed',String(chosen.includes(c.id)));error.textContent='';},'category-choice');
  b.dataset.category=c.id;b.setAttribute('aria-pressed',String(chosen.includes(c.id)));grid.append(b);
 });
 const error=document.createElement('p');error.className='form-error';error.setAttribute('role','alert');
 body.append(grid,error);
 actionRow(body,[['Cancel',closeSheet],['Done',()=>{
  if(!chosen.length){error.textContent='Choose at least one category.';return;}
  const result=changeCategories(data.game,[...catalog,...data.own],CATEGORIES.map(c=>c.id).filter(id=>chosen.includes(id)));
  data.settings.categories=[...data.game.settings.categories];if(draft)draft.categories=[...data.settings.categories];
  closeSheet();renderControls();persist();
  toast(result.added||result.removed?`Done. ${result.left} cards left to draw.`:'Nothing changed.');
 },true]]);
}

// ---- Playing on several phones: the game master shares, the others follow ----
// Mystery for two: a case two people solve by talking, each with different clues on their own phone. Nothing travels between the phones.
const mystery=mysteryForTwo({sheet,copy,toast,confirm:confirmAction,names:()=>draft.players,
 show(){for(const id of ['setup-view','setup-footer','game-view','game-footer','classic-view','brain-view'])$(id).hidden=true;$('mystery-view').hidden=false;},
 leave(){setView(false);}});
// Brain gym: puzzles for one player. What is solved is kept on this phone under its own name, so it is still there after the app was closed.
const brain=brainGym({sheet,copy,closeSheet,
 show(){for(const id of ['setup-view','setup-footer','game-view','game-footer','classic-view','mystery-view'])$(id).hidden=true;$('brain-view').hidden=false;},
 leave(){setView(false);}});
const FOLLOW_KEY='between-us-follow';
const clientId=(()=>{try{let id=sessionStorage.getItem('between-us-client');if(!id){id=[...crypto.getRandomValues(new Uint8Array(6))].map(b=>b.toString(16).padStart(2,'0')).join('');sessionStorage.setItem('between-us-client',id);}return id;}catch{return 'a1b2c3d4e5f6';}})();
function shareState(){
 const entry=currentCard(data.game);
 if(!entry||$('game-view').hidden)return {waiting:true,turn:'A new conversation',label:''};
 const timer=data.game.timer;
 return {id:entry.card.id+(entry.follow?':deeper':''),turn:$('turn-label').textContent,label:$('category-label').textContent,guess:$('guess-label').hidden?'':$('guess-label').textContent,text:shownText(entry),timer:timer?{state:timer.state,remaining:remainingMs(timer)}:null};
}
function queuePush(){if(!data.share||follow)return;clearTimeout(pushTimer);pushTimer=setTimeout(pushNow,150);}
async function pushNow(beat=false){
 // While a classic game is on screen, its own module talks to the relay, one call at a time.
 const room=data.share;if(!room||follow||classicShown())return;
 try{
  const result=beat===true?await beatRoom(room):await pushRoom(room,shareState());
  if(result.gone){if(data.share===room){data.share=null;followers=0;persist();}}
  else{followers=result.followers;shareOffline=false;}
 }catch{shareOffline=true;}
 const status=$('share-status');if(status)status.textContent=shareStatus();
}
setInterval(()=>{if(data.share&&!follow&&!document.hidden)pushNow(true);},4000);
const shareStatus=()=>!data.share?'':shareOffline?'No Internet right now. The other phones catch up when it returns.':followers===0?'No other phone has joined yet.':followers===1?'1 phone is following.':`${followers} phones are following.`;
function codeRow(){const row=document.createElement('div');row.className='code-row';return row;}
async function openShare(){
 const body=sheet('Play on several phones');
 if(!data.share){
  body.append(copy('Getting a code…'));
  try{data.share=await createRoom();followers=0;shareOffline=false;persist();}
  catch{body.replaceChildren(copy('This needs the Internet. Connect and try again. The game itself keeps working on this phone.'));return;}
 }else pushNow(true);
 if($('sheet-title').textContent!=='Play on several phones'||!$('sheet').open)return;
 body.replaceChildren(copy('Say this code out loud, or text it.'));
 const row=codeRow();row.setAttribute('aria-label',`Code ${data.share.code.split('').join(' ')}`);
 for(const digit of data.share.code){const box=document.createElement('span');box.className='code-box';box.textContent=digit;box.setAttribute('aria-hidden','true');row.append(box);}
 const status=document.createElement('p');status.id='share-status';status.className='copy share-status';status.setAttribute('role','status');status.textContent=shareStatus();
 body.append(row,copy('The others open Between Us, tap “Join a friend’s game” and type it in.'),status);
 body.append(button('Stop sharing',()=>{const room=data.share;data.share=null;followers=0;clearTimeout(pushTimer);persist();stopRoom(room);closeSheet();toast('Sharing has stopped.');}));
}
function openJoin(){
 const body=sheet('Join a friend’s game');$('sheet').classList.add('top');
 body.append(copy('Type the code shown on the other phone.'));
 const row=codeRow();row.setAttribute('role','group');row.setAttribute('aria-label','Game code');
 const boxes=Array.from({length:4},(_,i)=>{const box=document.createElement('input');box.className='code-box';box.type='text';box.inputMode='numeric';box.pattern='[0-9]*';box.maxLength=1;box.placeholder='•';box.autocomplete=i?'off':'one-time-code';box.setAttribute('aria-label',`Digit ${i+1} of 4`);row.append(box);return box;});
 const error=document.createElement('p');error.className='form-error';error.setAttribute('role','alert');
 body.append(row,error);
 let checking=false;
 async function attempt(){
  const code=boxes.map(b=>b.value).join('');
  if(checking||!/^[0-9]{4}$/.test(code))return;
  checking=true;error.textContent='';row.classList.add('checking');
  const result=await joinRoom(code);
  row.classList.remove('checking');checking=false;
  if(result===true)return;
  error.textContent=result==='offline'?'This needs the Internet. Connect and try again.':'No game is using that code. Check it and try again.';
  boxes.forEach(b=>{b.value='';});boxes[0].focus();
 }
 const spread=(text,from)=>{const digits=text.replace(/\D/g,'').slice(0,4-from).split('');digits.forEach((d,k)=>{boxes[from+k].value=d;});boxes[Math.min(3,from+digits.length)].focus();};
 boxes.forEach((box,i)=>{
  box.addEventListener('input',()=>{box.value=box.value.replace(/\D/g,'').slice(0,1);if(box.value&&i<3)boxes[i+1].focus();attempt();});
  box.addEventListener('keydown',e=>{if(e.key==='Backspace'&&!box.value&&i>0){boxes[i-1].value='';boxes[i-1].focus();e.preventDefault();}});
  box.addEventListener('paste',e=>{const text=e.clipboardData?.getData('text')||'';if(/\d/.test(text)){e.preventDefault();spread(text,i);attempt();}});
  box.addEventListener('focus',()=>box.select());
 });
 boxes[0].focus();
}
async function joinRoom(code){
 let first;try{first=await getRoom(code,clientId,-1);}catch{return 'offline';}
 if(!first)return 'none';
 stopAlarm();
 follow={code,seq:-1,shown:null,timer:null,misses:0,busy:false};
 try{sessionStorage.setItem(FOLLOW_KEY,code);}catch{}
 closeSheet();$('app').classList.add('following');setView(true);
 applyFollow(first);
 return true;
}
function applyFollow(update){
 if(!follow||update.same)return;
 follow.seq=update.seq;const state=update.state||{};
 // The other phone shows a classic game: this phone plays it too.
 if(state.classic){classic.follow(update);return;}
 if(classicShown())setView(true);
 $('guess-label').hidden=true;$('game-notice').textContent='';$('undo').hidden=true;
 $('turn-label').textContent=state.turn||'';$('category-label').textContent=state.label||'';$('guess-label').textContent=state.guess||'';$('guess-label').hidden=!state.guess;
 if(state.waiting||!state.text){$('deck').hidden=false;$('question-face').hidden=true;follow.shown=null;follow.timer=null;}
 else{
  $('deck').hidden=true;$('question-face').hidden=false;
  const key=`${state.id}|${state.text}`;
  if(follow.shown!==key){follow.shown=key;setQuestion($('question'),state.text);fitQuestion();revealQuestion([...$('question').children]);}
  follow.timer=state.timer?{state:state.timer.state,remaining:state.timer.remaining,endsAt:Date.now()+state.timer.remaining}:null;
 }
 updateTimer();
}
async function pollFollow(){
 const mine=follow;if(!mine||mine.busy||document.hidden||classicShown())return;
 mine.busy=true;
 try{
  const update=await getRoom(mine.code,clientId,mine.seq);
  if(follow!==mine)return;
  if(!update){leaveFollow('The game on the other phone has ended.');return;}
  mine.misses=0;applyFollow(update);
 }catch{if(follow===mine&&++mine.misses===6)toast('Waiting for the Internet…');}
 finally{mine.busy=false;}
}
setInterval(pollFollow,1000);
function leaveFollow(message){
 follow=null;try{sessionStorage.removeItem(FOLLOW_KEY);}catch{}
 $('app').classList.remove('following');$('timer').hidden=true;showSetup();
 if(typeof message==='string')toast(message);
}
$('join').onclick=openJoin;$('leave').onclick=()=>leaveFollow();
document.addEventListener('visibilitychange',()=>{if(!document.hidden){pollFollow();if(data.share&&!follow)pushNow();}});

function openMenu(){
 stopAlarm();updateTimer();
 const hour=new Date().getHours();
 const body=sheet(classic.maze()?.title??(hour>=5&&hour<12?'Your morning':hour>=12&&hour<17?'Your afternoon':'Your evening')),entry=currentCard(data.game);
 // The icon (two cards) stands left of the menu's heading, as it does left of the name in the header.
 $('sheet-title').prepend(document.querySelector('.wordmark .mark').cloneNode(true));
 // The menu knows where it is. In a game: Start over first, then that game's own rows, then the way to the other games.
 // Rows that do nothing in a place are left out there.
 const inClassic=classicShown(),ball=inClassic&&classic.ball(),inMystery=!$('mystery-view').hidden,inCards=!$('game-view').hidden&&!!data.game;
 const first=(text,action)=>button(text,action,'menu-action menu-new');
 const share=()=>button(data.share?`Sharing · code ${data.share.code}`:'Play on several phones',()=>classicShown()?classic.code():openShare());
 const install=()=>document.createDocumentFragment();
 // A phone that has joined a game of Tennis or Air hockey has one thing in its menu: the way out.
 if(follow&&ball){body.append(button('Leave this game',()=>{closeSheet();classic.leave();}));return;}
 // An arcade game for one player: Start over, Rules, the other classic games and the way out.
 if(!follow&&inClassic&&classic.solo()){
  body.append(first(classic.maze()?(classic.maze().restartLabel??'Restart maze'):'Start over',()=>{closeSheet();classic.restart();}));
  if(classic.maze())body.append(classic.maze().routes(closeSheet));
  body.append(button('Rules',()=>classic.rules()));
  body.append(button('Other arcade & classic games',()=>classic.others()),button('List of games',()=>confirmAction('Leave this game?',classic.maze()?(classic.maze().leaveNote??'Your place in the maze will be lost.'):'The score is not kept. Your best score is.',()=>{classic.leave();showStep('cards');},'List of games')));
  return;
 }
 if(!follow&&inClassic){
  body.append(first('Start over',ball?()=>{closeSheet();classic.restart();}:()=>confirmAction('Start over?','The board is cleared and the score goes back to 0 to 0.',()=>classic.restart(),'Start over')));
  body.append(...(ball?[button('Who plays',()=>classic.setup())]:[button('Rules',()=>classic.rules()),button('Who plays',()=>classic.setup())]));
  body.append(button('Other arcade & classic games',()=>classic.others()),button('List of games',ball?()=>confirmAction('Leave this game?','The score is not kept.',()=>{classic.leave();showStep('cards');},'List of games'):()=>{closeSheet();classic.leave();showStep('cards');}));
  if(classic.phones())body.append(share());
  return;
 }
 if(!follow&&inMystery){
  if(mystery.inCase()){
   body.append(first('Start this case over',()=>confirmAction('Start this case over?','You go back to the opening of the case.',()=>mystery.restart(),'Start over')));
   body.append(button('Rules',()=>mystery.rules()));
   body.append(button('Other cases',()=>confirmAction('Leave this case?','Your place in the case is not kept.',()=>mystery.cases(),'Other cases')));
   body.append(button('List of games',()=>confirmAction('Leave this case?','Your place in the case is not kept.',()=>{mystery.quit();showStep('cards');},'List of games')));
  }else body.append(first('List of games',()=>{closeSheet();mystery.quit();showStep('cards');}));
  return;
 }
 if(!follow&&!$('brain-view').hidden){
  // Brain gym. In a puzzle: this puzzle first, then the ways around the level, then the way out. Every row does something here.
  const list=()=>{closeSheet();brain.quit();showStep('cards');},level=brain.level();
  if(brain.inPuzzle()){
   body.append(first('Start this puzzle over',()=>{closeSheet();brain.again();}),button('Skip this puzzle',()=>{closeSheet();brain.skip();}));
   body.append(button(`All puzzles on ${level}`,()=>brain.puzzles()),button('Other levels',()=>{closeSheet();brain.levels();}),button('Rules',()=>brain.rules()));
   body.append(button(`Start ${level} over`,()=>confirmAction(`Start ${level} over?`,`Every puzzle on ${level} comes back as new, also the ones you solved.`,()=>brain.restartLevel(),'Start over')));
   body.append(button('List of games',list));
  }else{
   body.append(first('List of games',list),button(`All puzzles on ${level}`,()=>brain.puzzles()),button('Rules',()=>brain.rules()));
   body.append(button('Start Brain gym over',()=>confirmAction('Start Brain gym over?','Every puzzle on all three levels comes back as new, also the ones you solved.',()=>brain.forget(),'Start over')));
  }
  return;
 }
 if(!follow&&inCards){
  body.append(first('Start over',()=>confirmAction('Start over?','The cards are shuffled again and the game begins from the first card.',startOver,'Start over')));
  if(entry){
  body.append(button(entry.card.category==='riddles'?(entry.follow?'Back to the riddle':'Show the answer'):entry.follow?'Back to the question':'Go a little deeper',deeper));
  body.append(button('Change categories',openCategories));
  const prev=button('Previous card',()=>{previousCard(data.game);delete data.game.history[data.game.view].step;data.game.undo=null;resetTimer();closeSheet();renderGame();persist();});prev.disabled=data.game.view<=0;body.append(prev);
  }
  body.append(button('List of games',()=>confirmAction('Leave this game?','You can pick another game. This one is kept until you press Begin.',()=>{showSetup();showStep('cards');},'List of games')));
  body.append(share(),button('Settings',openSettings));return;
 }
 // The front page and the list of games: nothing is being played, so there is nothing to start over.
 if(!follow){if(data.game)body.append(share());body.append(button('Settings',openSettings),install());return;}
 // A phone that follows another phone's cards keeps the rows it had.
 body.append(button('New game',()=>{if(data.game)confirmAction('A new game?','You can adjust the players and cards. Your current game is kept until you press Begin.',showSetup,'Choose game');else showSetup();},'menu-action menu-new'));
 if(ball)body.append(button('Other games',()=>classic.others()),leaveBall());
 if(entry&& !$('game-view').hidden){
  body.append(button(entry.card.category==='riddles'?(entry.follow?'Back to the riddle':'Show the answer'):entry.follow?'Back to the question':'Go a little deeper',deeper));
  body.append(button('Change categories',openCategories));
  const prev=button('Previous card',()=>{previousCard(data.game);delete data.game.history[data.game.view].step;data.game.undo=null;resetTimer();closeSheet();renderGame();persist();});prev.disabled=data.game.view<=0;body.append(prev);
 }
 if(data.game||classicShown())body.append(button(data.share?`Sharing · code ${data.share.code}`:'Play on several phones',()=>classicShown()?classic.code():openShare()));
 body.append(button('Settings',openSettings));
}
$('menu-button').onclick=openMenu;$('sheet-close').onclick=closeSheet;
$('sheet').addEventListener('click',e=>{if(e.target===$('sheet')){const rect=$('sheet').getBoundingClientRect();if(e.clientY<rect.top||e.clientX<rect.left||e.clientX>rect.right)closeSheet();}});
function openSettings(){
 const body=sheet('Make it yours');
 for(const [key,label] of [['large','Larger lettering'],['chime','Timer sound']]){
  const row=document.createElement('div');row.className='option-row';const labelEl=document.createElement('label');labelEl.textContent=label;labelEl.htmlFor='setting-'+key;
  const input=document.createElement('input');input.type='checkbox';input.className='switch';input.id='setting-'+key;input.setAttribute('role','switch');input.checked=!!data.settings[key];
  input.onchange=()=>{data.settings[key]=input.checked;if(draft)draft[key]=input.checked;persist();fitQuestion();};row.append(labelEl,input);body.append(row);
 }
 const presets=[0,30,60,120,180],playing=()=>!!data.game&&!$('game-view').hidden,current=()=>playing()?data.game.settings.answerSeconds:data.settings.answerSeconds;
 let custom=!presets.includes(current());
 const grid=document.createElement('div');grid.className='time-options';grid.id='setting-time';
 const customRow=document.createElement('label');customRow.className='custom-time';customRow.textContent='Minutes ';
 const minutes=document.createElement('input');minutes.type='number';minutes.id='setting-minutes';minutes.min='0';minutes.max='30';minutes.step='0.25';minutes.inputMode='decimal';minutes.value=String(current()/60||3);customRow.append(minutes);
 const paint=()=>{for(const b of grid.children)b.setAttribute('aria-pressed',String(custom?b.dataset.seconds==='custom':Number(b.dataset.seconds)===current()));customRow.hidden=!custom;};
 const apply=seconds=>{
  data.settings.answerSeconds=seconds;if(draft)draft.answerSeconds=seconds;customTime=!presets.includes(seconds);
  if(playing()){data.game.settings.answerSeconds=seconds;const timer=data.game.timer;if(currentCard(data.game)&&(!timer||timer.state==='idle'))resetTimer();}
  persist();if($('game-view').hidden)renderSetup();else{updateTimer();renderControls();}
 };
 for(const [seconds,label] of [[0,'Untimed'],[30,'30 sec'],[60,'1 min'],[120,'2 min'],[180,'3 min'],['custom','Custom']]){
  const b=button(label,()=>{custom=seconds==='custom';if(custom){minutes.value=String(current()/60||3);paint();minutes.focus();}else{apply(seconds);paint();}},'');
  b.dataset.seconds=String(seconds);grid.append(b);
 }
 const timeNote=document.createElement('p');timeNote.className='form-error';timeNote.hidden=true;timeNote.textContent='Type 0 for Untimed, or a time from 0.25 (15 seconds) to 30 minutes.';
 minutes.addEventListener('input',()=>{const seconds=Math.round(Number(minutes.value)*60),ok=minutes.value!==''&&Number.isFinite(seconds)&&(seconds===0||(seconds>=15&&seconds<=1800));timeNote.hidden=ok;if(ok)apply(seconds);});
 body.append(subhead('Time to answer'),grid,customRow,timeNote,copy('The new time counts from the next card. A timer that is already running keeps its time.'));
 paint();
 body.append(copy('Guess my answer can be selected when you start a new game.'));
 const made=copy('Made by '),site=document.createElement('a');made.className='copy credit';site.href='https://unfunded.ai/';site.target='_blank';site.rel='noopener';site.textContent='unfunded.ai';made.append(site);body.append(made);   // only here in Settings, never on a card or the first screen
}
function exportBackup(){
 persist();
 const blob=new Blob([JSON.stringify({...data,share:undefined},null,2)],{type:'application/json'});
 const url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download=`between-us-backup-${new Date().toISOString().slice(0,10)}.json`;
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);
 toast('Your backup holds this game.');
}
function importBackup(){
 const input=document.createElement('input');input.type='file';input.accept='.json,application/json';
 input.onchange=async()=>{
  const file=input.files?.[0];if(!file)return;
  try{
   if(file.size>2500000)throw Error('That backup is too large to restore.');
   const restored=parseBackup(await file.text());
   confirmAction('Restore this backup?','This replaces the current game on this device. Back up the current game first if you want to keep it. This replacement cannot be undone.',()=>{
    data=restored;persist();if(data.game)renderGame();else showSetup();toast('Your backup has been restored.');
   },'Restore');
  }catch(error){toast(error.message);}
 };
 input.click();
}
function openLibrary(kind){
 const body=sheet(kind==='own'?'Your own cards':'Saved questions');
 if(kind==='own')body.append(button('Add a question',()=>editCard()));
 if(!data[kind].length)body.append(copy(kind==='own'?'Write something you’ve always wanted to ask. Your cards join the next game in their chosen category.':'Save a question from the menu while you’re playing. You can come back to it here.'));
 const list=document.createElement('div');list.className='card-list';
 for(const card of data[kind]){
  const b=button('',()=>showLibraryCard(card,kind),'library-card');const label=document.createElement('small');label.textContent=categoryName(card.category);b.append(label,document.createTextNode(fillName(card.q)));list.append(b);
 }body.append(list);
}
function showLibraryCard(card,kind){
 const body=sheet(categoryName(card.category));const p=document.createElement('p');p.className='library-card';p.textContent=fillName(card.q);body.append(p);
 if(card.follow)body.append(copy(fillName(card.follow)));
 if(kind==='own')body.append(button('Edit question',()=>editCard(card)));
 body.append(button(kind==='own'?'Remove this card':'Remove from saved',()=>{
  confirmAction(kind==='own'?'Remove this card?':'Remove saved question?',`“${fillName(card.q)}” ${kind==='own'?'This removes your personal card from future games. The current game keeps its copy. This cannot be undone.':'You can save it again when it appears in a game.'}`,()=>{data[kind]=data[kind].filter(c=>c.id!==card.id);persist();openLibrary(kind);},'Remove');
 }));
 body.append(button('Back to questions',()=>openLibrary(kind)));
}
function editCard(existing){
 const body=sheet(existing?'Edit your card':'Your question'),form=document.createElement('form');
 function field(label,id,tag,value){const wrap=document.createElement('label');wrap.className='field';wrap.textContent=label;const input=document.createElement(tag);input.id=id;input.value=value||'';wrap.append(input);form.append(wrap);return input;}
 const q=field('Question','own-question','textarea',existing?.q);q.required=true;q.maxLength=230;
 const follow=field('Follow-up (optional)','own-follow','textarea',existing?.follow);follow.maxLength=180;
 const category=field('Category','own-category','select');for(const c of CATEGORIES){const option=document.createElement('option');option.value=c.id;option.textContent=c.label;category.append(option);}category.value=existing?.category||'memories';
 const error=document.createElement('p');error.className='form-error';error.setAttribute('role','alert');form.append(error);
 const save=button('Save card',()=>{},'primary');save.type='submit';form.append(save);
 form.onsubmit=e=>{
  e.preventDefault();if(!q.value.trim()){error.textContent='Write a question first.';q.focus();return;}
  const card={id:existing?.id||`own-${crypto.randomUUID()}`,category:category.value,q:q.value.trim(),follow:follow.value.trim()||'What makes that important to you?',own:true};
  if(existing)data.own=data.own.map(c=>c.id===existing.id?card:c);else data.own.push(card);
  persist();openLibrary('own');
 };body.append(form);q.focus();
}
function offlineLabel(){return;
 $('offline-status').textContent=offlineReady?(navigator.onLine?'Ready to play offline':'Playing offline'):(navigator.onLine?'Preparing offline play…':'Connect once to prepare offline play');$('offline-status').hidden=offlineReady&&navigator.onLine;
}
function openOffline(){
 const body=sheet('Always at hand');
 const installed=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
 body.append(subhead(offlineReady?'Plays without Internet':'Open it online once'));
 body.append(copy(offlineReady?'The game and full question deck are saved on this device for offline play.':'Open the game online once. When the line about preparing offline play on the front page has gone, you can disconnect.'));
 body.append(subhead(installed?'Installed as an app':'Install as an app'));
 body.append(copy(installed?'This copy lives on this phone and opens from its icon. On another iPhone, open this page, then:':'On your iPhone, open this page, then:'));
 // One bullet for each browser, in the order of the steps.
 const ways=document.createElement('ul');ways.className='copy steps';
 for(const [browser,steps] of [['Safari','tap ··· at the bottom, then Share. Scroll down, choose Add to Home Screen, then Add.'],['Chrome','tap the Share button in the address bar. Choose Add to Home Screen, then Add.'],['Firefox','open the menu and choose Share. Then choose Add to Home Screen.']]){
  const li=document.createElement('li'),name=document.createElement('strong');name.textContent=browser+': ';li.append(name,steps);ways.append(li);
 }
 body.append(ways);
 if(!installed)body.append(copy('Then open Between Us from its new icon once while online. That prepares the installed copy.'));
 body.append(subhead('Private to this phone'));
 body.append(copy('Your game stays in this '+(installed?'app':'browser')+' on this device. It is not sent to a server. Clearing this app’s website data removes it.'));
 if(!offlineReady)body.append(button('Check offline readiness',()=>{prepareOffline();closeSheet();}));
}
$('offline-status').onclick=openOffline;
// Opening More options brings its switches fully into view.
document.querySelector('.more-options').addEventListener('toggle',e=>{if(e.target.open)requestAnimationFrame(()=>e.target.scrollIntoView({behavior:'smooth',block:'nearest'}));});
async function prepareOffline(){return;
 if(!('serviceWorker' in navigator)){$('offline-status').textContent='Offline storage is unavailable in this browser';return;}
 try{
  await navigator.serviceWorker.register('./sw.js');
  const reg=await navigator.serviceWorker.ready;
  const channel=new MessageChannel();
  channel.port1.onmessage=e=>{offlineReady=e.data?.ready===true;offlineLabel();};
  (navigator.serviceWorker.controller||reg.active)?.postMessage({type:'OFFLINE_STATUS'},[channel.port2]);
 }catch{$('offline-status').textContent='Offline setup needs a connection. Tap to retry.';}
}
window.addEventListener('online',()=>{offlineLabel();prepareOffline();});window.addEventListener('offline',offlineLabel);
// When a newer version of the game takes over, show it straight away, unless a card is on screen.
const hadWorker=!!navigator.serviceWorker?.controller;
navigator.serviceWorker?.addEventListener('controllerchange',()=>{if(hadWorker&&$('game-view').hidden&&!classicShown()&&$('mystery-view').hidden&&$('brain-view').hidden){location.reload();return;}prepareOffline();});

document.addEventListener('pointerdown',e=>{const b=e.target.closest?.('.primary');if(!b)return;b.classList.add('pressed');setTimeout(()=>b.classList.remove('pressed'),260);});
// One opening is enough for a new version. While the opening card shows, the game asks the server which version is live. If that
// is newer than the one this phone is showing, the card waits and says so, the new version is saved, and the page shows it by
// itself. The offline worker answers from the newest version saved whole (see sw.js), so nothing waits for the phone to swap workers.
const served=()=>new Promise(done=>{
 const worker=navigator.serviceWorker?.controller;if(!worker){done('');return;}
 const channel=new MessageChannel();channel.port1.onmessage=e=>done(e.data?.version||'');
 worker.postMessage({type:'OFFLINE_STATUS'},[channel.port2]);setTimeout(()=>done(''),2000);
});
async function newerVersion(){
 if(!navigator.serviceWorker?.controller||!navigator.onLine)return '';
 try{
  const have=served(),stop=new AbortController(),timer=setTimeout(()=>stop.abort(),2500);
  const text=await fetch('./sw.js',{cache:'no-store',signal:stop.signal}).then(r=>r.ok?r.text():'');clearTimeout(timer);
  const live=(text.match(/between-us-[0-9a-f]{12}/)||[])[0],mine=await have;
  return live&&mine&&live!==mine?live:'';
 }catch{return '';}
}
const versionCheck=newerVersion();let updateWait=null;
versionCheck.then(live=>{
 if(!live)return;
 const hint=document.querySelector('.cover-hint');hint.textContent='Getting the new version…';
 navigator.serviceWorker.getRegistration().then(reg=>reg?.update()).catch(()=>{});
 const watch=setInterval(async()=>{if(await served()===live){clearInterval(watch);location.reload();}},400);
 updateWait=new Promise(done=>setTimeout(()=>{clearInterval(watch);updateWait=null;hint.textContent='Tap the card';done();},30000));
});
let leavingCover=false;
$('cover').onclick=async()=>{
 if(leavingCover)return;leavingCover=true;
 if(await versionCheck&&updateWait)await updateWait;
 await liftCover($('cover'),document.querySelector('.cover-hint'));
 $('app').classList.remove('covering');fitQuestion();
 let code=null;try{code=sessionStorage.getItem(FOLLOW_KEY);}catch{}
 if(code)joinRoom(code).then(result=>{if(result!==true)try{sessionStorage.removeItem(FOLLOW_KEY);}catch{}});
};

// iPhone Home Screen quirk: after the keyboard closes the screen can stay short and leave a dead strip at the bottom. Measure again.
const installedApp=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
let tallest=innerHeight;addEventListener('resize',()=>{tallest=Math.max(tallest,innerHeight);});
function healHeight(){
 if(!installedApp||tallest-innerHeight<=4)return;
 const active=document.activeElement;if(active&&/^(INPUT|TEXTAREA)$/.test(active.tagName))return;
 const app=$('app'),view=$('setup-view'),top=view.scrollTop;
 app.style.display='none';void app.offsetHeight;app.style.display='';view.scrollTop=top;
}
addEventListener('focusout',e=>{if(/^(INPUT|TEXTAREA)$/.test(e.target.tagName))setTimeout(healHeight,140);});
// Every opening starts from the defaults: two players, nothing chosen, 1 minute, all options as shipped. Nothing carries over from an earlier session.
// That includes playing on several phones: a code from an earlier opening is switched off, here and on the server.
if(data.share){const room=data.share;data.share=null;stopRoom(room);}
// The card game from an earlier opening is let go too. Closing the app and opening it again is a clean start: no Resume link.
data.game=null;
data.settings=structuredClone(defaults);persist();showSetup();$('begin').disabled=true;
// unfunded.ai counts openings: the game asks for one empty address, and nothing about you or your game is in it. A copy anywhere else counts nothing.
try{if(self===top&&/(^|\.)unfunded\.ai$/.test(location.hostname))new Image().src='/opened/between-us';}catch{}
try{
 catalog=(await import('./catalog.js')).default;
 const latest=new Map(catalog.map(c=>[c.id,c])),fresh=c=>latest.has(c?.id)?{...c,q:latest.get(c.id).q,follow:latest.get(c.id).follow}:c;
 if(data.game?.deck)data.game.deck=data.game.deck.map(fresh);
 if(Array.isArray(data.saved))data.saved=data.saved.map(fresh);
 $('begin').disabled=false;
 prepareOffline();
}catch{
 $('setup-error').textContent='The question deck could not load. Connect to the internet and reopen the game.';$('setup-error').hidden=false;
}
