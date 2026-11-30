/* Late Night — a tiny digital room for quiet evenings. */
let eveningSoundGain = 1;
let pocketPlayerReady = false;

const windowClock = document.getElementById("window-clock");

function tick() {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  windowClock.textContent = `${hh}:${mm}`;
  windowClock.dateTime = `${hh}:${mm}`;
}

tick();
setInterval(tick, 10000);

/* --- moods --- */
const MOODS = {
  calm:  "Nothing needs solving tonight.",
  music: "Let the room hum for a while.",
  focus: "One small thing is enough.",
  rain:  "The window is doing all the talking.",
  space: "Everything is quiet out there too.",
  sleep: "Slow down. The day is over.",
  aurora: "Nobody else is awake to see this.",
};

const moodLine = document.getElementById("mood-line");
const moodButtons = document.querySelectorAll(".mood");
const moodRail = document.querySelector(".moods");
const viewRail = document.querySelector(".view-switch > div");
function placeSelection(rail, selected = rail.querySelector('[aria-pressed="true"]')) {
  if (!selected) return;
  const glider = rail.querySelector(".selection-glider");
  glider.style.width = selected.offsetWidth + "px";
  glider.style.height = selected.offsetHeight + "px";
  glider.style.transform = `translate3d(${selected.offsetLeft}px,${selected.offsetTop}px,0)`;
}
const selectionObserver = new ResizeObserver(entries => {
  entries.forEach(entry => placeSelection(entry.target));
});
selectionObserver.observe(moodRail);
selectionObserver.observe(viewRail);
let moodLineTimer = null;
let musicRainEnabled = localStorage.getItem("lateNight.musicRain") === "1";
const WINDOW_VIEWS = ["city", "mountains", "coast", "cafe", "garden"];
let windowScene = "city";
try { const saved = localStorage.getItem("lateNight.view"); if (WINDOW_VIEWS.includes(saved)) windowScene = saved; } catch { /* Keep the city. */ }

function isRainScene(mood = document.body.dataset.mood) {
  return mood === "rain" || (mood === "music" && musicRainEnabled);
}

function hasStarSky(mood = document.body.dataset.mood) {
  return mood === "space" || mood === "aurora" || (["mountains", "coast", "garden"].includes(windowScene) && !isRainScene(mood));
}
function syncWindowSky() {
  if (!document.hidden && hasStarSky()) startStars();
  else stopStars();
}

function paintWeather() {
  document.body.classList.toggle("has-rain", isRainScene());
  document.getElementById("rain-dial").hidden = !isRainScene() && ambientChoice !== "rain";
  paintSceneCaption();
  if (isRainScene()) startRain();
  else stopRain();
  syncWindowSky();
}

function paintSceneCaption() {
  const mood = document.body.dataset.mood;
  if (windowScene === "garden") {
    document.getElementById("scene-caption").textContent = isRainScene() ? "RAIN ON THE GLASS. A GARDEN STILL GROWING." : "A LITTLE LIGHT AMONG THE LEAVES.";
    return;
  }
  if (windowScene === "cafe") {
    document.getElementById("scene-caption").textContent = isRainScene() ? "WARM WINDOWS. RAIN BETWEEN US." : "SOMEWHERE, THE KETTLE IS STILL ON.";
    return;
  }
  if (windowScene === "coast") {
    document.getElementById("scene-caption").textContent = isRainScene() ? "RAIN ON THE GLASS. LIGHTS ACROSS THE BAY." : "THE SHORE IS STILL AWAKE.";
    return;
  }
  if (windowScene === "mountains") {
    document.getElementById("scene-caption").textContent = isRainScene()
      ? "RAIN ON THE GLASS. PEAKS IN THE DISTANCE." : "A LITTLE FURTHER FROM EVERYTHING.";
    return;
  }
  document.getElementById("scene-caption").textContent = mood === "music" && musicRainEnabled
    ? "TAPES INSIDE. RAIN OUTSIDE."
    : { calm: "A SOFTER LIGHT. A SLOWER NIGHT.", music: "THE CITY IS KEEPING YOU COMPANY",
        focus: "JUST YOU AND ONE SMALL THING", rain: "NOWHERE ELSE YOU NEED TO BE",
        space: "THE CITY FALLS AWAY", sleep: "THE LAST LIGHTS ARE GOING OUT",
        aurora: "SOMETHING QUIETLY EXTRAORDINARY" }[mood];
}

function setMood(mood, { save = true } = {}) {
  if (!MOODS[mood]) mood = "calm";
  document.body.dataset.mood = mood;
  syncCityLife();
  document.getElementById("desk-title").textContent = {
    calm: "A softer pace.", music: "Let the evening play.", focus: "One thing at a time.",
    rain: "Weather for staying in.", space: "A little further away.", sleep: "Let the day go.", aurora: "An unexpected sky.",
  }[mood];
  document.getElementById("player").hidden = mood !== "music";
  document.getElementById("weather-mix").hidden = mood !== "music";
  document.getElementById("focus").hidden = mood !== "focus";
  document.getElementById("radio-dial").hidden = mood !== "music" || station !== "radio";
  document.getElementById("radio-frame").hidden = mood !== "music" || station !== "radio";

  moodButtons.forEach((btn) => {
    const picked = btn.dataset.mood === mood;
    btn.classList.toggle("is-active", picked);
    btn.setAttribute("aria-pressed", String(picked));

  });

  placeSelection(moodRail);
  clearTimeout(moodLineTimer);
  moodLine.classList.add("is-fading");
  moodLineTimer = setTimeout(() => {
    moodLine.textContent = MOODS[mood];
    moodLine.classList.remove("is-fading");
    moodLineTimer = null;
  }, 300);

  paintWeather();

  swapAmbience();

  // nothing plays on in a room you have left
  if (mood !== "music") {
    if (tapeRunning) setTape(false);
    closeRadio();
  } else if (station === "radio") {
    openRadio();
  }

  if (mood === "sleep") {
    scheduleDoze();
  } else {
    clearDoze();
    document.body.classList.remove("is-dozing", "is-deeper");
  }

  // a finished session is history once you leave the room

  if (save) localStorage.setItem("lateNight.mood", mood);
}

moodButtons.forEach((btn) => {
  btn.addEventListener("click", () => setMood(btn.dataset.mood));
});

// Scrub the dial freely. Commit only on release so crossing a station
// does not interrupt a tape or repeatedly restart the weather.
let tuning = null;
const availableStations = () => [...moodButtons].filter(button => button.offsetWidth > 0);
moodRail.addEventListener("pointerdown", event => {
  if (!event.isPrimary || event.button !== 0) return;
  tuning = { id: event.pointerId, start: event.clientX, picked: null };
});
moodRail.addEventListener("pointermove", event => {
  if (!tuning || event.pointerId !== tuning.id) return;
  if (!tuning.picked && Math.abs(event.clientX - tuning.start) < 6) return;
  if (!tuning.picked) moodRail.setPointerCapture(event.pointerId);
  const stations = availableStations();
  if (!stations.length) return;
  let nearest = Infinity;
  for (const button of stations) {
    const rect = button.getBoundingClientRect();
    const distance = Math.hypot(rect.x + rect.width / 2 - event.clientX, rect.y + rect.height / 2 - event.clientY);
    if (distance < nearest) {
      tuning.picked = button;
      nearest = distance;
    }
  }
  placeSelection(moodRail, tuning.picked);
  moodRail.classList.add("is-tuning");
});
window.addEventListener("pointerup", event => {
  if (!tuning || event.pointerId !== tuning.id) return;
  const picked = tuning.picked;
  tuning = null;
  moodRail.classList.remove("is-tuning");
  if (picked) {
    if (picked.dataset.mood !== document.body.dataset.mood) setMood(picked.dataset.mood);
    picked.focus({ preventScroll: true });
  }
});
window.addEventListener("pointercancel", event => {
  if (tuning?.id !== event.pointerId) return;
  tuning = null;
  moodRail.classList.remove("is-tuning");
  placeSelection(moodRail);
});
moodRail.addEventListener("keydown", event => {
  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
  const stations = availableStations();
  const index = stations.indexOf(event.target);
  if (index < 0) return;
  event.preventDefault();
  event.stopPropagation();
  let next = (index + (event.key === "ArrowLeft" ? -1 : 1) + stations.length) % stations.length;
  if (event.key === "Home") next = 0;
  if (event.key === "End") next = stations.length - 1;
  stations[next].focus();
  stations[next].click();
});

/* --- rain --- */
const rainCanvas = document.getElementById("rain");
const rainCtx = rainCanvas.getContext("2d");
const rainMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const calmEnough = !rainMotion.matches;
let rainStill = rainMotion.matches;

// how hard it comes down: spacing between streaks, how fast, how many run down the glass
const RAIN_LEVELS = {
  drizzle:  { spacing: 20, speed: 0.72, alpha: 0.8, glass: 58 },
  steady:   { spacing: 9,  speed: 1,    alpha: 1,   glass: 34 },
  downpour: { spacing: 5,  speed: 1.32, alpha: 1.1, glass: 21 },
};

const savedRain = localStorage.getItem("lateNight.rain");
let rainLevel = RAIN_LEVELS[savedRain] ? savedRain : "steady";
let drops = [];
let glassDrops = [];
let rainFrame = null;
let rainWidth = 1, rainHeight = 1, rainLastAt = null;
const rainBeadLayer = document.createElement("canvas");
let glassBeads = [];
let beadLayerChanged = false;

function sizeRain() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  rainWidth = Math.max(1, rainCanvas.clientWidth);
  rainHeight = Math.max(1, rainCanvas.clientHeight);
  const width = Math.round(rainWidth * dpr), height = Math.round(rainHeight * dpr);
  const changed = rainCanvas.width !== width || rainCanvas.height !== height;
  if (changed) { rainCanvas.width = width; rainCanvas.height = height; }
  rainCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return changed;
}

function seedDrops() {
  const level = RAIN_LEVELS[rainLevel];

  const count = Math.round(rainWidth / level.spacing);
  drops = Array.from({ length: count }, () => spawnDrop(true));

  const clinging = Math.round(rainWidth / level.glass);
  glassDrops = Array.from({ length: clinging }, () => spawnGlassDrop(true));
  const wetness = { drizzle: .6, steady: 1, downpour: 1.5 }[rainLevel];
  const beads = Math.min(220, Math.round(rainWidth * rainHeight / 2800 * wetness));
  glassBeads = Array.from({ length: beads }, spawnBead);
  rainBeadLayer.width = rainCanvas.width;
  rainBeadLayer.height = rainCanvas.height;
  beadLayerChanged = true;
}

function spawnBead() {
  return {
    x: Math.random() * rainWidth, y: Math.random() * rainHeight,
    r: .65 + Math.pow(Math.random(), 2) * 1.8, speed: 0, rest: 0,
  };
}

function paintBeadLayer(delta) {
  for (const bead of glassBeads) {
    if (bead.rest <= 0) continue;
    bead.rest -= delta;
    if (bead.rest <= 0) {
      Object.assign(bead, spawnBead());
      beadLayerChanged = true;
    }
  }
  if (!beadLayerChanged) return;
  const ctx = rainBeadLayer.getContext("2d");
  ctx.setTransform(rainCtx.getTransform());
  ctx.clearRect(0, 0, rainWidth, rainHeight);
  for (const bead of glassBeads) {
    if (bead.rest <= 0) paintWaterDrop(ctx, bead);
  }
  beadLayerChanged = false;
}

function collectGlassBeads(drop, previousY) {
  for (const bead of glassBeads) {
    if (bead.rest > 0) continue;
    // Test the whole descent so quick drops also collect beads between frames.
    const nearestY = Math.max(previousY, Math.min(drop.y, bead.y));
    const reach = drop.r + bead.r;
    if ((bead.x - drop.x) ** 2 + (bead.y - nearestY) ** 2 > reach ** 2) continue;
    drop.r = Math.min(8, Math.sqrt(drop.r ** 2 + bead.r ** 2));
    bead.rest = 120 + Math.random() * 300;
    beadLayerChanged = true;
  }
}

function paintWaterDrop(ctx, drop) {
  const { x, y, r } = drop, stretch = 1 + Math.min(.65, drop.speed * .1);
  const lens = ctx.createRadialGradient(x - r * .35, y - r * .5, r * .08, x, y, r * 1.2);
  lens.addColorStop(0, "rgba(229,241,255,.62)");
  lens.addColorStop(.32, "rgba(167,201,228,.14)");
  lens.addColorStop(.68, "rgba(15,30,48,.18)");
  lens.addColorStop(1, "rgba(183,218,244,.28)");
  ctx.fillStyle = lens;
  ctx.beginPath(); ctx.ellipse(x, y, r, r * stretch, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(196,224,244,.28)"; ctx.lineWidth = .45;
  ctx.beginPath(); ctx.ellipse(x, y, r * .83, r * stretch * .88, 0, .1, Math.PI * .85); ctx.stroke();
  ctx.fillStyle = "rgba(240,248,255,.65)";
  ctx.beginPath(); ctx.ellipse(x - r * .3, y - r * stretch * .43, r * .18, r * .1, -.5, 0, Math.PI * 2); ctx.fill();
  if (r > 2.5) {
    const warm = x < rainWidth * .5;
    ctx.strokeStyle = warm ? "rgba(255,199,144,.63)" : "rgba(168,206,255,.68)";
    ctx.lineWidth = r * .21;
    ctx.beginPath(); ctx.ellipse(x, y, r * .74, r * stretch * .68, 0, .58, 1.65); ctx.stroke();
  }
}

function spawnDrop(scattered = false) {
  // depth: 0 = far and faint, 1 = close and quick
  const depth = Math.random();
  const level = RAIN_LEVELS[rainLevel];
  return {
    x: Math.random() * rainWidth,
    y: scattered ? Math.random() * rainHeight : -40,
    length: (8 + depth * 22) * (0.75 + level.speed * 0.3),
    speed: (3 + depth * 9) * level.speed,
    width: 0.5 + depth * 0.9,
    alpha: (0.08 + depth * 0.22) * level.alpha,
  };
}

/* a fat drop that clings to the window, rests, then slides down leaving a trail */
function spawnGlassDrop(scattered = false) {
  return {
    x: Math.random() * rainWidth,
    y: scattered ? Math.random() * rainHeight : -20,
    r: 1.8 + Math.random() * 3.4,
    speed: 0,
    hold: Math.round(Math.random() * 280),
    sway: Math.random() * Math.PI * 2,
    trail: [],
  };
}

function drawGlassDrop(d, delta) {
  // the trail it left on the glass, slowly drying
  for (let i = d.trail.length - 1; i >= 0; i--) {
    const t = d.trail[i];
    t.alpha -= 0.0012 * delta;
    if (t.alpha <= 0) {
      d.trail.splice(i, 1);
      continue;
    }
  }
  if (d.trail.length > 1) {
    const first = d.trail[0], last = d.trail[d.trail.length - 1];
    const sheen = rainCtx.createLinearGradient(first.x, first.y, last.x, last.y + .01);
    sheen.addColorStop(0, "rgba(162,201,226,0)");
    sheen.addColorStop(1, `rgba(190,220,244,${last.alpha})`);
    rainCtx.strokeStyle = sheen; rainCtx.lineWidth = Math.max(.6, d.r * .38);
    rainCtx.beginPath(); rainCtx.moveTo(first.x, first.y);
    for (const point of d.trail) rainCtx.lineTo(point.x, point.y);
    rainCtx.stroke();
  }
  paintWaterDrop(rainCtx, d);
  if (delta <= 0) return;

  if (d.hold > 0) {
    d.hold -= delta;
    return;
  }

  const acceleration = 0.05 + d.r * 0.012;
  const before = d.y;
  d.y += d.speed * delta + acceleration * delta * delta / 2;
  d.speed += acceleration * delta;
  d.x += Math.sin(d.y * .025 + d.sway) * .12 * delta;
  collectGlassBeads(d, before);

  // leave a thin, uneven line of water behind
  for (let y = before; y < d.y; y += 3) {
    d.trail.push({
      x: d.x + (Math.random() - 0.5) * 0.8,
      y,
      r: d.r * (0.18 + Math.random() * 0.14),
      alpha: 0.13,
    });
  }
  if (d.trail.length > 96) d.trail.splice(0, d.trail.length - 96);

  // the drop spends itself on the way down
  if (d.r > 1.2) d.r -= 0.004 * delta;

  // heavier drops run further; small ones stall again
  if (d.speed > 0.6 && Math.random() < 1 - Math.pow(1 - 0.012, delta)) {
    d.speed = 0;
    d.hold = 30 + Math.random() * 160;
  }

  if (d.y - d.r > rainHeight) Object.assign(d, spawnGlassDrop());
}

function paintRainFrame(delta = 1) {
  rainCtx.clearRect(0, 0, rainWidth, rainHeight);
  rainCtx.lineCap = "round";
  paintBeadLayer(delta);
  if (rainBeadLayer.width > 0 && rainBeadLayer.height > 0) rainCtx.drawImage(rainBeadLayer, 0, 0, rainWidth, rainHeight);

  for (let i = 0; !rainStill && i < drops.length; i++) {
    const d = drops[i];
    rainCtx.strokeStyle = `rgba(190, 220, 255, ${d.alpha})`;
    rainCtx.lineWidth = d.width;
    rainCtx.beginPath();
    rainCtx.moveTo(d.x, d.y);
    rainCtx.lineTo(d.x - d.length * 0.12, d.y + d.length);
    rainCtx.stroke();

    d.y += d.speed * delta;
    d.x -= d.speed * 0.12 * delta;

    if (d.y > rainHeight) drops[i] = spawnDrop();
  }

  for (const d of glassDrops) drawGlassDrop(d, delta);
}

function drawRain(at) {
  if (document.hidden || rainStill || !isRainScene()) {
    rainFrame = null; rainLastAt = null;
    if (!document.hidden && isRainScene()) paintRainFrame(0);
    return;
  }
  const delta = rainLastAt === null ? 1 : Math.min(2, Math.max(0, (at - rainLastAt) / (1000 / 60)));
  rainLastAt = at;
  paintRainFrame(delta);
  rainFrame = requestAnimationFrame(drawRain);
}

function startRain() {
  if (document.hidden || rainFrame !== null) return;
  const resized = sizeRain();
  if (resized || !drops.length || !glassDrops.length) seedDrops();
  rainLastAt = null;
  rainCanvas.classList.add("is-on");
  paintRainFrame(0);
  if (!rainStill) rainFrame = requestAnimationFrame(drawRain);
}

function stopRain() {
  rainLastAt = null;
  rainCanvas.classList.remove("is-on");
  if (rainFrame !== null) cancelAnimationFrame(rainFrame);
  rainFrame = null;
  // let the fade finish before wiping the canvas
  setTimeout(() => {
    if (rainFrame === null && !rainCanvas.classList.contains("is-on")) rainCtx.clearRect(0, 0, rainWidth, rainHeight);
  }, 1600);
}

new ResizeObserver(() => {
  if (isRainScene() && !document.hidden && sizeRain()) { seedDrops(); paintRainFrame(0); }
}).observe(rainCanvas);

rainMotion.addEventListener("change", event => {
  rainStill = event.matches;
  if (rainFrame !== null) cancelAnimationFrame(rainFrame);
  rainFrame = null; rainLastAt = null;
  if (isRainScene()) startRain();
});

const rainSteps = document.querySelectorAll(".rain-step");

function setRainLevel(level, { save = true } = {}) {
  if (!RAIN_LEVELS[level]) level = "steady";
  rainLevel = level;
  document.body.dataset.rain = level;

  rainSteps.forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.rain === level);
  });

  if (drops.length) { seedDrops(); if (isRainScene()) paintRainFrame(0); }
  swapAmbience();
  if (save) localStorage.setItem("lateNight.rain", level);
}

rainSteps.forEach((btn) => {
  btn.addEventListener("click", () => setRainLevel(btn.dataset.rain));
});

window.addEventListener("resize", () => {
  if (rainFrame !== null) {
    sizeRain();
    seedDrops();
  }
});



// no reason to keep the weather running in an empty room
document.addEventListener("visibilitychange", () => {
  const mood = document.body.dataset.mood;

  if (document.hidden) {
    if (rainFrame !== null) {
      cancelAnimationFrame(rainFrame);
      rainFrame = null;
      rainLastAt = null;
    }
    if (starsFrame !== null) {
      cancelAnimationFrame(starsFrame);
      starsFrame = null;
    }
    starsLastAt = null;
    return;
  }

  if (isRainScene(mood)) startRain();
  syncWindowSky();
});


/* --- one slow drift, shared by the city lights and the sky --- */
const city = document.querySelector(".city");

let driftAimX = 0;
let driftAimY = 0;
let driftX = 0;
let driftY = 0;
let driftFrame = null;

function easeDrift() {
  driftX += (driftAimX - driftX) * 0.045;
  driftY += (driftAimY - driftY) * 0.045;
  city.style.transform = `translate3d(${driftX.toFixed(2)}px, ${driftY.toFixed(2)}px, 0)`;

  if (Math.abs(driftAimX - driftX) < 0.05 && Math.abs(driftAimY - driftY) < 0.05) {
    driftFrame = null;
    return;
  }
  driftFrame = requestAnimationFrame(easeDrift);
}

window.addEventListener("pointermove", (e) => {
  if (!calmEnough) return;
  driftAimX = (e.clientX / window.innerWidth - 0.5) * -16;
  driftAimY = (e.clientY / window.innerHeight - 0.5) * -9;
  if (driftFrame === null) driftFrame = requestAnimationFrame(easeDrift);
});

// when you leave, everything settles back to where it was
function settleDrift() {
  if (!calmEnough) return;
  driftAimX = 0;
  driftAimY = 0;
  if (driftFrame === null) driftFrame = requestAnimationFrame(easeDrift);
}

document.addEventListener("pointerleave", settleDrift);
window.addEventListener("blur", settleDrift);


/* --- keys --- */
const RAIN_ORDER = ["drizzle", "steady", "downpour"];
const hint = document.getElementById("hint");

function retireHint() {
  hint.classList.add("is-gone");
  localStorage.setItem("lateNight.knowsKeys", "1");
}

if (localStorage.getItem("lateNight.knowsKeys")) hint.classList.add("is-gone");

document.addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;

  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || "");
  if (typing || document.activeElement?.closest(".journal-history, .evening-library")) return;

  const number = Number(e.key);
  if (number >= 1 && number <= moodButtons.length) {
    const wanted = moodButtons[number - 1];
    if (wanted.offsetParent !== null) {
      setMood(wanted.dataset.mood);
      retireHint();
      return;
    }
  }

  if (document.body.dataset.mood === "focus" && (e.key === " " || e.code === "Space")
      && !document.activeElement?.closest("button, summary, select")) {
    e.preventDefault();
    if (focusEndsAt) pauseFocus();
    else startFocus();
    retireHint();
    return;
  }

  // the arrows turn whatever is playing in this room
  const nudge = e.key === "ArrowUp" ? 0.05 : e.key === "ArrowDown" ? -0.05 : 0;
  if (nudge) {
    const mood = document.body.dataset.mood;

    if (mood === "music" && station === "tape") {
      e.preventDefault();
      setVolume(tapeVolume + nudge);
      retireHint();
      return;
    }

    if (listening && ambienceFor(mood)) {
      e.preventDefault();
      setRoomVolume(roomVolume + nudge);
      retireHint();
      return;
    }
  }

  if (!isRainScene()) return;

  const step = e.key === "[" ? -1 : e.key === "]" ? 1 : 0;
  if (!step) return;

  const next = RAIN_ORDER.indexOf(rainLevel) + step;
  if (next < 0 || next >= RAIN_ORDER.length) return;

  setRainLevel(RAIN_ORDER[next]);
  retireHint();
});


/* --- focus --- */
const FOCUS_PRESETS = [15, 25, 45, 60];

const savedMinutes = Number(localStorage.getItem("lateNight.focusMinutes"));
let focusMinutes = FOCUS_PRESETS.includes(savedMinutes) ? savedMinutes : 25;
let focusPhase = "focus";
let savedFocusSession = null;
let focusReady = false;
try { savedFocusSession = JSON.parse(localStorage.getItem("lateNight.focusSession")); } catch {}

function focusLength() {
  return (focusPhase === "break" ? 5 : focusMinutes) * 60 * 1000;
}

const focusBlock = document.getElementById("focus");
const focusTime = document.getElementById("focus-time");
const focusProgress = document.getElementById("focus-progress");
const focusToggle = document.getElementById("focus-toggle");
const focusReset = document.getElementById("focus-reset");
const focusNote = document.getElementById("focus-note");
const focusIntention = document.getElementById("focus-intention");
const windowFocus = document.getElementById("window-focus");
const windowFocusTime = document.getElementById("window-focus-time");
const windowFocusToggle = document.getElementById("window-focus-toggle");
const windowFocusLength = document.getElementById("window-focus-length");
for (const minutes of FOCUS_PRESETS) {
  windowFocusLength.add(new Option(`${minutes} minutes`, String(minutes)));
}
windowFocusLength.addEventListener("change", () => setFocusLength(Number(windowFocusLength.value)));
try { focusIntention.value = (localStorage.getItem("lateNight.intention") || "").slice(0, 100); } catch {}
function paintWindowFocus() {
  const shown = document.body.dataset.mood === "focus" || Boolean(focusEndsAt) || focusLeft < focusLength() || focusBlock.classList.contains("is-done");
  windowFocus.hidden = !shown;
  document.body.classList.toggle("has-window-focus", shown);
  windowFocusTime.textContent = focusTime.textContent;
  windowFocus.dataset.phase = focusPhase;
  windowFocus.dataset.running = String(Boolean(focusEndsAt));
  windowFocus.style.setProperty("--session-progress", focusProgress.style.getPropertyValue("--progress") || 0);
  const done = focusBlock.classList.contains("is-done");
  const paused = !focusEndsAt && focusLeft < focusLength();
  windowFocusLength.parentElement.hidden = focusPhase !== "focus" || Boolean(focusEndsAt) || paused || done;
  document.getElementById("window-focus-task").textContent = focusPhase === "break" ? "Look outside. Let your shoulders drop." : focusIntention.value.trim() || "Nothing else needs doing.";
  windowFocusToggle.textContent = focusEndsAt ? "pause" : done ? "once more" : paused ? "resume" : focusPhase === "break" ? "start break" : "start session";
  document.getElementById("window-focus-label").textContent = focusPhase === "break" ? done ? "COME BACK WHEN YOU FEEL LIKE IT" : "FIVE MINUTES FOR YOURSELF" : done ? "ENOUGH FOR NOW" : focusEndsAt ? "JUST THIS. JUST NOW." : "ONE SMALL THING";
  document.querySelectorAll("[data-focus-break]").forEach(button => {
    button.hidden = focusPhase !== "break" && !done;
    button.textContent = focusPhase === "break" ? "back to focus" : "take five minutes";
  });
  focusPresets.forEach(button => { button.disabled = Boolean(focusEndsAt); });
}
focusIntention.addEventListener("input", () => {
  try {
    localStorage.setItem("lateNight.intention", focusIntention.value);
    document.getElementById("focus-intention-note").textContent = "";
  } catch { document.getElementById("focus-intention-note").textContent = "Kept for this visit. Device storage unavailable."; }
  paintWindowFocus();
});
new MutationObserver(paintWindowFocus).observe(document.body, { attributes: true, attributeFilter: ["data-mood"] });

