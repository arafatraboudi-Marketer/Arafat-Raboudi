document.getElementById("year").textContent = new Date().getFullYear();

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const revealItems = document.querySelectorAll("[data-reveal]");

if (!reducedMotion && "IntersectionObserver" in window) {
  document.documentElement.classList.add("motion-ready");

  const revealObserver = new IntersectionObserver(
    (entries, observer) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.12 },
  );

  revealItems.forEach((item) => revealObserver.observe(item));
} else {
  revealItems.forEach((item) => item.classList.add("is-visible"));
}

const heroCanvas = document.getElementById("hero-waveform");

if (heroCanvas && !reducedMotion && "IntersectionObserver" in window) {
  const heroContext = heroCanvas.getContext("2d");
  let heroFrame = 0;
  let heroVisible = false;
  let heroWidth = 0;
  let heroHeight = 0;

  const resizeHeroWave = () => {
    const bounds = heroCanvas.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    heroWidth = bounds.width;
    heroHeight = bounds.height;
    heroCanvas.width = Math.round(heroWidth * ratio);
    heroCanvas.height = Math.round(heroHeight * ratio);
    heroContext.setTransform(ratio, 0, 0, ratio, 0, 0);
  };

  const drawHeroWave = (time) => {
    if (!heroVisible) return;
    heroContext.clearRect(0, 0, heroWidth, heroHeight);

    for (let layer = 0; layer < 2; layer += 1) {
      heroContext.beginPath();
      for (let x = 0; x <= heroWidth; x += 3) {
        const progress = x / heroWidth;
        const envelope = 0.18 + Math.sin(progress * Math.PI) * 0.82;
        const bass = Math.sin(x * 0.012 + time * 0.0007 + layer) * 0.28;
        const detail = Math.sin(x * 0.037 - time * 0.0011) * 0.13;
        const y = heroHeight * (0.55 + layer * 0.08) + (bass + detail) * heroHeight * envelope * (document.body.classList.contains("is-playing") ? 1 + 0.6 * Math.abs(Math.sin(time * 0.00628)) : 1);
        if (x === 0) heroContext.moveTo(x, y);
        else heroContext.lineTo(x, y);
      }
      heroContext.strokeStyle = layer === 0 ? "rgba(212, 175, 55, 0.64)" : "rgba(230, 194, 0, 0.28)";
      heroContext.lineWidth = layer === 0 ? 1.2 : 0.8;
      heroContext.shadowColor = "rgba(212, 175, 55, 0.35)";
      heroContext.shadowBlur = layer === 0 ? 8 : 3;
      heroContext.stroke();
    }

    heroFrame = window.requestAnimationFrame(drawHeroWave);
  };

  const heroObserver = new IntersectionObserver(([entry]) => {
    heroVisible = entry.isIntersecting;
    window.cancelAnimationFrame(heroFrame);
    if (heroVisible) heroFrame = window.requestAnimationFrame(drawHeroWave);
    else window.cancelAnimationFrame(heroFrame);
  });

  resizeHeroWave();
  heroObserver.observe(heroCanvas);
  window.addEventListener("resize", resizeHeroWave, { passive: true });
}

const cursorCanvas = document.getElementById("wave-cursor");
const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

