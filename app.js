const $ = id => document.getElementById(id);
const stages = ["", "Seedling", "Sprout", "Bloom"];
const motionText = { feed: "Nom nom!", pet: "♡", sleep: "Zzz…", wake: "Good morning!" };
let busy = false;
let revision = 0;

function note(message) {
  $("notice").textContent = message;
  $("notice").hidden = !message;
}

function controls() {
  const unavailable = busy || linkPhase !== "connected" || !scenePet;
  $("feed").disabled = $("pet").disabled = unavailable || scenePet?.sleeping;
  $("explore").disabled = $("rest").disabled = $("edit").disabled = unavailable;
  if (pipFeed) pipFeed.disabled = $("feed").disabled;
  if (pipPetButton) pipPetButton.disabled = $("pet").disabled;
}

function formatAge(seconds) {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor(seconds / 3600) % 24;
  const minutes = Math.floor(seconds / 60) % 60;
  if (days) return days + "d " + hours + "h";
  if (hours) return hours + "h " + minutes + "m";
  return minutes ? minutes + "m" : seconds + "s";
}

const habitats = {
  meadow: {name:"Fern Meadow", level:1, seconds:18, icon:"sprout"},
  shore: {name:"Shellwater Cove", level:2, seconds:24, icon:"shell"},
  glen: {name:"Lantern Glen", level:3, seconds:30, icon:"ember"}
};
const accessories = {kerchief:["Leaf kerchief","acorn"], pearl:["Pearl collar","shell"], lantern:["Firefly pin","ember"]};
function formName(level, branch) {
  if (level === 1 || !branch) return stages[level];
  return (branch === "grove" ? ["", "", "Grovekeeper", "Crown of Ferns"] : ["", "", "Tidewalker", "Moonfin"])[level];
}
function setupJournal() {
  $("journal-button").onclick = () => $("journal").showModal();
  $("explore").onclick = () => $("trails").showModal();
  document.querySelectorAll(".close").forEach(b => b.onclick = () => b.closest("dialog").close());
  for (const b of document.querySelectorAll("[data-page]")) {
    b.onclick = () => {
      for (const tab of document.querySelectorAll("[data-page]")) {
        $(tab.dataset.page).hidden = tab !== b;
        tab.setAttribute("aria-pressed", String(tab === b));
      }
    };
  }
  document.querySelector("[data-page=satchel]").click();
  for (const [id, route] of Object.entries(habitats)) {
    const b = document.createElement("button");
    b.className = "route"; b.dataset.route = id;
    b.innerHTML = '<canvas width="16" height="16"></canvas><strong></strong><small></small>';
    paintIcon(b.firstChild, route.icon);
    b.querySelector("strong").textContent = route.name;
    b.onclick = async () => { await care("travel", id); if (world.trip) $("trails").close(); };
    $("routes").append(b);
  }
  for (const [id,label] of [["","Unequip"],...Object.entries(accessories).map(([k,v])=>[k,v[0]])]) {
    const b = document.createElement("button"); b.dataset.wear=id; b.textContent=label;
    b.onclick=()=>care("equip",id); $("wardrobe").append(b);
  }
  for (const [id,label] of [["grove","Grovekeeper · extra treasure"],["tide","Tidewalker · faster trips"]]) {
    const b=document.createElement("button"); b.dataset.branch=id; b.textContent=label;
    b.onclick=()=>care("branch",id); $("paths").append(b);
  }
}
let bagSignature = null;
function renderJournal(p) {
  const bag = world.bag || {};
  const signature = JSON.stringify(bag);
  if (signature !== bagSignature) {
    bagSignature = signature;
    $("bag").replaceChildren();
    for (const [id,count] of Object.entries(bag)) {
      const row=document.createElement("div");row.className="item";
      const icon=document.createElement("canvas");icon.width=icon.height=16;paintIcon(icon,id);
      const number=document.createElement("span");number.textContent="× "+count;
      row.append(icon, id, number);$("bag").append(row);
    }
    if (!$("bag").childElementCount) $("bag").textContent="Pico’s first find goes here.";
  }
  const trip=world.trip;
  $("place").textContent=(habitats[world.habitat] || habitats.meadow).name;
  $("world-clock").textContent = (mac.clock || "") + (p && trip ? " · on the trail · "+Math.max(0,trip.end-p.ageSeconds)+"s" : "");
  $("trip-status").textContent=trip ? world.news : "Pick a trail. Pico brings home whatever turns up.";
  for (const b of document.querySelectorAll("[data-route]")) {
    const route=habitats[b.dataset.route], locked=!p || p.level<route.level;
    b.disabled=locked || Boolean(trip) || p.sleeping;
    b.querySelector("small").textContent=locked ? "Opens at level "+route.level : (route.seconds-(world.branch==="tide"?6:0))+"s · "+({meadow:"acorns",shore:"shells",glen:"embers"})[b.dataset.route];
  }
  for (const b of document.querySelectorAll("[data-wear]")) {
    const id=b.dataset.wear, item=accessories[id]?.[1], locked=Boolean(id && !bag[item]);
    b.disabled=!p || locked;b.setAttribute("aria-pressed",String((world.wear||"")===id));
    b.textContent=(id?accessories[id][0]:"Unequip")+(locked?" · find "+item:"");
  }
  for (const b of document.querySelectorAll("[data-branch]")) {
    b.disabled=!p || p.level<2 || Boolean(world.branch);
    b.setAttribute("aria-pressed",String(b.dataset.branch===world.branch));
  }
  $("growth-stage").textContent=p ? "Level "+p.level+" · "+formName(p.level,world.branch) : "Awaiting Pico";
  $("last-find").textContent=world.news||"";
  $("battery").textContent=Number.isFinite(mac.battery)?mac.battery+"% · "+(mac.onAC?"power adapter":"battery"):"—";
  $("idle").textContent=Number.isFinite(mac.idle)?mac.idle+" s":"—";
  $("clock").textContent=mac.clock||"—";
  const browserJournal = world.store === "browser";
  $("journal-note").hidden = !browserJournal;
  $("journal-home").textContent = browserJournal ? "This browser only" : "This computer";
}
function applyLink(phase) {
  const next = phase || "waiting_for_usb";
  const previous = linkPhase;
  linkPhase = next;
  if (previous === "connected" && next !== "connected") {
    restPet = null;
    scenePet = null;
    tuckAway();
    cue("disconnect");
  } else if (previous !== "connected" && next === "connected") wakeFromCable();
}
function render(data) {
  const previous = scenePet;
  const previousWorld = world;
  const previousMac = mac;
  const phase = data?.link?.phase || (data?.pet ? "connected" : "waiting_for_usb");
  if (data?.pet) restPet = data.pet;
  else if (data?.link?.snapshot) restPet = data.link.snapshot;
  if (data?.world) world = data.world;
  if (data?.mac) mac = data.mac;
  scenePet = phase === "connected" ? data?.pet || null : null;
  syncMeadow(previous, scenePet);
  applyLink(data ? phase : "waiting_for_usb");
  if (previous && scenePet && previousMac.idle >= 60 && mac.idle < 5) meadow.returnPending = true;
  if (previous && scenePet && previousWorld.eventId !== world.eventId && world.news && meadow.activity !== "inspect") say(world.news, 4);
  const p = scenePet;
  const seen = p || restPet;
  const labels = {
    connected: "USB connected",
    waiting_for_usb: "USB disconnected",
    reconnecting: "Looking for USB",
    command_dropped: "USB disconnected"
  };
  $("connection").textContent = labels[linkPhase] || "Looking for USB";
  $("connection").classList.toggle("connected", linkPhase === "connected");
  if (seen?.name) $("pet-name").textContent = seen.name;
  $("port").textContent = data?.port || "—";
  $("temp").textContent = Number.isFinite(p?.chipC) ? p.chipC.toFixed(1) + " °C" : "—";
  $("happy-score").textContent = p ? p.happiness : "—";
  $("hunger-score").textContent = p ? p.hunger : "—";
  $("happy").value = p?.happiness || 0;
  $("hungry").value = p?.hunger || 0;
  $("level").textContent = p ? "Lv. " + p.level : "—";
  $("stage").textContent = p ? formName(p.level, world.branch) : "Awaiting Pico";
  renderJournal(p);
  $("next-stage").textContent = !p ? "Connect your pet to view its growth." :
    p.level === 1 ? "Sprout at 10 minutes old" : p.level >= 2 && !world.branch ? "Choose a permanent path. It shapes your appearance and expedition rewards." : p.level === 2 ? "Next form at 1 hour old." : "Fully grown.";
  $("age").textContent = p ? formatAge(p.ageSeconds) : "—";
  $("rest-label").textContent = p?.sleeping ? "Wake" : "Sleep";
  paintIcon($("rest-icon"), p?.sleeping ? "sun" : "moon");
  if (!p) speech.hidden = false;
  $("habitat").setAttribute("aria-label", p ? p.name + (p.sleeping ? " is asleep." : " is exploring.") : "Pico is waiting for the XIAO to be plugged in.");
  if (linkPhase === "command_dropped") note("That care did not go through. It was not sent again.");
  else if (linkPhase !== "connected") note(data?.link?.detail || "USB disconnected — plug in the XIAO to wake Pico");
  else if ($("notice").dataset.kind === "connection") {
    note("");
    $("notice").dataset.kind = "";
  }
  if (linkPhase !== "connected") $("notice").dataset.kind = "connection";
  controls();
  try { drawScene(); } catch { /* One bad frame is not an unplug. */ }
}