let focusLeft = focusLength();
let focusEndsAt = null;
let focusTick = null;

const BASE_TITLE = document.title;
function saveFocusSession() {
  if (!focusReady) return;
  try {
    localStorage.setItem("lateNight.focusSession", JSON.stringify({
      minutes: focusMinutes, phase: focusPhase, left: focusLeft,
      endsAt: focusEndsAt, done: focusBlock.classList.contains("is-done")
    }));
  } catch {
    focusNote.textContent = "Timer stays here. Device storage unavailable.";
    focusNote.classList.add("is-warning");
  }
}

function restoreFocusSession() {
  const saved = savedFocusSession;
  const length = (saved?.phase === "break" ? 5 : saved?.minutes) * 60000;
  if (saved && FOCUS_PRESETS.includes(saved.minutes) && ["focus", "break"].includes(saved.phase)
      && Number.isFinite(saved.left) && saved.left > 0 && saved.left <= length
      && typeof saved.done === "boolean" && (saved.endsAt === null ||
        Number.isFinite(saved.endsAt) && saved.endsAt > 0 && saved.endsAt <= Date.now() + length)
      && !(saved.done && saved.endsAt !== null)) {
    setFocusLength(saved.minutes, { save: false });
    focusPhase = saved.phase;
    focusLeft = saved.left;
    focusEndsAt = saved.endsAt;
    focusBlock.classList.toggle("is-done", saved.done);
    focusBlock.classList.toggle("is-running", Boolean(focusEndsAt));
    focusToggle.textContent = focusEndsAt ? "pause" : "start";
    if (saved.done) focusNote.textContent = focusPhase === "break" ? "No rush to begin again." : `that was ${focusMinutes} quiet minutes`;
    if (focusEndsAt) focusTick = setInterval(paintFocus, 250);
  }
  focusReady = true;
  paintFocus();
}

function paintFocus() {
  const left = focusBlock.classList.contains("is-done") ? 0 : Math.max(0, focusEndsAt ? focusEndsAt - Date.now() : focusLeft);
  const total = Math.ceil(left / 1000);
  const mm = String(Math.floor(total / 60)).padStart(2, "0");
  const ss = String(total % 60).padStart(2, "0");
  focusTime.textContent = `${mm}:${ss}`;
  const progress = Math.min(1, Math.max(0, 1 - left / focusLength()));
  focusProgress.style.setProperty("--progress", progress);
  focusProgress.setAttribute("aria-valuenow", String(Math.round(progress * 100)));

  // so the session is still visible from another window
  document.title = focusEndsAt ? `${mm}:${ss} — ${BASE_TITLE}` : BASE_TITLE;

  if (focusEndsAt && left <= 0) finishFocus();
  paintWindowFocus();
}

function startFocus() {
  if (focusEndsAt) return;
  focusEndsAt = Date.now() + focusLeft;
  focusToggle.textContent = "pause";
  focusBlock.classList.add("is-running");
  focusBlock.classList.remove("is-done");
  focusNote.textContent = "";
  focusNote.classList.remove("is-warning");
  focusTick = setInterval(paintFocus, 250);
  saveFocusSession();
  paintFocus();
}

function pauseFocus() {
  if (!focusEndsAt) return;
  if (focusEndsAt <= Date.now()) { finishFocus(); return; }
  focusLeft = Math.max(0, focusEndsAt - Date.now());
  focusEndsAt = null;
  clearInterval(focusTick);
  focusTick = null;
  focusToggle.textContent = "start";
  focusBlock.classList.remove("is-running");
  saveFocusSession();
  paintFocus();
}

function resetFocus() {
  clearInterval(focusTick);
  focusTick = null;
  focusEndsAt = null;
  focusLeft = focusLength();
  focusToggle.textContent = "start";
  focusBlock.classList.remove("is-running", "is-done");
  focusNote.textContent = "";
  focusNote.classList.remove("is-warning");
  saveFocusSession();
  paintFocus();
}

function finishFocus() {
  clearInterval(focusTick);
  focusTick = null;
  focusEndsAt = null;
  focusLeft = focusLength();
  focusToggle.textContent = "start";
  focusBlock.classList.remove("is-running");
  focusBlock.classList.add("is-done");
  focusTime.textContent = "00:00";
  document.title = BASE_TITLE;
  focusNote.textContent = focusPhase === "break" ? "No rush to begin again." : `that was ${focusMinutes} quiet minutes`;
  // Save the completed state before counting so a refresh cannot count it again.
  saveFocusSession();
  if (focusPhase === "focus") {
    try { keepSession(focusMinutes); } catch {
      focusNote.textContent += " / Stats could not be saved on this device.";
      focusNote.classList.add("is-warning");
    }
  }
  focusProgress.style.setProperty("--progress", 1);
  focusProgress.setAttribute("aria-valuenow", "100");
  paintWindowFocus();
}

const focusPresets = document.querySelectorAll(".focus-preset");

function setFocusLength(minutes, { save = true } = {}) {
  if (!FOCUS_PRESETS.includes(minutes)) minutes = 25;
  focusMinutes = minutes;
  windowFocusLength.value = String(minutes);
  focusPhase = "focus";

  focusPresets.forEach((btn) => {
    const selected = Number(btn.dataset.minutes) === minutes;
    btn.classList.toggle("is-active", selected);
    btn.setAttribute("aria-pressed", String(selected));
  });

  resetFocus();
  if (save) {
    try { localStorage.setItem("lateNight.focusMinutes", String(minutes)); } catch {}
  }
}

focusPresets.forEach((btn) => {
  btn.addEventListener("click", () => setFocusLength(Number(btn.dataset.minutes)));
});

focusToggle.addEventListener("click", () => {
  if (focusEndsAt) pauseFocus();
  else startFocus();
});

focusReset.addEventListener("click", resetFocus);
windowFocusToggle.addEventListener("click", () => {
  if (focusEndsAt) pauseFocus();
  else startFocus();
});
document.querySelectorAll("[data-focus-break]").forEach(button => button.addEventListener("click", () => {
  if (focusPhase === "break") {
    focusPhase = "focus";
    resetFocus();
  } else {
    focusPhase = "break";
    resetFocus();
    startFocus();
  }
}));

setFocusLength(focusMinutes, { save: false });
document.addEventListener("visibilitychange", () => { if (!document.hidden) paintFocus(); });

/* A quiet room keeps the same scene and audio; Escape brings the desk back. */
const quietRoomButton = document.getElementById("quiet-room");
function setQuietRoom(on) {
  document.body.classList.toggle("is-quiet", on);
  document.getElementById(on ? "window-view" : "listen-controls").append(document.querySelector(".scene-footer"));
  quietRoomButton.setAttribute("aria-pressed", String(on));
  quietRoomButton.textContent = on ? "← back to the room" : "quiet room ↗";
  quietRoomButton.focus({ preventScroll: true });
  document.getElementById("window-view").scrollIntoView({ block: "center", behavior: "instant" });
  window.dispatchEvent(new Event("resize"));
}
quietRoomButton.addEventListener("click", () => setQuietRoom(!document.body.classList.contains("is-quiet")));
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && document.body.classList.contains("is-quiet")) {
    setQuietRoom(false);
  }
});


/* A short, optional rhythm, independent of music and focus statistics. */
const breathPanel = document.getElementById("breathing-ritual");
const BREATH_PACES = { gentle: [4000,6000], even: [4000,4000] };
let breathMinutes = 1;
let breathPace = "gentle";
try {
  const saved = JSON.parse(localStorage.getItem("lateNight.breathing"));
  if (saved && [1,3,5].includes(saved.minutes) && Object.hasOwn(BREATH_PACES,saved.pace)) {
    breathMinutes = saved.minutes;
    breathPace = saved.pace;
  }
} catch {}
let breathState = "idle";
let breathElapsed = 0;
let breathStartedAt = null;
let breathTick = null;
let breathLength = breathMinutes * 60000;
function breathElapsedNow() {
  return Math.min(breathLength, breathElapsed + (breathState === "running" ? Math.max(0, Date.now() - breathStartedAt) : 0));
}
function paintBreathing() {
  const elapsed = breathElapsedNow();
  if (breathState === "running" && elapsed >= breathLength) {
    breathElapsed = breathLength;
    breathState = "done";
    breathStartedAt = null;
    clearInterval(breathTick);
    breathTick = null;
    document.getElementById("breath-note").textContent = "A little space. Come back whenever you like.";
    if (document.body.dataset.mood === "sleep") scheduleDoze();
  }
  const [inTime,outTime] = BREATH_PACES[breathPace];
  const cycle = elapsed % (inTime + outTime);
  const incoming = cycle < inTime;
  const fraction = incoming ? cycle / inTime : 1 - (cycle - inTime) / outTime;
  const phase = breathState === "idle" ? "your own pace is fine" : breathState === "done" ? "just be here" : breathState === "paused" ? "stillness" : incoming ? "breathe in" : "breathe out";
  const seconds = Math.ceil((breathLength - elapsed) / 1000);
  const time = `${String(Math.floor(seconds / 60)).padStart(2,"0")}:${String(seconds % 60).padStart(2,"0")}`;
  const growth = breathState === "idle" || breathState === "done" ? .65 : .6 + .4 * (1 - Math.cos(Math.PI * fraction)) / 2;
  document.documentElement.style.setProperty("--breath-growth", String(growth));
  // Announce phase changes once, without rebuilding live text on every light tick.
  document.querySelectorAll("[data-breath-phase]").forEach(element => { if (element.textContent !== phase) element.textContent = phase; });
  document.querySelectorAll("[data-breath-time]").forEach(element => { if (element.textContent !== time) element.textContent = time; });
  document.querySelectorAll("[data-breath-toggle]").forEach(button => { button.textContent = breathState === "running" ? "pause" : breathState === "paused" ? "continue" : breathState === "done" ? "once more" : "begin"; });
  breathPanel.hidden = document.body.dataset.mood !== "calm" && breathState === "idle";
  breathPanel.dataset.state = breathState;
  document.getElementById("window-breathing").hidden = breathState === "idle";
  document.body.classList.toggle("has-breath-ritual", breathState !== "idle");
  document.getElementById("breath-arrive").textContent = breathState === "running" || breathState === "paused" ? "◯ back to the rhythm" : "◯ take a breath";
  document.querySelectorAll("button[data-breath-minutes],button[data-breath-pace]").forEach(button => {
    button.disabled = breathState === "running" || breathState === "paused";
    button.setAttribute("aria-pressed", String(button.dataset.breathMinutes ? Number(button.dataset.breathMinutes) === breathMinutes : button.dataset.breathPace === breathPace));
  });
}
function startBreathing() {
  if (breathState === "running" || document.hidden) return;
  if (breathState === "done") breathElapsed = 0;
  breathStartedAt = Date.now();
  breathState = "running";
  if (document.body.dataset.mood === "sleep") {
    clearDoze();
    document.body.classList.remove("is-dozing", "is-deeper");
  }
  document.getElementById("breath-note").textContent = "A little space, at your own pace.";
  breathTick = setInterval(paintBreathing, 100);
  paintBreathing();
}
function pauseBreathing() {
  if (breathState !== "running") return;
  if (breathElapsedNow() >= breathLength) { paintBreathing(); return; }
  breathElapsed = breathElapsedNow();
  breathStartedAt = null;
  breathState = "paused";
  clearInterval(breathTick);
  breathTick = null;
  document.getElementById("breath-note").textContent = "Paused. No need to catch up.";
  if (document.body.dataset.mood === "sleep") scheduleDoze();
  paintBreathing();
}
function resetBreathing() {
  clearInterval(breathTick);
  breathTick = null;
  breathElapsed = 0;
  breathStartedAt = null;
  breathState = "idle";
  if (document.body.dataset.mood === "sleep") scheduleDoze();
  document.getElementById("breath-note").textContent = "A quiet rhythm. Nothing to achieve.";
  paintBreathing();
  if (breathPanel.hidden || document.activeElement?.closest("#window-breathing")) {
    const arrive = document.getElementById("breath-arrive");
    revealRoomControl(arrive);
    arrive.focus({preventScroll:true});
  }
}
document.querySelectorAll("[data-breath-toggle]").forEach(button => button.addEventListener("click", () => breathState === "running" ? pauseBreathing() : startBreathing()));
document.querySelectorAll("[data-breath-reset]").forEach(button => button.addEventListener("click", resetBreathing));
document.getElementById("breath-arrive").addEventListener("click", () => {
  if (breathState === "idle" || breathState === "done") startBreathing();
  document.getElementById("window-view").scrollIntoView({block:"center",behavior:"instant"});
  document.querySelector("#window-breathing [data-breath-toggle]").focus({preventScroll:true});
});
document.querySelectorAll("button[data-breath-minutes],button[data-breath-pace]").forEach(button => button.addEventListener("click", () => {
  if (breathState === "running" || breathState === "paused") return;
  if (button.dataset.breathMinutes) breathMinutes = Number(button.dataset.breathMinutes);
  else breathPace = button.dataset.breathPace;
  breathLength = breathMinutes * 60000;
  resetBreathing();
  try { localStorage.setItem("lateNight.breathing",JSON.stringify({minutes:breathMinutes,pace:breathPace})); }
  catch { document.getElementById("breath-note").textContent = "Kept for this visit. Device storage unavailable."; }
}));
new MutationObserver(paintBreathing).observe(document.body, {attributes:true, attributeFilter:["data-mood"]});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && breathState === "running") {
    pauseBreathing();
    if (breathState === "paused") document.getElementById("breath-note").textContent = "Paused while you were away. Continue whenever you like.";
  }
});
paintBreathing();

/* --- one line for tonight --- */
const TONIGHT_LINES = [
  "You don't need to rush tonight.",
  "One small thing is enough.",
  "The day is allowed to end unfinished.",
  "Nothing is expected of you for the next hour.",
  "Somewhere it is raining on an empty street.",
  "Let the noise settle.",
  "The city is asleep, mostly.",
  "Leave tomorrow where it is.",
  "Warm light, quiet room, nothing urgent.",
  "You can close this and nothing breaks.",
  "Slow is a fine speed.",
  "Half the lights are off already.",
  "Every window has someone behind it, winding down.",
  "The rest of it can wait until it is light again.",
];

function today() {
  const now = new Date();
  return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
}

// the same line all evening, a different one tomorrow
function lineForDay(key) {
  let hash = 0;
  for (const ch of key) hash = (hash * 31 + ch.charCodeAt(0)) % 100000;
  return TONIGHT_LINES[hash % TONIGHT_LINES.length];
}

document.getElementById("tonight").textContent = lineForDay(today());


/* --- tiny journal --- */
const journalChips = document.querySelectorAll(".chip");
const journalNote = document.getElementById("journal-note");
const journalCount = document.getElementById("journal-count");
const journalKept = document.getElementById("journal-kept");
const journalHistory = document.getElementById("journal-history");
const journalHistoryList = document.getElementById("journal-history-list");
const journalHistoryNote = document.getElementById("journal-history-note");
const journalOlder = document.getElementById("journal-older");
let journalHistoryLimit = 7;
const journalMoods = new Set(Array.from(journalChips, (chip) => chip.dataset.day));
let journalDate = today();
let journalMood = null;
let journalDirty = false;
let keptTimer = null;

function showJournalStatus(message, failed = false) {
  clearTimeout(keptTimer);
  journalKept.textContent = message;
  journalKept.classList.toggle("is-error", failed);
  journalKept.classList.add("is-shown");
  if (!failed) keptTimer = setTimeout(() => journalKept.classList.remove("is-shown"), 2200);
}

function readJournal() {
  const raw = localStorage.getItem("lateNight.journal");
  if (raw === null) return {};
  const entries = JSON.parse(raw);
  if (!entries || typeof entries !== "object" || Array.isArray(entries)) {
    throw new Error("Unreadable journal");
  }
  return entries;
}

// Save the note and mood together, before another click can repaint the editor.
function saveJournal() {
  try {
    const all = readJournal();
    if (journalNote.value.trim() || journalMood) {
      all[journalDate] = { note: journalNote.value, day: journalMood };
    } else {
      delete all[journalDate];
    }
    localStorage.setItem("lateNight.journal", JSON.stringify(all));
    journalDirty = false;
    showJournalStatus("saved on this device");
    if (journalHistory.open && historyView === "album") renderNightAlbum();
    return true;
  } catch {
    showJournalStatus("couldn't save / keep this tab open", true);
    return false;
  }
}

function paintJournal() {
  journalChips.forEach((chip) => {
    const picked = chip.dataset.day === journalMood;
    chip.classList.toggle("is-active", picked);
    chip.setAttribute("aria-pressed", String(picked));
  });
  journalCount.textContent = `${journalNote.value.length} / ${journalNote.maxLength}`;
}

function restoreJournal(date = journalDate) {
  try {
    const entry = readJournal()[date];
    journalDate = date;
    journalNote.value = typeof entry?.note === "string" ? entry.note : "";
    journalMood = journalMoods.has(entry?.day) ? entry.day : null;
    clearTimeout(keptTimer);
    journalKept.textContent = "";
    journalKept.classList.remove("is-shown", "is-error");
  } catch {
    showJournalStatus("saved notes unavailable / keep this tab open", true);
    return false;
  }
  paintJournal();
  return true;
}

journalChips.forEach((chip) => {
  chip.addEventListener("click", () => {
    // clicking the same one again takes it back
    journalMood = journalMood === chip.dataset.day ? null : chip.dataset.day;
    journalDirty = true;
    paintJournal();
    saveJournal();
  });
});

journalNote.addEventListener("input", () => {
  journalDirty = true;
  paintJournal();
  saveJournal();
});

// Retry a failed write on blur; a late-night draft keeps its original date.
journalNote.addEventListener("blur", () => {
  if (journalDirty) saveJournal();
});
window.addEventListener("pagehide", () => {
  if (journalDirty) saveJournal();
});

function refreshJournalDay() {
  if (document.hidden || today() === journalDate) return;
  if (journalDirty && !saveJournal()) return;
  if (!restoreJournal(today())) return;
  document.getElementById("tonight").textContent = lineForDay(journalDate);
  if (journalHistory.open) renderJournalHistory();
}

document.addEventListener("visibilitychange", refreshJournalDay);
window.addEventListener("focus", refreshJournalDay);
restoreJournal();

// Old keys are deliberately kept as YYYY-M-D; compare dates, not strings.
function journalEntryDate(key) {
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(key);
  if (!match) return null;
  const [, year, month, day] = match.map(Number);
  const date = new Date(year, month - 1, day, 12);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null;
}

function renderJournalHistory() {
  if (historyView === "album") renderNightAlbum();
  journalHistoryList.replaceChildren();
  journalOlder.hidden = true;
  let nights;
  try {
    const currentDate = journalEntryDate(journalDate);
    nights = Object.entries(readJournal()).map(([key, entry]) => ({
      date: journalEntryDate(key),
      note: typeof entry?.note === "string" ? entry.note : "",
      mood: journalMoods.has(entry?.day) ? entry.day : null,
    })).filter(entry => entry.date && entry.date < currentDate && (entry.note.trim() || entry.mood))
      .sort((a, b) => b.date - a.date);
  } catch {
    journalHistoryNote.textContent = "Saved nights couldn't be read. Close and reopen this list to retry.";
    return;
  }

  if (!nights.length) {
    journalHistoryNote.textContent = "Past notes will appear here after your next evening.";
    return;
  }

  const shown = nights.slice(0, journalHistoryLimit);
  const dateFormat = new Intl.DateTimeFormat(undefined, { year: "numeric", month: "short", day: "numeric" });
  shown.forEach(entry => {
    const item = document.createElement("li");
    item.className = "journal-entry";
    item.tabIndex = -1;
    const heading = document.createElement("div");
    heading.className = "journal-entry-heading";
    const time = document.createElement("time");
    time.dateTime = `${entry.date.getFullYear()}-${String(entry.date.getMonth() + 1).padStart(2, "0")}-${String(entry.date.getDate()).padStart(2, "0")}`;
    time.textContent = dateFormat.format(entry.date);
    heading.append(time);
    if (entry.mood) {
      const mood = document.createElement("span");
      mood.className = "journal-entry-mood";
      mood.textContent = Array.from(journalChips).find(chip => chip.dataset.day === entry.mood).textContent.trim();
      heading.append(mood);
    }
    item.append(heading);
    if (entry.note.trim()) {
      const note = document.createElement("p");
      note.className = "journal-entry-note";
      note.textContent = entry.note;
      item.append(note);
    }
    journalHistoryList.append(item);
  });
  journalHistoryNote.textContent = `${shown.length} of ${nights.length} saved ${nights.length === 1 ? "evening" : "evenings"} / on this device`;
  journalOlder.hidden = shown.length === nights.length;
}

/* An album reads the same local notes, without changing the editor. */
let historyView = "list";
try { if (localStorage.getItem("lateNight.historyView") === "album") historyView = "album"; } catch {}
let albumMonth = null;
let albumSelected = null;
let albumEntries = [];
function albumDateKey(date) { return `${date.getFullYear()}-${date.getMonth()+1}-${date.getDate()}`; }
function savedAlbumEntries() {
  return Object.entries(readJournal()).map(([key,value]) => ({
    date:journalEntryDate(key),note:typeof value?.note === "string" ? value.note : "",mood:journalMoods.has(value?.day) ? value.day : null
  })).filter(entry => entry.date && (entry.note.trim() || entry.mood)).sort((a,b) => b.date - a.date);
}
function paintAlbumLetter() {
  const entry = albumEntries.find(item => albumDateKey(item.date) === albumSelected);
  document.getElementById("album-letter").hidden = !entry;
  if (!entry) {
    document.getElementById("album-note").textContent = "";
    return;
  }
  document.getElementById("album-letter").dataset.emotion = entry.mood || "quiet";
  const time = document.getElementById("album-date");
  time.textContent = new Intl.DateTimeFormat(undefined,{year:"numeric",month:"long",day:"numeric"}).format(entry.date);
  time.dateTime = `${entry.date.getFullYear()}-${String(entry.date.getMonth()+1).padStart(2,"0")}-${String(entry.date.getDate()).padStart(2,"0")}`;
  const symbols = { good:"✧", normal:"○", tired:"☁", productive:"✦", quiet:"☾" };
  document.getElementById("album-emotion").textContent = entry.mood ? `${symbols[entry.mood]} ${entry.mood}` : "a night of your own";
  document.getElementById("album-note").textContent = entry.note.trim() ? entry.note : "A feeling was enough that evening.";
  const index = albumEntries.indexOf(entry);
  document.getElementById("album-older").disabled = index >= albumEntries.length-1;
  document.getElementById("album-newer").disabled = index <= 0;
}
function renderNightAlbum() {
  const status = document.getElementById("album-status");
  const days = document.getElementById("album-days");
  const focusedDay = document.activeElement?.dataset.albumDate;
  days.replaceChildren();
  try { albumEntries = savedAlbumEntries(); }
  catch {
    albumEntries = [];
    document.getElementById("album-letter").hidden = true;
    document.getElementById("album-prev").disabled = true;
    document.getElementById("album-next").disabled = true;
    document.getElementById("download-journal").disabled = true;
    status.textContent = "Saved nights couldn't be read. Close and reopen to retry.";
    return;
  }
  if (!albumMonth) {
    const latest = albumEntries[0]?.date || new Date();
    albumMonth = new Date(latest.getFullYear(),latest.getMonth(),1,12);
    albumSelected = albumEntries[0] ? albumDateKey(albumEntries[0].date) : null;
  }
  document.getElementById("download-journal").disabled = albumEntries.length === 0;
  const oldestMonth = albumEntries.at(-1)?.date;
  const newestMonth = albumEntries[0]?.date;
  if (oldestMonth && albumMonth.getFullYear()*12+albumMonth.getMonth() < oldestMonth.getFullYear()*12+oldestMonth.getMonth()) albumMonth = new Date(oldestMonth.getFullYear(),oldestMonth.getMonth(),1,12);
  if (newestMonth && albumMonth.getFullYear()*12+albumMonth.getMonth() > newestMonth.getFullYear()*12+newestMonth.getMonth()) albumMonth = new Date(newestMonth.getFullYear(),newestMonth.getMonth(),1,12);
  const year = albumMonth.getFullYear(), month = albumMonth.getMonth();
  const monthEntries = albumEntries.filter(entry => entry.date.getFullYear() === year && entry.date.getMonth() === month);
  if (!monthEntries.some(entry => albumDateKey(entry.date) === albumSelected)) albumSelected = monthEntries[0] ? albumDateKey(monthEntries[0].date) : null;
  document.getElementById("album-month-title").textContent = new Intl.DateTimeFormat(undefined,{year:"numeric",month:"long"}).format(albumMonth);
  const earliest = albumEntries.at(-1)?.date || new Date();
  const latest = albumEntries[0]?.date || new Date();
  document.getElementById("album-prev").disabled = year * 12 + month <= earliest.getFullYear() * 12 + earliest.getMonth();
  document.getElementById("album-next").disabled = year * 12 + month >= latest.getFullYear() * 12 + latest.getMonth();
  for (let blank = 0; blank < (albumMonth.getDay()+6)%7; blank++) {
    const spacer = document.createElement("span"); spacer.setAttribute("aria-hidden","true"); days.append(spacer);
  }
  for (let day = 1; day <= new Date(year,month+1,0,12).getDate(); day++) {
    const date = new Date(year,month,day,12), key = albumDateKey(date);
    const entry = albumEntries.find(item => albumDateKey(item.date) === key);
    const button = document.createElement("button");
    button.type = "button"; button.textContent = String(day); button.dataset.albumDate = key;
    button.disabled = !entry;
    button.setAttribute("aria-label",`${new Intl.DateTimeFormat(undefined,{month:"long",day:"numeric",year:"numeric"}).format(date)}${entry ? ` / ${entry.mood || "saved note"}` : " / no note"}`);
    button.setAttribute("aria-pressed",String(key === albumSelected));
    if (key === today()) button.setAttribute("aria-current","date");
    if (entry) button.dataset.emotion = entry.mood || "note";
    button.addEventListener("click",() => {
      albumSelected = key;
      days.querySelectorAll("button").forEach(item => item.setAttribute("aria-pressed",String(item.dataset.albumDate === key)));
      paintAlbumLetter();
    });
    days.append(button);
  }
  status.textContent = monthEntries.length ? "Choose a marked evening. Your words stay on this device." : albumEntries.length ? "No saved evenings in this month." : "No saved notes yet. A quiet page is fine too.";
  paintAlbumLetter();
  if (focusedDay) {
    const target = Array.from(days.querySelectorAll("button:not(:disabled)")).find(button => button.dataset.albumDate === focusedDay) || days.querySelector("button[aria-pressed='true']:not(:disabled)");
    target?.focus({preventScroll:true});
  }
}
document.getElementById("album-prev").addEventListener("click",() => { albumMonth = new Date(albumMonth.getFullYear(),albumMonth.getMonth()-1,1,12); renderNightAlbum(); });
document.getElementById("album-next").addEventListener("click",() => { albumMonth = new Date(albumMonth.getFullYear(),albumMonth.getMonth()+1,1,12); renderNightAlbum(); });
function setHistoryView(view, { save = true } = {}) {
  historyView = view === "album" ? "album" : "list";
  document.getElementById("night-album").hidden = historyView !== "album";
  document.getElementById("journal-list-view").hidden = historyView !== "list";
  document.querySelectorAll("[data-history-view]").forEach(button => button.setAttribute("aria-pressed",String(button.dataset.historyView === historyView)));
  if (historyView === "album" && journalHistory.open) renderNightAlbum();
  if (save) { try { localStorage.setItem("lateNight.historyView",historyView); } catch {} }
}
document.querySelectorAll("[data-history-view]").forEach(button => button.addEventListener("click",() => setHistoryView(button.dataset.historyView)));
function browseAlbumNight(direction) {
  const index = albumEntries.findIndex(entry => albumDateKey(entry.date) === albumSelected);
  const entry = albumEntries[index+direction];
  if (!entry) return;
  albumSelected = albumDateKey(entry.date);
  albumMonth = new Date(entry.date.getFullYear(),entry.date.getMonth(),1,12);
  renderNightAlbum();
}
document.getElementById("album-older").addEventListener("click",() => browseAlbumNight(1));
document.getElementById("album-newer").addEventListener("click",() => browseAlbumNight(-1));
setHistoryView(historyView,{save:false});
document.getElementById("download-journal").addEventListener("click",() => {
  const status = document.getElementById("album-download-status");
  try {
    const saved = savedAlbumEntries();
    if (!saved.length) { status.textContent = "There are no saved notes to download yet."; return; }
    const iso = date => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
    const text = "LATE NIGHT\nA little collection of saved evenings.\n\n" + saved.map(entry => `${iso(entry.date)}${entry.mood ? ` · ${entry.mood}` : ""}\n${entry.note.trim() ? entry.note : "A feeling was enough that evening."}`).join("\n\n———\n\n") + "\n";
    const url = URL.createObjectURL(new Blob(["\ufeff",text],{type:"text/plain;charset=utf-8"}));
    const link = document.createElement("a");
    link.href = url;
    link.download = `late-night-notes-${iso(new Date())}.txt`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url),1000);
    status.textContent = "Text file prepared. Keep it wherever you like.";
  } catch { status.textContent = "Saved notes couldn't be read. Reopen the album to retry."; }
});