if (cursorCanvas && finePointer && !reducedMotion) {
  const context = cursorCanvas.getContext("2d");
  const pointer = { x: -100, y: -100, speed: 0, targetSpeed: 0, lastMove: 0, hovering: false };
  const history = [];
  const noteSparks = [];
  let canvasWidth = 0;
  let canvasHeight = 0;
  let cursorFrame = 0;
  let pointerDown = false;

  const resizeCursor = () => {
    const ratio = Math.min(window.devicePixelRatio || 1, 1.25);
    canvasWidth = window.innerWidth;
    canvasHeight = window.innerHeight;
    cursorCanvas.width = Math.round(canvasWidth * ratio);
    cursorCanvas.height = Math.round(canvasHeight * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
  };

  const isInteractiveTarget = (target) =>
    target instanceof Element && Boolean(target.closest("a, button, [role='button'], .spotify-embed"));

  const rememberPointer = (event) => {
    if (event.pointerType === "touch") return;
    const now = performance.now();
    const previous = history[history.length - 1];
    if (previous) {
      const distance = Math.hypot(event.clientX - previous.x, event.clientY - previous.y);
      pointer.targetSpeed = Math.min(distance / 34, 1);
      if (distance > 1) history.push({ x: event.clientX, y: event.clientY, time: now });
    } else {
      history.push({ x: event.clientX, y: event.clientY, time: now });
    }
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    pointer.lastMove = now;
    while (history.length > 48 || (history.length && now - history[0].time > 650)) history.shift();
    pointer.hovering = isInteractiveTarget(event.target);
  };

  const makeNoteSparks = (event) => {
    if (event.pointerType === "touch") return;
    const notes = ["♪", "♫", "♬"];
    for (let index = 0; index < 12; index += 1) {
      const angle = (Math.PI * 2 * index) / 12 + Math.random() * 0.32;
      const velocity = 1 + Math.random() * 2;
      noteSparks.push({
        x: event.clientX,
        y: event.clientY,
        vx: Math.cos(angle) * velocity,
        vy: Math.sin(angle) * velocity - 0.7,
        born: performance.now(),
        life: 1400 + Math.random() * 500,
        glyph: notes[Math.floor(Math.random() * notes.length)],
        size: 13 + Math.random() * 8,
      });
    }
  };

  const drawCursor = (time) => {
    if (document.hidden) {
      cursorFrame = 0;
      return;
    }

    context.clearRect(0, 0, canvasWidth, canvasHeight);
    while (history.length && time - history[0].time > 650) history.shift();
    pointer.speed += (pointer.targetSpeed - pointer.speed) * 0.16;
    if (time - pointer.lastMove > 100) pointer.targetSpeed *= 0.91;

    if (pointer.x >= 0) {
      const idle = Math.max(0, Math.min(1, (time - pointer.lastMove - 120) / 700));
      const amplitude = 1.2 + pointer.speed * 8 + idle * (0.6 + Math.sin(time * 0.003) * 0.45);
      const frequency = 0.025 + pointer.speed * 0.12 + idle * 0.008;
      let distance = 0;

      context.save();
      context.lineWidth = 1.6;
      context.lineCap = "round";
      context.strokeStyle = `rgba(212, 175, 55, ${0.78 - idle * 0.18})`;
      context.shadowColor = "rgba(212, 175, 55, 0.8)";
      context.shadowBlur = 12;

      const pulse = 1 + Math.sin(time * 0.004) * 1.5;
      const haloRadius = (pointer.hovering ? 22 : 14) + pulse + pointer.speed * 5;
      for (let ring = 0; ring < 3; ring += 1) {
        const radius = haloRadius + ring * 9 + ((time * 0.018) % 9);
        context.beginPath();
        context.arc(pointer.x, pointer.y, radius, 0, Math.PI * 2);
        context.strokeStyle = `rgba(212, 175, 55, ${0.2 - ring * 0.045})`;
        context.lineWidth = 1;
        context.stroke();
      }

      if (history.length > 1) {
        context.beginPath();
        history.forEach((point, index) => {
          if (index > 0) distance += Math.hypot(point.x - history[index - 1].x, point.y - history[index - 1].y);
          const age = Math.max(0.35, 1 - (time - point.time) / 900);
          const y = point.y + Math.sin(distance * frequency - time * 0.006) * amplitude * age;
          if (index === 0) context.moveTo(point.x, y);
          else context.lineTo(point.x, y);
        });
        context.stroke();
      }

      context.beginPath();
      for (let offset = -64; offset <= 64; offset += 2) {
        const y = pointer.y + Math.sin(offset * frequency - time * 0.006) * (amplitude + 1);
        if (offset === -64) context.moveTo(pointer.x + offset, y);
        else context.lineTo(pointer.x + offset, y);
      }
      context.stroke();

      context.beginPath();
      context.arc(pointer.x, pointer.y, pointer.hovering ? 17 + pulse : 3 + pulse * 0.25, 0, Math.PI * 2);
      context.strokeStyle = pointer.hovering ? "rgba(230, 194, 0, 0.9)" : "rgba(212, 175, 55, 0.85)";
      context.lineWidth = pointer.hovering ? 1.2 : 1;
      context.stroke();

      if (pointer.hovering) {
        context.font = "10px monospace";
        context.fillStyle = "rgba(230, 194, 0, 0.94)";
        context.shadowBlur = 5;
        context.fillText(pointerDown ? "PLAYING" : "440 Hz / PLAY", pointer.x + 23, pointer.y - 20);
      }
      context.restore();
    }

    context.save();
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.shadowColor = "rgba(230, 194, 0, 0.9)";
    context.shadowBlur = 12;
    for (let index = noteSparks.length - 1; index >= 0; index -= 1) {
      const note = noteSparks[index];
      const age = time - note.born;
      if (age >= note.life) {
        noteSparks.splice(index, 1);
        continue;
      }
      const progress = age / note.life;
      const alpha = 1 - progress;
      note.x += note.vx;
      note.y += note.vy;
      note.vy += 0.018;
      context.globalAlpha = alpha;
      context.fillStyle = index % 2 ? "#ffe45c" : "#d4af37";
      context.font = `500 ${note.size * (0.88 + alpha * 0.12)}px monospace`;
      context.fillText(note.glyph, note.x, note.y);
    }
    context.restore();

    cursorFrame = window.requestAnimationFrame(drawCursor);
  };

  document.body.classList.add("has-wave-cursor");
  resizeCursor();
  window.addEventListener("resize", resizeCursor, { passive: true });
  window.addEventListener("pointermove", rememberPointer, { passive: true });
  window.addEventListener("pointerdown", (event) => {
    pointerDown = true;
    makeNoteSparks(event);
  }, { passive: true });
  window.addEventListener("pointerup", () => { pointerDown = false; }, { passive: true });
  window.addEventListener("pointerover", (event) => {
    pointer.hovering = isInteractiveTarget(event.target);
  }, { passive: true });
  const restartCursor = () => {
    window.cancelAnimationFrame(cursorFrame);
    cursorFrame = window.requestAnimationFrame(drawCursor);
  };
  document.addEventListener("visibilitychange", restartCursor);
  window.addEventListener("focus", restartCursor);
  window.addEventListener("pageshow", restartCursor);
  document.documentElement.addEventListener("mouseenter", restartCursor);
  // Reset the cursor whenever the mouse or focus leaves the page (or enters Spotify)
  const resetCursor = () => {
    pointer.x = pointer.y = -100;
    pointer.speed = pointer.targetSpeed = 0;
    pointer.hovering = pointerDown = false;
    history.length = noteSparks.length = 0;
  };
  document.documentElement.addEventListener("mouseleave", resetCursor);
  window.addEventListener("blur", resetCursor);
  window.addEventListener("pagehide", resetCursor);
  window.addEventListener("pointercancel", resetCursor);
  document.addEventListener("visibilitychange", resetCursor);
  document.querySelector(".spotify-embed iframe")?.addEventListener("pointerenter", resetCursor);
  cursorFrame = window.requestAnimationFrame(drawCursor);

  const gearRigs = document.querySelectorAll(".studio-gear");
  let previousScroll = window.scrollY;
  let gearReset;

  window.addEventListener("pointermove", (event) => {
    gearRigs.forEach((gear) => {
      const bounds = gear.getBoundingClientRect();
      const centerX = bounds.left + bounds.width / 2;
      const centerY = bounds.top + bounds.height / 3;
      const distance = Math.hypot(event.clientX - centerX, event.clientY - centerY);
      const influence = Math.max(0, 1 - distance / 260);
      const angle = Math.max(-3, Math.min(3, ((event.clientX - centerX) / bounds.width) * 5 * influence));
      gear.style.setProperty("--gear-react", `${angle}deg`);
    });
  }, { passive: true });

  window.addEventListener("scroll", () => {
    const currentScroll = window.scrollY;
    const impulse = Math.max(-4, Math.min(4, (currentScroll - previousScroll) * 0.06));
    previousScroll = currentScroll;
    gearRigs.forEach((gear) => gear.style.setProperty("--gear-react", `${impulse}deg`));
    window.clearTimeout(gearReset);
    gearReset = window.setTimeout(() => {
      gearRigs.forEach((gear) => gear.style.setProperty("--gear-react", "0deg"));
    }, 100);
  }, { passive: true });
}

// Sticky header progress, banner parallax, active section
const navLinks = [...document.querySelectorAll(".site-header nav a")];
const onScroll = () => {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  document.documentElement.style.setProperty("--progress", max > 0 ? window.scrollY / max : 0);
  navLinks.forEach((link) => {
    const box = document.querySelector(link.hash).getBoundingClientRect();
    link.classList.toggle("is-active", box.top < window.innerHeight * 0.4 && box.bottom > window.innerHeight * 0.4);
  });
};
window.addEventListener("scroll", onScroll, { passive: true });
onScroll();

// Play / stop. Uses assets/track.mp3, or a generated dub loop if that file is missing.
const player = document.getElementById("player");
const track = document.getElementById("track");
let audio, loopTimer;
let playing = false;

const tone = (freq, at, length, volume, type, endFreq) => {
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, at + length);
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + length);
  osc.connect(gain).connect(audio.destination);
  osc.start(at);
  osc.stop(at + length);
};

