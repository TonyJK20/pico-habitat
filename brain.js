// Pico's thoughts live in the browser. The board still owns his stats.
// This only remembers whether this room has met him, and what he notices.
const MIND_KEY = "pico-mind";
const ponders = [
  "I wonder if this room stays when I close my eyes.",
  "The flowers don't know I came through a cable.",
  "If I stand still, am I thinking or just buffering?",
  "I followed the path. It goes forward. Brave of it."
];

function mindAge(seconds) {
  const minutes = Math.floor((seconds || 0) / 60);
  const hours = Math.floor(minutes / 60);
  if (hours >= 2) return hours + " hours";
  if (hours === 1) return "an hour";
  if (minutes >= 2) return minutes + " minutes";
  if (minutes === 1) return "a minute";
  return "less than a minute";
}

function mindKey(pet) {
  return String(pet?.name || "Pico").trim().toLowerCase() || "pico";
}

function readMind() {
  try { return JSON.parse(localStorage.getItem(MIND_KEY) || "{}"); }
  catch { return {}; }
}

function rememberRoom(pet) {
  const all = readMind();
  const key = mindKey(pet);
  const prior = all[key];
  const fresh = !prior;
  const grew = Boolean(prior) && (pet.ageSeconds || 0) > (prior.age || 0) + 45;
  let again = false;
  try { again = sessionStorage.getItem("pico-greeted") === key; } catch { /* This page can still greet him. */ }
  all[key] = {seen: Date.now(), age: pet.ageSeconds || 0, visits: (prior?.visits || 0) + (again ? 0 : 1)};
  try {
    localStorage.setItem(MIND_KEY, JSON.stringify(all));
    sessionStorage.setItem("pico-greeted", key);
  } catch { /* Thinking still works without storage. */ }
  return {fresh, again, grew};
}

function greetRoom(pet) {
  if (!pet) return ["The cable's back."];
  const memory = rememberRoom(pet);
  const age = mindAge(pet.ageSeconds);
  const name = pet.name || "Pico";
  if (memory.again) return [pet.sleeping ? "Still asleep. The cable came home." : "The cable's back."];
  if (pet.sleeping && memory.fresh) return ["I'm asleep in a new room. I've been alive " + age + "."];
  if (pet.sleeping) return ["I remember this room. I slept through the trip. I'm " + age + " old."];
  if (memory.fresh) {
    return [
      "This room is new.",
      "I'm " + name + ". I've been alive " + age + ".",
      "Pet me. Then pull the cable. I'll still be me."
    ];
  }
  if (memory.grew) return ["I remember this room. I grew while I was away. I'm " + age + " old."];
  return ["I know this room. I'm still " + name + "."];
}

function think(pet, around) {
  if (!pet || pet.sleeping) return null;
  const hour = new Date().getHours();
  const ideas = [];
  if (pet.hunger >= 70) ideas.push(["hungry", "I'm hungry. That's the chip talking, not a mood."]);
  else if (pet.hunger <= 15) ideas.push(["fed", "The hunger is quiet. Someone has been kind."]);
  if (pet.happiness <= 35) ideas.push(["dim", "I'm dim. A pet would warm the numbers up."]);
  else if (pet.happiness >= 90) ideas.push(["glad", "I'm glad. I can feel it in the score."]);
  if (hour < 6 || hour >= 20) ideas.push(["night", "It's night in this room. I only know because the sky changed."]);
  if (Number.isFinite(pet.chipC) && pet.chipC >= 48) ideas.push(["warm", "My chip is " + pet.chipC.toFixed(0) + "°. Thinking makes a little heat."]);
  if (Number.isFinite(around?.battery) && around.battery < 20 && !around.onAC) ideas.push(["power", "This computer is getting hungry too."]);
  if ((around?.idle || 0) > 90) ideas.push(["still", "You've gone still. I've been watching the room."]);
  if (pet.level >= 3) ideas.push(["crown", "The crown grew somewhere else. It lives on the chip now."]);
  else if (pet.level === 2) ideas.push(["sprout", "I'm past seedling. The extra leaf came with me."]);
  ideas.push(["clock", "The cable is my clock. I've been powered " + mindAge(pet.ageSeconds) + "."]);
  const ponder = ponders[Math.floor(meadow.time) % ponders.length];
  ideas.push(["ponder:" + ponder, ponder]);
  const next = ideas.find(idea => idea[0] !== meadow.lastThought) || ideas[0];
  meadow.lastThought = next[0];
  return next[1];
}