journalHistory.addEventListener("toggle", () => {
  document.body.classList.toggle("is-reading-journal", journalHistory.open);
  if (!journalHistory.open) return;
  journalHistoryLimit = 7;
  renderJournalHistory();
});

journalOlder.addEventListener("click", () => {
  const previousCount = journalHistoryList.children.length;
  journalHistoryLimit += 7;
  renderJournalHistory();
  journalHistoryList.children[previousCount]?.focus();
});

window.addEventListener("storage", event => {
  if ((event.key === "lateNight.journal" || event.key === null) && journalHistory.open) renderJournalHistory();
});


/* --- traces of the nights before --- */
const traces = document.getElementById("traces");

function readStats() {
  try {
    return JSON.parse(localStorage.getItem("lateNight.stats")) || {};
  } catch {
    return {};
  }
}

function writeStats(stats) {
  localStorage.setItem("lateNight.stats", JSON.stringify(stats));
}

function yesterday() {
  const then = new Date(Date.now() - 86400000);
  return `${then.getFullYear()}-${then.getMonth() + 1}-${then.getDate()}`;
}

function countTonight() {
  const stats = readStats();
  if (stats.lastNight === today()) return stats;

  stats.nights = (stats.nights || 0) + 1;
  stats.streak = stats.lastNight === yesterday() ? (stats.streak || 0) + 1 : 1;
  stats.lastNight = today();

  writeStats(stats);
  return stats;
}

// only finished sessions count — pausing and walking away does not
function keepSession(minutes) {
  const stats = readStats();
  stats.sessions = (stats.sessions || 0) + 1;
  stats.minutes = (stats.minutes || 0) + minutes;
  writeStats(stats);
  paintTraces();
}

function paintTraces() {
  const stats = readStats();
  const parts = [];

  parts.push(`${stats.nights || 1} ${stats.nights === 1 ? "night" : "nights"} here`);
  if (stats.streak > 1) parts.push(`${stats.streak} in a row`);
  if (stats.sessions) {
    parts.push(`${stats.sessions} ${stats.sessions === 1 ? "session" : "sessions"}`);
    parts.push(`${stats.minutes} minutes focused`);
  }

  traces.textContent = parts.join(" / ");
}

countTonight();
paintTraces();


/* --- stars --- */
const starsCanvas = document.getElementById("stars");
const starsCtx = starsCanvas.getContext("2d");
let starsStill = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

let stars = [];
let starsFrame = null;
let starsClock = 0;
let starsWidth = 1, starsHeight = 1, starsLastAt = null;

function sizeStars() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  starsWidth = Math.max(1, starsCanvas.clientWidth);
  starsHeight = Math.max(1, starsCanvas.clientHeight);
  const width = Math.round(starsWidth * dpr), height = Math.round(starsHeight * dpr);
  const changed = starsCanvas.width !== width || starsCanvas.height !== height;
  if (changed) { starsCanvas.width = width; starsCanvas.height = height; }
  starsCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return changed;
}

function seedStars() {
  const count = Math.max(32, Math.min(320, Math.round(starsWidth * starsHeight / 2300)));
  stars = Array.from({ length: count }, () => {
    // depth: 0 = far and still, 1 = near and drifting
    const depth = Math.random();
    return {
      depth,
      x: Math.random() * starsWidth,
      y: Math.random() * starsHeight,
      r: 0.4 + depth * 1.1,
      drift: 0.015 + depth * 0.075,
      base: 0.25 + depth * 0.5,
      phase: Math.random() * Math.PI * 2,
      blink: 0.0008 + Math.random() * 0.0022,
      warm: Math.random() < 0.22,
    };
  });
}

// once in a long while, something crosses the sky
let comet = null;
let nextCometAt = Date.now() + 65000 + Math.random() * 45000;

function maybeComet() {
  if (comet || Date.now() < nextCometAt) return;
  launchComet();
}
function launchComet() {
  if (comet || starsFrame === null || document.hidden || starsStill || !hasStarSky()) return false;
  const x = Math.random() * starsWidth * .25;
  const y = starsHeight * (.07 + Math.random() * .1);
  comet = {
    x, y, startX: x, startY: y, startedAt: Date.now(),
    vx: starsWidth * .005, vy: starsHeight * .0013, life: 1,
  };
  nextCometAt = Date.now() + 65000 + Math.random() * 45000;
  return true;
}

function drawComet() {
  if (!comet) return;
  const frames = Math.max(0, (Date.now() - comet.startedAt) / (1000 / 60));
  comet.x = comet.startX + comet.vx * frames;
  comet.y = comet.startY + comet.vy * frames;
  comet.life = Math.max(0, 1 - frames / 125);
  if (!comet.life || comet.x > starsWidth + 60) { comet = null; return; }

  const tailX = comet.x - comet.vx * 14;
  const tailY = comet.y - comet.vy * 14;
  const trail = starsCtx.createLinearGradient(comet.x, comet.y, tailX, tailY);
  trail.addColorStop(0, `rgba(226, 236, 255, ${0.75 * comet.life})`);
  trail.addColorStop(1, "rgba(226, 236, 255, 0)");

  starsCtx.strokeStyle = trail;
  starsCtx.lineWidth = 1.4;
  starsCtx.lineCap = "round";
  starsCtx.beginPath();
  starsCtx.moveTo(comet.x, comet.y);
  starsCtx.lineTo(tailX, tailY);
  starsCtx.stroke();

}

function paintStarFrame(delta) {
  starsClock += delta * (1000 / 60);
  starsCtx.clearRect(0, 0, starsWidth, starsHeight);
  const still = starsStill;

  for (const s of stars) {
    const flicker = 0.68 + 0.32 * Math.sin(starsClock * s.blink + s.phase);
    const alpha = s.base * flicker;

    // the near stars swing further than the far ones
    const shiftX = still ? 0 : driftX * (0.25 + s.depth * 1.5);
    const shiftY = still ? 0 : driftY * (0.25 + s.depth * 1.5);

    starsCtx.fillStyle = s.warm
      ? `rgba(255, 224, 190, ${alpha})`
      : `rgba(206, 220, 255, ${alpha})`;
    starsCtx.beginPath();
    starsCtx.arc(s.x + shiftX, s.y + shiftY, s.r, 0, Math.PI * 2);
    starsCtx.fill();

    s.x -= s.drift * delta;
    if (s.x < -2) {
      s.x = starsWidth + 2;
      s.y = Math.random() * starsHeight;
    }
  }

}

function drawStars(at) {
  const delta = starsLastAt === null ? 0 : Math.min(2, Math.max(0, (at - starsLastAt) / (1000 / 60)));
  starsLastAt = at;
  paintStarFrame(delta);
  maybeComet();
  drawComet();
  starsFrame = requestAnimationFrame(drawStars);
}

function startStars() {
  if (sizeStars() || !stars.length) seedStars();
  starsCanvas.classList.add("is-on");
  if (starsStill) {
    if (starsFrame !== null) cancelAnimationFrame(starsFrame);
    starsFrame = null; starsLastAt = null; comet = null;
    paintStarFrame(0);
  } else if (starsFrame === null) {
    starsLastAt = null;
    paintStarFrame(0);
    starsFrame = requestAnimationFrame(drawStars);
  }
}

function stopStars() {
  starsCanvas.classList.remove("is-on");
  if (starsFrame !== null) cancelAnimationFrame(starsFrame);
  starsFrame = null; starsLastAt = null;
  comet = null;
  setTimeout(() => {
    if (!starsCanvas.classList.contains("is-on")) starsCtx.clearRect(0, 0, starsWidth, starsHeight);
  }, 2000);
}

new ResizeObserver(() => {
  if (!hasStarSky() || document.hidden) return;
  if (sizeStars()) {
    seedStars();
    paintStarFrame(0);
  }
}).observe(starsCanvas);


/* --- the room dozing off in the sleep mood --- */
const DOZE_AFTER = 25000;
const DEEPER_AFTER = 75000;

let dozeTimers = [];
let lastStir = 0;

function clearDoze() {
  dozeTimers.forEach(clearTimeout);
  dozeTimers = [];
}

function scheduleDoze() {
  clearDoze();
  if (document.body.dataset.mood !== "sleep" || breathState === "running") return;

  dozeTimers.push(
    setTimeout(() => document.body.classList.add("is-dozing"), DOZE_AFTER),
    setTimeout(() => document.body.classList.add("is-deeper"), DEEPER_AFTER)
  );
}

function stirRoom() {
  if (document.body.dataset.mood !== "sleep") return;

  const wasDim = document.body.classList.contains("is-dozing");
  if (!wasDim && Date.now() - lastStir < 1000) return;

  lastStir = Date.now();
  document.body.classList.remove("is-dozing", "is-deeper");
  scheduleDoze();
}

["pointermove", "pointerdown", "keydown", "wheel", "touchstart"].forEach((event) => {
  window.addEventListener(event, stirRoom, { passive: true });
});


/* --- the tape deck --- */
const player = document.getElementById("player");
const turntable = document.getElementById("turntable");
const sleeveHues = [272, 193, 28, 340, 150, 225];
const playerPlay = document.getElementById("player-play");
const playerNext = document.getElementById("player-next");
const playerTitle = document.getElementById("player-title");
const stationButtons = document.querySelectorAll(".station");
const radioFrame = document.getElementById("radio-frame");
const radioDial = document.getElementById("radio-dial");
const volumeSlider = document.getElementById("player-volume");

let tapeRunning = false;
/* real tapes, streamed straight from the Internet Archive */
let TAPES = [
  {
    title: "lofi lion — tame the beast",
    licence: "cc by 4.0",
    src: "https://archive.org/download/lofi-lion-tame-the-beast/LofiLion-TameTheBeast.mp3",
  },
];

// the rest of the rack lives in tapes.json, so it can grow without touching the code
async function loadTapeRack() {
  try {
    const rack = await fetch("tapes.json").then((r) => r.json());
    const shelf = rack.tapes.map((t) => ({
      title: t.title,
      licence: t.licence,
      src: rack.base + t.file,
    }));
    const extra = (rack.extra || []).map((t) => ({ ...t, src: t.url }));

    const current = TAPES[tapeIndex];
    const rackTapes = [...shelf, ...extra];
    if (!rackTapes.length) return;
    if ((tapeRunning || tapeAudio || rememberedTape() === current.src || tapeQueue.includes(current.src))
        && !rackTapes.some(tape => tape.src === current.src)) rackTapes.unshift(current);
    TAPES = rackTapes;
    const wanted = tapeRunning ? current.src : rememberedTape();
    const restored = TAPES.findIndex(tape => tape.src === wanted);
    tapeIndex = restored >= 0 ? restored : Math.floor(Math.random() * TAPES.length);
    if (!tapeRunning && TAPES[tapeIndex].src !== current.src) {
      ++tapeRequest;
      clearInterval(fadeStep);
      tapeAudio?.pause();
      tapeAudio = null;
    }
    paintTapeShelf();
    if (!tapeRunning && station === "tape") paintTape();
  } catch {
    // the one built-in tape will do
  }
}

const storedVolume = localStorage.getItem("lateNight.volume");
let tapeVolume = storedVolume === null ? 0.55 : Math.min(1, Math.max(0, Number(storedVolume) || 0));

let tapeIndex = Math.floor(Math.random() * TAPES.length);
let tapeAudio = null;
let fadeStep = null;
let tapeState = "idle";
let tapeError = "";
let tapeRequest = 0;
const tapeShelf = document.getElementById("tape-shelf");
const tapeChoice = document.getElementById("tape-choice");
const tapeKeep = document.getElementById("tape-keep");
const tapeFilter = document.getElementById("tape-filter");
const tapeKeptNote = document.getElementById("tape-kept-note");
let savedTapesOnly = false;
const keptTapes = new Set(readKeptTapes());
let tapeCollectionOpen = false;
let tapeSearch = "";
let rackVisible = 12;
let queueStorageBroken = false;
function readTapeQueue() {
  try {
    const stored = localStorage.getItem("lateNight.tapeQueue");
    if (stored === null) return [];
    const value = JSON.parse(stored);
    if (!value || value.version !== 1 || !Array.isArray(value.tracks) || value.tracks.length > 8
        || value.tracks.some(src => typeof src !== "string" || !src.length || src.length > 2048)
        || new Set(value.tracks).size !== value.tracks.length) throw new Error("Unreadable queue");
    return [...value.tracks];
  } catch { queueStorageBroken = true; return []; }
}
let tapeQueue = readTapeQueue();
let removedQueueTape = null;
const queueNote = document.getElementById("queue-note");
if (queueStorageBroken) queueNote.textContent = "Couldn't read the saved queue. Changes stay for this visit; previous data is left in place. Reload to retry.";
function rememberTapeQueue(message) {
  if (queueStorageBroken) {
    queueNote.textContent = "Queue changed for this visit. Couldn't read the saved queue; previous data is left in place.";
    return;
  }
  try {
    localStorage.setItem("lateNight.tapeQueue",JSON.stringify({version:1,tracks:tapeQueue}));
    queueNote.textContent = message;
  } catch { queueNote.textContent = "Queue changed for this visit. Couldn't save on this device; the previously saved order stays in place."; }
}
function focusQueueTape(src,action = "remove") {
  const row = [...document.getElementById("queue-list").children].find(item => item.dataset.queueSrc === src);
  (row?.querySelector(`[data-queue-action="${action}"]:not(:disabled)`) || row?.querySelector('button:not(:disabled)') || document.getElementById("queue-add")).focus({preventScroll:true});
}
function paintTapeQueue() {
  document.getElementById("queue-count").textContent = `${tapeQueue.length} / 8`;
  document.getElementById("queue-add").disabled = tapeQueue.length >= 8 || tapeQueue.includes(TAPES[tapeIndex].src);
  document.getElementById("queue-next").disabled = !tapeQueue.some(src => TAPES.some(tape => tape.src === src));
  document.getElementById("queue-clear").disabled = tapeQueue.length === 0;
  document.getElementById("queue-undo").hidden = !removedQueueTape;
  const list = document.getElementById("queue-list");
  list.replaceChildren();
  tapeQueue.forEach((src,position) => {
    const tape = TAPES.find(item => item.src === src);
    const row = document.createElement("li");
    row.dataset.queueSrc = src;
    const art = document.createElement("span");
    art.className = "queue-tape"; art.setAttribute("aria-hidden","true");
    art.style.setProperty("--queue-hue",String([272,193,28,340,150,225][position % 6]));
    art.append(document.createElement("i"),document.createElement("i"));
    const title = document.createElement("span");
    title.className = "queue-label";
    const number = document.createElement("small"); number.textContent = `SIDE ${String(position + 1).padStart(2,"0")}`;
    const name = document.createElement("strong"); name.textContent = tape?.title || "Recording not in the current shelf";
    title.append(number,name); row.append(art,title);
    const tools = document.createElement("div"); tools.className = "queue-row-actions";
    [["up","↑","Move earlier",position === 0],["down","↓","Move later",position === tapeQueue.length - 1],["remove","×","Remove",false]].forEach(([action,label,description,disabled]) => {
      const button = document.createElement("button"); button.type = "button";
      button.dataset.queueAction = action; button.textContent = label; button.disabled = disabled;
      button.setAttribute("aria-label",`${description}: ${tape?.title || "unavailable recording"}`);
      button.addEventListener("click",() => {
        const index = tapeQueue.indexOf(src);
        if (index < 0) return;
        if (action === "remove") {
          removedQueueTape = { src,index }; tapeQueue.splice(index,1);
        } else {
          const next = index + (action === "up" ? -1 : 1);
          if (next < 0 || next >= tapeQueue.length) return;
          [tapeQueue[index],tapeQueue[next]] = [tapeQueue[next],tapeQueue[index]];
        }
        paintTapeQueue(); paintTapeCollection();
        rememberTapeQueue(action === "remove" ? "Removed from up next. The playing tape stays on." : "Order changed. Playback stays where it is.");
        focusQueueTape(action === "remove" ? tapeQueue[Math.min(index,tapeQueue.length-1)] : src,action);
      }); tools.append(button);
    });
    row.append(tools); list.append(row);
  });
}
function queueTape(src) {
  if (!TAPES.some(tape => tape.src === src) || tapeQueue.includes(src) || tapeQueue.length >= 8) return;
  tapeQueue.push(src);
  paintTapeQueue(); paintTapeCollection();
  rememberTapeQueue("Added to the evening and kept on this device. The current recording keeps its place.");
}
document.getElementById("queue-add").addEventListener("click",() => queueTape(TAPES[tapeIndex].src));
function takeQueuedTape() {
  if (station !== "tape") return false;
  const position = tapeQueue.findIndex(src => TAPES.some(tape => tape.src === src));
  if (position < 0) return false;
  const [src] = tapeQueue.splice(position,1);
  chooseTape(src);
  rememberTapeQueue(`Next up: ${TAPES[tapeIndex].title}. ${tapeQueue.length ? `${tapeQueue.length} still lined up.` : "The regular shelf follows after this tape."}`);
  return true;
}
document.getElementById("queue-next").addEventListener("click",takeQueuedTape);
document.getElementById("queue-clear").addEventListener("click",() => {
  tapeQueue = []; removedQueueTape = null;
  paintTapeQueue(); paintTapeCollection();
  rememberTapeQueue("Queue cleared. The current recording keeps playing.");
  document.getElementById("queue-add").focus({preventScroll:true});
});
document.getElementById("queue-undo").addEventListener("click",() => {
  if (!removedQueueTape) return;
  if (tapeQueue.length >= 8 || tapeQueue.includes(removedQueueTape.src)) {
    queueNote.textContent = "Make room first, or remove the copy already in the queue."; return;
  }
  const {src,index} = removedQueueTape;
  tapeQueue.splice(Math.min(index,tapeQueue.length),0,src); removedQueueTape = null;
  paintTapeQueue(); paintTapeCollection();
  rememberTapeQueue("That recording is back in up next."); focusQueueTape(src);
});
function paintTapeCollection() {
  const collection = document.getElementById("tape-collection");
  const visible = tapeCollectionOpen && document.body.dataset.mood === "music" && document.body.dataset.station !== "radio";
  collection.hidden = !visible;
  document.getElementById("browse-tapes").setAttribute("aria-expanded",String(visible));
  if (!visible) return;
  const grid = document.getElementById("cassette-grid");
  const focusedSrc = document.activeElement?.closest(".cassette-item")?.dataset.tapeSrc;
  const focusedSave = document.activeElement?.classList.contains("cassette-save");
  const focusedQueue = document.activeElement?.classList.contains("cassette-queue");
  let restoredFocus = false;
  grid.replaceChildren();
  const matching = TAPES.map((tape,index) => ({tape,index})).filter(({tape}) => (!savedTapesOnly || keptTapes.has(tape.src)) && tape.title.toLocaleLowerCase().includes(tapeSearch));
  const result = matching.length ? `${Math.min(rackVisible,matching.length)} of ${matching.length} recordings` : "No recordings match. Try another title or show all tapes.";
  const resultLabel = document.getElementById("collection-results");
  if (resultLabel.textContent !== result) resultLabel.textContent = result;
  document.getElementById("collection-more").hidden = matching.length <= rackVisible;
  const savedCount = TAPES.filter(tape => keptTapes.has(tape.src)).length;
  document.getElementById("collection-filter").textContent = `saved / ${savedCount}`;
  document.getElementById("collection-filter").disabled = savedCount === 0;
  document.getElementById("collection-filter").setAttribute("aria-pressed",String(savedTapesOnly));
  matching.slice(0,rackVisible).forEach(({tape,index}) => {
    const item = document.createElement("article");
    item.className = "cassette-item";
    item.dataset.tapeSrc = tape.src;
    const card = document.createElement("button");
    card.type = "button";
    card.className = "cassette-card";
    card.dataset.tapeSrc = tape.src;
    card.style.setProperty("--cassette-hue", String(sleeveHues[index % sleeveHues.length]));
    const selected = index === tapeIndex;
    card.setAttribute("aria-pressed",String(selected));
    card.classList.toggle("is-spinning",selected && tapeState === "playing");
    const art = document.createElement("span");
    art.className = "cassette-art";
    art.setAttribute("aria-hidden","true");
    const label = document.createElement("span");
    label.className = "cassette-label";
    label.textContent = `LATE NIGHT / ${String(index+1).padStart(2,"0")}`;
    const reels = document.createElement("span");
    reels.className = "cassette-reels";
    reels.append(document.createElement("i"),document.createElement("i"));
    art.append(label,reels);
    const title = document.createElement("strong");
    title.textContent = tape.title;
    const note = document.createElement("small");
    note.textContent = selected ? tapeState === "playing" ? "playing / " + tape.licence : "selected / " + tape.licence : tape.licence;
    card.append(art,title,note);
    card.addEventListener("click",() => { if (index !== tapeIndex) chooseTape(tape.src); });
    const save = document.createElement("button");
    save.type = "button";
    save.className = "cassette-save";
    const kept = keptTapes.has(tape.src);
    save.textContent = kept ? "♥" : "♡";
    save.setAttribute("aria-pressed",String(kept));
    save.setAttribute("aria-label",`${kept ? "Remove" : "Save"} ${tape.title}${kept ? " from saved tapes" : ""}`);
    save.addEventListener("click",() => toggleKeptTape(tape.src));
    const queue = document.createElement("button");
    queue.type = "button"; queue.className = "cassette-queue";
    const queued = tapeQueue.includes(tape.src);
    queue.textContent = queued ? "✓ up next" : "＋ up next";
    queue.disabled = queued || tapeQueue.length >= 8;
    queue.setAttribute("aria-label",`${queued ? "Already queued" : "Queue"}: ${tape.title}`);
    queue.addEventListener("click",() => queueTape(tape.src));
    item.append(card,save,queue);
    grid.append(item);
    if (focusedSrc === tape.src) { (focusedQueue && !queue.disabled ? queue : focusedSave ? save : card).focus({preventScroll:true}); restoredFocus = true; }
  });
  if (focusedSrc && !restoredFocus && visible) document.getElementById("collection-search").focus({preventScroll:true});
}
document.getElementById("collection-search").addEventListener("input",event => {
  tapeSearch = event.target.value.trim().toLocaleLowerCase();
  rackVisible = 12;
  paintTapeCollection();
});
document.getElementById("collection-filter").addEventListener("click",() => {
  savedTapesOnly = !savedTapesOnly;
  rackVisible = 12;
  paintTapeShelf();
});
document.getElementById("collection-more").addEventListener("click",() => {
  const oldCount = document.querySelectorAll(".cassette-card").length;
  rackVisible += 12;
  paintTapeCollection();
  document.querySelectorAll(".cassette-card")[oldCount]?.focus({preventScroll:true});
});
document.getElementById("browse-tapes").addEventListener("click",() => {
  tapeCollectionOpen = !tapeCollectionOpen;
  paintTapeCollection();
  if (tapeCollectionOpen) {
    document.getElementById("tape-collection").scrollIntoView({block:"start",behavior:"instant"});
    document.getElementById("tape-collection").focus({preventScroll:true});
  }
});
document.getElementById("close-collection").addEventListener("click",() => {
  tapeCollectionOpen = false;
  paintTapeCollection();
  revealRoomControl(document.getElementById("browse-tapes"));
  document.getElementById("browse-tapes").focus();
});
new MutationObserver(paintTapeCollection).observe(document.body,{attributes:true,attributeFilter:["data-mood","data-station"]});

