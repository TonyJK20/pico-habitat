// The meadow and character are drawn on a small canvas, then scaled as pixel art.
const palette = {
  x: "#474439", g: "#668b50", l: "#a7ca69", d: "#456f4e", r: "#da7065",
  p: "#ef9a84", w: "#fff5d5", y: "#f6c76f", o: "#c88657", b: "#82a6ac",
  k: "#4d5354", a: "#e5ab73", h: "#ffe2ab"
};
const icons = {
  sprout: [".......xx..xxx","..xxxx.xlxxllx","..xlllgxllllx","...xllgxgggx","....xxlgxx","......xgx",".......gx","....xxxgxxx","...xhhhhhhax","..xhhhhhhhaax","..xhxhhhxhax","..xhhxwxhhax","...xahhhhaaax","....xxxxxxx"],
  berry: [".......dd..",".....ddlgd.","....dglgd..","...xxxgxxx.","..xrrpprrrx",".xrpwprrprrx",".xrpprrrrprx","..xrrprprrx","...xrrrprx.","....xrrrx..",".....xxx..."],
  heart: ["..xxx..xxx..",".xpppxxrrrx.","xpwppprrrrrx","xpppprrrrrrx",".xpprrrrrrx.","..xprrrrrx..","...xrrrrx...","....xrrx....",".....xx....."],
  moon: [".....xxxx..","...xxyyyx..","..xyyyyx...",".xyywyx....","xyywyxx....","xyyyyx.....","xyyyyxx....",".xyyyyyxx.x","..xyyyyyyyx","...xxyyyxx.",".....xxx..."],
  sun: [".....y.....",".y...y...y.","..y.xxx.y..","...xyyyx...","..xywwyyx..","yyxywyyyxyy","..xyyyyyx..","...xyyyx...","..y.xxx.y..",".y...y...y.",".....y....."],
  book: ["..xxxxxxxxxx.","..xggggggglx.","..xgwwwwgglx.","..xggggggglx.","..xgwwgggglx.","..xggggggglx.","..xggggggglx.","..xggggggglx.","..xggggggglx.","..xxxxxxxxxx.","..xwwwwwwwwx.","...xxxxxxxxx."],
  pencil: ["........xx..",".......xppx.","......xypppx",".....xyyypx.","....xyyyyx..","...xyyyyx...","..xyyyyx....",".xwyyyx.....",".xwwwx......",".xxxx......."],
  note: ["....xxx.....","...xpppx....","...xppx.....","...xxx......","..xpx.......",".xpx........","xxx.........","xpx.........","xx.........."],
  quiet: ["....xxx.....","...xpppx....","...xxx......","..xxx.......",".xxxxx......","xxx.xxx.....","....xxx.....",".....xx....."],
  map: ["..xxx...xxx..",".xwwwxxxwwhx.","xwhwwwywhhhx","xwhwwywhlhhx","xwlwywwlglhx","xwwywwwwghhx","xwywwxxwhhhx",".xxxx..xxxx."],
  chip: ["...k.k.k.k...","..xxxxxxxxx..",".xdddddddddx.","kxdlgggggldxk",".xdgxxxxxgdx.","kxdgxbbbxgdxk",".xdgxbbbxgdx.","kxdgxbbbxgdxk",".xdgxxxxxgdx.","kxdlgggggldxk",".xdddddddddx.","..xxxxxxxxx..","...k.k.k.k..."]
};

function stamp(ctx, rows, left, top, scale = 1, colors = palette) {
  rows.forEach((row, y) => [...row].forEach((pixel, x) => {
    if (!colors[pixel]) return;
    ctx.fillStyle = colors[pixel];
    ctx.fillRect(left + x * scale, top + y * scale, scale, scale);
  }));
}

function paintIcon(canvas, name) {
  const ctx = canvas.getContext("2d");
  const rows = icons[name] || treasures[name];
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  stamp(ctx, rows, Math.floor((16 - Math.max(...rows.map(r => r.length))) / 2),
        Math.floor((16 - rows.length) / 2));
}
document.querySelectorAll("[data-icon]").forEach(c => paintIcon(c, c.dataset.icon));

