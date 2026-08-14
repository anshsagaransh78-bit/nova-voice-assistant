const { ipcRenderer } = require("electron");

const micBtn = document.getElementById("mic-btn");
const statusPill = document.getElementById("status-pill");
const stateText = document.getElementById("state-text");
const canvas = document.getElementById("waveform");
const ctx2d = canvas.getContext("2d");
const logoutBtn = document.getElementById("logout-btn");

let state = "idle"; // idle | connecting | listening | speaking
let sessionActive = false;
let currentLevel = 0;
let highLevelStreak = 0;
let speakingStartedAt = 0;

const streamer_config = {
  // How many consecutive ~128ms mic frames of elevated level are needed before we treat it as
  // Boss actually talking (not a stray noise/echo blip). ~3 frames ≈ 380ms of sustained sound.
  BARGE_IN_STREAK_NEEDED: 3,
  BARGE_IN_LEVEL: 0.14,
  // Ignore barge-in checks for a brief moment right after Nova starts speaking, since the very
  // start of TTS playback is the most common source of a false self-trigger.
  BARGE_IN_GRACE_MS: 450
};

let streamer = null;
let liveSession = null;

const STATE_LABELS = {
  idle: "Tap to wake me up, Boss.",
  connecting: "Connecting...",
  listening: "Listening...",
  speaking: "..."
};

function setState(next) {
  state = next;
  micBtn.className = `mic-btn ${next}`;
  statusPill.className = `status-pill ${next}`;
  statusPill.textContent = next.charAt(0).toUpperCase() + next.slice(1);
  stateText.textContent = STATE_LABELS[next] || "";
}

function drawWaveform() {
  requestAnimationFrame(drawWaveform);
  const w = canvas.width;
  const h = canvas.height;
  ctx2d.clearRect(0, 0, w, h);

  if (state === "idle" || state === "connecting") return;

  const cx = w / 2;
  const cy = h / 2;
  const baseRadius = 110;
  const bars = 64;
  const color = state === "speaking" ? "#ff5fae" : "#4dd8e6";

  ctx2d.strokeStyle = color;
  ctx2d.lineWidth = 2;
  ctx2d.globalAlpha = 0.85;

  for (let i = 0; i < bars; i++) {
    const angle = (i / bars) * Math.PI * 2;
    const wobble = Math.sin(Date.now() / 150 + i) * 0.5 + 0.5;
    const amp = 6 + currentLevel * 40 * wobble;
    const r1 = baseRadius;
    const r2 = baseRadius + amp;

    const x1 = cx + Math.cos(angle) * r1;
    const y1 = cy + Math.sin(angle) * r1;
    const x2 = cx + Math.cos(angle) * r2;
    const y2 = cy + Math.sin(angle) * r2;

    ctx2d.beginPath();
    ctx2d.moveTo(x1, y1);
    ctx2d.lineTo(x2, y2);
    ctx2d.stroke();
  }
}
drawWaveform();

async function handleToolCall(name, args) {
  const result = await ipcRenderer.invoke("tool:execute", { name, args });
  return result;
}

async function startSession() {
  const apiKey = await ipcRenderer.invoke("env:getApiKey");
  if (!apiKey) {
    stateText.textContent = "No API key found. Add GEMINI_API_KEY to your .env file.";
    return;
  }

  setState("connecting");

  streamer = new window.AudioStreamer({
    onMicChunk: (base64) => {
      if (liveSession && sessionActive) liveSession.sendAudioChunk(base64);
    },
    onLevel: (level) => {
      currentLevel = level;

      if (state !== "speaking") {
        highLevelStreak = 0;
        return;
      }

      const withinGracePeriod = Date.now() - speakingStartedAt < streamer_config.BARGE_IN_GRACE_MS;
      if (withinGracePeriod) return;

      if (level > streamer_config.BARGE_IN_LEVEL) {
        highLevelStreak += 1;
      } else {
        highLevelStreak = 0;
      }

      // Only interrupt once elevated mic level has been sustained for a few frames in a row —
      // this is real speech, not a transient noise/echo blip that would otherwise cut Nova off.
      if (highLevelStreak >= streamer_config.BARGE_IN_STREAK_NEEDED) {
        streamer.interruptPlayback();
        highLevelStreak = 0;
        setState("listening");
      }
    }
  });

  liveSession = new window.LiveSession({
    apiKey,
    onStateChange: (next) => {
      if (next === "idle" && sessionActive) {
        setState("listening");
      } else {
        setState(next);
      }
    },
    onAudioChunk: (base64) => {
      if (state !== "speaking") speakingStartedAt = Date.now();
      setState("speaking");
      streamer.pushPlaybackChunk(base64);
    },
    onToolCall: handleToolCall,
    onTranscript: () => {
      // Hook point if you later add an on-screen subtitle. No text UI by spec, so unused for now.
    }
  });

  await liveSession.connect();
  await streamer.startMic();
  sessionActive = true;
  setState("listening");
}

function stopSession() {
  sessionActive = false;
  if (streamer) {
    streamer.stopMic();
    streamer.interruptPlayback();
  }
  if (liveSession) liveSession.close();
  setState("idle");
}

micBtn.addEventListener("click", async () => {
  if (!sessionActive) {
    try {
      await startSession();
    } catch (err) {
      console.error(err);
      stateText.textContent = `Couldn't connect: ${err.message}`;
      setState("idle");
    }
  } else {
    stopSession();
  }
});

logoutBtn.addEventListener("click", async () => {
  stopSession();
  await ipcRenderer.invoke("nav:goToLogin");
});

setState("idle");