let pollMisses = 0;
async function poll() {
  const start = revision;
  if (!busy && transport) {
    try {
      if (transport.mode === "web-serial" && !transport.ready && (transport.unplugged || !transport.port)) {
        $("connect-usb").hidden = !navigator.serial;
        setTimeout(poll, 1000);
        return;
      }
      const data = await transport.getState();
      if (start === revision) {
        pollMisses = 0;
        if (transport.mode === "web-serial") $("connect-usb").hidden = true;
        render(data);
      }
    } catch (error) {
      if (start === revision && !error.status && !error.dropped && pollMisses < 3) {
        pollMisses += 1;
        setTimeout(poll, 1000);
        return;
      }
      if (start === revision) {
        pollMisses = 0;
        const dropped = Boolean(error.dropped || error.status === 503);
        render({
          link: {
            phase: dropped ? "command_dropped" : "waiting_for_usb",
            detail: error.message || (dropped
              ? "Command acknowledgement lost — port closed, command not replayed"
              : "USB disconnected — plug in the XIAO to wake Pico")
          },
          world: transport.mode === "web-serial" ? transport.journal : world,
          mac
        });
        if (transport.mode === "web-serial") $("connect-usb").hidden = !navigator.serial;
        else if (!error.status) {
          $("notice").dataset.kind = "connection";
          note("The local server is offline. Start app.py on your Mac.");
        }
      }
    }
  }
  setTimeout(poll, 1000);
}

