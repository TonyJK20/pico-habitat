// Two ways to reach the XIAO. Both expose connect, disconnect, getState,
// sendCommand and onStatusChange. The board stays the authority for core stats.
const JOURNAL_ACTIONS = new Set(["travel", "find", "equip", "branch"]);
const ROUTES = {
  meadow: [1, 18, "acorn", "A vole offers a very small handshake."],
  shore: [2, 24, "shell", "A hermit crab challenges Pico to a sideways race."],
  glen: [3, 30, "ember", "A lantern moth leads Pico through the mist."]
};
const WEARABLES = {kerchief: "acorn", pearl: "shell", lantern: "ember"};
const FINDS = new Set(["acorn", "pebble", "mushroom"]);
const LOST_ACK = "Command acknowledgement lost — port closed, command not replayed";

function blankJournal() {
  return {
    habitat: "meadow", trip: null, bag: {}, wear: "", branch: "",
    news: "", eventId: 0, nextFind: 0, napEnd: 0, store: "browser"
  };
}

function announce(journal, text) {
  journal.news = text;
  journal.eventId += 1;
}

function updateJournal(journal, pet, action, value) {
  const next = JSON.parse(JSON.stringify(journal || blankJournal()));
  next.store = "browser";
  const age = pet.ageSeconds;
  const level = pet.level;
  const trip = next.trip;
  if (trip && age >= trip.end) {
    const item = trip.treasure;
    next.bag[item] = (next.bag[item] || 0) + trip.count;
    announce(next, "Back from the trail with " + trip.count + " × " + item + "!");
    next.trip = null;
  } else if (trip && !trip.met && age >= trip.mid) {
    trip.met = true;
    announce(next, trip.encounter);
  }
  if (action === "travel") {
    const route = ROUTES[value];
    if (!route) throw Object.assign(new Error("That trail is unknown."), {status: 409});
    const [minimum, duration0, treasure, encounter0] = route;
    if (level < minimum || pet.sleeping || next.trip) {
      throw Object.assign(new Error("Choose an unlocked trail while Pico is awake and home."), {status: 409});
    }
    let duration = next.branch === "tide" ? duration0 - 6 : duration0;
    let count = next.branch === "grove" ? 2 : 1;
    const roll = Math.floor(Math.random() * 3);
    const encounter = roll === 1 ? "A magpie trades a shiny button for directions." : roll === 2 ? "A sleepy snail offers a shortcut. It takes its time." : encounter0;
    const bonus = roll === 1 ? 1 : 0;
    next.habitat = value;
    next.trip = {
      mid: age + Math.floor(duration / 2), end: age + duration, met: false,
      encounter, treasure, count: count + bonus
    };
    announce(next, "Packed one berry. Ate one berry. Off we go!");
  } else if (action === "find" && FINDS.has(value) && age >= next.nextFind && !pet.sleeping) {
    next.bag[value] = (next.bag[value] || 0) + 1;
    next.nextFind = age + 16;
    announce(next, "Tucked a " + value + " into the satchel.");
  } else if (action === "equip") {
    if (value && !next.bag[WEARABLES[value]]) {
      throw Object.assign(new Error("Find its treasure to unlock this accessory."), {status: 409});
    }
    next.wear = value || "";
  } else if (action === "branch") {
    if (level < 2 || (value !== "grove" && value !== "tide") || next.branch) {
      throw Object.assign(new Error("Choose one growth path once Pico reaches level 2."), {status: 409});
    }
    next.branch = value;
    announce(next, "My leaves have decided where to grow.");
  } else if (action === "nap") {
    next.napEnd = age + 22;
  } else if (action === "wake" || action === "sleep" || !pet.sleeping) {
    next.napEnd = 0;
  }
  return next;
}

function loadJournal(boardId) {
  try {
    const all = JSON.parse(localStorage.getItem("pico-browser-journal") || "{}");
    const saved = all[boardId];
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) return blankJournal();
    const journal = Object.assign(blankJournal(), saved, {store: "browser"});
    if (!journal.bag || typeof journal.bag !== "object") journal.bag = {};
    if (!journal.trip || typeof journal.trip !== "object") journal.trip = null;
    return journal;
  } catch {
    return blankJournal();
  }
}

function saveJournal(boardId, journal) {
  try {
    const all = JSON.parse(localStorage.getItem("pico-browser-journal") || "{}");
    all[boardId] = journal;
    localStorage.setItem("pico-browser-journal", JSON.stringify(all));
  } catch { /* The habitat still works if this browser blocks storage. */ }
}

function lostAck() {
  return Object.assign(new Error(LOST_ACK), {dropped: true, status: 503});
}

function boardCommand(action, name) {
  if (action === "rename") return "NAME " + name;
  if (action === "feed") return "FEED";
  if (action === "pet") return "PET";
  if (action === "sleep" || action === "nap") return "SLEEP";
  if (action === "wake") return "WAKE";
  return "STATE";
}