const habitat = document.querySelector("#habitat");
const art = habitat.getContext("2d");
let W = habitat.width, H = habitat.height;
let skyExtension = 0;
const petSprite = [
  ".....xxx........xxx.....",
  "....xhhax......xahhx....",
  "....xhphxxxxxxxxhphx....",
  "....xahhhhhhhhhhhhax....",
  "....xhhhhhhhhhhhhhax....",
  "...xhhhhhhhhhhhhhhhax...",
  "..xhhhhhhhhhhhhhhhhhaax..",
  "..xhhhhhhhhhhhhhhhhhaax..",
  ".xhhhhhhhhhhhhhhhhhhhaax.",
  ".xhhhhhhhhhhhhhhhhhhhaax.",
  ".xhhhhhhhhhhhhhhhhhhhaax.",
  ".xhhhpphhhhhhhhhhpphhaax.",
  ".xhhhhhhhhhhhhhhhhhhhaax.",
  "xahhhhhhhwwwwwwhhhhhhaaax",
  "xahhahhhwwwwwwwwhhahhaaax",
  ".xaaxhhwwwwwwwwwwhhxaax.",
  "..xxahhwwwwwwwwwwhaaxx..",
  "...xahhhwwwwwwwwhhaax...",
  "....xaaaahhhhhhaaaax....",
  "....xahhaxxxxxahhhax....",
  ".....xxxx.....xxxxx....."
];
let scenePet = null;
let world = {};
let mac = {};
const floating = new URLSearchParams(location.search).has("desktop");
document.documentElement.classList.toggle("desktop", floating);
let holdsPet = true;
let linkPhase = "waiting_for_usb";
let desktopPlaced = false;
let restPet = null;
let entryLine = "I jumped into the meadow!";
let presenceSettled = false;
let presenceHolder = floating ? "desktop" : "dashboard";
let pose = "";
let poseUntil = 0;
const fur = {
  grove: {...palette, a:"#a2aa69", h:"#e4e3a5", w:"#fff5ce"},
  tide: {...palette, a:"#80afb2", h:"#b4ddd0", w:"#e7f6df"}
};
let reaction = "";
let reactionEnd = 0;

// Coordinates are the spot on the grass directly between Pico's feet.
const walk = {
  x: W / 2, y: 124, targetX: W - 65, targetY: 116,
  facing: 1, distance: 0, pause: 0
};
const steppingSprites = [
  petSprite.slice(0, -2).concat("...xahhaxxxxxxahhhax....", "....xxxx.......xxxx....."),
  petSprite.slice(0, -2).concat("....xahhaxxxxxahhhax....", ".....xxx......xxxxx.....")
];
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const speech = document.querySelector("#mood");
let previousFrame = performance.now();

