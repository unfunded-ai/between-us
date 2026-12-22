// Between Us, offline copy. Works only inside its own folder and keeps only this app's own files.
const CACHE='between-us-9d1192953fa8';
const FILES=["./", "./app.js", "./backup.js", "./brain-logic.js", "./brain-puzzles.js", "./brain.js", "./cards/beliefs.js", "./cards/challenges.js", "./cards/guess.js", "./cards/memories.js", "./cards/playful.js", "./cards/rather.js", "./cards/riddles.js", "./cards/someday.js", "./cards/us.js", "./cards/whatif.js", "./catalog.js", "./classic/arcade/brickwall.js", "./classic/arcade/invaders.js", "./classic/arcade/labyrinth.js", "./classic/arcade/pinball.js", "./classic/arcade/mazes.js", "./classic/arcade/missile.js", "./classic/arcade/rolling.js", "./classic/arcade/runner.js", "./classic/arcade/starswarm.js", "./classic/cpu.js", "./classic/games.js", "./classic/hockey.js", "./classic/tennis.js", "./classic/ui.js", "./game.js", "./icons/apple-touch-icon.png", "./icons/icon-192.png", "./icons/icon-512.png", "./icons/icon.svg", "./manifest.json", "./motion.js", "./mystery-cases.js", "./mystery.js", "./share.js", "./style.css"];
const HOME=new URL('./',self.location).pathname;
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('between-us-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
// The relay (./sync.php, always a POST) is never kept or answered here: it goes straight to the network, and without one the app says so itself.
self.addEventListener('fetch',e=>{
 const r=e.request,url=new URL(r.url);
 if(r.method!=='GET'||url.origin!==self.location.origin||!url.pathname.startsWith(HOME)||url.pathname.endsWith('/sw.js')||url.pathname.endsWith('/sync.php'))return;
 e.respondWith(caches.open(CACHE).then(async c=>{
  const kept=await c.match(r,{ignoreSearch:true});if(kept)return kept;
  // Pinball's tables are large pictures: they are saved the first time someone opens Pinball, not on the first visit.
  try{const res=await fetch(r);if(res.ok&&url.pathname.startsWith(HOME+'pinball/'))c.put(r,res.clone());return res;}catch(err){if(r.mode==='navigate'){const home=await c.match('./');if(home)return home;}throw err;}
 }));
});
// The app asks which version it is shown and whether all of it is kept (same question as in the private app).
self.addEventListener('message',e=>{if(e.data&&e.data.type==='OFFLINE_STATUS')e.waitUntil(caches.open(CACHE).then(async c=>{
 const got=await Promise.all(FILES.map(f=>c.match(f)));if(e.ports[0])e.ports[0].postMessage({ready:got.every(Boolean),version:CACHE});
}));});