class BridgeTransport {
  constructor(base) {
    this.base = base || "";
    this.mode = "bridge";
    this.ready = false;
    this.listeners = new Set();
  }

  onStatusChange(listener) {
    this.listeners.add(listener);
  }

  emit(status) {
    for (const listener of this.listeners) listener(status);
  }

  async connect() {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1600);
    try {
      const response = await fetch(this.base + "/api/state", {cache: "no-store", signal: controller.signal});
      if (!response.ok) return false;
      this.ready = true;
      this.emit({phase: "connected", transport: "bridge"});
      return true;
    } catch {
      this.ready = false;
      return false;
    } finally {
      clearTimeout(timer);
    }
  }

  async disconnect() {
    this.ready = false;
  }

  async getState() {
    return this.request("/api/state");
  }

  async sendCommand(action, name) {
    return this.request("/api/action", {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({action, name: name || ""})
    });
  }

  async request(path, options) {
    const response = await fetch(this.base + path, options);
    const data = await response.json();
    if (!response.ok) {
      throw Object.assign(new Error(data.error || "Could not reach Pico."), {
        status: response.status,
        dropped: response.status === 503,
        data
      });
    }
    return data;
  }
}

class LineLink {
  constructor(port) {
    this.port = port;
    this.reader = null;
    this.buffer = "";
    this.decoder = new TextDecoder();
  }

  start() {
    this.reader = this.port.readable.getReader();
  }

  async write(text) {
    const writer = this.port.writable.getWriter();
    try {
      await writer.write(new TextEncoder().encode(text));
    } finally {
      writer.releaseLock();
    }
  }

  async readLine(timeoutMs) {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const cut = this.buffer.indexOf("\n");
      if (cut >= 0) {
        const line = this.buffer.slice(0, cut).replace(/\r$/, "").trim();
        this.buffer = this.buffer.slice(cut + 1);
        if (line) return line;
        continue;
      }
      const left = deadline - Date.now();
      if (left <= 0) throw Object.assign(new Error("timeout"), {timeout: true});
      let timer;
      try {
        const result = await Promise.race([
          this.reader.read(),
          new Promise((_, reject) => {
            timer = setTimeout(() => reject(Object.assign(new Error("timeout"), {timeout: true})), left);
          })
        ]);
        if (result.done) throw Object.assign(new Error("closed"), {closed: true});
        this.buffer += this.decoder.decode(result.value, {stream: true});
      } catch (error) {
        if (error.timeout && this.reader) {
          await this.reader.cancel().catch(() => {});
          try { this.reader.releaseLock(); } catch { /* already released */ }
          this.reader = null;
        }
        throw error;
      } finally {
        clearTimeout(timer);
      }
    }
  }

  async close() {
    try { await this.reader?.cancel(); } catch { /* The port may already be gone. */ }
    try { this.reader?.releaseLock(); } catch { /* already released */ }
    this.reader = null;
    try { await this.port.close(); } catch { /* closed by unplug */ }
  }
}

class WebSerialTransport {
  constructor() {
    this.mode = "web-serial";
    this.ready = false;
    this.port = null;
    this.link = null;
    this.boardId = "xiao";
    this.journal = blankJournal();
    this.chain = Promise.resolve();
    this.suppressAutoWake = false;
    this.unplugged = false;
    this.listeners = new Set();
    this.onDisconnect = event => {
      if (event.target !== this.port) return;
      this.ready = false;
      this.unplugged = true;
      this.link?.close();
      this.link = null;
      this.emit({phase: "waiting_for_usb", detail: "USB disconnected — plug in the XIAO to wake Pico"});
    };
  }

  onStatusChange(listener) {
    this.listeners.add(listener);
  }

  emit(status) {
    for (const listener of this.listeners) listener(status);
  }

  async connect() {
    if (!navigator.serial) {
      throw new Error("Direct USB needs Chrome, Edge, or Brave.");
    }
    const port = await navigator.serial.requestPort({
      filters: [{usbVendorId: 0x303A, usbProductId: 0x1001}]
    });
    this.port = port;
    navigator.serial.removeEventListener("disconnect", this.onDisconnect);
    navigator.serial.addEventListener("disconnect", this.onDisconnect);
    await this.openGrantedPort();
    return true;
  }

  async disconnect() {
    this.ready = false;
    navigator.serial?.removeEventListener("disconnect", this.onDisconnect);
    await this.link?.close();
    this.link = null;
    this.emit({phase: "waiting_for_usb", detail: "USB disconnected — plug in the XIAO to wake Pico"});
  }

  async openGrantedPort() {
    if (this.opening) return this.opening;
    this.opening = this.handshake();
    try {
      await this.opening;
    } finally {
      this.opening = null;
    }
  }

