// Meadow time advances only while the connected pet is on screen. The XIAO
// owns the pet's saved stats and powered age; these activities choose scenery
// and destinations, and ask the board for a nap after Pico reaches the tree.
const meadow = {
  time: 0, activity: "wander", until: 0, nextOuting: 4, nextNap: 95,
  nextChat: 14, nextTrip: "chase", findIndex: 0, item: null,
  pointer: null, excitedUntil: 0,   message: "", messageUntil: 0, queue: [],
  lastJoke: -1, lastThought: "", returnPending: false
};
const finds = [
  {sprite: "acorn", line: "A tiny hat! Where’s the tiny head?"},
  {sprite: "pebble", line: "An egg! …Nope. Very patient rock."},
  {sprite: "mushroom", line: "An umbrella with its own legs!"}
];
const idleJokes = [
  "The grass tickled me first.", "I counted my steps. Both of them.",
  "I’m photosynthesizing. Probably.", "Do butterflies know they’re wearing capes?",
  "If anyone asks, the snail stole your berry.", "I hid an acorn. From myself. Perfect crime."
];
function say(line, duration = 3.5) {
  meadow.message = line;
  meadow.messageUntil = meadow.time + duration;
}
function shadeSpot() {
  const trunk = Math.min(44, W * 0.12);
  return {x: Math.max(50, trunk + 15), y: 117};
}
function butterfly(t) {
  return {
    x: W / 2 + (W / 2 - 44) * (0.8 * Math.sin(t * 0.42) + 0.2 * Math.sin(t * 0.91)),
    y: 67 + Math.sin(t * 1.3) * 8 + Math.cos(t * 2.9) * 3
  };
}
function resumeRoaming() {
  meadow.activity = "wander";
  meadow.item = null;
  meadow.nextOuting = meadow.time + 6 + Math.random() * 6;
}
function syncMeadow(previous, current) {
  if (!current) {
    meadow.pointer = null;
    meadow.excitedUntil = 0;
    meadow.message = "";
    reactionEnd = 0;
    return;
  }
  if (!previous || current.sleeping !== previous.sleeping) {
    resumeRoaming();
    meadow.nextNap = meadow.time + 85 + Math.random() * 25;
    if (current.sleeping) {
      // Restore the tree location when opening a sleeping pet's habitat.
      // On the desktop the pet naps wherever it already is.
      if ((!previous || world.napEnd) && !floating) Object.assign(walk, shadeSpot());
      meadow.pointer = null;
    } else if (previous) say("I dreamed I was a much taller tree.");
    else meadow.nextOuting = meadow.time + 4;
  }
}
function setPointer(event) {
  if (!scenePet || scenePet.sleeping || document.hidden) return;
  const box = habitat.getBoundingClientRect();
  if (!meadow.pointer || meadow.pointer.until < meadow.time) say("Hey! Wait for my little legs!");
  meadow.pointer = {
    x: (event.clientX - box.left) / box.width,
    y: (event.clientY - box.top) / box.height,
    until: meadow.time + 2.4
  };
}
function greeting() {
  meadow.returnPending = false;
  meadow.excitedUntil = meadow.time + 4;
  say("YOU’RE BACK! I grew this leaf for you!", 4);
}
let desktopPress = null;
function bindMeadowEvents() {
  habitat.addEventListener("pointermove", event => {
    if (desktopPress) {
      const moved = Math.hypot(event.clientX - desktopPress.x, event.clientY - desktopPress.y);
      if (moved > 5) {
        desktopPress.moved = true;
        meadow.pointer = null;
        placePico(event.clientX, event.clientY);
      }
    }
    setPointer(event);
  });
  habitat.addEventListener("pointerdown", event => {
    setPointer(event);
    if (!meadow.pointer || !scenePet || scenePet.sleeping || busy) return;
    if (floating) {
      const spot = clientToWalk(event.clientX, event.clientY);
      if (Math.abs(spot.x - walk.x) < 48 && Math.abs(spot.y - walk.y) < 74) {
        desktopPress = {x: event.clientX, y: event.clientY, moved: false};
        if (habitat.setPointerCapture) habitat.setPointerCapture(event.pointerId);
      }
      return;
    }
    const x = meadow.pointer.x * W;
    const y = meadow.pointer.y * H - skyExtension;
    if (Math.abs(x - walk.x) < 35 && y > walk.y - 66 && y < walk.y + 3) {
      meadow.excitedUntil = meadow.time + 4;
      say("Booped! I shall notify my lawyer.", 4.5);
      care("pet");
    }
  });
  window.addEventListener("pointerup", () => {
    if (!desktopPress) return;
    const press = desktopPress;
    desktopPress = null;
    if (!press.moved && scenePet && !scenePet.sleeping && !busy) {
      meadow.excitedUntil = meadow.time + 4;
      say("Booped! I shall notify my lawyer.", 4.5);
      care("pet");
    }
  });
  habitat.addEventListener("pointerleave", () => { meadow.pointer = null; });
  let awaySince = 0;
  function leave() {
    if (document.body.classList.contains("pip-away")) return;
    if (!awaySince) awaySince = Date.now();
    meadow.pointer = null;
  }
  function returnToPet() {
    if (document.hidden) return;
    if (awaySince && Date.now() - awaySince >= 5000) meadow.returnPending = true;
    awaySince = 0;
  }
  window.addEventListener("blur", leave);
  window.addEventListener("focus", returnToPet);
  document.addEventListener("visibilitychange", () => document.hidden ? leave() : returnToPet());
  // Also greet a visitor who closed the habitat and opens it again later.
  try {
    const lastVisit = Number(localStorage.getItem("pico-last-visit"));
    if (lastVisit && Date.now() - lastVisit >= 5000) meadow.returnPending = true;
  } catch { /* Tab and window greetings still work without storage. */ }
  window.addEventListener("pagehide", () => {
    leave();
    try { localStorage.setItem("pico-last-visit", String(Date.now())); } catch {}
  });
  window.addEventListener("pageshow", returnToPet);
}
function beginOuting() {
  const now = meadow.time;
  if (floating) {
    if (now >= meadow.nextNap && !world.trip) {
      meadow.activity = "tree";
      say("My eyelids have filed for a break.");
      return;
    }
    const spot = randomRoamTarget();
    meadow.activity = "chase";
    meadow.until = now + 6 + Math.random() * 4;
    meadow.roamX = spot.x;
    meadow.roamY = spot.y;
    say("Off I go!");
    return;
  }
  if (now >= meadow.nextNap && !world.trip) {
    meadow.activity = "tree";
    say("My eyelids have filed for a break.");
  } else if (meadow.nextTrip === "chase") {
    meadow.activity = "chase";
    meadow.nextTrip = "discover";
    meadow.until = now + 7;
    say("Come back, fancy moth!");
  } else {
    meadow.activity = "discover";
    meadow.nextTrip = "chase";
    meadow.item = {
      ...finds[meadow.findIndex++ % finds.length],
      fraction: walk.x < W/2 ? 0.72 : 0.28
    };
    say("Hang on. What’s that in the grass?");
  }
}
function itemX() {
  return Math.max(50, Math.min(W - 50, W * meadow.item.fraction));
}
function explore(seconds) {
  if (!holdsPet || linkPhase !== "connected") return false;
  const now = meadow.time;
  if (meadow.returnPending) greeting();
  if (now < meadow.excitedUntil) return false;
  if (desktopPress && desktopPress.moved) return false;
  if (meadow.pointer && now < meadow.pointer.until) {
    const point = meadow.pointer;
    return moveToward(point.x * W, point.y * H - skyExtension + 30, 51, seconds);
  }
  meadow.pointer = null;
  if (meadow.activity === "wander" && now >= meadow.nextOuting) beginOuting();
  switch (meadow.activity) {
    case "chase": {
      if (now >= meadow.until) {
        resumeRoaming();
        say(floating ? "I think I walked in a circle." : "It wins on a technicality. Wings.");
        return false;
      }
      if (floating) return moveToward(meadow.roamX, meadow.roamY, 46, seconds);
      const bug = butterfly(reducedMotion.matches ? 1 : now);
      return moveToward(bug.x, bug.y + 56, 44, seconds);
    }
    case "discover":
      if (moveToward(itemX(), 126, 31, seconds)) return true;
      meadow.activity = "inspect";
      meadow.until = now + 4;
      say(meadow.item.line, 4);
      if (!busy && (document.hasFocus() || floating) && scenePet.ageSeconds >= (world.nextFind || 0)) {
        care("find", meadow.item.sprite);
      }
      return false;
    case "inspect":
      if (now >= meadow.until) resumeRoaming();
      return false;
    case "tree": {
      if (floating) {
        if (!busy && holdsPet) {
          resumeRoaming();
          meadow.nextNap = now + 95;
          care("nap");
        }
        return false;
      }
      const spot = shadeSpot();
      if (moveToward(spot.x, spot.y, 25, seconds)) return true;
      if (!busy && (document.hasFocus() || floating)) {
        // Disarm before an async request. A lost acknowledgement must never
        // cause an automatic replay against a reconnected board.
        resumeRoaming();
        meadow.nextNap = now + 95;
        care("nap");
      }
      return false;
    }
    default:
      if (meadow.queue.length && now >= meadow.messageUntil) {
        say(meadow.queue.shift(), 3.6);
        meadow.nextChat = now + 10;
        return wander(seconds);
      }
      if (now >= meadow.nextChat && now >= meadow.messageUntil && !meadow.queue.length) {
        const thought = typeof think === "function" ? think(scenePet, mac) : null;
        if (thought) say(thought, 4);
        else {
          const offset = 1 + Math.floor(Math.random() * (idleJokes.length - 1));
          meadow.lastJoke = (meadow.lastJoke + offset) % idleJokes.length;
          say(idleJokes[meadow.lastJoke]);
        }
        meadow.nextChat = now + 18 + Math.random() * 14;
      }
      return wander(seconds);
  }
}