function roamLimits() {
  if (!floating) {
    return {minX: 50, maxX: Math.max(51, W - 50), minY: 110, maxY: Math.max(111, H - skyExtension - 10)};
  }
  return {minX: 46, maxX: Math.max(47, W - 46), minY: 72, maxY: Math.max(73, H - 18)};
}
function clampWalk(x, y) {
  const bounds = roamLimits();
  return {
    x: Math.max(bounds.minX, Math.min(bounds.maxX, x)),
    y: Math.max(bounds.minY, Math.min(bounds.maxY, y))
  };
}
function randomRoamTarget() {
  const bounds = roamLimits();
  return {
    x: bounds.minX + Math.random() * (bounds.maxX - bounds.minX),
    y: bounds.minY + Math.random() * (bounds.maxY - bounds.minY)
  };
}
function clientToWalk(clientX, clientY) {
  const box = habitat.getBoundingClientRect();
  return clampWalk(
    (clientX - box.left) / box.width * W,
    (clientY - box.top) / box.height * H - skyExtension
  );
}
function placePico(clientX, clientY) {
  const spot = clientToWalk(clientX, clientY);
  walk.x = spot.x;
  walk.y = spot.y;
  walk.targetX = spot.x;
  walk.targetY = spot.y;
  walk.pause = 0.6;
  meadow.activity = "wander";
}
function summonPico(cssX, cssY) {
  if (!holdsPet || !scenePet) return;
  placePico(cssX, cssY);
  meadow.excitedUntil = meadow.time + 1.3;
  appearDesktop();
  say("Pop!", 1.2);
}
let entryPending = false;
function jumpIntoMeadow(line) {
  entryPending = true;
  if (line) entryLine = line;
}
function playEntry() {
  entryPending = false;
  meadow.activity = "wander";
  meadow.item = null;
  meadow.nextOuting = meadow.time + 3;
  meadow.excitedUntil = meadow.time + 1.5;
  const bounds = roamLimits();
  walk.x = bounds.minX;
  walk.y = Math.min(Math.max(bounds.minY, 120), bounds.maxY);
  walk.targetX = Math.min(bounds.maxX - 8, Math.max(bounds.minX + 8, W * 0.46));
  walk.targetY = walk.y;
  walk.pause = 0;
  say(entryLine, 3.4);
  entryLine = "I jumped into the meadow!";
  cue("hop");
}
function appearDesktop() {
  pose = "pop";
  poseUntil = meadow.time + 0.7;
  meadow.excitedUntil = Math.max(meadow.excitedUntil, meadow.time + 1.1);
  cue("hop");
}
function tuckAway() {
  meadow.activity = "rest";
  meadow.pointer = null;
  meadow.excitedUntil = 0;
  meadow.message = "";
  meadow.messageUntil = 0;
  restPet = null;
}
function wakeFromCable() {
  meadow.activity = "wander";
  const lines = typeof greetRoom === "function" && scenePet ? greetRoom(scenePet) : ["The cable's back."];
  meadow.queue = lines.slice(1);
  if (floating) {
    appearDesktop();
    say(lines[0], 2.6);
    meadow.queue = [];
  } else jumpIntoMeadow(lines[0]);
  cue("connect");
}
function vanishDesktop() {
  if (pose === "vanish" && poseUntil > meadow.time) return;
  pose = "vanish";
  poseUntil = meadow.time + 0.4;
  meadow.message = "";
  meadow.messageUntil = 0;
}
function showingPet() {
  if (document.body.classList.contains("pip-away")) return Boolean(scenePet);
  const vanishing = floating && pose === "vanish" && meadow.time <= poseUntil;
  return Boolean(scenePet) && (holdsPet || vanishing);
}
function notePresence(data) {
  const granted = Boolean(data.granted);
  presenceHolder = data.holder || presenceHolder;
  const first = !presenceSettled;
  const gained = granted && !holdsPet;
  const lost = !granted && holdsPet;
  presenceSettled = true;
  holdsPet = granted;
  if (floating && lost) vanishDesktop();
  if (!granted) {
    entryPending = false;
    return;
  }
  if (floating && (gained || first)) appearDesktop();
  if (!floating && (gained || first) && !document.hidden) jumpIntoMeadow();
}
function reportDesktopHit() {
  const bridge = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.pico;
  if (!floating || !bridge) return;
  const rect = habitat.getBoundingClientRect();
  if (linkPhase !== "connected" || !rect.width || !rect.height || !showingPet()) {
    bridge.postMessage({holds: false, away: linkPhase !== "connected", x: 0, y: 0, w: 0, h: 0});
    return;
  }
  const sx = rect.width / W;
  const sy = rect.height / H;
  bridge.postMessage({
    holds: true,
    x: (walk.x - 44) * sx,
    y: (skyExtension + walk.y - 78) * sy,
    w: 88 * sx,
    h: 90 * sy
  });
}
function moveToward(x, y, speed, seconds) {
  const bounds = roamLimits();
  const dx = Math.max(bounds.minX, Math.min(bounds.maxX, x)) - walk.x;
  const dy = Math.max(bounds.minY, Math.min(bounds.maxY, y)) - walk.y;
  const remaining = Math.hypot(dx, dy);
  if (remaining < 0.2) return false;
  const step = reducedMotion.matches ? remaining : Math.min(remaining, speed * seconds);
  if (step > 0) {
    walk.x += dx / remaining * step;
    walk.y += dy / remaining * step;
    if (Math.abs(dx) > 0.1) walk.facing = dx >= 0 ? 1 : -1;
    walk.distance += step;
  }
  return step < remaining;
}
function wander(seconds) {
  if (reducedMotion.matches) return false;
  if (walk.pause > 0) {
    walk.pause -= seconds;
    return false;
  }
  if (!moveToward(walk.targetX, walk.targetY, floating ? 42 : 25, seconds)) {
    walk.pause = 0.7 + Math.random() * 1.2;
    if (floating) {
      const spot = randomRoamTarget();
      walk.targetX = spot.x;
      walk.targetY = spot.y;
    } else {
      const margin = 50 + Math.random() * Math.min(48, (W / 2 - 50) * 0.6);
      walk.targetX = walk.x > W / 2 ? margin : W - margin;
      walk.targetY = 113 + Math.random() * 22;
    }
    return false;
  }
  return true;
}