  async handshake() {
    await this.link?.close().catch(() => {});
    this.link = null;
    this.ready = false;
    await this.port.open({baudRate: 115200});
    try { await this.port.setSignals({dataTerminalReady: true, requestToSend: false}); } catch { /* Optional signal. */ }
    this.link = new LineLink(this.port);
    this.link.start();
    let pong = "";
    for (let attempt = 0; attempt < 5 && pong !== "PONG Pico/1 ESP32-C3"; attempt++) {
      await this.link.write("PING\n");
      try { pong = await this.link.readLine(450); } catch { pong = ""; }
    }
    if (pong !== "PONG Pico/1 ESP32-C3") {
      await this.link.close();
      this.link = null;
      throw new Error("The XIAO did not answer PING. Check the cable, then press Connect USB again.");
    }
    const info = typeof this.port.getInfo === "function" ? this.port.getInfo() : {};
    this.boardId = info.serialNumber ? "sn:" + info.serialNumber : "usb:" + (info.usbVendorId || 0) + ":" + (info.usbProductId || 0);
    this.journal = loadJournal(this.boardId);
    this.suppressAutoWake = false;
    this.unplugged = false;
    this.ready = true;
    this.emit({phase: "connected", transport: "web-serial"});
  }

  enqueue(job) {
    const run = this.chain.then(job, job);
    this.chain = run.then(() => {}, () => {});
    return run;
  }

  async getState() {
    return this.enqueue(() => this.readState());
  }

  async sendCommand(action, name) {
    return this.enqueue(() => this.perform(action, name || ""));
  }

  async readState() {
    if (!this.ready) await this.reopen();
    const pet = await this.exchange("STATE", false);
    this.journal = updateJournal(this.journal, pet, "", "");
    saveJournal(this.boardId, this.journal);
    if (this.journal.napEnd && pet.ageSeconds >= this.journal.napEnd && !this.suppressAutoWake) {
      try {
        const woken = await this.exchange("WAKE", true);
        this.journal = updateJournal(this.journal, woken, "wake", "");
        saveJournal(this.boardId, this.journal);
        return this.payload(woken);
      } catch (error) {
        this.suppressAutoWake = true;
        throw error;
      }
    }
    return this.payload(pet);
  }

  async perform(action, name) {
    if (!this.ready) {
      if (this.unplugged || !this.port) {
        throw Object.assign(new Error("USB disconnected — plug in the XIAO to wake Pico"), {status: 0});
      }
      await this.reopen();
    }
    if (JOURNAL_ACTIONS.has(action)) {
      const pet = await this.exchange("STATE", false);
      this.journal = updateJournal(this.journal, pet, action, name);
      saveJournal(this.boardId, this.journal);
      return this.payload(pet);
    }
    const pet = await this.exchange(boardCommand(action, name), true);
    const journalAction = action === "rename" ? "" : action;
    this.journal = updateJournal(this.journal, pet, journalAction, "");
    if (action === "wake") this.suppressAutoWake = false;
    saveJournal(this.boardId, this.journal);
    return this.payload(pet);
  }

  async reopen() {
    if (!this.port) {
      throw Object.assign(new Error("USB disconnected — plug in the XIAO to wake Pico"), {status: 0});
    }
    try {
      await this.openGrantedPort();
    } catch (error) {
      this.ready = false;
      throw Object.assign(new Error("USB disconnected — plug in the XIAO to wake Pico"), {status: 0, cause: error});
    }
  }

  async exchange(command, care) {
    try {
      if (!this.link || !this.ready) throw Object.assign(new Error("closed"), {closed: true});
      await this.link.write(command + "\n");
      return await this.readPet(care ? 1500 : 1200);
    } catch (error) {
      if (error.status === 409) throw error;
      await this.shutdown();
      if (care) throw lostAck();
      throw Object.assign(new Error("USB disconnected — plug in the XIAO to wake Pico"), {status: 0});
    }
  }

  async readPet(timeoutMs) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const line = await this.link.readLine(deadline - Date.now());
      if (!line.startsWith("{")) continue;
      const pet = JSON.parse(line);
      if (pet.error) throw Object.assign(new Error(pet.error), {status: 409, answered: true});
      if (!Number.isFinite(pet.ageSeconds)) {
        throw Object.assign(new Error("Unexpected board reply."), {status: 409, answered: true});
      }
      return pet;
    }
    throw Object.assign(new Error("timeout"), {timeout: true});
  }

  async shutdown() {
    this.ready = false;
    const link = this.link;
    this.link = null;
    await link?.close();
  }

  payload(pet) {
    return {
      pet,
      port: "Web Serial",
      link: {phase: "connected", detail: "USB connected", snapshot: null},
      world: this.journal,
      mac: {clock: new Date().toLocaleTimeString([], {hour: "numeric", minute: "2-digit"})}
    };
  }
}

window.BridgeTransport = BridgeTransport;
window.WebSerialTransport = WebSerialTransport;