// Small sprites share the pet's original palette and integer pixel grid.
const treasures = {
  acorn: ["..xg..","xxxxx.","xooox.","xayax.",".xxx.."],
  pebble: ["..xxx..",".xbbbx.","xbwwbbx","xbbbkkx",".xxxxx."],
  mushroom: ["..xxx..",".xprpx.","xrrwrrx","xxxxxxx","..wh...","..oh..."],
  shell: ["..xxx..",".xpppx.","xwphppx","xpphppx",".xhhpx.","..xxx.."],
  ember: ["...y...",".y.yo..",".oywoy.","ooywwoo",".oyyyx.","..xxx.."]
};
function drawWorldDetails(t, night, hour) {
  const glen = world.habitat === "glen";
  if (glen) {
    rect(night?"#3b275858":"#6b568b49",0,-skyExtension,W,H);
    for(let i=0;i<7;i++){
      const x=Math.round(W*(i+0.3)/7);
      stamp(art,treasures.mushroom,x,94+(i*13)%32,i%3===0?2:1);
      const mistX=(i*69+t*1.8)%(W+48)-48;
      rect("#e9daef49",mistX,82+(i*7)%19,42,2);
    }
  }
  const trunk = Math.floor(Math.min(44, W * 0.12));
  rect(night?"#536e63":"#94ac73",trunk-14,116,35,2);
  rect("#765b46",trunk-4,60,8,57);
  rect("#a78555",trunk-2,79,2,36);
  rect("#765b46",trunk-9,73,7,4); rect("#765b46",trunk-11,67,4,8);
  rect("#765b46",trunk+2,85,8,3); rect("#765b46",trunk+8,80,3,6);
  if (world.habitat === "shore") {
    for (let i=0;i<6;i++) {
      for (const side of [-1,1]) {
        rect(night?"#46796a":"#5d9574",trunk+side*i*5-4,57+(i-2)**2,10,4);
        rect(night?"#598773":"#83ad75",trunk+side*i*4-3,51+(i-3)**2,8,4);
      }
    }
    rect("#977251",trunk-6,62,6,6); rect("#856347",trunk+1,64,5,5);
  } else {
    for (const [dx,y,w,h] of [[-20,32,42,41],[-31,43,62,24],[-25,38,54,31],[-16,27,32,19],[-9,24,19,8]])
      rect(night?"#405e59":glen?"#706382":"#52795b", trunk+dx,y,w,h);
    for (const [dx,y,w,h] of [[-28,43,25,18],[-18,33,29,24],[4,38,17,17],[-9,27,19,13],[11,47,16,12]])
      rect(night?"#4d7366":glen?"#8c7795":"#739961",trunk+dx,y,w,h);
    for (const [dx,y] of [[-22,45],[-12,35],[2,32],[13,43],[-5,54],[-16,60],[21,51]])
      rect(night?"#5b806c":glen?"#ad8da4":"#97b672",trunk+dx,y,5,2);
  }
  if (hour === 6 || hour === 7 || hour === 18 || hour === 19) rect("#f6af743b",0,-skyExtension,W,H);
  for (let i=0;i<9;i++) {
    const x=(i*53+t*(night?1:3))%W, y=83+Math.sin(i+t*0.6)*13;
    rect(night||glen?"#ffe39b":"#eee9ac",x,y,night||glen?2:1,1);
  }
  if (!night && !scenePet?.sleeping) {
    const bug=butterfly(reducedMotion.matches?1:meadow.time);
    const wing=Math.floor(t*6)%2 ? 3 : 1;
    rect("#845376",bug.x-wing-1,bug.y-2,wing,4);
    rect("#e59dbc",bug.x+1,bug.y-3,wing+1,4);
    rect("#594753",bug.x,bug.y,1,4);
  } else if (!scenePet?.sleeping) {
    const bug=butterfly(reducedMotion.matches?1:meadow.time);
    stamp(art,[".w...w.","wwp.pww",".wwxww.","...x..."],Math.round(bug.x)-3,Math.round(bug.y)-2);
  }
}
function shoreline(t, night) {
  rect(night?"#4d597e":"#b1dbdc",0,-skyExtension,W,H);
  rect(night?"#ffeace":"#ffe4aa",W*.73,12,14,17);
  rect(night?"#516f91":"#87bac6",0,56,W,53);
  rect(night?"#557b91":"#70aeb6",0,79,W,31);
  rect(night?"#9d9c94":"#e6ce9c",0,105,W,H-105);
  for(let x=0;x<W;x+=4){
    const coast=103+Math.round(Math.sin(x/25+t*.65)*3);
    rect(night?"#98b1b8":"#e3f2db",x,coast,4,3);
  }
  for(let i=0;i<33;i++) rect(night?"#91aab6":"#cbe4d9",(i*61+t*4)%W,62+(i*17)%36,4+i%7,1);
  // Tide pools collect just above the foam, with mussels on their darker rim.
  for (const fraction of [0.34,0.83]) {
    const x=Math.round(W*fraction), y=fraction<0.5?109:122;
    rect("#baad91",x-11,y,25,4); rect("#baad91",x-8,y-1,19,7);
    rect(night?"#78959e":"#9fc5bf",x-8,y+1,17,3);
    rect("#e7e5c9",x-6,y+1,5,1);rect("#717b73",x+8,y+2,4,2);
  }
  for (let i=0;i<3;i++) {
    const x=(W*.45+i*14+t*1.3)%W, y=37+i%2*5+Math.sin(t+i)*1.5;
    rect("#7e9291",x,y,2,1);rect("#7e9291",x+2,y+1,2,1);rect("#7e9291",x+4,y,2,1);
  }
  for(let i=0;i<17;i++){
    const x=(i*79+12)%W, y=112+(i*23)%(H-skyExtension-110);
    if(i%4===0) stamp(art,treasures.shell,x,y);
    else rect("#b9a587",x,y,3,1);
  }
  cloud((t*.5)%(W+34)-17,18,night?"#718299":"#c7dfdb",night?"#94a3b3":"#eef0da");
}
function drawFinds(t) {
  if (!meadow.item) return;
  const lifted=meadow.activity==="inspect";
  const x=lifted?walk.x+walk.facing*34:itemX();
  const y=lifted?walk.y-40+Math.sin(t*2)*2:123;
  stamp(art,treasures[meadow.item.sprite],Math.round(x)-5,Math.round(y)-7,2);
  rect("#fff5c5",x+10,y-10-Math.floor(t*3)%3,2,2);
}