const playBar = () => {
  const start = audio.currentTime + 0.05;
  for (let beat = 0; beat < 4; beat += 1) {
    const at = start + beat * 0.5;
    tone(120, at, 0.3, 0.35, "sine", 45);
    [220, 261.6, 329.6].forEach((f) => tone(f, at + 0.25, 0.22, 0.035, "triangle"));
  }
  tone(55, start, 1.9, 0.12, "sine");
};

const startSynth = () => {
  if (!playing || loopTimer) return;
  playBar();
  loopTimer = window.setInterval(playBar, 2000);
};

const setPlaying = (state) => {
  playing = state;
  player.setAttribute("aria-pressed", String(state));
  document.getElementById("player-label").textContent = state ? "Stop" : "Play";
  document.body.classList.toggle("is-playing", state);
};

player.addEventListener("click", () => {
  if (playing) {
    setPlaying(false);
    track.pause();
    if (track.readyState) track.currentTime = 0;
    window.clearInterval(loopTimer);
    loopTimer = 0;
    audio?.close();
    audio = null;
  } else {
    setPlaying(true);
    // created during the tap so iOS allows sound
    audio = new (window.AudioContext || window.webkitAudioContext)();
    if (track.error) startSynth();
    else track.play().catch(() => startSynth());
  }
});