async function care(action, name) {
  if (busy || linkPhase !== "connected" || !scenePet || !transport) return;
  revision++;
  busy = true;
  controls();
  try {
    const data = await transport.sendCommand(action, name);
    if (motionText[action]) {
      reaction = action;
      reactionEnd = Date.now() + 2200;
    }
    cue({feed: "feed", pet: "pet", sleep: "sleep", nap: "sleep", wake: "wake"}[action]);
    render(data);
    note("");
  } catch (error) {
    if (error.status === 409) {
      $("notice").dataset.kind = "action";
      note(error.message);
    } else {
      const dropped = Boolean(error.dropped || error.status === 503);
      render({
        link: {
          phase: dropped ? "command_dropped" : "waiting_for_usb",
          detail: error.message || (dropped
            ? "Command acknowledgement lost — port closed, command not replayed"
            : "USB disconnected — plug in the XIAO to wake Pico")
        },
        world: transport.mode === "web-serial" ? transport.journal : world,
        mac
      });
      if (transport.mode === "web-serial") $("connect-usb").hidden = !navigator.serial;
    }
  } finally {
    busy = false;
    controls();
  }
}

$("feed").onclick = () => care("feed");
$("pet").onclick = () => care("pet");
$("rest").onclick = () => care(scenePet.sleeping ? "wake" : "sleep");
$("edit").onclick = () => {
  $("new-name").value = scenePet.name;
  $("new-name").setCustomValidity("");
  $("rename").showModal();
  $("new-name").select();
};
$("cancel").onclick = () => $("rename").close();
$("new-name").oninput = () => $("new-name").setCustomValidity("");
$("name-form").onsubmit = event => {
  event.preventDefault();
  const name = $("new-name").value.trim();
  if (!/^[A-Za-z0-9 -]{1,16}$/.test(name)) {
    $("new-name").setCustomValidity("Use 1–16 letters, numbers, spaces or hyphens.");
    return $("new-name").reportValidity();
  }
  $("rename").close();
  care("rename", name);
};
const picoSound = {muted: true, context: null};
try { picoSound.muted = localStorage.getItem("pico-sound") === "on" ? false : true; } catch {}
const soundCues = {
  connect: [{freq: 523, dur: 0.12}, {freq: 784, at: 0.12, dur: 0.16}],
  disconnect: [{freq: 392, dur: 0.12}, {freq: 262, at: 0.14, dur: 0.18}],
  pet: [{freq: 698, dur: 0.09}, {freq: 880, at: 0.08, dur: 0.1}],
  feed: [{freq: 392, dur: 0.08}, {freq: 523, at: 0.08, dur: 0.08}, {freq: 659, at: 0.16, dur: 0.12}],
  sleep: [{freq: 330, dur: 0.22}, {freq: 247, at: 0.18, dur: 0.28}],
  wake: [{freq: 523, dur: 0.08}, {freq: 784, at: 0.09, dur: 0.12}],
  hop: [{freq: 494, dur: 0.06}, {freq: 659, at: 0.07, dur: 0.08}]
};
function unlockAudio() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  if (!picoSound.context) picoSound.context = new Audio();
  if (picoSound.context.state === "suspended") picoSound.context.resume();
}
function cue(name) {
  const notes = soundCues[name];
  if (picoSound.muted || !notes) return;
  try {
    unlockAudio();
    const ctx = picoSound.context;
    if (!ctx) return;
    const start = ctx.currentTime + 0.01;
    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const at = start + (note.at || 0);
      osc.type = "square";
      osc.frequency.setValueAtTime(note.freq, at);
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.045, at + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + note.dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start(at);
      osc.stop(at + note.dur + 0.02);
    }
  } catch { /* A missing audio device should not stop the habitat. */ }
}
function paintSound() {
  paintIcon($("sound-icon"), picoSound.muted ? "quiet" : "note");
  $("sound").setAttribute("aria-pressed", String(!picoSound.muted));
  $("sound").setAttribute("aria-label", picoSound.muted ? "Sound off" : "Sound on");
  $("sound").title = picoSound.muted ? "Sound off" : "Sound on";
}
$("sound").onclick = () => {
  picoSound.muted = !picoSound.muted;
  try { localStorage.setItem("pico-sound", picoSound.muted ? "off" : "on"); } catch {}
  if (!picoSound.muted) unlockAudio();
  paintSound();
};
paintSound();
window.addEventListener("pointerdown", () => { if (!picoSound.muted) unlockAudio(); });
const presenceToken = "pico" + Math.random().toString(36).slice(2, 12);
let presenceTicket = 0;
function sendPresence(op) {
  const ticket = ++presenceTicket;
  const init = {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify({
      surface: floating ? "desktop" : "dashboard",
      token: presenceToken,
      op
    }),
    keepalive: op === "release"
  };
  if (op === "release") {
    fetch("/api/presence", init).catch(() => {});
    return;
  }
  fetch("/api/presence", init).then(response => response.json()).then(data => {
    if (ticket === presenceTicket && data && !data.error) notePresence(data);
  }).catch(() => {});
}
function syncPresence() {
  if (!floating && document.hidden && !document.body.classList.contains("pip-away")) {
    holdsPet = false;
    sendPresence("release");
    return;
  }
  sendPresence(floating ? "heartbeat" : "claim");
}
document.addEventListener("visibilitychange", () => {
  if (floating || document.body.classList.contains("pip-away")) return;
  if (document.hidden) {
    holdsPet = false;
    sendPresence("release");
  } else sendPresence("claim");
});
window.addEventListener("pagehide", () => {
  if (floating || document.body.classList.contains("pip-away")) return;
  holdsPet = false;
  sendPresence("release");
});
let transport = null;
let pipWindow = null;
let pipVideo = null;
let pipFeed = null;
let pipPetButton = null;
let restoringPip = false;