function readKeptTapes() {
  try {
    const value = JSON.parse(localStorage.getItem("lateNight.keptTapes") || "[]");
    return Array.isArray(value) ? value.filter(src => typeof src === "string") : [];
  } catch { return []; }
}

function rememberedTape() {
  try { return localStorage.getItem("lateNight.tape"); } catch { return null; }
}
function rememberTape() {
  try { localStorage.setItem("lateNight.tape", TAPES[tapeIndex].src); } catch { /* Playback still works. */ }
}
function paintTapeShelf() {
  const count = TAPES.filter(tape => keptTapes.has(tape.src)).length;
  if (!count) savedTapesOnly = false;
  tapeChoice.replaceChildren();
  TAPES.forEach(tape => {
    if (savedTapesOnly && !keptTapes.has(tape.src) && tape.src !== TAPES[tapeIndex].src) return;
    const option = document.createElement("option");
    option.value = tape.src;
    option.textContent = `${keptTapes.has(tape.src) ? "♥ " : ""}${tape.title}`;
    tapeChoice.append(option);
  });
  tapeChoice.value = TAPES[tapeIndex].src;
  const kept = keptTapes.has(TAPES[tapeIndex].src);
  tapeKeep.textContent = kept ? "♥ kept" : "♡ keep";
  tapeKeep.setAttribute("aria-pressed", String(kept));
  tapeKeep.setAttribute("aria-label", kept ? "Remove this tape from saved tapes" : "Save this tape");
  tapeFilter.textContent = `saved tapes / ${count}`;
  tapeFilter.disabled = count === 0;
  tapeFilter.setAttribute("aria-pressed", String(savedTapesOnly));
  paintTapeQueue();
  paintTapeCollection();
}
function chooseTape(src) {
  const index = TAPES.findIndex(tape => tape.src === src);
  if (index < 0) return;
  ++tapeRequest;
  clearInterval(fadeStep);
  if (tapeAudio) tapeAudio.pause();
  tapeAudio = null;
  tapeState = "idle";
  tapeError = "";
  tapeIndex = index;
  tapeKeptNote.textContent = "";
  rememberTape();
  paintTapeShelf();
  paintTape();
  if (tapeRunning) playTape();
}
tapeChoice.addEventListener("change", () => chooseTape(tapeChoice.value));
function toggleKeptTape(src) {
  if (keptTapes.has(src)) keptTapes.delete(src);
  else keptTapes.add(src);
  try {
    localStorage.setItem("lateNight.keptTapes", JSON.stringify([...keptTapes]));
    tapeKeptNote.textContent = keptTapes.has(src) ? "kept on this device" : "removed from saved tapes";
  } catch {
    tapeKeptNote.textContent = "changes kept for this visit / device storage unavailable";
  }
  document.getElementById("collection-save-note").textContent = tapeKeptNote.textContent;
  paintTapeShelf();
}
tapeKeep.addEventListener("click", () => toggleKeptTape(TAPES[tapeIndex].src));
tapeFilter.addEventListener("click", () => {
  savedTapesOnly = !savedTapesOnly;
  rackVisible = 12;
  paintTapeShelf();
});
paintTapeShelf();

function paintTape() {
  const tape = TAPES[tapeIndex];
  playerTitle.textContent = document.body.dataset.station === "radio" ? `lofi girl / ${currentRadio().name}` : `${tape.title} / ${tape.licence}`;
  turntable.dataset.playback = tapeState;
  turntable.style.setProperty("--label-hue", sleeveHues[tapeIndex % sleeveHues.length]);
  player.dataset.playback = tapeState;
  player.classList.toggle("is-playing",tapeState === "playing");
  playerPlay.textContent = tapeState === "loading" ? "loading" : tapeRunning ? "pause" : tapeError ? "retry" : "play";
  document.getElementById("tape-status").textContent = tapeState === "loading" ? "Finding the recording…" : tapeError || (tapeState === "playing" ? "A real recording. Settle in." : "Ready when you are.");
  paintTapeCollection();
  paintTapePosition();
  const sourceLink = document.getElementById("tape-source");
  try {
    const source = new URL(tape.src);
    const item = source.pathname.match(/^\/download\/([^/]+)\//);
    sourceLink.href = source.hostname === "archive.org" && item ? `https://archive.org/details/${item[1]}` : source.href;
    sourceLink.hidden = source.protocol !== "https:";
  } catch { sourceLink.hidden = true; }
  if (pocketPlayerReady) paintPocketPlayer();
}
function tapeTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "--:--";
  const whole = Math.floor(seconds);
  return `${String(Math.floor(whole/60)).padStart(2,"0")}:${String(whole%60).padStart(2,"0")}`;
}
function paintTapePosition() {
  const elapsed = Number.isFinite(tapeAudio?.currentTime) ? tapeAudio.currentTime : 0;
  const duration = tapeAudio?.duration;
  const seekable = Number.isFinite(duration) && duration > 0;
  document.getElementById("tape-elapsed").textContent = tapeTime(elapsed);
  document.getElementById("tape-duration").textContent = tapeTime(duration);
  const seek = document.getElementById("tape-seek");
  seek.disabled = !seekable;
  seek.value = seekable ? String(Math.min(1000,elapsed / duration * 1000)) : "0";
  turntable.style.setProperty("--groove-angle", (13 + 24 * Number(seek.value) / 1000) + "deg");
  seek.setAttribute("aria-valuetext",seekable ? `${tapeTime(elapsed)} of ${tapeTime(duration)}` : "Duration available when the recording loads");
  if (pocketPlayerReady) paintPocketPosition();
}
document.getElementById("tape-seek").addEventListener("input",event => {
  if (!tapeAudio || !Number.isFinite(tapeAudio.duration) || tapeAudio.duration <= 0) return;
  tapeAudio.currentTime = Number(event.target.value) / 1000 * tapeAudio.duration;
  paintTapePosition();
});
function failTape(error,track,request) {
  if (track !== tapeAudio || request !== tapeRequest || !tapeRunning) return;
  ++tapeRequest;
  clearInterval(fadeStep);
  fadeStep = null;
  track.pause();
  tapeRunning = false;
  tapeState = "error";
  tapeError = error?.name === "NotAllowedError" ? "Tap retry to start the recording." : "Recording unavailable. Retry, choose another tape or try radio.";
  paintTape();
}

function fadeAudio(target, seconds) {
  clearInterval(fadeStep);
  const track = tapeAudio;
  const from = Math.min(1,track.volume / Math.max(.001,eveningSoundGain));
  const steps = Math.max(1, Math.round(seconds * 25));
  let step = 0;

  fadeStep = setInterval(() => {
    step++;
    track.volume = Math.min(1, Math.max(0, (from + (target - from) * (step / steps)) * eveningSoundGain));
    if (step >= steps) {
      clearInterval(fadeStep);
      fadeStep = null;
      if (target === 0) track.pause();
    }
  }, 40);
}

function loadTape() {
  if (!tapeAudio) {
    tapeAudio = new Audio();
    tapeAudio.preload = "none";
    tapeAudio.volume = 0;

    const track = tapeAudio;
    ["loadedmetadata","durationchange","timeupdate","seeked"].forEach(name => track.addEventListener(name,() => { if (track === tapeAudio) paintTapePosition(); }));

    tapeAudio.addEventListener("ended", () => { if (track === tapeAudio && tapeRunning) nextTape(); });
  }

  tapeAudio.src = TAPES[tapeIndex].src;
}

function playTape() {
  const request = ++tapeRequest;
  if (tapeState === "error") {
    clearInterval(fadeStep);
    tapeAudio?.pause();
    tapeAudio = null;
  }
  if (!tapeAudio || !tapeAudio.src) loadTape();
  const track = tapeAudio;
  tapeState = "loading";
  tapeError = "";
  paintTape();
  track.onerror = () => failTape(track.error,track,request);
  track.play().then(() => {
    if (request !== tapeRequest || track !== tapeAudio || !tapeRunning) return;
    tapeState = "playing";
    paintTape();
  }).catch(error => failTape(error,track,request));
  fadeAudio(tapeVolume, 2.5);
}

function pauseTape() {
  ++tapeRequest;
  tapeState = "paused";
  tapeError = "";
  paintTape();
  if (tapeAudio) fadeAudio(0, 1.2);
}

function nextTape() {
  if (station !== "tape" || takeQueuedTape()) return;
  const shelf = savedTapesOnly ? TAPES.filter(tape => keptTapes.has(tape.src)) : TAPES;
  const current = shelf.findIndex(tape => tape.src === TAPES[tapeIndex].src);
  if (shelf.length) chooseTape(shelf[(current + 1) % shelf.length].src);
}

/* the other side: Lofi Girl's own streams, played in her own player.
   She restarts a broadcast now and then, which retires the old id. */
const RADIOS = [
  { key: "lofi", name: "lofi hip hop", id: "rFZHOHl-L8A" },
  { key: "house", name: "lofi house", id: "3PFJ9SETS4M" },
  { key: "synthwave", name: "synthwave", id: "4xDzrJKXOOY" },
  { key: "summer", name: "summer lofi", id: "0muHFBSiybw" },
  { key: "sleep", name: "deep sleep", id: "nI725iVsyoQ" },
];

let station = "tape";
let radioKey = localStorage.getItem("lateNight.radio") || "lofi";

function currentRadio() {
  return RADIOS.find((r) => r.key === radioKey) || RADIOS[0];
}

function buildRadioDial() {
  RADIOS.forEach((r) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "radio-channel";
    btn.dataset.radio = r.key;
    btn.textContent = r.name;
    btn.addEventListener("click", () => setRadio(r.key));
    radioDial.append(btn);
  });
}

function paintRadioDial() {
  radioDial.querySelectorAll(".radio-channel").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.radio === radioKey);
  });
}

function setRadio(key) {
  radioKey = key;
  localStorage.setItem("lateNight.radio", key);
  paintRadioDial();

  playerTitle.textContent = `lofi girl / ${currentRadio().name}`;
  closeRadio();
  openRadio();
}

function openRadio() {
  if (radioFrame.firstChild) return;

  const radio = currentRadio();
  const frame = document.createElement("iframe");
  frame.src = `https://www.youtube-nocookie.com/embed/${radio.id}?autoplay=1&rel=0`;
  frame.title = `Lofi Girl — ${radio.name} radio`;
  frame.allow = "autoplay; encrypted-media";
  frame.referrerPolicy = "strict-origin-when-cross-origin";
  frame.loading = "lazy";
  radioFrame.append(frame);
  if (pocketPlayerReady) paintPocketPlayer();
}

function closeRadio() {
  radioFrame.replaceChildren();
  if (pocketPlayerReady) paintPocketPlayer();
}

function setStation(next) {
  station = next;
  document.body.dataset.station = next;
  radioFrame.hidden = document.body.dataset.mood !== "music" || next !== "radio";
  radioDial.hidden = radioFrame.hidden;
  tapeShelf.hidden = next !== "tape";

  stationButtons.forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.station === next);
  });

  if (next === "radio") {
    if (tapeRunning) setTape(false);
    playerTitle.textContent = `lofi girl / ${currentRadio().name}`;
    paintRadioDial();
    openRadio();
  } else {
    closeRadio();
    paintTape();
  }
}

stationButtons.forEach((btn) => {
  btn.addEventListener("click", () => setStation(btn.dataset.station));
});

function setTape(running) {
  tapeRunning = running;

  if (running) playTape();
  else pauseTape();
}

function setVolume(value, { save = true } = {}) {
  tapeVolume = Math.min(1, Math.max(0, value));
  volumeSlider.value = String(Math.round(tapeVolume * 100));

  if (tapeAudio && !tapeAudio.paused) {
    clearInterval(fadeStep);
    fadeStep = null;
    tapeAudio.volume = tapeVolume * eveningSoundGain;
  }

  if (save) localStorage.setItem("lateNight.volume", String(tapeVolume));
  if (pocketPlayerReady) paintPocketPlayer();
}

volumeSlider.addEventListener("input", () => setVolume(Number(volumeSlider.value) / 100));

playerPlay.addEventListener("click", () => setTape(!tapeRunning));
playerNext.addEventListener("click", nextTape);

buildRadioDial();
setVolume(tapeVolume, { save: false });
setStation("tape");
loadTapeRack();



/* --- what the room sounds like: real recordings, streamed from the archive --- */
const RAIN_ARCHIVE = "https://archive.org/download/relaxingrainsounds/";

const RAIN_BY_STRENGTH = {
  drizzle: { src: RAIN_ARCHIVE + "Light%20Gentle%20Rain%20Part%201.mp3", level: 0.4, name: "light gentle rain" },
  steady: { src: RAIN_ARCHIVE + "Rain%20Trickling%20Sounds%20Part%201.mp3", level: 0.55, name: "rain trickling" },
  downpour: { src: RAIN_ARCHIVE + "Thunderstorm%20Out%20In%20The%20Fields.mp3", level: 0.7, name: "thunderstorm in the fields" },
};

const AMBIENCE = {
  calm: {
    src: "https://archive.org/download/ocean-sea-sounds/Gentle%20Ocean.mp3",
    level: 0.45,
    name: "gentle ocean",
  },
  focus: {
    src: "https://archive.org/download/relaxingsounds/FIRE%202%203h%20Blazing%20Fireplace.mp3",
    level: 0.4,
    name: "a fireplace, three hours of it",
  },
  sleep: {
    src: RAIN_ARCHIVE + "Light%20Gentle%20Rain%20Part%202.mp3",
    level: 0.22,
    name: "rain, far away",
  },
  space: {
    src: "./assets/floating-in-space.wav",
    level: 0.24,
    name: "floating in space",
  },
  aurora: {
    src: "./assets/floating-in-space.wav",
    level: 0.2,
    name: "floating in space",
  },
};

const listenButton = document.getElementById("listen");
const ambienceName = document.getElementById("ambience-name");
const roomSlider = document.getElementById("room-volume");
const AMBIENT_CHOICES = ["auto", "rain", "ocean", "fire", "space"];
let ambientChoice = "auto";
try {
  const saved = localStorage.getItem("lateNight.ambientChoice");
  if (AMBIENT_CHOICES.includes(saved)) ambientChoice = saved;
} catch { /* Follow the mood for this visit. */ }

function setAmbientChoice(value, { save = true, swap = true } = {}) {
  ambientChoice = AMBIENT_CHOICES.includes(value) ? value : "auto";
  document.body.dataset.ambient = ambientChoice;
  document.querySelectorAll("[data-ambient]").forEach(button => {
    if (button.tagName === "BUTTON") button.setAttribute("aria-pressed", String(button.dataset.ambient === ambientChoice));
  });
  document.getElementById("sound-choice-note").textContent = ambientChoice === "auto"
    ? "The recording follows your mood and rain setting."
    : "Your recording stays with you across moods. Weather stays as you set it.";
  if (save) {
    try { localStorage.setItem("lateNight.ambientChoice", ambientChoice); }
    catch { document.getElementById("sound-choice-note").textContent = "Chosen for this visit. Couldn't save on this device."; }
  }
  document.getElementById("rain-dial").hidden = !isRainScene() && ambientChoice !== "rain";
  if (swap) swapAmbience();
}

// one knob for the whole room, on top of each sound's own level
const storedRoom = localStorage.getItem("lateNight.roomVolume");
let roomVolume = storedRoom === null ? 1 : Math.min(1, Math.max(0, Number(storedRoom) || 0));

function levelOf(sound) {
  return sound.level * roomVolume;
}

let ambienceTrack = null;
let ambienceFade = null;
let ambienceRequest = 0;
let ambienceError = "";
let ambienceLoading = false;
let listening = localStorage.getItem("lateNight.listen") === "1";

function ambienceFor(mood) {
  if (ambientChoice === "rain") return RAIN_BY_STRENGTH[rainLevel];
  if (ambientChoice === "ocean") return AMBIENCE.calm;
  if (ambientChoice === "fire") return AMBIENCE.focus;
  if (ambientChoice === "space") return AMBIENCE.space;
  if (isRainScene(mood)) return RAIN_BY_STRENGTH[rainLevel];
  return AMBIENCE[mood] || null;
}

function paintAmbience() {
  const sound = ambienceFor(document.body.dataset.mood);

  document.body.classList.toggle("has-ambience", Boolean(sound));
  document.getElementById("ambience").hidden = !sound;
  document.body.classList.toggle("is-listening", listening);
  listenButton.classList.toggle("is-loading", ambienceLoading);
  listenButton.classList.toggle("is-on", listening);
  listenButton.setAttribute("aria-pressed", String(listening));
  listenButton.textContent = ambienceLoading ? "loading" : listening ? "listening" : ambienceError ? "retry" : "listen";
  ambienceName.textContent = ambienceLoading ? "tuning in…" : ambienceError || (sound ? `${sound.name}${listening ? "" : " / ready when you are"}` : "");
  const sourceLink = document.getElementById("ambient-source");
  sourceLink.hidden = !sound;
  if (sound) {
    const source = new URL(sound.src, document.baseURI);
    const item = source.hostname === "archive.org" && source.pathname.match(/^\/download\/([^/]+)\//);
    sourceLink.href = item ? `https://archive.org/details/${item[1]}` : "https://opengameart.org/content/floating-in-space";
  } else sourceLink.removeAttribute("href");
  document.getElementById("sound-shelf").classList.toggle("is-playing", listening && !ambienceLoading && !ambienceError && Boolean(sound));
  if (pocketPlayerReady) paintPocketPlayer();
}

// Every playback attempt owns its callbacks. Leaving a mood invalidates them.
function fadeAmbience(target, seconds, andThen) {
  clearInterval(ambienceFade);
  const track = ambienceTrack;
  if (!track) return;
  const from = Math.min(1,track.volume / Math.max(.001,eveningSoundGain));
  const steps = Math.max(1, Math.round(seconds * 25));
  let step = 0;
  ambienceFade = setInterval(() => {
    step++;
    track.volume = Math.min(1, Math.max(0, (from + (target - from) * step / steps) * eveningSoundGain));
    if (step >= steps) {
      clearInterval(ambienceFade);
      ambienceFade = null;
      if (andThen) andThen();
    }
  }, 40);
}

function handleAmbienceFailure(error, request) {
  if (request !== ambienceRequest || !listening) return;
  ++ambienceRequest;
  clearInterval(ambienceFade);
  ambienceTrack?.pause();
  ambienceLoading = false;
  listening = false;
  localStorage.setItem("lateNight.listen", "0");
  ambienceError = error?.name === "NotAllowedError"
    ? "tap listen to start" : "recording unavailable / tap retry";
  paintAmbience();
}

function startAmbience() {
  const sound = ambienceFor(document.body.dataset.mood);
  if (!listening || !sound) return;
  const request = ++ambienceRequest;
  clearInterval(ambienceFade);
  const src = new URL(sound.src, document.baseURI).href;
  if (!ambienceTrack || ambienceTrack.src !== src) {
    if (ambienceTrack) {
      ambienceTrack.onerror = null;
      ambienceTrack.pause();
    }
    ambienceTrack = new Audio(src);
    ambienceTrack.loop = true;
    ambienceTrack.preload = "none";
    ambienceTrack.volume = 0;
  }
  const track = ambienceTrack;
  ambienceError = "";
  ambienceLoading = track.paused;
  track.onerror = () => handleAmbienceFailure(track.error, request);
  paintAmbience();
  track.play().then(() => {
    if (request !== ambienceRequest) return;
    ambienceLoading = false;
    fadeAmbience(levelOf(ambienceFor(document.body.dataset.mood)), 1.4);
    paintAmbience();
  }).catch(error => handleAmbienceFailure(error, request));
}

function stopAmbience() {
  ++ambienceRequest;
  ambienceLoading = false;
  ambienceError = "";
  clearInterval(ambienceFade);
  if (ambienceTrack) {
    ambienceTrack.onerror = null;
    // Cancel a pending play immediately; otherwise it could start after leaving.
    if (ambienceTrack.paused || ambienceTrack.readyState < 3) ambienceTrack.pause();
    else {
      const track = ambienceTrack;
      fadeAmbience(0, 0.6, () => track.pause());
    }
  }
  paintAmbience();
}

function swapAmbience() {
  if (listening && ambienceFor(document.body.dataset.mood)) startAmbience();
  else stopAmbience();
}

function setRoomVolume(value, { save = true } = {}) {
  roomVolume = Math.min(1, Math.max(0, value));
  roomSlider.value = String(Math.round(roomVolume * 100));

  const sound = ambienceFor(document.body.dataset.mood);
  if (sound && ambienceTrack && !ambienceTrack.paused) {
    clearInterval(ambienceFade);
    ambienceFade = null;
    ambienceTrack.volume = levelOf(sound) * eveningSoundGain;
  }

  if (save) localStorage.setItem("lateNight.roomVolume", String(roomVolume));
  if (pocketPlayerReady) paintPocketPlayer();
}

roomSlider.addEventListener("input", () => setRoomVolume(Number(roomSlider.value) / 100));

listenButton.addEventListener("click", () => {
  if (listening) {
    listening = false;
    ambienceLoading = false;
    localStorage.setItem("lateNight.listen", "0");
    paintAmbience();
    stopAmbience();
    return;
  }

  ambienceError = "";
  listening = true;
  localStorage.setItem("lateNight.listen", "1");
  paintAmbience();
  startAmbience();
});

const musicRainButton = document.getElementById("music-rain");
function paintMusicRain() {
  musicRainButton.setAttribute("aria-pressed", String(musicRainEnabled));
  musicRainButton.replaceChildren(document.createTextNode(musicRainEnabled ? "rain is here −" : "add real rain ＋"));
}
musicRainButton.addEventListener("click", () => {
  setAmbientChoice("auto", { swap: false });
  musicRainEnabled = !musicRainEnabled;
  localStorage.setItem("lateNight.musicRain", musicRainEnabled ? "1" : "0");
  if (musicRainEnabled) {
    listening = true;
    localStorage.setItem("lateNight.listen", "1");
  }
  paintMusicRain();
  paintWeather();
  swapAmbience();
});
paintMusicRain();

document.querySelectorAll("button[data-ambient]").forEach(button => {
  button.addEventListener("click", () => setAmbientChoice(button.dataset.ambient));
});
setAmbientChoice(ambientChoice, { save: false, swap: false });

setRoomVolume(roomVolume, { save: false });
paintAmbience();
setRainLevel(rainLevel, { save: false });



/* --- the room's window and desk lamp --- */
const windowView = document.getElementById("window-view");
const windowLight = document.querySelector(".window-light");
windowView.addEventListener("pointermove", event => {
  if (event.pointerType !== "mouse" || cityMotion.matches) return;
  const bounds = windowView.getBoundingClientRect();
  windowLight.style.setProperty("--light-x", `${(event.clientX - bounds.left) / bounds.width * 100}%`);
  windowLight.style.setProperty("--light-y", `${(event.clientY - bounds.top) / bounds.height * 100}%`);
  windowView.classList.add("has-pointer-light");
}, { passive: true });
windowView.addEventListener("pointerleave", () => windowView.classList.remove("has-pointer-light"));

/* Three materials for the same window; sound and the view keep their own place. */
const ROOM_FINISHES = { cedar: "Cedar", steel: "Midnight steel", orbit: "Orbital" };
let roomFinish = "cedar", roomFinishUnreadable = false;
const finishButton = document.getElementById("room-finish");
const finishPanel = document.getElementById("room-finish-panel");
try {
  const saved = localStorage.getItem("lateNight.roomFinish");
  if (saved !== null) {
    if (!Object.hasOwn(ROOM_FINISHES, saved)) throw new Error("Unreadable room finish");
    roomFinish = saved;
  }
} catch {
  roomFinishUnreadable = true;
  document.getElementById("finish-storage-note").textContent = "Couldn't read the saved finish. Saved data is untouched; previews still work this visit.";
}
function setRoomFinish(value, { save = true } = {}) {
  if (!Object.hasOwn(ROOM_FINISHES, value)) return;
  roomFinish = value;
  windowView.dataset.finish = value;
  document.querySelectorAll("button[data-room-finish]").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.roomFinish === value)));
  document.getElementById("finish-note").textContent = `${ROOM_FINISHES[value]} / same music, same night.`;
  if (save && !roomFinishUnreadable) {
    try {
      localStorage.setItem("lateNight.roomFinish", value);
      document.getElementById("finish-storage-note").textContent = "";
    } catch { document.getElementById("finish-storage-note").textContent = "Finish changed for this visit. Couldn't save it; your previous choice is kept."; }
  }
}
function openRoomFinishes(open, { returnFocus = false } = {}) {
  finishPanel.hidden = !open;
  finishButton.setAttribute("aria-expanded", String(open));
  if (open) {
    windowView.scrollIntoView({ block: "center", behavior: "instant" });
    finishPanel.querySelector(`[data-room-finish="${roomFinish}"]`).focus({ preventScroll: true });
  } else if (returnFocus) {
    revealRoomControl(finishButton);
    finishButton.focus({ preventScroll: true });
  }
}
finishButton.addEventListener("click", () => openRoomFinishes(finishPanel.hidden));
document.getElementById("room-finish-close").addEventListener("click", () => openRoomFinishes(false, { returnFocus: true }));
document.querySelectorAll("button[data-room-finish]").forEach(button => button.addEventListener("click", () => setRoomFinish(button.dataset.roomFinish)));
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && !finishPanel.hidden) {
    event.preventDefault(); event.stopImmediatePropagation(); openRoomFinishes(false, { returnFocus: true });
  }
}, { capture: true });
document.addEventListener("pointerdown", event => {
  if (!finishPanel.contains(event.target) && !finishButton.contains(event.target)) openRoomFinishes(false);
});
setRoomFinish(roomFinish, { save: false });

/* A temporary fingertip sketch in the mist; no drawing is stored. */
const glassCanvas = document.getElementById("glass-sketch");
const glassContext = glassCanvas.getContext("2d");
const glassNote = document.getElementById("glass-note");
let glassMisted = false;
let glassDrawing = false;
let glassPointer = null;
let glassStrokes = [];
let glassFrame = null;
let glassWidth = 1, glassHeight = 1;
const GLASS_BRUSHES = { fine: .018, wide: .038 };
let glassBrush = "wide";
function describeGlass(message) {
  glassNote.textContent = message;
  document.getElementById("glass-window-status").textContent = message;
}
try {
  const saved = localStorage.getItem("lateNight.glassBrush");
  if (Object.hasOwn(GLASS_BRUSHES,saved)) glassBrush = saved;
} catch { /* The brush still works for this visit. */ }
function setGlassBrush(brush, { save = true } = {}) {
  if (!Object.hasOwn(GLASS_BRUSHES,brush)) return;
  glassBrush = brush;
  document.querySelectorAll("button[data-glass-brush]").forEach(button => button.setAttribute("aria-pressed",String(button.dataset.glassBrush === brush)));
  if (save) {
    try { localStorage.setItem("lateNight.glassBrush",brush); }
    catch { describeGlass("The brush changed for this visit. Couldn't remember it on this device."); }
  }
}
document.querySelectorAll("button[data-glass-brush]").forEach(button => button.addEventListener("click",() => setGlassBrush(button.dataset.glassBrush)));
setGlassBrush(glassBrush, { save: false });