function rect(color, x, y, width, height) {
  art.fillStyle = color;
  art.fillRect(Math.floor(x), Math.floor(y), width, height);
}
function hill(color, base, amplitude, phase, wavelength, step) {
  for (let x = 0; x < W; x += step) {
    const y = base + amplitude * Math.sin(x / wavelength + phase) +
              amplitude * 0.27 * Math.sin(x / 11 + phase);
    rect(color, x, y, step, H - Math.floor(y));
  }
}
function cloud(x, y, shade, light) {
  rect(shade,x,y+4,34,5); rect(light,x+3,y+2,29,5);
  rect(light,x+9,y-2,14,7); rect(light,x+12,y-4,8,3);
}
function pine(x, y, height, shade, light) {
  rect(shade, x-1,y-height,3,height);
  for (let i=1;i<=5;i++) {
    const half = Math.round(i*height/24);
    const top = y-height+Math.floor(i*height/8);
    rect(shade,x-half,top,half*2+1,Math.ceil(height/8));
    rect(light,x-half,top,half,Math.max(2,Math.floor(height/13)));
  }
}
function flower(x,y,color) {
  rect("#548857",x,y,1,4); rect("#548857",x+1,y+2,2,1);
  rect(color,x-2,y-2,5,2); rect(color,x-1,y-3,3,4); rect("#dfa457",x,y-2,1,1);
}
function landscape(t, night) {
  const sky = night ? ["#445b78","#566e88","#698494"] : ["#9bd6cd","#b4e4ce","#ceedcf"];
  rect(sky[0],0,-skyExtension,W,H); rect(sky[1],0,27,W,26); rect(sky[2],0,53,W,45);
  const orb = night ? "#fbebbf" : "#ffedae";
  const sunX = Math.round(W * 0.77);
  rect(orb,sunX,12,14,20); rect(orb,sunX-3,15,20,14);
  if (night) {
    rect(sky[0],sunX-2,11,12,15);
    for(let i=0;i<24;i++) rect("#dee8be",(i*79+13)%W,(i*29+2)%(43+skyExtension)-skyExtension,1,1);
  }
  for(const [x,y] of [[12,15],[89,37],[179,22],[246,47]]) {
    cloud((x * W / 288 + Math.floor(t/2)) % (W+38)-18, y - Math.round(skyExtension / 2),
          night ? "#748991":"#cce8d7", night ? "#8c9eab":"#eff6dc");
  }
  hill(night?"#647f83":"#9bc7a8",66,13,1.7,39,4);
  hill(night?"#536d74":"#87b99b",75,12,0,29,3);
  for(let i=0;i<Math.ceil(W/10)+1;i++) {
    const x=i*10-4;
    pine(x,92+Math.round(6*Math.sin(x/31)),10+(i*13)%18,
         night?"#526d72":"#81ad8f",night?"#5a7978":"#8cb996");
  }
  hill(night?"#516f69":"#87b77b",88,7,2.4,39,4);
  hill(night?"#698774":"#abd48d",98,7,.6,45,3);
  // A winding footpath narrows as it climbs into the meadow.
  const groundBottom = H - skyExtension;
  for(let y=94;y<groundBottom;y+=2) {
    const u=(y-94)/58;
    const x=W*0.64-42*Math.sin(u*3.5)-31*u;
    rect(night?"#8c967b":"#e6d49b",x,y,3+Math.round(51*u),2);
  }
  for(let i=0;i<230;i++) {
    const x=(i*113+7)%W, y=101+(i*47+Math.floor(i/7))%(groundBottom-100);
    rect(i%3===0 ? (night?"#55776a":"#86b477") : (night?"#8ca183":"#c5dd96"), x,y,2+i%4,1);
  }
  for (const [x,y,h] of [[4,111,63],[20,105,45],[-7,112,70],[W-17,104,47],[W-2,110,69]])
    pine(x,y,h,night?"#405f5e":"#568971",night?"#57766c":"#70a07b");
  for (const [x,y] of [[18,123],[31,119],[43,134],[55,129],[68,141],[205,127],[216,139],[244,118],[252,136],[269,134],[90,110],[190,105]]) {
    flower(Math.round(x * W / 288),y,x%2?"#f5e8bc":"#efa190");
  }
  // Leaf clusters in the foreground frame the clearing.
  for (let i=0;i<40;i++) {
    const x=(i*41)%W;
    if(x>W*0.25 && x<W*0.78) continue;
    const y=groundBottom-9+(i*17)%12;
    rect(night?"#486b5d":"#609665",x,y,7,9);
    rect(night?"#577a65":"#7cad70",x+2,y-3,3,6);
  }
}
function drawPet(t, mood, level, walking) {
  const stepFrame = Math.floor(walk.distance / 5) % 2;
  const jumping = !reducedMotion.matches && (meadow.time < meadow.excitedUntil || meadow.activity === "chase");
  const bob = jumping && mood !== "sleep" ? Math.round(10 * Math.abs(Math.sin(t * 5))) : walking ? stepFrame * 2 :
    mood==="pet" ? Math.round(Math.abs(Math.sin(t*7))*4) : Math.floor(t*1.4)%2;
  const scale = 3, left = -37, top = -63 - bob + (mood === "sleep" ? 4 : 0);
  let hop = 0;
  if (pose === "vanish" && poseUntil > meadow.time) hop = (1 - (poseUntil - meadow.time) / 0.4) ** 2 * 36;
  else if (pose === "pop" && poseUntil > meadow.time) hop = (poseUntil - meadow.time) / 0.7 * 24;
  art.save();
  art.translate(Math.round(walk.x), Math.round(walk.y - hop));
  art.scale(walk.facing, 1);
  rect("#84a675",-28,-3,56,3); rect("#84a675",-22,0,45,2);
  const path = level >= 2 ? world.branch : "";
  stamp(art,walking ? steppingSprites[stepFrame] : petSprite,left,top,scale,fur[path] || palette);
  const dot=(color,x,y,w=1,h=1)=>rect(color,left+x*scale,top+y*scale,w*scale,h*scale);
  const ink="#474439";
  for (const x of walking ? [8,16] : [7,15]) {
    if(mood==="sleep" || Math.floor(t*6)%27===0) dot(ink,x,10,2);
    else if(mood==="pet" || meadow.time < meadow.excitedUntil){dot(ink,x,9,2);dot(ink,x-1,10);dot(ink,x+2,10);}
    else {dot(ink,x,8,2,3);dot("#fff5d5",x,8);}
  }
  dot("#ba8360",11,10,2);
  if(mood==="feed"){dot(ink,11,12,2,2);dot("#e99c8b",11,13,2);}
  else if(mood==="hungry"){dot(ink,11,12,2);dot(ink,10,13);dot(ink,13,13);}
  else {dot(ink,10,11);dot(ink,11,12,2);dot(ink,13,11);}
  dot("#4f754d",11,-2,1,4);dot("#4f754d",8,-3,3,2);dot("#88aa60",7,-4,3,2);
  if(level>=2){dot("#50794b",12,-4,3,2);dot("#98bd65",14,-5,3,2);}
  if (path === "tide") {
    stamp(art,["..bb","blbb","wwb.",".b.."],-39,top+22,3);
    stamp(art,["bb..","bblb",".bww","..b."],25,top+22,3);
  }
  if (path === "grove") {
    stamp(art,[".lg...gl.","glg.l.glg",".dglllgg.","..dgggd.."],-14,top-6,3);
  }
  if(level>=3){
    if (path === "tide") stamp(art,["...w...",".www.w.","wwbybww","..bbb.."],-11,top-21,3);
    else for (const x of [6,11,16]) {dot("#dc877f",x,-6,3,3);dot("#f6c76f",x+1,-5);}
  }
  if (world.wear === "kerchief") {dot("#a85046",5,14,14);dot("#ce7160",6,15,11);dot("#a85046",14,16,2,2);}
  if (world.wear === "pearl") {for(const x of [6,9,12,15,18]) dot("#fff8e4",x,14,2); dot("#93b6ce",12,15);}
  if (world.wear === "lantern") stamp(art,treasures.ember,13,top+39,2);
  if(mood==="pet" || meadow.time < meadow.excitedUntil) stamp(art,icons.heart,37,top+2-Math.floor(t*6)%5);
  if(mood==="feed") stamp(art,icons.berry,21,top+39,2);
  art.restore();
  // Keep the letters readable whichever way Pico was facing before the nap.
  if(mood==="sleep"){
    const y=Math.round(walk.y)+top+1-Math.floor(t*2)%4;
    const x=Math.round(walk.x) + walk.facing * 37;
    stamp(art,["wwwww","...w.","..w..",".w...","wwwww"],x,y);
    stamp(art,["www","..w",".w.","www"],x+walk.facing*9,y-6);
  }
}
function drawScene() {
  const now = performance.now();
  const seconds = Math.min((now - previousFrame) / 1000, 0.2);
  previousFrame = now;
  const t = reducedMotion.matches ? 1 : now / 1000;
  const actor = linkPhase === "connected" ? scenePet : null;
  const mood=actor?.sleeping?"sleep":(Date.now()<reactionEnd?reaction:(linkPhase==="connected"&&actor?.hunger>=70?"hungry":"idle"));
  art.setTransform(1, 0, 0, 1, 0, skyExtension);
  const hour = new Date().getHours();
  const night = hour < 6 || hour >= 20;
  if (floating) art.clearRect(0, -skyExtension, W, H);
  else {
    if (world.habitat === "shore") shoreline(t, night);
    else landscape(t,night);
    drawWorldDetails(t, night, hour);
  }
  const present = floating || !document.hidden;
  if (!actor) {
    if (speech.textContent !== "Waiting for USB…") speech.textContent = "Waiting for USB…";
    speech.style.left = "50%";
    speech.style.top = "30%";
    if (floating) reportDesktopHit();
    return;
  }
  if (present) meadow.time += seconds;
  if (pose && meadow.time > poseUntil) pose = "";
  const showing = showingPet();
  const canWalk = present && linkPhase === "connected" && (mood === "idle" || mood === "hungry");
  const walking = showing && holdsPet && canWalk && explore(seconds);
  if (!showing) {
    if (floating) {
      speech.hidden = true;
      reportDesktopHit();
    } else {
      const line = presenceHolder === "desktop" ? "Pico is on the desktop." : "Pico is in another window.";
      if (speech.textContent !== line) speech.textContent = line;
      speech.hidden = false;
      speech.style.left = "50%";
      speech.style.top = "30%";
    }
    return;
  }
  if (entryPending) playEntry();
  if (scenePet && !floating && !scenePet.sleeping) drawFinds(t);
  drawPet(t, mood, actor.level, walking);
  if (floating) reportDesktopHit();
  const line = mood === "sleep" ? "Zzz…" : Date.now() < reactionEnd ? motionText[reaction] :
    meadow.time < meadow.messageUntil ? meadow.message : mood === "hungry" ? "I could eat a berry the size of me." : "";
  if (speech.textContent !== line) speech.textContent = line;
  speech.hidden = !line;
  const half = speech.offsetWidth / 2 + 4;
  speech.style.left = "clamp(" + half + "px, " + (100 * walk.x / W) + "%, calc(100% - " + half + "px))";
  const bubbleTop = 100 * (skyExtension + walk.y - 90) / H;
  speech.style.top = "max(32px, " + bubbleTop + "%)";
}
// Keep pixels square as the habitat changes shape. Narrow screens get more
// sky and foreground; wide screens extend the meadow on either side.
function fitMeadow() {
  const bounds = habitat.getBoundingClientRect();
  if (!bounds.width || !bounds.height) return;
  const mini = document.body.classList.contains("pip-away");
  const scale = floating ? 2 : Math.min(bounds.height / 152, bounds.width / 144);
  const oldWidth = W || 1;
  const oldHeight = H || 1;
  W = habitat.width = Math.max(1, Math.round(bounds.width / scale));
  H = habitat.height = Math.max(1, Math.round(bounds.height / scale));
  skyExtension = floating || mini ? 0 : Math.round(Math.max(0, H - 152) * 0.55);
  const fitX = x => Math.max(50, Math.min(W - 50, x * W / oldWidth));
  const fitY = y => {
    const limits = roamLimits();
    return Math.max(limits.minY, Math.min(limits.maxY, y * H / oldHeight));
  };
  if (floating && !desktopPlaced && W > 80 && H > 80) {
    desktopPlaced = true;
    walk.x = W / 2;
    walk.y = H * 0.62;
    walk.targetX = walk.x;
    walk.targetY = walk.y;
  } else {
    walk.x = fitX(walk.x);
    walk.y = fitY(walk.y);
    walk.targetX = fitX(walk.targetX);
    walk.targetY = fitY(walk.targetY);
  }
  drawScene();
}
fitMeadow();
bindMeadowEvents();
new ResizeObserver(fitMeadow).observe(habitat);
setInterval(() => { if (floating || !document.hidden || document.body.classList.contains("pip-away")) drawScene(); }, 80);