function bridgePage() {
  const host = location.hostname;
  return host === "127.0.0.1" || host === "localhost";
}

function showSerialNotice() {
  $("connect-usb").hidden = !navigator.serial;
  note(navigator.serial
    ? "Press Connect USB and choose the XIAO."
    : "Direct USB needs Chrome, Edge, or Brave. Safari can play while the Pico server is running on this computer.");
}

async function boot() {
  // A page served by this computer is the Python bridge, even if the first
  // board read is slow. Web Serial is for a laptop that is not running app.py.
  if (bridgePage()) {
    transport = new BridgeTransport("");
    transport.ready = true;
  } else {
    const remote = new BridgeTransport("http://127.0.0.1:8765");
    if (await remote.connect()) transport = remote;
    else {
      transport = new WebSerialTransport();
      showSerialNotice();
    }
  }
  transport.onStatusChange(status => {
    if (!status.phase || status.phase === "connected") return;
    render({
      link: {phase: status.phase, detail: status.detail},
      world: transport.journal || world,
      mac
    });
    if (transport.mode === "web-serial") $("connect-usb").hidden = !navigator.serial;
  });
  poll();
  if (transport.mode === "bridge") {
    syncPresence();
    setInterval(syncPresence, 1000);
  }
}

$("connect-usb").onclick = async () => {
  if (!transport || transport.mode !== "web-serial") return;
  if (!navigator.serial) {
    showSerialNotice();
    return;
  }
  $("connect-usb").disabled = true;
  try {
    await transport.connect();
    $("connect-usb").hidden = true;
    render(await transport.getState());
    note("");
  } catch (error) {
    if (error.name === "NotFoundError") note("USB connection cancelled.");
    else note(error.message || "Could not open the XIAO.");
  } finally {
    $("connect-usb").disabled = false;
  }
};