function paintGlass() {
  glassFrame = null;
  const ctx = glassContext;
  if (!ctx || !glassMisted) return;
  ctx.globalCompositeOperation = "source-over";
  ctx.clearRect(0,0,glassWidth,glassHeight);
  const mist = ctx.createLinearGradient(0,0,0,glassHeight);
  mist.addColorStop(0,"#bdced97a");
  mist.addColorStop(.48,"#adc5d659");
  mist.addColorStop(1,"#d1dce58a");
  ctx.fillStyle = mist;
  ctx.fillRect(0,0,glassWidth,glassHeight);
  // Fixed, low-contrast droplets make this feel like glass, not a drawing board.
  ctx.fillStyle = "#e2ebee16";
  for (let i = 0; i < 70; i++) {
    const x = ((i * 137 + 31) % 997) / 997 * glassWidth;
    const y = ((i * 83 + 17) % 991) / 991 * glassHeight;
    ctx.beginPath(); ctx.ellipse(x,y,1 + i % 2,2 + i % 4,0,0,Math.PI * 2); ctx.fill();
  }
  ctx.globalCompositeOperation = "destination-out";
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.strokeStyle = ctx.fillStyle = "#000";
  for (const stroke of glassStrokes) {
    const frameWidth = Math.min(glassWidth,glassHeight * stroke.aspect);
    const frameHeight = frameWidth / stroke.aspect;
    const left = (glassWidth - frameWidth) / 2, top = (glassHeight - frameHeight) / 2;
    ctx.lineWidth = stroke.width * Math.min(frameWidth,frameHeight);
    ctx.beginPath();
    stroke.points.forEach(([x,y],i) => i ? ctx.lineTo(left + x * frameWidth,top + y * frameHeight) : ctx.moveTo(left + x * frameWidth,top + y * frameHeight));
    ctx.stroke();
    if (stroke.points.length === 1) {
      const [x,y] = stroke.points[0];
      ctx.beginPath(); ctx.arc(left + x * frameWidth,top + y * frameHeight,ctx.lineWidth / 2,0,Math.PI * 2); ctx.fill();
    }
  }
  ctx.globalCompositeOperation = "source-over";
}
function queueGlassPaint() {
  if (!glassMisted || document.hidden) return;
  if (glassFrame === null) glassFrame = requestAnimationFrame(paintGlass);
}
function sizeGlass() {
  const box = glassCanvas.getBoundingClientRect();
  if (!glassMisted || !box.width || !box.height || !glassContext) return;
  if (Math.abs(box.width - glassWidth) > .5 || Math.abs(box.height - glassHeight) > .5) endGlassStroke();
  glassWidth = box.width; glassHeight = box.height;
  const ratio = Math.min(window.devicePixelRatio || 1,2);
  glassCanvas.width = Math.round(glassWidth * ratio);
  glassCanvas.height = Math.round(glassHeight * ratio);
  glassContext.setTransform(ratio,0,0,ratio,0,0);
  queueGlassPaint();
}
function paintGlassControls() {
  glassCanvas.hidden = !glassMisted;
  glassCanvas.classList.toggle("is-drawing",glassDrawing);
  document.getElementById("glass-draw").setAttribute("aria-pressed",String(glassDrawing));
  document.getElementById("glass-draw").textContent = glassDrawing ? "pause drawing" : glassMisted ? "draw some more" : "start drawing";
  document.getElementById("glass-mist").disabled = !glassMisted;
  document.getElementById("glass-clear").disabled = !glassMisted;
  const quick = document.getElementById("window-glass");
  quick.textContent = glassMisted ? "×" : "♡";
  quick.setAttribute("aria-pressed",String(glassMisted));
  quick.setAttribute("aria-label",glassMisted ? "Clear misted glass" : "Trace a heart on misted glass");
}
function endGlassStroke() {
  const pointer = glassPointer;
  glassPointer = null;
  if (pointer !== null && glassCanvas.hasPointerCapture(pointer)) glassCanvas.releasePointerCapture(pointer);
}
function setGlassDrawing(on) {
  endGlassStroke();
  glassDrawing = Boolean(on) && Boolean(glassContext);
  if (glassDrawing) glassMisted = true;
  paintGlassControls(); sizeGlass();
  describeGlass(glassDrawing ? "Trace on the window with a mouse or finger. Pause drawing or press Escape to use the glass normally." : "Your marks can rest here. Nothing is saved or sent.");
}
function glassPoint(event) {
  const box = glassCanvas.getBoundingClientRect();
  return [Math.min(1,Math.max(0,(event.clientX - box.left) / box.width)),Math.min(1,Math.max(0,(event.clientY - box.top) / box.height))];
}
glassCanvas.addEventListener("pointerdown",event => {
  if (!glassDrawing || glassPointer !== null || event.button !== 0) return;
  event.preventDefault(); glassPointer = event.pointerId;
  glassCanvas.setPointerCapture(event.pointerId);
  glassStrokes.push({ width: GLASS_BRUSHES[glassBrush], aspect: glassWidth / glassHeight, points: [glassPoint(event)] });
  if (glassStrokes.length > 48) glassStrokes.shift();
  queueGlassPaint();
});
glassCanvas.addEventListener("pointermove",event => {
  if (event.pointerId !== glassPointer) return;
  const points = glassStrokes[glassStrokes.length - 1].points;
  const point = glassPoint(event), last = points[points.length - 1];
  if (Math.hypot((point[0] - last[0]) * glassWidth,(point[1] - last[1]) * glassHeight) < 2) return;
  points.push(point);
  if (points.length > 512) points.splice(1,points.length - 2,...points.slice(1,-1).filter((_,i) => i % 2 === 0));
  queueGlassPaint();
});
["pointerup","pointercancel","lostpointercapture"].forEach(name => glassCanvas.addEventListener(name,event => { if (event.pointerId === glassPointer) endGlassStroke(); }));
document.getElementById("glass-draw").addEventListener("click",() => {
  setGlassDrawing(!glassDrawing);
  if (glassDrawing) {
    windowView.scrollIntoView({behavior:"instant",block:"center"});
    windowView.focus({preventScroll:true});
  }
});
document.getElementById("glass-mist").addEventListener("click",() => {
  endGlassStroke(); glassStrokes = []; queueGlassPaint();
  describeGlass("A fresh veil of mist. Nothing needs keeping.");
});
function clearGlass() {
  endGlassStroke(); glassDrawing = glassMisted = false; glassStrokes = [];
  if (glassFrame !== null) cancelAnimationFrame(glassFrame);
  glassCanvas.width = glassCanvas.width;
  glassFrame = null; paintGlassControls();
  describeGlass("Clear glass. The marks are gone.");
}
document.getElementById("glass-clear").addEventListener("click",() => {
  clearGlass();
  document.getElementById("glass-draw").focus({preventScroll:true});
});
new ResizeObserver(sizeGlass).observe(document.getElementById("window-outside"));
document.addEventListener("visibilitychange",() => {
  if (document.hidden) {
    endGlassStroke();
    if (glassFrame !== null) cancelAnimationFrame(glassFrame);
    glassFrame = null;
  } else if (glassMisted) sizeGlass();
});
document.addEventListener("keydown",event => {
  if (event.key === "Escape" && glassDrawing) setGlassDrawing(false);
});
window.addEventListener("blur",endGlassStroke);

function traceGlassShape(shape) {
  if (!glassContext) return;
  endGlassStroke(); glassMisted = true;
  paintGlassControls(); sizeGlass();
  const points = [];
  // Draw in physical proportions so a narrow phone still gets a round heart.
  const size = Math.min(glassWidth * .36,glassHeight * .32);
  const cx = glassWidth * .73, cy = glassHeight * .63;
  for (let i = 0; i <= 96; i++) {
    const t = i / 96 * Math.PI * 2;
    let x, y;
    if (shape === "heart") {
      x = Math.pow(Math.sin(t),3);
      y = -(13 * Math.cos(t) - 5 * Math.cos(2*t) - 2 * Math.cos(3*t) - Math.cos(4*t)) / 16;
    } else {
      // Two smooth arcs meet at the tips of a crescent.
      const a = i <= 48 ? -Math.PI / 2 + i / 48 * Math.PI : Math.PI / 2 - (i - 48) / 48 * Math.PI;
      x = i <= 48 ? -Math.cos(a) * .85 : -Math.cos(a) * .5;
      y = Math.sin(a);
    }
    points.push([(cx + x * size / 2) / glassWidth,(cy + y * size / 2) / glassHeight]);
  }
  glassStrokes.push({ width: GLASS_BRUSHES[glassBrush], aspect: glassWidth / glassHeight, points });
  if (glassStrokes.length > 48) glassStrokes.shift();
  queueGlassPaint();
  describeGlass(`A ${shape === "heart" ? "heart" : "little moon"} on the glass. Here for this visit, never saved or sent.`);
}
["heart","moon"].forEach(shape => document.getElementById(`glass-${shape}`).addEventListener("click",() => {
  traceGlassShape(shape);
  windowView.scrollIntoView({behavior:"instant",block:"center"});
  windowView.focus({preventScroll:true});
}));
document.getElementById("window-glass").addEventListener("click",() => glassMisted ? clearGlass() : traceGlassShape("heart"));
const deskLamp = document.getElementById("desk-lamp");
const lightState = document.getElementById("light-state");
const lightButtons = document.querySelectorAll(".light-tones button");
let lightTone = "amber";
try {
  const saved = localStorage.getItem("lateNight.lightTone");
  if (["amber", "moon", "dim"].includes(saved)) lightTone = saved;
} catch { /* The lamp still works without device storage. */ }

function rememberLight(key, value) {
  try { localStorage.setItem(key, String(value)); } catch { /* Keep this visit's light. */ }
}

/* Cloth sits above the weather, below the readable window controls. */
let curtainAmount = 25;
let curtainFabric = "linen";
const CURTAIN_FABRICS = ["linen", "plum", "ink"];
function validCurtains(value) {
  return Boolean(value && typeof value === "object" && Number.isFinite(value.amount)
    && value.amount >= 0 && value.amount <= 100 && CURTAIN_FABRICS.includes(value.fabric));
}
try {
  const saved = JSON.parse(localStorage.getItem("lateNight.curtains") || "null");
  if (validCurtains(saved)) { curtainAmount = Math.round(saved.amount); curtainFabric = saved.fabric; }
} catch { /* Keep the folds open around this visit. */ }
function setCurtains(value, { fabric = curtainFabric, save = true } = {}) {
  curtainAmount = Number.isFinite(Number(value)) ? Math.min(100, Math.max(0, Math.round(Number(value)))) : 25;
  curtainFabric = CURTAIN_FABRICS.includes(fabric) ? fabric : "linen";
  windowView.style.setProperty("--curtain-width", `${curtainAmount * .3}%`);
  windowView.style.setProperty("--curtain-sign-top", curtainAmount > 55 ? "74%" : "55%");
  windowView.dataset.curtains = String(curtainAmount);
  windowView.dataset.fabric = curtainFabric;
  document.querySelectorAll("button[data-curtain]").forEach(button => button.setAttribute("aria-pressed", String(Number(button.dataset.curtain) === curtainAmount)));
  document.querySelectorAll("button[data-fabric]").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.fabric === curtainFabric)));
  document.getElementById("curtain-amount").value = String(curtainAmount);
  document.getElementById("curtain-level").value = `${curtainAmount}%`;
  document.getElementById("curtain-amount").setAttribute("aria-valuetext", `${curtainAmount} percent drawn`);
  document.getElementById("curtain-pull").setAttribute("aria-label", `${curtainAmount === 100 ? "Open" : "Draw"} the curtains${curtainAmount > 0 && curtainAmount < 100 ? " further" : ""}. Currently ${curtainAmount} percent drawn`);
  document.getElementById("curtain-note").textContent = curtainAmount === 0
    ? "The whole window is yours. Touch the pull to draw the curtains."
    : `${curtainFabric} / ${curtainAmount}% drawn. Touch the pull to change the folds.`;
  if (save) {
    try { localStorage.setItem("lateNight.curtains", JSON.stringify({ amount: curtainAmount, fabric: curtainFabric })); }
    catch { document.getElementById("curtain-note").textContent = "Adjusted for this visit. Couldn't save on this device."; }
  }
}
document.querySelectorAll("button[data-curtain]").forEach(button => button.addEventListener("click", () => setCurtains(Number(button.dataset.curtain))));
document.querySelectorAll("button[data-fabric]").forEach(button => button.addEventListener("click", () => setCurtains(curtainAmount, { fabric: button.dataset.fabric })));
document.getElementById("curtain-amount").addEventListener("input", event => setCurtains(Number(event.target.value)));
document.getElementById("curtain-pull").addEventListener("click", () => setCurtains(curtainAmount === 0 ? 25 : curtainAmount < 100 ? 100 : 0));
setCurtains(curtainAmount, { save: false });

/* Paper and light, briefly outside the window. Notes never enter storage. */
const lanternSky = document.getElementById("sky-lanterns");
const lanternThought = document.getElementById("lantern-thought");
const lanternNote = document.getElementById("lantern-note");
const lanternTones = ["amber", "rose", "moon"];
let lanternTone = "amber";
try {
  const saved = localStorage.getItem("lateNight.lanternTone");
  if (lanternTones.includes(saved)) lanternTone = saved;
} catch { /* A warm light is enough for this visit. */ }
let lanternSerial = 0;
let skyLanterns = [];
let lanternExpiryTick = null;
const lanternMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
function setLanternTone(tone, { save = true } = {}) {
  lanternTone = lanternTones.includes(tone) ? tone : "amber";
  document.querySelectorAll("button[data-lantern-tone]").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.lanternTone === lanternTone)));
  if (save) {
    try { localStorage.setItem("lateNight.lanternTone", lanternTone); }
    catch { lanternNote.textContent = "Colour chosen for this visit. Couldn't save it on this device."; }
  }
}
function paintLanternControls() {
  document.getElementById("lantern-release").disabled = skyLanterns.length >= 3;
  document.getElementById("window-lantern").disabled = skyLanterns.length >= 3;
  document.getElementById("lantern-clear").hidden = skyLanterns.length === 0;
}
function releaseLantern(note = "") {
  settleLanterns();
  if (skyLanterns.length >= 3) return false;
  const element = document.createElement("div");
  element.className = "paper-lantern";
  element.dataset.tone = lanternTone;
  const slot = lanternSerial++ % 3;
  element.style.left = `${[71,48,30][slot]}%`;
  element.style.setProperty("--lantern-drift", `${[14,-18,23][slot]}px`);
  element.style.setProperty("--lantern-flight", `${lanternSky.clientHeight + 180}px`);
  element.style.setProperty("--lantern-rest", `${[12,34,22][slot]}%`);
  element.innerHTML = '<svg viewBox="0 0 80 110"><ellipse class="paper-glow" cx="40" cy="48" rx="36" ry="42"/><path class="paper-body" d="M20 17Q40 5 60 17l6 53Q40 84 14 70Z"/><path class="paper-ribs" d="M20 17q20 12 40 0M15 68q25-10 50 0M30 21l-4 49m14-46v49m10-52 4 49"/><ellipse class="paper-core" cx="40" cy="70" rx="14" ry="4"/><path class="paper-ties" d="m28 78 6 15m18-15-6 15m-6-9v16"/></svg>';
  const thought = document.createElement("p");
  thought.className = "lantern-message";
  thought.textContent = String(note).trim().slice(0,60);
  element.append(thought);
  lanternSky.append(element);
  const entry = { element, createdAt: Date.now() };
  skyLanterns.push(entry);
  settleLanterns();
  lanternNote.textContent = `${skyLanterns.length} of 3 lanterns drifting. Notes disappear after 30 seconds; nothing is saved or sent.`;
  document.getElementById("lantern-window-status").textContent = `${lanternTone} lantern released. ${skyLanterns.length} drifting.`;
  return true;
}
function settleLanterns({ align = false } = {}) {
  clearInterval(lanternExpiryTick);
  lanternExpiryTick = null;
  const now = Date.now();
  const before = skyLanterns.length;
  skyLanterns = skyLanterns.filter(item => {
    if (now - item.createdAt < 30000) return true;
    item.element.remove();
    return false;
  });
  lanternSky.classList.toggle("is-suspended", document.hidden);
  if (align) skyLanterns.forEach(item => {
    item.element.style.setProperty("--lantern-flight", `${lanternSky.clientHeight + 180}px`);
    item.element.getAnimations().forEach(animation => { animation.currentTime = Math.max(0,now - item.createdAt); });
  });
  if (before !== skyLanterns.length) lanternNote.textContent = skyLanterns.length
    ? `${skyLanterns.length} lanterns drifting. Nothing is saved or sent.` : "The lanterns have passed. Their notes are gone.";
  paintLanternControls();
  if (skyLanterns.length && !document.hidden) lanternExpiryTick = setInterval(settleLanterns,1000);
}
document.querySelectorAll("button[data-lantern-tone]").forEach(button => button.addEventListener("click", () => setLanternTone(button.dataset.lanternTone)));
document.getElementById("lantern-form").addEventListener("submit", event => {
  event.preventDefault();
  if (releaseLantern(lanternThought.value)) {
    lanternThought.value = "";
    windowView.scrollIntoView({ behavior: lanternMotion.matches ? "instant" : "smooth", block: "center" });
    windowView.focus({ preventScroll: true });
  }
});
document.getElementById("window-lantern").addEventListener("click", () => releaseLantern());
document.getElementById("lantern-clear").addEventListener("click", () => {
  clearInterval(lanternExpiryTick);
  lanternExpiryTick = null;
  skyLanterns.forEach(item => item.element.remove());
  skyLanterns = [];
  paintLanternControls();
  document.getElementById("lantern-release").focus();
  lanternNote.textContent = "The sky is clear. Notes are gone.";
  document.getElementById("lantern-window-status").textContent = "Lanterns cleared.";
});
document.addEventListener("visibilitychange", () => settleLanterns({ align: true }));
lanternMotion.addEventListener("change", () => settleLanterns({ align: true }));
window.addEventListener("resize", () => settleLanterns({ align: true }));
setLanternTone(lanternTone, { save: false });
paintLanternControls();

const neighbourWindows = [];
const cityMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
let cityLightsTimer = null;

const cityRoofs = [
  '<path d="M19 27 24 14h29l7 13M26 16V7h25v9Z" fill="#293344"/><path d="M22 7 39 1l15 6Z" fill="#526070"/><path d="M29 9h19m-23 8h29" stroke="#87919a" stroke-opacity=".32"/><path d="M26 27V17m25 10V17" stroke="#1b2537" stroke-width="2"/>',
  '<path d="M12 27V12h48v15Zm51 0V19h21v8Z" fill="#273244"/><path d="M10 11h52v3H10Zm52 7h24v3H62Z" fill="#5d6674"/><path d="M22 15h13v7H22Zm20 0h11v7H42Z" fill="#8b99a5" opacity=".28"/>',
  '<path d="M17 27V18h16v9Zm43 0V14h22v13Z" fill="#263244"/><path d="M15 18h20m23-4h26m-15 2v9m5-9v9" stroke="#657382" stroke-width="2"/><path d="M44 27V2m-8 7h16m-12-5h8m-4 10 11 13" fill="none" stroke="#46586a" stroke-width="1.6"/>',
  '<path d="M17 27V17h19v10Zm26 0V11h24v16Zm32 0V21h11v6Z" fill="#2d3a4b"/><path d="M14 16h24m2-6h30m-22 4v10m6-10v10m6-10v10" stroke="#71808b" stroke-width="2"/><path d="M73 21h15" stroke="#71808b" stroke-width="2"/>',
];

// Fixed silhouettes and unevenly lit apartments keep the city familiar.
[["skyline-far", [35, 52, 43, 73, 46, 59, 92, 66, 42, 77, 53, 64, 38, 82, 50, 67]],
 ["skyline-near", [45, 66, 34, 80, 54, 46, 70, 38, 60, 86, 48, 62]]].forEach(([id, heights]) => {
  const row = document.getElementById(id);
  heights.forEach((height, index) => {
    const building = document.createElement("span");
    building.style.setProperty("--height", `${height}%`);
    building.style.setProperty("--width", String(2 + index % 3));
    building.style.setProperty("--lights", index % 3 === 0 ? "#e4ac716b" : "#99c6e637");
    const roof = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    roof.setAttribute("viewBox", "0 0 100 28");
    roof.setAttribute("preserveAspectRatio", "none");
    roof.classList.add("city-rooftop");
    roof.innerHTML = cityRoofs[index % cityRoofs.length];
    building.append(roof);
    const columns = 2 + index % 3;
    const floors = Math.max(3, Math.round(height / 12));
    const apartments = document.createElement("span");
    apartments.className = "apartment-lights";
    apartments.style.setProperty("--columns", String(columns));
    apartments.style.setProperty("--floors", String(floors));
    for (let flat = 0; flat < columns * floors; flat++) {
      const light = document.createElement("i");
      light.className = "apartment-window";
      // A stable mix of warm, cool and dark windows instead of an office grid.
      const seed = (flat * 17 + index * 23 + height) % 11;
      light.classList.toggle("is-lit", seed < 4);
      if (seed === 1) light.classList.add("is-warm");
      apartments.append(light);
      if (id === "skyline-near") neighbourWindows.push(light);
    }
    building.append(apartments);
    row.append(building);
  });
});

function syncCityLife() {
  clearTimeout(cityLightsTimer);
  document.body.classList.toggle("city-is-hidden", document.hidden);
  cityLightsTimer = null;
  const mood = document.body.dataset.mood;
  const paused = document.hidden || cityMotion.matches || windowScene !== "city" || mood === "space" || mood === "aurora";
  document.body.classList.toggle("city-is-paused", paused);
  if (paused) return;
  cityLightsTimer = setTimeout(() => {
    const candidates = document.body.dataset.mood === "sleep"
      ? neighbourWindows.filter(light => light.classList.contains("is-lit")) : neighbourWindows;
    if (candidates.length) {
      const light = candidates[Math.floor(Math.random() * candidates.length)];
      light.classList.toggle("is-lit");
    }
    syncCityLife();
  }, 6500 + Math.random() * 3500);
}
document.addEventListener("visibilitychange", syncCityLife);
cityMotion.addEventListener("change", event => {
  starsStill = event.matches;
  syncCityLife();
  syncWindowSky();
});

function setWindowScene(scene, { save = true, journey = false } = {}) {
  if (!journey && journeyState !== "idle") stopJourney({ message: "Journey ended. Your chosen window stays." });
  windowScene = WINDOW_VIEWS.includes(scene) ? scene : "city";
  document.body.dataset.view = windowScene;
  document.querySelectorAll("[data-cafe-only]").forEach(element => { element.hidden = windowScene !== "cafe"; });
  document.querySelectorAll("[data-garden-only]").forEach(element => { element.hidden = windowScene !== "garden"; });
  document.querySelectorAll(".view-switch button").forEach(button => {
    button.setAttribute("aria-pressed", String(button.dataset.view === windowScene));
  });
  placeSelection(viewRail);
  windowView.setAttribute("aria-label", { garden: "Your midnight garden window", cafe: "Your late-night café window", coast: "Your coastal window", mountains: "Your mountain window", city: "Your night city window" }[windowScene]);
  document.getElementById("window-whisper").textContent = { garden: "some things grow quietly.", cafe: "there is still a light on.", coast: "let the tide take its time.", mountains: "let the world wait.", city: "let the city carry on." }[windowScene];
  paintSceneCaption();
  syncCityLife();
  syncWindowSky();
  if (save) {
    try { localStorage.setItem("lateNight.view", windowScene); } catch { /* The current view still works. */ }
  }
}
document.querySelectorAll(".view-switch button").forEach(button => {
  button.addEventListener("click", () => setWindowScene(button.dataset.view));
});

/* The window can wander; every other part of the room stays where it is. */
const JOURNEYS = {
  afterhours: { name: "After hours", stops: ["city", "cafe", "garden"] },
  faraway: { name: "Far away", stops: ["mountains", "coast", "garden"] },
  longway: { name: "The long way", stops: ["city", "cafe", "garden", "mountains", "coast"] },
};
const VIEW_NAMES = { city: "City", cafe: "Café", garden: "Garden", mountains: "Mountains", coast: "Coast" };
let journeyRoute = "afterhours", journeySeconds = 60, journeyIndex = 0;
let journeyState = "idle", journeyTimer = null, journeyDeadline = 0, journeyRemaining = 60000;
let journeyProgress = null;
let journeyPreferenceBroken = false;
try {
  const saved = localStorage.getItem("lateNight.journey");
  if (saved !== null) {
    const value = JSON.parse(saved);
    if (!value || value.version !== 1 || !Object.hasOwn(JOURNEYS, value.route) || ![30,60,180].includes(value.seconds)) throw new Error("Unreadable journey");
    journeyRoute = value.route; journeySeconds = value.seconds; journeyRemaining = journeySeconds * 1000;
    document.getElementById("journey-note").textContent = `Last route: ${JOURNEYS[journeyRoute].name}. Choose a route to begin again.`;
  }
} catch {
  journeyPreferenceBroken = true;
  document.getElementById("journey-memory").textContent = "Couldn't read your route preference. Saved data is untouched; journeys still work this visit.";
}
function rememberJourney() {
  if (journeyPreferenceBroken) return;
  try {
    localStorage.setItem("lateNight.journey", JSON.stringify({ version: 1, route: journeyRoute, seconds: journeySeconds }));
    document.getElementById("journey-memory").textContent = "";
  } catch { document.getElementById("journey-memory").textContent = "Couldn't save this route preference. Your previous choice is kept; this journey still works."; }
}

function syncJourneyProgress() {
  journeyProgress?.cancel(); journeyProgress = null;
  const bar = document.getElementById("journey-progress");
  if (journeyState === "idle" || cityMotion.matches) return;
  journeyProgress = bar.animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: journeySeconds * 1000, fill: "both" });
  const remaining = journeyState === "running" && !document.hidden ? Math.max(0, journeyDeadline - Date.now()) : journeyRemaining;
  journeyProgress.currentTime = journeySeconds * 1000 - remaining;
  if (journeyState !== "running" || document.hidden) journeyProgress.pause();
}