// Spotify dock: fixed on screen, so a new song cannot scroll the page to it
const dock = document.getElementById("dock");
const dockToggle = document.querySelector(".dock-toggle");
const setDock = (open) => {
  dock.classList.toggle("is-open", open);
  dock.inert = !open;
  dockToggle.setAttribute("aria-expanded", String(open));
  dockToggle.textContent = open ? "✕ Hide player" : "♫ Spotify";
  if (open && playing) player.click(); // avoid two songs at once
};
dockToggle.addEventListener("click", () => setDock(!dock.classList.contains("is-open")));
document.querySelector(".open-dock").addEventListener("click", () => setDock(true));
document.addEventListener("keydown", (event) => { if (event.key === "Escape") setDock(false); });

// Catalog filters
document.querySelectorAll("[data-filter]").forEach((button) => {
  button.addEventListener("click", () => {
    const type = button.dataset.filter;
    document.querySelectorAll("[data-filter]").forEach((other) => other.setAttribute("aria-pressed", String(other === button)));
    document.querySelectorAll(".card").forEach((card) => { card.hidden = type !== "all" && card.dataset.type !== type; });
  });
});

// "Play here": load a release into the on-page Spotify player
document.querySelectorAll("[data-spotify]").forEach((button) => {
  button.addEventListener("click", () => {
    const path = button.dataset.spotify;
    const frame = document.querySelector(".spotify-embed iframe");
    const src = `https://open.spotify.com/embed/${path}?theme=0`;
    if (frame && !frame.src.includes(path)) frame.src = src;
    document.querySelectorAll(".dock-tabs button").forEach((tab) => tab.setAttribute("aria-pressed", String(tab.dataset.spotify === path)));
    setDock(true);
  });
});