function markFloating(open) {
  document.body.classList.toggle("pip-away", open);
  $("pip-card").hidden = !open;
  $("float-pet").textContent = open ? "Return to Habitat" : "Float Mini-Pet";
  if (open) controls();
}

function restoreHabitat() {
  if (restoringPip) return;
  restoringPip = true;
  const screen = document.querySelector(".screen");
  if (habitat.parentElement !== screen) screen.prepend(habitat);
  if (pipVideo) {
    const stream = pipVideo.srcObject;
    if (stream) for (const track of stream.getTracks()) track.stop();
    pipVideo.remove();
    pipVideo = null;
  }
  pipWindow = null;
  pipFeed = null;
  pipPetButton = null;
  markFloating(false);
  fitMeadow();
  jumpIntoMeadow("I'm back in the habitat!");
  restoringPip = false;
}

async function openDocumentPip() {
  const pip = await documentPictureInPicture.requestWindow({width: 420, height: 280});
  pipWindow = pip;
  pip.document.title = "Pico";
  const style = pip.document.createElement("style");
  style.textContent = "html,body{margin:0;height:100%;background:#b7d7c4;color:#263e32}body{display:flex;flex-direction:column;font:14px sans-serif}canvas{flex:1;width:100%;min-height:0;image-rendering:pixelated}.bar{display:flex;gap:8px;padding:8px;background:#f7f5ed}button{flex:1;border:1px solid #a5b49a;background:#fffdf5;border-radius:8px;padding:8px;font:inherit;font-weight:650;color:#263e32}";
  pip.document.head.append(style);
  const bar = pip.document.createElement("div");
  bar.className = "bar";
  pipPetButton = pip.document.createElement("button");
  pipPetButton.type = "button";
  pipPetButton.textContent = "Pet";
  pipPetButton.onclick = () => care("pet");
  pipFeed = pip.document.createElement("button");
  pipFeed.type = "button";
  pipFeed.textContent = "Feed";
  pipFeed.onclick = () => care("feed");
  bar.append(pipPetButton, pipFeed);
  pip.document.body.append(habitat, bar);
  markFloating(true);
  pip.addEventListener("pagehide", restoreHabitat);
  pip.addEventListener("resize", () => fitMeadow());
  requestAnimationFrame(() => fitMeadow());
}

async function openVideoPip() {
  if (typeof habitat.captureStream !== "function") {
    throw new Error("This browser cannot float a window. Chrome, Edge, or Brave can.");
  }
  const video = document.createElement("video");
  if (typeof video.requestPictureInPicture !== "function") {
    throw new Error("This browser cannot float a window. Chrome, Edge, or Brave can.");
  }
  const stream = habitat.captureStream(15);
  pipVideo = video;
  video.muted = true;
  video.playsInline = true;
  video.srcObject = stream;
  video.style.cssText = "position:fixed;width:1px;height:1px;opacity:0;pointer-events:none";
  document.body.append(video);
  await video.play();
  await video.requestPictureInPicture();
  markFloating(true);
  video.addEventListener("leavepictureinpicture", restoreHabitat, {once: true});
}

async function floatPet() {
  if (document.body.classList.contains("pip-away")) {
    if (pipWindow) pipWindow.close();
    else if (document.pictureInPictureElement) document.exitPictureInPicture();
    else restoreHabitat();
    return;
  }
  if (window.documentPictureInPicture) {
    try {
      await openDocumentPip();
      return;
    } catch (error) {
      if (error && error.name === "AbortError") return;
    }
  }
  try {
    await openVideoPip();
  } catch (error) {
    note(error.message || "This browser cannot float a window. Chrome, Edge, or Brave can.");
  }
}

$("float-pet").onclick = () => { floatPet(); };
$("pip-return").onclick = () => { floatPet(); };

setupJournal();
render(null);
boot();