function paintJourney(message) {
  const active = journeyState !== "idle";
  const route = JOURNEYS[journeyRoute];
  document.body.classList.toggle("has-journey", active);
  document.getElementById("journey-ticket").hidden = !active;
  document.getElementById("journey-ticket-route").textContent = route.name;
  document.getElementById("journey-ticket-view").textContent = VIEW_NAMES[windowScene];
  document.getElementById("journey-ticket-stop").textContent = `${String(journeyIndex + 1).padStart(2, "0")} / ${String(route.stops.length).padStart(2, "0")}${journeyState === "paused" ? " / resting" : ""}`;
  document.querySelectorAll("[data-journey]").forEach(button => button.setAttribute("aria-pressed", String(active && button.dataset.journey === journeyRoute)));
  document.querySelectorAll("[data-journey-seconds]").forEach(button => button.setAttribute("aria-pressed", String(Number(button.dataset.journeySeconds) === journeySeconds)));
  ["journey-toggle", "journey-next", "journey-stop"].forEach(id => { document.getElementById(id).disabled = !active; });
  document.getElementById("journey-toggle").textContent = journeyState === "paused" ? "resume journey" : "pause journey";
  document.getElementById("journey-pocket").hidden = !active;
  document.getElementById("journey-pocket-label").textContent = `${route.name} / ${VIEW_NAMES[windowScene]}`;
  document.getElementById("journey-pocket-toggle").textContent = journeyState === "paused" ? "resume" : "pause";
  const stops = document.getElementById("journey-stops");
  const focusedStop = stops.contains(document.activeElement) ? document.activeElement.dataset.journeyStop : null;
  stops.hidden = !active;
  stops.replaceChildren();
  route.stops.forEach((view, index) => {
    const item = document.createElement("li"), button = document.createElement("button");
    button.type = "button";
    button.dataset.journeyStop = String(index);
    button.textContent = `${String(index + 1).padStart(2, "0")} / ${VIEW_NAMES[view]}`;
    if (index === journeyIndex) button.setAttribute("aria-current", "step");
    button.addEventListener("click", () => visitJourneyStop(index));
    item.append(button); stops.append(item);
  });
  if (active && focusedStop !== null) stops.querySelector(`[data-journey-stop="${focusedStop}"]`)?.focus({ preventScroll: true });
  if (message) document.getElementById("journey-note").textContent = message;
  syncJourneyProgress();
}
function scheduleJourney() {
  clearTimeout(journeyTimer); journeyTimer = null;
  if (journeyState !== "running" || document.hidden) return;
  journeyDeadline = Date.now() + journeyRemaining;
  journeyTimer = setTimeout(() => visitJourneyStop(journeyIndex + 1), journeyRemaining);
}
function visitJourneyStop(index) {
  if (journeyState === "idle") return;
  const route = JOURNEYS[journeyRoute];
  journeyIndex = (index + route.stops.length) % route.stops.length;
  setWindowScene(route.stops[journeyIndex], { journey: true });
  journeyRemaining = journeySeconds * 1000;
  scheduleJourney();
  paintJourney(`${route.name} / ${journeyIndex + 1} / ${route.stops.length} / ${VIEW_NAMES[windowScene]}${journeyState === "paused" ? " / paused" : ""}`);
}
function startJourney(key) {
  if (!Object.hasOwn(JOURNEYS, key)) return;
  journeyRoute = key; journeyState = "running";
  rememberJourney();
  const current = JOURNEYS[key].stops.indexOf(windowScene);
  visitJourneyStop(Math.max(0, current));
}
function toggleJourney() {
  if (journeyState === "idle") return;
  if (journeyState === "running") {
    if (!document.hidden) journeyRemaining = Math.max(0, journeyDeadline - Date.now());
    journeyState = "paused"; clearTimeout(journeyTimer); journeyTimer = null;
  } else { journeyState = "running"; scheduleJourney(); }
  paintJourney(`${JOURNEYS[journeyRoute].name} / ${VIEW_NAMES[windowScene]} / ${journeyState === "paused" ? "paused, stay as long as you like." : "wandering again."}`);
}
function stopJourney({ message = `Staying in ${VIEW_NAMES[windowScene]}. The rest of the room carries on.`, focus = false } = {}) {
  journeyState = "idle"; clearTimeout(journeyTimer); journeyTimer = null;
  paintJourney(message);
  if (focus) {
    const target = document.body.classList.contains("is-quiet") ? quietRoomButton : document.querySelector(`[data-journey="${journeyRoute}"]`);
    revealRoomControl(target);
    target.focus({ preventScroll: true });
  }
}
document.querySelectorAll("[data-journey]").forEach(button => button.addEventListener("click", () => {
  startJourney(button.dataset.journey);
  windowView.focus({ preventScroll: true });
  windowView.scrollIntoView({ block: "center", behavior: "instant" });
}));
document.querySelectorAll("[data-journey-seconds]").forEach(button => button.addEventListener("click", () => {
  journeySeconds = Number(button.dataset.journeySeconds); journeyRemaining = journeySeconds * 1000;
  rememberJourney();
  scheduleJourney(); paintJourney(`${journeySeconds === 30 ? "30 seconds" : journeySeconds / 60 + " minute" + (journeySeconds > 60 ? "s" : "")} at each window.`);
}));
["journey-toggle", "journey-pocket-toggle"].forEach(id => document.getElementById(id).addEventListener("click", toggleJourney));
["journey-next", "journey-pocket-next"].forEach(id => document.getElementById(id).addEventListener("click", () => visitJourneyStop(journeyIndex + 1)));
["journey-stop", "journey-pocket-stop"].forEach(id => document.getElementById(id).addEventListener("click", () => stopJourney({ focus: true })));
document.addEventListener("visibilitychange", () => {
  if (journeyState === "running") {
    if (document.hidden) {
      journeyRemaining = Math.max(0, journeyDeadline - Date.now());
      clearTimeout(journeyTimer); journeyTimer = null;
    } else scheduleJourney();
  }
  syncJourneyProgress();
});
cityMotion.addEventListener("change", syncJourneyProgress);
paintJourney();

function setDeskLamp(on) {
  windowView.classList.toggle("lamp-off", !on);
  deskLamp.setAttribute("aria-pressed", String(on));
  lightState.textContent = `${lightTone} / ${on ? "on" : "off"}`;
}
setDeskLamp(localStorage.getItem("lateNight.deskLamp") !== "0");
deskLamp.addEventListener("click", () => {
  const on = deskLamp.getAttribute("aria-pressed") !== "true";
  setDeskLamp(on);
  rememberLight("lateNight.deskLamp", on ? "1" : "0");
});

function setLightTone(tone, { save = true, turnOn = true } = {}) {
  lightTone = ["amber", "moon", "dim"].includes(tone) ? tone : "amber";
  windowView.dataset.light = lightTone;
  lightButtons.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.light === lightTone)));
  setDeskLamp(turnOn || deskLamp.getAttribute("aria-pressed") === "true");
  if (save) {
    rememberLight("lateNight.lightTone", lightTone);
    if (turnOn) rememberLight("lateNight.deskLamp", "1");
  }
}
lightButtons.forEach(button => button.addEventListener("click", () => setLightTone(button.dataset.light)));
setLightTone(lightTone, { save: false, turnOn: false });

const lightSlider = document.getElementById("light-brightness");
const lightLevel = document.getElementById("light-level");
let lightStrength = 70;
try {
  const saved = localStorage.getItem("lateNight.lightStrength");
  if (saved !== null && Number.isFinite(Number(saved))) lightStrength = Math.min(100, Math.max(10, Number(saved)));
} catch { /* Use the gentle default. */ }
function setLightStrength(value, { save = true, turnOn = true } = {}) {
  lightStrength = Number.isFinite(value) ? Math.min(100, Math.max(10, value)) : 70;
  windowView.style.setProperty("--lamp-strength", String(lightStrength / 100));
  lightSlider.value = String(lightStrength);
  lightLevel.value = `${lightStrength}%`;
  lightSlider.setAttribute("aria-valuetext", `${lightStrength} percent`);
  if (turnOn) setDeskLamp(true);
  if (save) {
    rememberLight("lateNight.lightStrength", lightStrength);
    if (turnOn) rememberLight("lateNight.deskLamp", "1");
  }
}
lightSlider.addEventListener("input", () => setLightStrength(Number(lightSlider.value)));
setLightStrength(lightStrength, { save: false, turnOn: false });

/* One deliberate gesture starts both layers; nothing autoplays on first visit. */
const eveningToggle = document.getElementById("evening-toggle");
function eveningIsPlaying() {
  return document.body.dataset.mood === "music" && station === "tape"
    && tapeRunning && Boolean(ambienceFor("music")) && listening;
}
function paintEveningToggle() {
  const playing = eveningIsPlaying();
  const radio = document.body.dataset.mood === "music" && station === "radio";
  eveningToggle.hidden = false;
  const background = { ocean: "ocean", fire: "fireplace", space: "space" }[ambientChoice] || "rain";
  document.getElementById("evening-action").textContent = radio ? "radio controls ↗" : (tapeError || ambienceError) ? "↻ retry sounds" : playing ? "Ⅱ pause sounds" : `▶ lo-fi + ${background}`;
  eveningToggle.setAttribute("aria-pressed", String(playing));
  eveningToggle.setAttribute("aria-label", radio ? "Open the YouTube radio controls" : (tapeError || ambienceError) ? "Retry the tape and background together" : playing ? "Pause the tape and background together" : `Play a lo-fi tape and ${background} together`);
}
eveningToggle.addEventListener("click", () => {
  if (document.body.dataset.mood === "music" && station === "radio") {
    openRadio();
    openPocketSource();
    return;
  }
  if (eveningIsPlaying()) {
    setTape(false);
    listening = false;
    localStorage.setItem("lateNight.listen", "0");
    stopAmbience();
  } else {
    if (ambientChoice === "auto") musicRainEnabled = true;
    listening = true;
    localStorage.setItem("lateNight.musicRain", musicRainEnabled ? "1" : "0");
    localStorage.setItem("lateNight.listen", "1");
    paintMusicRain();
    setStation("tape");
    setMood("music");
    if (!tapeRunning) setTape(true);
  }
  paintEveningToggle();
});
// Also follow individual controls, recording failures and keyboard mood changes.
const eveningObserver = new MutationObserver(paintEveningToggle);
eveningObserver.observe(document.body, { attributes: true, attributeFilter: ["data-mood", "data-station", "data-ambient"] });
eveningObserver.observe(player, { attributes: true, attributeFilter: ["class"] });
eveningObserver.observe(listenButton, { attributes: true, attributeFilter: ["aria-pressed"] });
eveningObserver.observe(musicRainButton, { attributes: true, attributeFilter: ["aria-pressed"] });
paintEveningToggle();

/* --- a drink by the window --- */
const cupButton = document.getElementById("window-cup");
const cupRitual = document.getElementById("cup-ritual");
const cupNote = document.getElementById("cup-note");
const cupCaption = document.getElementById("cup-caption");
const drinkChoices = document.querySelectorAll(".drink-choices button");
let drink = "tea";
let cupPouredAt = Date.now();
let cupHeatTimer = null;
try { if (localStorage.getItem("lateNight.drink") === "coffee") drink = "coffee"; } catch { /* Tea is fine. */ }

function setDrink(value, { save = true } = {}) {
  drink = value === "coffee" ? "coffee" : "tea";
  cupButton.dataset.drink = drink;
  drinkChoices.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.drink === drink)));
  if (save) cupPouredAt = Date.now();
  paintCupHeat();
  if (save) {
    try { localStorage.setItem("lateNight.drink", drink); } catch { /* Keep the drink for this visit. */ }
  }
}
function closeCupRitual() {
  cupRitual.hidden = true;
  cupButton.setAttribute("aria-expanded", "false");
  cupButton.focus({ preventScroll: true });
}
cupButton.addEventListener("click", () => {
  if (!cupRitual.hidden) { closeCupRitual(); return; }
  cupRitual.hidden = false;
  cupButton.setAttribute("aria-expanded", "true");
  document.querySelector(`.drink-choices [data-drink="${drink}"]`).focus({ preventScroll: true });
});
document.getElementById("cup-close").addEventListener("click", closeCupRitual);
drinkChoices.forEach(button => button.addEventListener("click", () => setDrink(button.dataset.drink)));
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && !cupRitual.hidden) { event.preventDefault(); closeCupRitual(); }
});
setDrink(drink, { save: false });

function paintCupHeat() {
  clearTimeout(cupHeatTimer);
  cupHeatTimer = null;
  const elapsed = Math.max(0, Date.now() - cupPouredAt);
  const heat = elapsed < 120000 ? "fresh" : elapsed < 300000 ? "warm" : "cool";
  cupButton.dataset.heat = heat;
  cupCaption.textContent = `${drink} / ${heat === "fresh" ? "hot" : heat}`;
  cupButton.setAttribute("aria-label", `${drink === "tea" ? "Tea" : "Coffee"}, ${heat === "fresh" ? "hot" : heat}. Open drink controls`);
  cupNote.textContent = heat === "fresh" ? "Freshly poured. Stay a little."
    : heat === "warm" ? "Still warm. Take your time." : "Getting cool. A little more warmth?";
  if (!document.hidden && heat !== "cool") {
    const next = heat === "fresh" ? 120000 : 300000;
    cupHeatTimer = setTimeout(paintCupHeat, Math.max(1, cupPouredAt + next - Date.now()));
  }
}
document.getElementById("cup-warm").addEventListener("click", () => {
  cupPouredAt = Date.now();
  paintCupHeat();
  cupButton.classList.remove("just-poured");
  void cupButton.offsetWidth;
  cupButton.classList.add("just-poured");
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { clearTimeout(cupHeatTimer); cupHeatTimer = null; }
  else paintCupHeat();
});

/* --- choose the colour of the night outside --- */
const SKY_PALETTES = ["mood", "midnight", "violet", "afterglow"];
let outsideSky = "mood";
try { const saved = localStorage.getItem("lateNight.sky"); if (SKY_PALETTES.includes(saved)) outsideSky = saved; } catch { /* Follow the room. */ }
function setOutsideSky(value, { save = true } = {}) {
  outsideSky = SKY_PALETTES.includes(value) ? value : "mood";
  windowView.dataset.sky = outsideSky;
  document.getElementById("sky-label").textContent = outsideSky === "mood" ? "follow mood" : outsideSky;
  document.querySelectorAll(".sky-choices button").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.sky === outsideSky)));
  if (save) rememberLight("lateNight.sky", outsideSky);
}
document.querySelectorAll(".sky-choices button").forEach(button => button.addEventListener("click", () => setOutsideSky(button.dataset.sky)));
setOutsideSky(outsideSky, { save: false });

const MOON_SHAPES = ["full", "half", "crescent"];
let moonShape = "full";
try { const saved = localStorage.getItem("lateNight.moon"); if (MOON_SHAPES.includes(saved)) moonShape = saved; } catch { /* A full moon tonight. */ }
function setMoonShape(value, { save = true } = {}) {
  moonShape = MOON_SHAPES.includes(value) ? value : "full";
  windowView.dataset.moon = moonShape;
  document.querySelectorAll(".moon-choices button").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.moon === moonShape)));
  if (save) rememberLight("lateNight.moon", moonShape);
}
document.querySelectorAll(".moon-choices button").forEach(button => button.addEventListener("click", () => setMoonShape(button.dataset.moon)));
setMoonShape(moonShape, { save: false });

const beaconButton = document.getElementById("beacon-button");
let lighthouseOn = true;
try { lighthouseOn = localStorage.getItem("lateNight.beacon") !== "0"; } catch { /* Keep the harbour light. */ }
function setLighthouse(on, { save = true } = {}) {
  lighthouseOn = Boolean(on);
  windowView.dataset.beacon = lighthouseOn ? "on" : "off";
  beaconButton.setAttribute("aria-pressed", String(lighthouseOn));
  beaconButton.textContent = `lighthouse beam / ${lighthouseOn ? "on" : "off"}`;
  if (save) rememberLight("lateNight.beacon", lighthouseOn ? "1" : "0");
}
beaconButton.addEventListener("click", () => setLighthouse(!lighthouseOn));
setLighthouse(lighthouseOn, { save: false });

const meteorButton = document.getElementById("meteor-button");
const meteorNote = document.getElementById("meteor-note");
function paintMeteorControls() {
  beaconButton.hidden = windowScene !== "coast";
  meteorButton.disabled = document.hidden || cityMotion.matches || !hasStarSky();
  meteorNote.textContent = cityMotion.matches ? "Motion is reduced on this device."
    : hasStarSky() ? "An occasional visitor in the clear sky." : "For clear Mountains, Coast or Space.";
}
meteorButton.addEventListener("click", () => {
  if (launchComet()) {
    windowView.scrollIntoView({ behavior: "instant", block: "center" });
    windowView.focus({ preventScroll: true });
    meteorNote.textContent = "Something quiet crosses the night.";
  } else meteorNote.textContent = "Let this one finish its journey.";
});
const skyObserver = new MutationObserver(paintMeteorControls);
skyObserver.observe(document.body, { attributes: true, attributeFilter: ["data-mood", "data-view", "class"] });
cityMotion.addEventListener("change", paintMeteorControls);
document.addEventListener("visibilitychange", paintMeteorControls);
paintMeteorControls();

/* A companion on the sill: a touch, a slow blink, then back to sleep. */
const catButton = document.getElementById("window-cat");
const catStatus = document.getElementById("cat-status");
let catPetUntil = 0;
let catPetTimer = null;
function settleCat() {
  clearTimeout(catPetTimer);
  catPetTimer = null;
  const awake = catPetUntil > Date.now();
  catButton.dataset.state = awake ? "content" : "asleep";
  catButton.setAttribute("aria-label", awake ? "Pet the contented cat" : "Pet the sleeping cat");
  if (awake && !document.hidden) catPetTimer = setTimeout(settleCat, catPetUntil - Date.now());
  if (!awake) catStatus.textContent = "";
}
catButton.addEventListener("click", () => {
  catPetUntil = Date.now() + 4500;
  catStatus.textContent = "A slow blink. Nowhere else to be.";
  settleCat();
});
document.addEventListener("visibilitychange", settleCat);
settleCat();

const CAT_COATS = ["ginger", "ink", "moon"];
let catCoat = "ginger";
let catPresent = true;
try {
  const savedCat = JSON.parse(localStorage.getItem("lateNight.cat"));
  if (savedCat && CAT_COATS.includes(savedCat.coat) && typeof savedCat.present === "boolean") {
    catCoat = savedCat.coat;
    catPresent = savedCat.present;
  }
} catch {}
function setCatCompanion(coat, present, { save = true } = {}) {
  if (!CAT_COATS.includes(coat) || typeof present !== "boolean") return;
  catCoat = coat;
  catPresent = present;
  catButton.dataset.coat = coat;
  catButton.hidden = !present;
  windowView.dataset.catCoat = coat;
  windowView.dataset.catPresent = String(present);
  if (!present) { catPetUntil = 0; settleCat(); }
  document.querySelectorAll("button[data-cat-coat]").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.catCoat === coat)));
  document.getElementById("cat-label").textContent = present ? `${coat} / here` : "a little solitude";
  document.getElementById("cat-toggle").setAttribute("aria-pressed", String(present));
  document.getElementById("cat-toggle").textContent = `cat at the window / ${present ? "on" : "off"}`;
  document.getElementById("cat-settings-note").textContent = present ? "Touch the cat for a slow blink." : "The warm spot will be here later.";
  if (save) {
    try { localStorage.setItem("lateNight.cat", JSON.stringify({ coat, present })); }
    catch { document.getElementById("cat-settings-note").textContent = "Kept for this visit. Device storage unavailable."; }
  }
}
document.querySelectorAll("button[data-cat-coat]").forEach(button => button.addEventListener("click", () => setCatCompanion(button.dataset.catCoat, catPresent)));
document.getElementById("cat-toggle").addEventListener("click", () => setCatCompanion(catCoat, !catPresent));
setCatCompanion(catCoat, catPresent, { save: false });

/* The café can close for the night, without changing anything in our room. */
let cafeOpen = true;
try { cafeOpen = localStorage.getItem("lateNight.cafeLight") !== "0"; } catch {}
function setCafeLight(on, { save = true } = {}) {
  cafeOpen = Boolean(on);
  windowView.dataset.cafeOpen = String(cafeOpen);
  document.getElementById("cafe-sign").textContent = cafeOpen ? "OPEN LATE" : "GOOD NIGHT";
  document.getElementById("cafe-sign").setAttribute("aria-pressed", String(cafeOpen));
  document.getElementById("cafe-light-button").setAttribute("aria-pressed", String(cafeOpen));
  document.getElementById("cafe-light-button").textContent = `café lights / ${cafeOpen ? "on" : "off"}`;
  if (save) { try { localStorage.setItem("lateNight.cafeLight", cafeOpen ? "1" : "0"); } catch {} }
}
document.getElementById("cafe-sign").addEventListener("click", () => setCafeLight(!cafeOpen));
document.getElementById("cafe-light-button").addEventListener("click", () => setCafeLight(!cafeOpen));
setCafeLight(cafeOpen, { save: false });

/* Light and life outside, independent of the desk and its sounds. */
let garden = { light: true, flies: true };
function validGarden(value) {
  return value && typeof value === "object" && !Array.isArray(value)
    && typeof value.light === "boolean" && typeof value.flies === "boolean";
}
try {
  const saved = JSON.parse(localStorage.getItem("lateNight.garden") || "null");
  if (validGarden(saved)) garden = { light: saved.light, flies: saved.flies };
} catch { /* Leave unreadable preferences untouched until a deliberate change. */ }
function setGarden(value, { save = true } = {}) {
  if (!validGarden(value)) return;
  garden = { light: value.light, flies: value.flies };
  windowView.dataset.gardenLight = String(garden.light);
  windowView.dataset.gardenFlies = String(garden.flies);
  document.getElementById("garden-light").setAttribute("aria-pressed", String(garden.light));
  document.getElementById("garden-light").textContent = `greenhouse light / ${garden.light ? "on" : "off"}`;
  document.getElementById("garden-switch").setAttribute("aria-pressed", String(garden.light));
  document.getElementById("garden-switch").textContent = garden.light ? "GLASSHOUSE / LIT" : "GLASSHOUSE / RESTING";
  document.getElementById("garden-flies").setAttribute("aria-pressed", String(garden.flies));
  document.getElementById("garden-flies").textContent = `fireflies / ${garden.flies ? "here" : "away"}`;
  const status = document.getElementById("garden-status");
  status.textContent = garden.light ? "A little light among the leaves." : "Moonlight is enough for now.";
  if (save) {
    try { localStorage.setItem("lateNight.garden", JSON.stringify(garden)); }
    catch { status.textContent = "The garden changed for this visit. Couldn't remember it on this device."; }
  }
}
document.getElementById("garden-light").addEventListener("click", () => setGarden({ ...garden, light: !garden.light }));
document.getElementById("garden-switch").addEventListener("click", () => setGarden({ ...garden, light: !garden.light }));
document.getElementById("garden-flies").addEventListener("click", () => setGarden({ ...garden, flies: !garden.flies }));
setGarden(garden, { save: false });

/* --- a whole evening, chosen with one deliberate gesture --- */
const EVENING_SCENES = {
  garden: { name: "Midnight garden", mood: "music", view: "garden", rainOn: true, rain: "drizzle", light: "amber", strength: 35, lamp: true, ambience: true, drink: "tea", sky: "midnight", moon: "crescent", garden: { light: true, flies: true }, curtains: { amount: 0, fabric: "linen" } },
  cafe: { name: "The last café", mood: "music", view: "cafe", rainOn: true, rain: "drizzle", light: "amber", strength: 45, lamp: true, ambience: true, drink: "coffee", sky: "midnight", moon: "half", cafe: true, curtains: { amount: 25, fabric: "plum" } },
  harbour: { name: "Harbour after hours", mood: "calm", view: "coast", rainOn: false, rain: "drizzle", light: "amber", strength: 45, lamp: true, ambience: true, drink: "tea", sky: "midnight", moon: "full", beacon: true, curtains: { amount: 0, fabric: "linen" } },
  records: { name: "Rainy records", mood: "music", view: "city", rainOn: true, rain: "steady", light: "amber", strength: 70, lamp: true, ambience: true, drink: "tea", sky: "mood", moon: "full", curtains: { amount: 25, fabric: "linen" } },
  hideaway: { name: "Mountain hideaway", mood: "music", view: "mountains", rainOn: false, rain: "drizzle", light: "moon", strength: 45, lamp: true, ambience: false, drink: "coffee", sky: "midnight", moon: "crescent", curtains: { amount: 25, fabric: "ink" } },
  lastlight: { name: "The last light", mood: "sleep", view: "mountains", rainOn: false, rain: "drizzle", light: "dim", strength: 20, lamp: true, ambience: true, drink: "tea", curtains: { amount: 100, fabric: "ink" } },
};
const sceneStatus = document.getElementById("scene-status");
const personalCard = document.querySelector('[data-evening="personal"]');
const forgetEvening = document.getElementById("forget-evening");
let personalScene = readPersonalScene();

function readPersonalScene() {
  try {
    return normalizeEvening(JSON.parse(localStorage.getItem("lateNight.personalScene") || "null"));
  } catch { return null; }
}
function normalizeEvening(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)
        || !["calm", "music", "focus", "rain", "space", "sleep", "aurora"].includes(value.mood)
        || !WINDOW_VIEWS.includes(value.view) || !["amber", "moon", "dim"].includes(value.light)
        || !RAIN_ORDER.includes(value.rain) || !Number.isFinite(value.strength)
        || value.strength < 10 || value.strength > 100
        || ["rainOn", "lamp", "ambience", "playTape"].some(key => typeof value[key] !== "boolean")) return null;
    return { name: "Your evening", mood: value.mood, view: value.view, light: value.light,
      rain: value.rain, strength: value.strength, rainOn: value.rainOn, lamp: value.lamp,
      sky: SKY_PALETTES.includes(value.sky) ? value.sky : null, moon: MOON_SHAPES.includes(value.moon) ? value.moon : null, beacon: typeof value.beacon === "boolean" ? value.beacon : null,
      cat: value.cat && CAT_COATS.includes(value.cat.coat) && typeof value.cat.present === "boolean" ? { coat: value.cat.coat, present: value.cat.present } : null,
      cafe: typeof value.cafe === "boolean" ? value.cafe : null,
      garden: validGarden(value.garden) ? { light: value.garden.light, flies: value.garden.flies } : null,
      curtains: validCurtains(value.curtains) ? { amount: Math.round(value.curtains.amount), fabric: value.curtains.fabric } : null,
      ambientChoice: AMBIENT_CHOICES.includes(value.ambientChoice) ? value.ambientChoice : "auto",
      lanternTone: lanternTones.includes(value.lanternTone) ? value.lanternTone : null,
      finish: Object.hasOwn(ROOM_FINISHES, value.finish) ? value.finish : null,
      ambience: value.ambience, playTape: value.playTape, drink: ["tea", "coffee"].includes(value.drink) ? value.drink : null,
      station: value.station === "radio" ? "radio" : "tape",
      radio: RADIOS.some(radio => radio.key === value.radio) ? value.radio : RADIOS[0].key };
}
function paintPersonalScene() {
  personalCard.hidden = !personalScene;
  forgetEvening.hidden = !personalScene;
  document.querySelector(".scene-cards").classList.toggle("has-personal", Boolean(personalScene));
  if (!personalScene) return;
  const savedSound = { rain: "rain", ocean: "ocean", fire: "fireplace", space: "space" }[personalScene.ambientChoice];
  document.getElementById("personal-recipe").textContent = `${personalScene.view} / ${personalScene.mood} / ${personalScene.light} light${savedSound ? ` / ${savedSound} sound` : ""}${personalScene.drink ? ` / ${personalScene.drink}` : ""}${personalScene.cat ? personalScene.cat.present ? ` / ${personalScene.cat.coat} cat` : " / solitude" : ""}`;
  personalCard.dataset.personalView = personalScene.view;
  personalCard.dataset.personalSky = personalScene.sky || "mood";
  personalCard.dataset.personalFinish = personalScene.finish || "steel";
  if (personalScene.finish) document.getElementById("personal-recipe").textContent += ` / ${ROOM_FINISHES[personalScene.finish]}`;
}
function captureEvening() {
  return { name: "Your evening", mood: document.body.dataset.mood, view: windowScene,
    rainOn: musicRainEnabled, rain: rainLevel, light: lightTone, strength: lightStrength,
    lamp: deskLamp.getAttribute("aria-pressed") === "true", ambience: listening,
    playTape: tapeRunning, station, radio: radioKey, drink, sky: outsideSky, moon: moonShape, beacon: lighthouseOn, cat: { coat: catCoat, present: catPresent }, cafe: cafeOpen, garden: { ...garden }, ambientChoice, curtains: { amount: curtainAmount, fabric: curtainFabric }, lanternTone, finish: roomFinish };
}
document.getElementById("keep-evening").addEventListener("click", () => {
  const snapshot = captureEvening();
  try { localStorage.setItem("lateNight.personalScene", JSON.stringify(snapshot)); }
  catch { sceneStatus.textContent = "Couldn't keep this evening on this device."; return; }
  personalScene = snapshot;
  paintPersonalScene();
  paintSceneCards();
  sceneStatus.textContent = "Your evening is kept on this device. Keep again to replace it.";
});
forgetEvening.addEventListener("click", () => {
  try { localStorage.removeItem("lateNight.personalScene"); }
  catch { sceneStatus.textContent = "Couldn't remove the saved setup on this device."; return; }
  personalScene = null;
  paintPersonalScene();
  document.getElementById("keep-evening").focus();
  sceneStatus.textContent = "Saved setup forgotten. The room is still yours to adjust.";
});
paintPersonalScene();

function storeEveningSetting(key, value) {
  try { localStorage.setItem(key, String(value)); } catch { /* Apply the scene for this visit. */ }
}
function applyEveningScene(scene) {
  // Finish changing the room before starting its new recording.
  if (tapeRunning) setTape(false);
  listening = false;
  stopAmbience();
  setAmbientChoice(scene.ambientChoice || "auto", { swap: false });
  setStation("tape");
  musicRainEnabled = scene.rainOn;
  storeEveningSetting("lateNight.musicRain", musicRainEnabled ? "1" : "0");
  paintMusicRain();
  setRainLevel(scene.rain);
  setWindowScene(scene.view);
  setLightTone(scene.light);
  setLightStrength(scene.strength);
  setDeskLamp(scene.lamp);
  if (scene.drink) setDrink(scene.drink);
  if (scene.sky) setOutsideSky(scene.sky);
  if (scene.moon) setMoonShape(scene.moon);
  if (typeof scene.beacon === "boolean") setLighthouse(scene.beacon);
  if (scene.cat) setCatCompanion(scene.cat.coat, scene.cat.present);
  if (typeof scene.cafe === "boolean") setCafeLight(scene.cafe);
  if (scene.garden) setGarden(scene.garden);
  if (scene.curtains) setCurtains(scene.curtains.amount, { fabric: scene.curtains.fabric });
  if (scene.lanternTone) setLanternTone(scene.lanternTone);
  if (scene.finish) setRoomFinish(scene.finish);
  storeEveningSetting("lateNight.deskLamp", scene.lamp ? "1" : "0");
  setMood(scene.mood);
  if (scene.mood === "music" && scene.station === "radio") {
    radioKey = scene.radio;
    storeEveningSetting("lateNight.radio", radioKey);
    setStation("radio");
  }
  listening = scene.ambience;
  storeEveningSetting("lateNight.listen", listening ? "1" : "0");
  swapAmbience();
  if (scene.mood === "music" && station === "tape" && scene.playTape !== false) setTape(true);
  sceneStatus.textContent = `${scene.name} / make yourself at home.`;
  paintSceneCards();
}
function paintSceneCards() {
  document.querySelectorAll(".scene-card").forEach(button => {
    const scene = button.dataset.evening === "personal" ? personalScene : EVENING_SCENES[button.dataset.evening];
    if (!scene) { button.setAttribute("aria-pressed", "false"); return; }
    const matches = document.body.dataset.mood === scene.mood && windowScene === scene.view
      && musicRainEnabled === scene.rainOn && rainLevel === scene.rain && lightTone === scene.light
      && lightStrength === scene.strength && (deskLamp.getAttribute("aria-pressed") === "true") === scene.lamp
      && (scene.mood !== "music" || station === (scene.station || "tape")) && (!scene.drink || scene.drink === drink)
      && (!scene.sky || scene.sky === outsideSky) && (!scene.moon || scene.moon === moonShape)
      && (typeof scene.beacon !== "boolean" || scene.beacon === lighthouseOn)
      && (!scene.cat || scene.cat.coat === catCoat && scene.cat.present === catPresent)
      && ambientChoice === (scene.ambientChoice || "auto")
      && (!scene.curtains || scene.curtains.amount === curtainAmount && scene.curtains.fabric === curtainFabric)
      && (!scene.lanternTone || scene.lanternTone === lanternTone)
      && (!scene.finish || scene.finish === roomFinish);
    const cafeMatches = typeof scene.cafe !== "boolean" || scene.cafe === cafeOpen;
    const gardenMatches = !scene.garden || scene.garden.light === garden.light && scene.garden.flies === garden.flies;
    button.setAttribute("aria-pressed", String(matches && cafeMatches && gardenMatches));
  });
}
document.querySelectorAll(".scene-card").forEach(button => button.addEventListener("click", () => {
  const scene = button.dataset.evening === "personal" ? personalScene : EVENING_SCENES[button.dataset.evening];
  if (scene) applyEveningScene(scene);
}));
const sceneObserver = new MutationObserver(paintSceneCards);
sceneObserver.observe(document.body, { attributes: true, attributeFilter: ["data-mood", "data-view", "data-rain", "data-station", "data-ambient"] });
sceneObserver.observe(windowView, { attributes: true, attributeFilter: ["data-light", "style", "data-sky", "data-moon", "data-beacon", "data-cat-coat", "data-cat-present", "data-cafe-open", "data-garden-light", "data-garden-flies", "data-curtains", "data-fabric", "data-finish"] });
sceneObserver.observe(deskLamp, { attributes: true, attributeFilter: ["aria-pressed"] });
sceneObserver.observe(musicRainButton, { attributes: true, attributeFilter: ["aria-pressed"] });
sceneObserver.observe(cupButton, { attributes: true, attributeFilter: ["data-drink"] });
document.querySelectorAll("button[data-lantern-tone]").forEach(button => sceneObserver.observe(button, { attributes: true, attributeFilter: ["aria-pressed"] }));

/* A small collection of rooms, kept on this device. */
const EVENING_LIBRARY_KEY = "lateNight.evenings";
const libraryGrid = document.getElementById("library-grid");
const libraryStatus = document.getElementById("library-status");
const libraryName = document.getElementById("library-name");
let removedEvening = null;
const libraryUndo = document.getElementById("library-undo");
function focusCollectedEvening(id, action = "open") {
  const card = [...libraryGrid.children].find(element => element.dataset.savedEvening === id);
  (card?.querySelector(`[data-library-action="${action}"]`) || libraryName).focus();
}
function readEveningLibrary() {
  const stored = localStorage.getItem(EVENING_LIBRARY_KEY);
  if (stored === null) return [];
  const value = JSON.parse(stored);
  if (!value || value.version !== 1 || !Array.isArray(value.items) || value.items.length > 8) throw new Error("Unreadable collection");
  const seen = new Set();
  return value.items.map(item => {
    const scene = normalizeEvening(item?.scene);
    if (!scene || typeof item.id !== "string" || !/^[a-zA-Z0-9-]{1,64}$/.test(item.id)
        || seen.has(item.id) || typeof item.name !== "string" || !item.name.trim() || item.name.length > 40) throw new Error("Unreadable evening");
    seen.add(item.id);
    return { id: item.id, name: item.name.trim(), scene };
  });
}
function writeEveningLibrary(items) {
  try { localStorage.setItem(EVENING_LIBRARY_KEY, JSON.stringify({ version: 1, items })); return true; }
  catch { libraryStatus.textContent = "Couldn't save the collection. Your previous evenings are still kept."; return false; }
}
function renderEveningLibrary() {
  const focusedCard = document.activeElement?.closest(".saved-evening");
  const focusedId = focusedCard?.dataset.savedEvening;
  const focusedAction = document.activeElement?.dataset.libraryAction;
  let items;
  try { items = readEveningLibrary(); }
  catch {
    libraryGrid.replaceChildren();
    document.getElementById("library-save").disabled = true;
    document.getElementById("evening-library-count").textContent = "unavailable";
    libraryStatus.textContent = "Couldn't read the collection. Reopen to retry; saved data has been left in place.";
    return;
  }
  document.getElementById("library-save").disabled = items.length >= 8;
  document.getElementById("evening-library-count").textContent = `${items.length} / 8`;
  libraryGrid.replaceChildren();
  if (!items.length) libraryStatus.textContent = "No collected evenings yet. Settle the room, give it a name, keep it here.";
  for (const item of items) {
    const card = document.createElement("article");
    card.className = "saved-evening";
    card.dataset.savedEvening = item.id;
    const open = document.createElement("button");
    open.type = "button";
    open.className = "saved-evening-open";
    open.dataset.libraryAction = "open";
    open.dataset.personalView = item.scene.view;
    open.dataset.personalSky = item.scene.sky || "mood";
    open.dataset.personalFinish = item.scene.finish || "steel";
    const art = document.createElement("span");
    art.className = "scene-art art-personal";
    art.setAttribute("aria-hidden", "true");
    const lamp = document.createElement("i");
    lamp.hidden = !item.scene.lamp;
    const drapes = document.createElement("span");
    drapes.className = "library-drapes";
    drapes.style.setProperty("--mini-curtain", `${(item.scene.curtains?.amount || 0) * .3}%`);
    drapes.style.setProperty("--mini-cloth", { linen: "#887277", plum: "#715276", ink: "#38475e" }[item.scene.curtains?.fabric] || "#726070");
    const rain = document.createElement("span");
    rain.className = "library-rain";
    rain.hidden = item.scene.mood !== "rain" && !(item.scene.mood === "music" && item.scene.rainOn);
    art.append(lamp, rain, drapes);
    const title = document.createElement("strong");
    title.textContent = item.name;
    const recipe = document.createElement("span");
    recipe.textContent = `${item.scene.view} / ${item.scene.mood} / ${item.scene.light} light`;
    if (item.scene.finish) recipe.textContent += ` / ${ROOM_FINISHES[item.scene.finish]}`;
    const sound = document.createElement("small");
    const background = { ocean: "ocean", fire: "fireplace", space: "space", rain: "rain" }[item.scene.ambientChoice];
    sound.textContent = `${background ? `${background} background / ` : ""}${item.scene.curtains?.fabric || "soft"} curtains`;
    const invitation = document.createElement("em");
    invitation.textContent = "come back here ↗";
    open.append(art, title, recipe, sound, invitation);
    open.addEventListener("click", () => {
      try {
        const latest = readEveningLibrary().find(entry => entry.id === item.id);
        if (!latest) { renderEveningLibrary(); libraryStatus.textContent = "This evening was removed in another tab."; return; }
        applyEveningScene({ ...latest.scene, name: latest.name });
        libraryStatus.textContent = `${latest.name} / make yourself at home.`;
      } catch { libraryStatus.textContent = "Couldn't open this evening. Reopen the collection to retry."; }
    });
    card.append(open);
    const actions = document.createElement("div");
    actions.className = "library-card-actions";
    const rename = document.createElement("button");
    rename.type = "button";
    rename.textContent = "rename";
    rename.dataset.libraryAction = "rename";
    rename.setAttribute("aria-label", `Rename ${item.name}`);
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "remove";
    remove.dataset.libraryAction = "remove";
    remove.setAttribute("aria-label", `Remove ${item.name}`);
    const editor = document.createElement("form");
    editor.className = "library-rename";
    editor.hidden = true;
    const input = document.createElement("input");
    input.type = "text";
    input.maxLength = 40;
    input.required = true;
    input.value = item.name;
    input.setAttribute("aria-label", "New name for this evening");
    const save = document.createElement("button");
    save.type = "submit";
    save.textContent = "keep name";
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.textContent = "cancel";
    const closeEditor = () => { editor.hidden = true; actions.hidden = false; rename.focus(); };
    cancel.addEventListener("click", closeEditor);
    editor.addEventListener("keydown", event => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); closeEditor(); } });
    rename.addEventListener("click", () => { input.value = item.name; editor.hidden = false; actions.hidden = true; input.focus(); input.select(); });
    editor.addEventListener("submit", event => {
      event.preventDefault();
      const name = input.value.trim().slice(0,40);
      if (!name) return;
      try {
        const latest = readEveningLibrary();
        const entry = latest.find(value => value.id === item.id);
        if (!entry) { renderEveningLibrary(); libraryStatus.textContent = "This evening was removed in another tab."; return; }
        entry.name = name;
        if (!writeEveningLibrary(latest)) return;
        renderEveningLibrary();
        focusCollectedEvening(item.id, "rename");
        libraryStatus.textContent = `Now called ${name}. The room setup is unchanged.`;
      } catch { libraryStatus.textContent = "Couldn't rename this evening. Saved data has been left in place."; }
    });
    remove.addEventListener("click", () => {
      try {
        const latest = readEveningLibrary();
        const index = latest.findIndex(value => value.id === item.id);
        if (index < 0) { renderEveningLibrary(); return; }
        const deleted = latest[index];
        latest.splice(index,1);
        if (!writeEveningLibrary(latest)) return;
        removedEvening = { item: deleted, index };
        libraryUndo.hidden = false;
        renderEveningLibrary();
        focusCollectedEvening(latest[Math.min(index,latest.length-1)]?.id);
        libraryStatus.textContent = `${deleted.name} removed. You can undo this removal.`;
      } catch { libraryStatus.textContent = "Couldn't remove this evening. Saved data has been left in place."; }
    });
    editor.append(input,save,cancel);
    actions.append(rename,remove);
    card.append(actions,editor);
    libraryGrid.append(card);
  }
  if (focusedId) focusCollectedEvening(focusedId, focusedAction || "open");
}
libraryUndo.addEventListener("click", () => {
  if (!removedEvening) return;
  try {
    const items = readEveningLibrary();
    if (items.some(item => item.id === removedEvening.item.id)) { removedEvening = null; libraryUndo.hidden = true; renderEveningLibrary(); libraryName.focus(); return; }
    if (items.length >= 8) { libraryStatus.textContent = "The collection is full. Remove another evening before undoing."; return; }
    items.splice(Math.min(removedEvening.index,items.length),0,removedEvening.item);
    if (!writeEveningLibrary(items)) return;
    const restored = removedEvening.item;
    removedEvening = null;
    libraryUndo.hidden = true;
    renderEveningLibrary();
    focusCollectedEvening(restored.id);
    libraryStatus.textContent = `${restored.name} is back in the collection.`;
  } catch { libraryStatus.textContent = "Couldn't restore this evening. Reopen the collection to retry."; }
});
document.getElementById("library-form").addEventListener("submit", event => {
  event.preventDefault();
  const name = libraryName.value.trim().slice(0,40);
  if (!name) { libraryName.focus(); return; }
  let items;
  try { items = readEveningLibrary(); }
  catch { renderEveningLibrary(); return; }
  if (items.length >= 8) { libraryStatus.textContent = "Eight corners are kept. Remove one to make room."; return; }
  items.push({ id: crypto.randomUUID(), name, scene: captureEvening() });
  if (!writeEveningLibrary(items)) return;
  libraryName.value = "";
  renderEveningLibrary();
  libraryStatus.textContent = `${name} collected on this device.`;
});
document.getElementById("evening-library").addEventListener("toggle", event => {
  if (event.target.open) { libraryStatus.textContent = ""; renderEveningLibrary(); }
});
window.addEventListener("storage", event => {
  if (event.key === EVENING_LIBRARY_KEY || event.key === null) { libraryStatus.textContent = ""; renderEveningLibrary(); }
});
renderEveningLibrary();

/* --- something left in the room for whoever pokes around --- */
const SECRET_WORD = "moon";

let typed = "";

if (localStorage.getItem("lateNight.aurora") === "1") {
  document.body.classList.add("knows-aurora");
}

document.addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || "")) return;
  if (e.key.length !== 1) return;

  typed = (typed + e.key.toLowerCase()).slice(-SECRET_WORD.length);
  if (typed !== SECRET_WORD) return;

  typed = "";
  document.body.classList.add("knows-aurora");
  localStorage.setItem("lateNight.aurora", "1");
  setMood("aurora");
});

/* A deadline for the sound, independent of moods, views and the focus clock. */
let soundTimerMinutes = 30;
let soundTimerEndsAt = null;
let soundTimerTick = null;
let soundTimerFinished = false;
let soundTimerLamp = false;
try {
  const saved = JSON.parse(localStorage.getItem("lateNight.soundTimer"));
  if (saved && [15,30,60].includes(saved.minutes) && typeof saved.lamp === "boolean"
      && typeof saved.finished === "boolean" && (saved.endsAt === null || Number.isFinite(saved.endsAt)
        && saved.endsAt > 0 && saved.endsAt <= Date.now() + saved.minutes * 60000)
      && !(saved.finished && saved.endsAt !== null)) {
    soundTimerMinutes = saved.minutes;
    soundTimerLamp = saved.lamp;
    soundTimerFinished = saved.finished;
    soundTimerEndsAt = saved.endsAt;
  }
} catch {}
function saveSoundTimer() {
  try { localStorage.setItem("lateNight.soundTimer",JSON.stringify({minutes:soundTimerMinutes,lamp:soundTimerLamp,endsAt:soundTimerEndsAt,finished:soundTimerFinished})); }
  catch { document.getElementById("sound-timer-note").textContent = "Timer works for this visit. Device storage unavailable."; }
}
function applyEveningGain(gain) {
  eveningSoundGain = Math.max(0,Math.min(1,gain));
  if (tapeAudio && tapeRunning && !tapeAudio.paused && !fadeStep) tapeAudio.volume = tapeVolume * eveningSoundGain;
  const sound = ambienceFor(document.body.dataset.mood);
  if (ambienceTrack && listening && !ambienceTrack.paused && !ambienceFade && sound) ambienceTrack.volume = levelOf(sound) * eveningSoundGain;
}
function paintSoundTimer() {
  const left = soundTimerEndsAt === null ? soundTimerFinished ? 0 : soundTimerMinutes * 60000 : Math.max(0,soundTimerEndsAt - Date.now());
  if (soundTimerEndsAt !== null) applyEveningGain(Math.min(1,left / 60000));
  if (soundTimerEndsAt !== null && left <= 0) { finishSoundTimer(); return; }
  const seconds = Math.ceil(left / 1000);
  document.getElementById("sound-timer-time").textContent = `${String(Math.floor(seconds/60)).padStart(2,"0")}:${String(seconds%60).padStart(2,"0")}`;
  const hasTimer = soundTimerEndsAt !== null || soundTimerFinished;
  document.body.classList.toggle("has-sound-timer",hasTimer);
  const windowTimer = document.getElementById("window-sound-timer");
  windowTimer.hidden = !hasTimer;
  windowTimer.style.setProperty("--sound-left",String(left / (soundTimerMinutes * 60000)));
  document.getElementById("window-sound-time").textContent = soundTimerFinished ? "finished" : document.getElementById("sound-timer-time").textContent;
  document.getElementById("window-sound-action").textContent = soundTimerFinished ? "dismiss / ×" : "until quiet / ×";
  windowTimer.setAttribute("aria-label",soundTimerFinished ? "Dismiss completed sound timer" : `Cancel sound timer, ${Math.ceil(left / 60000)} minutes until quiet`);
  document.getElementById("sound-timer-lamp").disabled = soundTimerEndsAt !== null;
  document.getElementById("sound-timer-lamp").checked = soundTimerLamp;
  document.getElementById("sound-timer").dataset.state = soundTimerEndsAt !== null ? "running" : soundTimerFinished ? "done" : "idle";
  document.getElementById("sound-timer-start").hidden = soundTimerEndsAt !== null;
  document.getElementById("sound-timer-cancel").hidden = soundTimerEndsAt === null;
  document.querySelectorAll("button[data-sound-minutes]").forEach(button => {
    button.disabled = soundTimerEndsAt !== null;
    button.setAttribute("aria-pressed",String(Number(button.dataset.soundMinutes) === soundTimerMinutes));
  });
}
function stopEveningSound() {
  setTape(false);
  clearInterval(fadeStep);
  fadeStep = null;
  tapeAudio?.pause();
  listening = false;
  try { localStorage.setItem("lateNight.listen","0"); } catch {}
  stopAmbience();
  clearInterval(ambienceFade);
  ambienceFade = null;
  ambienceTrack?.pause();
  closeRadio();
}
function finishSoundTimer() {
  clearInterval(soundTimerTick);
  soundTimerTick = null;
  soundTimerEndsAt = null;
  soundTimerFinished = true;
  stopEveningSound();
  if (soundTimerLamp) {
    setDeskLamp(false);
    try { localStorage.setItem("lateNight.deskLamp","0"); } catch {}
  }
  applyEveningGain(1);
  document.getElementById("sound-timer-note").textContent = "Quiet now. Nothing else will start.";
  saveSoundTimer();
  paintSoundTimer();
}
function startSoundTimer() {
  clearInterval(soundTimerTick);
  soundTimerFinished = false;
  soundTimerEndsAt = Date.now() + soundTimerMinutes * 60000;
  soundTimerTick = setInterval(paintSoundTimer,250);
  document.getElementById("sound-timer-note").textContent = "Tapes and ambience fade in the final minute. Radio stops at the end.";
  saveSoundTimer();
  paintSoundTimer();
}
function cancelSoundTimer() {
  clearInterval(soundTimerTick);
  soundTimerTick = null;
  soundTimerEndsAt = null;
  soundTimerFinished = false;
  applyEveningGain(1);
  document.getElementById("sound-timer-note").textContent = "Timer cancelled. Your evening continues.";
  saveSoundTimer();
  paintSoundTimer();
}
document.querySelectorAll("button[data-sound-minutes]").forEach(button => button.addEventListener("click", () => {
  if (soundTimerEndsAt !== null) return;
  soundTimerMinutes = Number(button.dataset.soundMinutes);
  soundTimerFinished = false;
  saveSoundTimer();
  paintSoundTimer();
}));
document.getElementById("sound-timer-start").addEventListener("click",() => {
  startSoundTimer();
  document.getElementById("sound-timer-cancel").focus({preventScroll:true});
});
document.getElementById("sound-timer-cancel").addEventListener("click",() => {
  cancelSoundTimer();
  document.getElementById("sound-timer-start").focus({preventScroll:true});
});
document.getElementById("sound-timer-lamp").addEventListener("change",event => {
  if (soundTimerEndsAt === null) { soundTimerLamp = event.target.checked; saveSoundTimer(); }
});
document.getElementById("window-sound-timer").addEventListener("click",() => {
  cancelSoundTimer();
  document.getElementById("quiet-room").focus({preventScroll:true});
});
document.addEventListener("visibilitychange", () => { if (!document.hidden) paintSoundTimer(); });
if (soundTimerEndsAt !== null && soundTimerEndsAt > Date.now()) {
  soundTimerTick = setInterval(paintSoundTimer,250);
  document.getElementById("sound-timer-note").textContent = "Your original end time is kept.";
}
// Catch up before the remembered mood can start its ambience.
paintSoundTimer();

setWindowScene(windowScene, { save: false });
setMood(localStorage.getItem("lateNight.mood") || "music", { save: false });
restoreFocusSession();

/* A little listening desk, always within reach of the window. */
const pocketPlayer = document.getElementById("pocket-player");
let pocketCompact = false, pocketLayoutBroken = false, pocketWasRequested = false;
try {
  const saved = localStorage.getItem("lateNight.pocketCompact");
  if (saved !== null && saved !== "0" && saved !== "1") throw new Error("Unreadable player layout");
  pocketCompact = saved === "1";
} catch { pocketLayoutBroken = true; }
function pocketMode() {
  if (document.body.dataset.mood === "music" && station === "radio") return "radio";
  if (document.body.dataset.mood === "music" || tapeRunning) return "tape";
  return "ambient";
}
function paintPocketPlayer() {
  const mode = pocketMode();
  const sound = ambienceFor(document.body.dataset.mood);
  // Keep the arrival to one play button. Exploring sound controls also counts
  // as intent, but merely changing the scenery or mood does not.
  pocketWasRequested ||= tapeRunning || listening || Boolean(tapeError || ambienceError)
    || Boolean(radioFrame.firstChild) || document.getElementById("sound-options").open;
  pocketPlayer.hidden = !pocketWasRequested || (document.body.dataset.mood !== "music" && !sound && !tapeRunning && !listening);
  document.body.classList.toggle("has-pocket-player", !pocketPlayer.hidden);
  pocketPlayer.dataset.mode = mode;
  pocketPlayer.classList.toggle("is-playing", mode === "tape" && tapeState === "playing");
  const title = mode === "radio" ? `Lofi Girl / ${currentRadio().name}` : mode === "tape" ? TAPES[tapeIndex].title : sound?.name || "A quiet room";
  document.getElementById("pocket-title").textContent = title;
  document.getElementById("pocket-compact-title").textContent = title;
  document.getElementById("pocket-unfold").setAttribute("aria-label", `Expand pocket player: ${title}`);
  document.getElementById("pocket-recording").textContent = title;
  document.getElementById("pocket-source").setAttribute("aria-label", `Open full sound controls: ${title}`);
  const status = mode === "radio" ? radioFrame.firstChild ? "YOUTUBE / PLAYER OPEN" : "YOUTUBE / PLAYER CLOSED"
    : mode === "tape" ? tapeState === "loading" ? "TAPE / FINDING THE RECORDING" : tapeError ? "TAPE / UNAVAILABLE" : tapeRunning ? tapeVolume === 0 ? "TAPE / MUTED" : "TAPE / PLAYING" : "TAPE / PAUSED"
    : ambienceLoading ? "ROOM SOUND / LOADING" : ambienceError ? "ROOM SOUND / UNAVAILABLE" : listening ? roomVolume === 0 ? "ROOM SOUND / MUTED" : "ROOM SOUND / LISTENING" : "ROOM SOUND / PAUSED";
  document.getElementById("pocket-status").textContent = status;
  document.getElementById("pocket-room-state").textContent = !sound ? "room sound off" : ambienceLoading ? "room sound loading…" : ambienceError ? "room sound unavailable" : listening ? `room sound / ${Math.round(roomVolume * 100)}%` : "room sound paused";
  const play = document.getElementById("pocket-play");
  const running = mode === "tape" ? tapeRunning : listening;
  const failed = mode === "tape" ? Boolean(tapeError) : Boolean(ambienceError);
  play.textContent = mode === "radio" ? "radio ↗" : running ? "Ⅱ" : "▶";
  play.setAttribute("aria-label", mode === "radio" ? "Open the YouTube radio controls" : `${running ? "Pause" : failed ? "Retry" : "Play"} ${mode === "tape" ? "tape" : "room sound"}`);
  document.getElementById("pocket-next").hidden = mode !== "tape";
  document.getElementById("pocket-tape-channel").hidden = mode !== "tape";
  document.getElementById("pocket-radio-note").hidden = mode !== "radio";
  document.getElementById("pocket-tape-volume").value = String(Math.round(tapeVolume * 100));
  document.getElementById("pocket-tape-level").textContent = `${Math.round(tapeVolume * 100)}%`;
  document.getElementById("pocket-room-volume").value = String(Math.round(roomVolume * 100));
  document.getElementById("pocket-room-level").textContent = `${Math.round(roomVolume * 100)}%`;
  document.getElementById("pocket-room-volume").disabled = !sound;
  document.getElementById("pocket-sound-name").textContent = sound?.name || "No room recording selected.";
  document.getElementById("pocket-room-label").textContent = sound === RAIN_BY_STRENGTH[rainLevel] ? "Rain" : ambientChoice === "ocean" ? "Ocean" : ambientChoice === "fire" ? "Fireplace" : ambientChoice === "space" ? "Space ambience" : "Room sound";
  for (const [id,level] of [["pocket-tape-volume",tapeVolume],["pocket-room-volume",roomVolume]]) {
    document.getElementById(id).setAttribute("aria-valuetext", level === 0 ? "0 percent, muted" : `${Math.round(level * 100)} percent`);
  }
  const roomToggle = document.getElementById("pocket-room-toggle");
  roomToggle.disabled = !sound;
  roomToggle.textContent = ambienceLoading ? "cancel loading" : listening ? "pause sound" : ambienceError ? "retry sound" : "listen";
  roomToggle.setAttribute("aria-label", `${listening ? "Pause" : ambienceError ? "Retry" : "Play"} room sound`);
  const rain = document.getElementById("pocket-rain");
  rain.hidden = document.body.dataset.mood !== "music";
  rain.textContent = musicRainEnabled && ambientChoice === "auto" ? "remove rain −" : "add real rain ＋";
  paintPocketPosition();
  paintWindowListening();
}

// One quiet line at the window explains the actual recording state.
// YouTube owns its player: an open iframe is never treated as audible music.
function paintWindowListening() {
  const mode = pocketMode(), sound = ambienceFor(document.body.dataset.mood);
  const tapeOn = mode === "tape" && tapeRunning, roomOn = Boolean(sound) && listening;
  const roomName = sound === RAIN_BY_STRENGTH[rainLevel] ? `${rainLevel} rain`
    : sound === AMBIENCE.calm ? "ocean" : sound === AMBIENCE.focus ? "fireplace"
    : sound === AMBIENCE.space || sound === AMBIENCE.aurora ? "space ambience" : sound?.name || "room sound";
  let state = "idle", title = "", detail = "";
  if (mode === "radio") {
    state = "radio"; title = `Lofi Girl / ${currentRadio().name}`;
    detail = radioFrame.firstChild ? "Play and volume live in the YouTube player." : "Open the radio controls to listen.";
  } else if ((mode === "tape" && tapeError) || (sound && ambienceError)) {
    state = "error";
    title = mode === "tape" && tapeError ? "The tape couldn't load." : "Room recording unavailable.";
    detail = "Press play to retry.";
  } else if ((tapeOn && tapeState === "loading") || (roomOn && ambienceLoading)) {
    state = "loading"; title = "Loading sound…";
    detail = "Press pause to cancel.";
  } else if (tapeOn || roomOn) {
    const musicAudible = tapeOn && tapeVolume > 0, roomAudible = roomOn && roomVolume > 0;
    if (!musicAudible && !roomAudible) {
      state = "muted"; title = "Sound is muted.";
      detail = "Raise a volume in mix.";
    } else {
      state = "playing";
      title = musicAudible ? roomAudible ? `Lo-fi + ${roomName}` : "Lo-fi playing" : roomName;
      detail = musicAudible ? `${roomOn && roomVolume === 0 ? "Room sound muted / " : ""}${TAPES[tapeIndex].title}`
        : tapeOn ? "Music volume is 0. Raise it in mix to hear the tape." : mode === "tape" ? "Music paused. The room keeps you company." : sound.name;
    }
  } else if (tapeAudio || ambienceTrack) {
    state = "paused"; title = "A quiet pause."; detail = "Press play whenever you're ready.";
  }
  const feedback = document.getElementById("window-listening");
  feedback.hidden = state === "idle";
  document.getElementById("scene-caption").hidden = state !== "idle";
  feedback.closest(".scene-footer").dataset.listening = state;
  for (const [id,value] of [["window-sound-title",title],["window-sound-detail",detail]]) {
    const label = document.getElementById(id);
    if (label.textContent !== value) label.textContent = value;
  }
}
function paintPocketPosition() {
  const original = document.getElementById("tape-seek"), seek = document.getElementById("pocket-seek");
  seek.disabled = original.disabled;
  seek.closest(".pocket-position").hidden = original.disabled;
  seek.value = original.value;
  seek.setAttribute("aria-valuetext", original.getAttribute("aria-valuetext"));
  document.getElementById("pocket-elapsed").textContent = document.getElementById("tape-elapsed").textContent;
  document.getElementById("pocket-duration").textContent = document.getElementById("tape-duration").textContent;
}
function openPocketSource() {
  setPocketMix(false);
  if (document.body.classList.contains("is-quiet")) setQuietRoom(false);
  const mode = pocketMode();
  const target = document.getElementById(mode === "radio" ? "radio-frame" : mode === "tape" ? "tape-choice" : "listen");
  revealRoomControl(target);
  target.scrollIntoView({ block: "center", behavior: "instant" });
  (mode === "radio" ? target.querySelector("iframe") : target)?.focus({ preventScroll: true });
}

// Navigation reveals existing controls without recreating a player or its audio.
function revealRoomControl(target) {
  for (let parent = target?.parentElement; parent; parent = parent.parentElement) {
    if (parent.tagName === "DETAILS") parent.open = true;
  }
}
document.getElementById("pocket-play").addEventListener("click", () => {
  const mode = pocketMode();
  if (mode === "radio") { openRadio(); openPocketSource(); }
  else if (mode === "tape") setTape(!tapeRunning);
  else listenButton.click();
});
document.getElementById("pocket-next").addEventListener("click", nextTape);
document.getElementById("pocket-source").addEventListener("click", openPocketSource);
document.getElementById("pocket-seek").addEventListener("input", event => {
  const original = document.getElementById("tape-seek");
  if (original.disabled) return;
  original.value = event.target.value;
  original.dispatchEvent(new Event("input", { bubbles: true }));
});
function setPocketCompact(on, { save = true, focus = false } = {}) {
  pocketCompact = on;
  setPocketMix(false);
  pocketPlayer.classList.toggle("is-compact", on);
  document.body.classList.toggle("pocket-is-compact", on);
  pocketPlayer.querySelector(".pocket-strip").hidden = on;
  document.getElementById("pocket-unfold").hidden = !on;
  if (save && !pocketLayoutBroken) {
    try { localStorage.setItem("lateNight.pocketCompact", on ? "1" : "0"); }
    catch { document.getElementById("pocket-note").textContent = "Player resized for this visit. Couldn't save its layout on this device."; }
  } else if (pocketLayoutBroken) document.getElementById("pocket-note").textContent = "Couldn't read the saved player layout. Saved data is untouched; resizing still works this visit.";
  if (focus) document.getElementById(on ? "pocket-unfold" : "pocket-mix-toggle").focus({ preventScroll: true });
}
document.getElementById("pocket-fold").addEventListener("click", () => setPocketCompact(true, { focus: true }));
document.getElementById("pocket-unfold").addEventListener("click", () => setPocketCompact(false, { focus: true }));
function setPocketMix(open, { returnFocus = false } = {}) {
  document.getElementById("pocket-mix").hidden = !open;
  const toggle = document.getElementById("pocket-mix-toggle");
  toggle.setAttribute("aria-expanded", String(open));
  toggle.setAttribute("aria-label", `${open ? "Close" : "Open"} listening mix`);
  if (returnFocus) toggle.focus({ preventScroll: true });
}
document.getElementById("pocket-mix-toggle").addEventListener("click", () => setPocketMix(document.getElementById("pocket-mix").hidden));
document.getElementById("pocket-mix-close").addEventListener("click", () => setPocketMix(false, { returnFocus: true }));
document.getElementById("pocket-radio-open").addEventListener("click", () => { openRadio(); openPocketSource(); });
document.getElementById("pocket-room-toggle").addEventListener("click", () => listenButton.click());
document.getElementById("pocket-rain").addEventListener("click", () => {
  // Use the room's existing rain switch, including its loading and retry states.
  if (musicRainEnabled && ambientChoice !== "auto") {
    setAmbientChoice("auto");
  } else musicRainButton.click();
});
function changePocketVolume(kind, value) {
  if (kind === "tape") setVolume(value, { save: false });
  else setRoomVolume(value, { save: false });
  try {
    localStorage.setItem(kind === "tape" ? "lateNight.volume" : "lateNight.roomVolume", String(value));
    document.getElementById("pocket-note").textContent = "Music and the room, at your own levels.";
  } catch { document.getElementById("pocket-note").textContent = "Volume changed for this visit. Couldn't save the new level on this device."; }
}
document.getElementById("pocket-tape-volume").addEventListener("input", event => changePocketVolume("tape", Number(event.target.value) / 100));
document.getElementById("pocket-room-volume").addEventListener("input", event => changePocketVolume("room", Number(event.target.value) / 100));
document.getElementById("pocket-stop").addEventListener("click", () => {
  stopEveningSound();
  document.getElementById("pocket-note").textContent = "All quiet. Your focus and view carry on.";
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && !document.getElementById("pocket-mix").hidden) {
    event.preventDefault(); event.stopPropagation(); setPocketMix(false, { returnFocus: true });
  }
}, { capture: true });
document.addEventListener("pointerdown", event => {
  if (!pocketPlayer.contains(event.target)) setPocketMix(false);
});
pocketPlayerReady = true;
document.getElementById("sound-options").addEventListener("toggle", () => paintPocketPlayer());
setPocketCompact(pocketCompact, { save: false });
paintPocketPlayer();

/* A portable illustration, made from the room's own vectors. No remote media. */
const postcardDialog = document.getElementById("postcard-dialog");
const postcardCaption = document.getElementById("postcard-caption");
const postcardNS = "http://www.w3.org/2000/svg";
let postcardScene = null, postcardPaper = "night";
function postcardElement(name, attrs = {}, text) {
  const node = document.createElementNS(postcardNS, name);
  Object.entries(attrs).forEach(([key,value]) => node.setAttribute(key, String(value)));
  if (text !== undefined) node.textContent = text;
  return node;
}
function postcardVector(source, attrs = {}) {
  const clone = source.cloneNode(true);
  const originals = [source, ...source.querySelectorAll("*")], copies = [clone, ...clone.querySelectorAll("*")];
  originals.forEach((original,index) => {
    const style = getComputedStyle(original);
    for (const property of ["fill","stroke","stroke-width","opacity","fill-opacity","stroke-opacity","stroke-linecap","stroke-linejoin","stop-color","stop-opacity","display","visibility","filter"]) {
      const value = style.getPropertyValue(property).replace(/url\(["']?[^)#]*#([^)'"\s]+)["']?\)/g, "url(#$1)");
      if (value) copies[index].style.setProperty(property,value);
    }
  });
  Object.entries(attrs).forEach(([key,value]) => clone.setAttribute(key,String(value)));
  clone.style.opacity = "1";
  copies.forEach(node => node.removeAttribute("class"));
  return clone;
}
function makePostcardRain() {
  const level = RAIN_LEVELS[rainLevel];
  const rain = postcardElement("g", {"data-rain":rainLevel});
  const defs = postcardElement("defs");
  const lens = postcardElement("radialGradient", {id:"postcard-drop-lens",cx:".33",cy:".28",r:".74"});
  lens.append(
    postcardElement("stop", {"stop-color":"#e5f1ff","stop-opacity":.65}),
    postcardElement("stop", {offset:.38,"stop-color":"#a7c9e4","stop-opacity":.16}),
    postcardElement("stop", {offset:.7,"stop-color":"#0f1e30","stop-opacity":.24}),
    postcardElement("stop", {offset:1,"stop-color":"#b7daf4","stop-opacity":.48}),
  );
  defs.append(lens);
  rain.append(defs);

  const streaks = postcardElement("g", {stroke:"#bedcff","stroke-linecap":"round",fill:"none"});
  const streakCount = Math.round(780 / level.spacing);
  for (let index = 0; index < streakCount; index++) {
    const x = (index * 173 + 21) % 1200;
    const y = (index * 83 + index ** 2 * 11 + 29) % 600;
    const length = (9 + index * 11 % 23) * level.speed;
    streaks.append(postcardElement("path", {
      d:`M${x} ${y}l${-length * .12} ${length}`,
      "stroke-width":.65 + index % 4 * .16,
      opacity:level.alpha * (.1 + index % 5 * .035),
    }));
  }
  rain.append(streaks);

  const beads = postcardElement("g", {fill:"url(#postcard-drop-lens)",stroke:"#c4e0f4","stroke-opacity":.26,"stroke-width":.55});
  const beadCount = Math.round(2100 / level.glass);
  for (let index = 0; index < beadCount; index++) {
    const x = (index * 293 + 51) % 1200;
    const y = (index * 137 + index ** 2 * 7 + 47) % 600;
    const radius = .8 + (index * 11 % 19) / 9 + (index % 9 === 0 ? 1.5 : 0);
    beads.append(postcardElement("ellipse", {cx:x,cy:y,rx:radius,ry:radius * 1.18}));
  }
  rain.append(beads);
  return rain;
}
function capturePostcard() {
  const sky = getComputedStyle(windowView);
  const pane = document.getElementById("window-outside");
  const bounds = pane.getBoundingClientRect();
  const rect = element => {
    const box = element.getBoundingClientRect();
    return {
      x: (box.left - bounds.left - pane.clientLeft) / pane.clientWidth * 1200,
      y: (box.top - bounds.top - pane.clientTop) / pane.clientHeight * 600,
      width: box.width / pane.clientWidth * 1200,
      height: box.height / pane.clientHeight * 600,
    };
  };
  const art = postcardElement("svg", {viewBox:"0 0 1200 600",width:1200,height:600,"data-view":windowScene});
  const defs = postcardElement("defs"), gradient = postcardElement("linearGradient",{id:"postcard-sky",x2:0,y2:1});
  gradient.append(postcardElement("stop",{offset:0,"stop-color":sky.getPropertyValue("--sky-top").trim()}),postcardElement("stop",{offset:1,"stop-color":sky.getPropertyValue("--sky-bottom").trim()}));
  defs.append(gradient); art.append(defs,postcardElement("rect",{width:1200,height:600,fill:"url(#postcard-sky)"}));
  const ribbons = captureRibbonSky();
  if (ribbons) art.append(ribbons);
  if (["space","aurora"].includes(document.body.dataset.mood)) {
    const cloud = document.querySelector(".space-nebula");
    const capturedCloud = postcardVector(cloud,{x:0,y:0,width:1200,height:600});
    capturedCloud.style.opacity = getComputedStyle(cloud).opacity;
    art.append(capturedCloud);
  }
  if (hasStarSky()) for (let i=0;i<48;i++) art.append(postcardElement("circle",{cx:(i*137+41)%1200,cy:(i*53+17)%350,r:i%4===0?1.8:1,fill:"#d3dce8",opacity:.3+(i%3)*.15}));
  if (document.body.dataset.mood === "space") {
    const planet = document.querySelector(".ringed-world");
    art.append(postcardVector(planet, rect(planet)));
  }
  const moon = postcardElement("g", {opacity:getComputedStyle(document.querySelector(".window-moon")).opacity});
  const disc = document.querySelector(".moon-disc");
  moon.append(postcardVector(disc, rect(disc)));
  art.append(moon);
  if (windowScene === "city") {
    for (const skyline of document.querySelectorAll(".skyline")) {
      const layer = postcardElement("g",{opacity:getComputedStyle(skyline).opacity});
      for (const building of skyline.children) {
        layer.append(postcardElement("rect",{...rect(building),fill:getComputedStyle(building).backgroundColor}));
        const roof = building.querySelector(".city-rooftop");
        layer.append(postcardVector(roof,rect(roof)));
        for (const light of building.querySelectorAll(".is-lit")) layer.append(postcardElement("rect",{...rect(light),fill:getComputedStyle(light).backgroundColor,opacity:getComputedStyle(light).opacity}));
      }
      art.append(layer);
    }
    const bridge = document.querySelector(".railway-bridge svg");
    const bridgeArt = postcardVector(bridge, rect(bridge));
    bridgeArt.style.opacity = getComputedStyle(bridge.parentElement).opacity;
    art.append(bridgeArt);
    const train = document.querySelector(".night-train");
    const carriage = train.querySelector("object");
    const box = rect(carriage);
    const opacity = Number(getComputedStyle(train).opacity);
    if (opacity > 0 && box.width > 0 && box.x < 1200 && box.x + box.width > 0) {
      const drawing = carriage.contentDocument?.documentElement;
      if (drawing?.localName === "svg") {
        // Keep the train's local gradients and coach references in the PNG source.
        const express = drawing.cloneNode(true);
        for (const [key, value] of Object.entries(box)) express.setAttribute(key, value);
        express.setAttribute("preserveAspectRatio", "none");
        express.setAttribute("opacity", opacity);
        art.append(express);
      }
    }
  } else if (windowScene === "mountains") {
    art.append(postcardVector(document.querySelector(".mountain-view svg"),{x:0,y:258,width:1200,height:342}));
    art.append(postcardVector(document.querySelector(".mountain-lake svg"),{x:0,y:498,width:1200,height:102}));
    art.append(postcardVector(document.querySelector(".mountain-shore svg"),{x:0,y:456,width:1200,height:144}));
  } else if (windowScene === "coast") {
    art.append(postcardVector(document.querySelector(".sea-water svg"),{x:0,y:450,width:1200,height:150}));
    art.append(postcardVector(document.querySelector(".coast-view svg"),{x:0,y:282,width:1200,height:318}));
  } else art.append(postcardVector(document.querySelector(windowScene === "garden" ? ".garden-view" : ".cafe-view"),{x:0,y:0,width:1200,height:600}));
  if (isRainScene()) art.append(makePostcardRain());
  postcardScene = {art,view:windowScene,finish:roomFinish,mood:document.body.dataset.mood,time:windowClock.textContent,date:new Date()};
  document.getElementById("postcard-note").textContent = "Made here. Kept on your device.";
  paintPostcard();
}
function paintPostcard() {
  if (!postcardScene) return;
  const light = postcardPaper === "moon", paper = light ? "#e8e1d4" : "#111724", ink = light ? "#303344" : "#ded5e7", muted = light ? "#6c6672" : "#a99eb7";
  const card = postcardElement("svg",{xmlns:postcardNS,viewBox:"0 0 1280 920",width:1280,height:920,role:"img","aria-label":`${VIEW_NAMES[postcardScene.view]} / Late Night postcard`});
  card.append(postcardElement("rect",{width:1280,height:920,fill:paper}),postcardElement("text",{x:58,y:58,fill:ink,"font-size":20,"letter-spacing":7,"font-family":"Arial, sans-serif"},"LATE NIGHT"));
  card.append(postcardElement("text",{x:1222,y:57,fill:muted,"font-size":13,"text-anchor":"end","letter-spacing":2,"font-family":"Arial, sans-serif"},"A LITTLE PIECE OF TONIGHT"));
  const radius = postcardScene.finish === "orbit" ? 66 : 10;
  const clip = postcardElement("clipPath",{id:"postcard-window"}); clip.append(postcardElement("rect",{x:56,y:100,width:1168,height:584,rx:radius}));
  const defs = postcardElement("defs"); defs.append(clip); card.append(defs);
  const scene = postcardScene.art.cloneNode(true); scene.setAttribute("x","56"); scene.setAttribute("y","100"); scene.setAttribute("width","1168"); scene.setAttribute("height","584");
  const framed = postcardElement("g",{"clip-path":"url(#postcard-window)"}); framed.append(scene); card.append(framed);
  card.append(postcardElement("rect",{x:56,y:100,width:1168,height:584,rx:radius,fill:"none",stroke:{cedar:"#79543d",steel:"#303d4c",orbit:"#647e8b"}[postcardScene.finish],"stroke-width":12}));
  const caption = postcardCaption.value.trim() || "A quiet place to come back to.";
  const measure = document.createElement("canvas").getContext("2d"); measure.font = "26px Arial";
  const lines = [""];
  for (const character of caption.replace(/\s+/g, " ")) {
    const lineIndex = lines.length - 1;
    const next = lines[lineIndex] + character;
    if (measure.measureText(next).width <= 1164) {
      lines[lineIndex] = next;
      continue;
    }
    const space = next.lastIndexOf(" ");
    if (space === -1) {
      lines.push(character);
    } else {
      lines[lineIndex] = next.slice(0, space);
      lines.push(next.slice(space + 1));
    }
  }
  lines.slice(0,3).forEach((line,index) => card.append(postcardElement("text",{x:58,y:748+index*34,fill:ink,"font-size":26,"font-family":"Arial, sans-serif"},line.trim())));
  const date = postcardScene.date.toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"});
  card.append(postcardElement("text",{x:58,y:872,fill:muted,"font-size":15,"letter-spacing":2,"font-family":"Arial, sans-serif"},`${VIEW_NAMES[postcardScene.view].toUpperCase()} / ${ROOM_FINISHES[postcardScene.finish].toUpperCase()}`));
  card.append(postcardElement("text",{x:1222,y:872,fill:muted,"font-size":15,"text-anchor":"end","font-family":"Arial, sans-serif"},`${date}${document.getElementById("postcard-clock").checked ? ` / ${postcardScene.time}` : ""}`));
  document.getElementById("postcard-preview").replaceChildren(card);
}
document.getElementById("postcard-open").addEventListener("click", () => { capturePostcard(); postcardDialog.showModal(); });
function closePostcard() { postcardDialog.close(); document.getElementById("postcard-open").focus({preventScroll:true}); }
document.getElementById("postcard-close").addEventListener("click",closePostcard);
postcardDialog.addEventListener("cancel",event => { event.preventDefault(); closePostcard(); });
postcardDialog.addEventListener("keydown",event => {
  event.stopPropagation();
  if (event.key === "Escape") { event.preventDefault(); closePostcard(); }
  if (event.key === "Tab") {
    const controls = [...postcardDialog.querySelectorAll("button:not(:disabled),input:not(:disabled),textarea:not(:disabled)")].filter(node => node.offsetParent !== null);
    const first = controls[0], last = controls.at(-1);
    if (event.shiftKey && document.activeElement === first || !event.shiftKey && document.activeElement === last) {
      event.preventDefault(); (event.shiftKey ? last : first).focus();
    }
  }
});
postcardDialog.addEventListener("click",event => {
  if (event.target !== postcardDialog) return;
  const box = postcardDialog.getBoundingClientRect();
  if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) closePostcard();
});
postcardCaption.addEventListener("input",paintPostcard);
document.getElementById("postcard-clock").addEventListener("change",paintPostcard);
document.querySelectorAll("[data-postcard-paper]").forEach(button => button.addEventListener("click",() => {
  postcardPaper = button.dataset.postcardPaper;
  document.querySelectorAll("[data-postcard-paper]").forEach(item => item.setAttribute("aria-pressed",String(item === button)));
  paintPostcard();
}));
document.getElementById("postcard-refresh").addEventListener("click",capturePostcard);
document.getElementById("postcard-download").addEventListener("click",async () => {
  const button = document.getElementById("postcard-download");
  const note = document.getElementById("postcard-note");
  const captured = postcardScene;
  if (!captured || button.getAttribute("aria-disabled") === "true") return;
  button.setAttribute("aria-disabled", "true");
  note.textContent = "Preparing your PNG…";
  let sourceURL = null;
  try {
    const source = new XMLSerializer().serializeToString(document.querySelector("#postcard-preview > svg"));
    sourceURL = URL.createObjectURL(new Blob([source],{type:"image/svg+xml;charset=utf-8"}));
    const picture = new Image(); picture.src = sourceURL;
    await picture.decode();
    const canvas = document.createElement("canvas"); canvas.width = 1280; canvas.height = 920;
    canvas.getContext("2d").drawImage(picture,0,0);
    const file = await new Promise(resolve => canvas.toBlob(resolve,"image/png"));
    if (!file) throw new Error("Image unavailable");
    const downloadURL = URL.createObjectURL(file);
    const link = document.createElement("a");
    const date = captured.date;
    const stamp = `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
    link.href = downloadURL; link.download = `late-night-${captured.view}-${stamp}.png`; link.hidden = true;
    postcardDialog.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(downloadURL),1000);
    if (postcardScene === captured) note.textContent = "Your postcard is ready in downloads. Keep a little of tonight.";
  } catch {
    if (postcardScene === captured) note.textContent = "Couldn't make the PNG. Your preview and caption are still here; try again.";
  }
  finally { if (sourceURL) URL.revokeObjectURL(sourceURL); button.removeAttribute("aria-disabled"); }
});
