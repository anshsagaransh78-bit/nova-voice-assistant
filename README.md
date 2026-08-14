# Nova — Sassy AI Voice Assistant (Windows)

A Windows desktop voice assistant powered by the **Gemini Live API** (audio-to-audio, no text chat),
with a witty/flirty/confident female persona, Windows automation (open apps, play media, send
WhatsApp messages, manage files, write/run code), and a dark futuristic mic-first UI.

## 1. Requirements

- **Windows 10/11**
- **Node.js 18+** — https://nodejs.org
- A **Gemini API key** — get one free at https://aistudio.google.com/apikey
- (Optional, for `codeAction` → "openInEditor") **VS Code** installed with the `code` CLI on PATH
  (In VS Code: `Ctrl+Shift+P` → "Shell Command: Install 'code' command in PATH")

## 2. Setup

```bash
# 1. Unzip this project and open the folder in VS Code
# 2. Open a terminal in VS Code (Ctrl+`) and run:
npm install

# 3. Create your .env file
copy .env.example .env
# then open .env and paste in your real Gemini API key
```

## 3. Run it

```bash
npm start
```

First launch takes you to a setup screen — pick a name (how Nova addresses you) and a PIN.
After that, you'll unlock with your PIN each time.

Tap the glowing mic button in the middle to start talking. Tap it again to end the session.

## 4. What's implemented

| Feature | How |
|---|---|
| Audio-to-audio Live API | `@google/genai`, model `gemini-3.1-flash-live-preview`, mic streamed as 16kHz PCM16, responses played at 24kHz |
| Persona | `src/persona.js` — sassy/flirty/witty system instruction sent with every session |
| Barge-in / interruption | Mic RMS level spikes while Nova is talking → playback is cut instantly |
| Login/PIN | `src/authModule.js` — PBKDF2-hashed PIN stored locally in Electron's userData folder |
| Open/close apps | `openApp` tool → `src/toolExecutor.js` → Windows `start` / `taskkill` |
| Play media | `playMedia` tool → opens YouTube/Spotify search, or sends media keys for play/pause/next/volume |
| Open websites | `openWebsite` tool → opens default browser |
| Send WhatsApp messages | `sendMessage` tool → opens `wa.me` deep link with the message pre-filled, then attempts an auto-send via a simulated Enter key |
| File actions | `fileAction` tool → search/open/rename/move, and delete (sends to Recycle Bin, not permanent) |
| Code assistant | `codeAction` tool → write files, run terminal commands, open in VS Code |
| Open apps natively | `openApp` tool → tries known desktop commands first, then searches Boss's actually-installed apps (Store apps, PWAs, Start Menu shortcuts) via `Get-StartApps` and launches the real app — only falls back to a browser as a last resort, and says so honestly |
| Play media | `playMedia` tool → Spotify uses its native `spotify:search:` deep link; other platforms try to open Boss's installed app first, otherwise fall back to a YouTube web search (and say which one happened) |
| Send WhatsApp messages | `sendMessage` tool → uses WhatsApp's official `whatsapp://send` deep link to open the installed WhatsApp app directly (not a browser), pre-fills the message, and attempts to send it |
| Close tabs/windows | `windowControl` tool → simulates Ctrl+W / Alt+F4 / Ctrl+T / Ctrl+Tab on the currently focused window (best-effort, needs the right window focused) |
| System info | `systemInfo` tool → battery, time, OS |
| UI | Fullscreen dark UI, animated glow ring + waveform, idle/connecting/listening/speaking states, no text chat anywhere |
| Hindi/Hinglish | Persona always replies in natural Hinglish, regardless of which language you speak in |
| Auto-greeting | Nova speaks first automatically as soon as a session connects, before you say anything |
| Fast replies | `thinkingLevel: "minimal"` set for lowest latency; persona instructed to keep answers short |
| Quiet-voice pickup without self-cutoff | Mic input is gain-boosted (1.4x); barge-in (interruption) now requires ~380ms of *sustained* elevated mic level plus a short grace period right after Nova starts talking — this fixes both "can't hear soft speech" and "her own voice keeps cutting out" at the same time, since both were caused by the old single-frame trigger |

## 5. Important, honest notes — please read

- **I could not run or test this end-to-end myself.** Building and testing this app needs a
  microphone, a real Windows environment, GUI rendering, and a live Gemini API key — none of which
  are available in the sandbox I wrote this code in. I checked the exact `@google/genai` Live API
  syntax against Google's current docs, but you should expect to do a first-run debug pass
  yourself (check the DevTools console: `Ctrl+Shift+I` inside the app window).
- **`gemini-3.1-flash-live-preview` is a *preview* model.** Preview model names/availability can
  change. If the app fails to connect, check https://aistudio.google.com for the current Live API
  model name and update `MODEL_NAME` in `renderer/liveSession.js`.
- **App launching depends on what's actually installed and how it's registered.** `openApp` /
  `playMedia` now search Boss's real installed apps (via `Get-StartApps`) instead of guessing, so
  Instagram/YouTube/etc. should open as native apps if they're installed as a Windows Store app
  or a browser-installed PWA. If an app was never installed that way (e.g. Instagram only used
  via a browser bookmark), there's nothing on the system for us to launch, so it'll honestly fall
  back to a web search rather than pretend to open an app that isn't there.
- **In-app search isn't automatable.** We can open an installed app for you, but we can't type a
  search query *inside* most third-party native apps (no public API for that) — so for something
  like "YouTube pe [song] chalao", if a native app opens, Nova will ask you to search once it's
  open; for actual hands-free song search + playback, the browser fallback is what really works.
- **`openApp` checks a small name→command map first** (`src/toolExecutor.js` → `APP_MAP`) for
  common desktop apps like Chrome/Notepad, since that's fastest and most reliable — then falls
  through to the `Get-StartApps` installed-app search described above. Add your own frequently
  used apps to `APP_MAP` if you want guaranteed-fast opening for them.
- **WhatsApp auto-send is best-effort.** It now uses WhatsApp's official `whatsapp://send` deep
  link, which opens the installed WhatsApp Desktop app directly (not a browser) if it's installed
  and registered as the default handler. Auto-pressing Enter to send happens after a short delay,
  so load time varies by machine — occasionally you may need to press Enter yourself. If WhatsApp
  Desktop isn't installed, Windows may fall back to opening WhatsApp Web in your browser instead.
  Also, automating WhatsApp this way can be against WhatsApp's Terms of Service if used heavily —
  fine for light personal use, but for anything serious, use the official WhatsApp Business API.
- **Security trade-off:** to let the renderer use npm packages like `@google/genai` directly
  without a bundler, this app runs with `nodeIntegration: true` / `contextIsolation: false`. That's
  fine because it **only ever loads its own local files**, never remote web pages — but don't
  repurpose this shell to load arbitrary websites without hardening it first.
- **Delete is routed to the Recycle Bin**, not a permanent delete, as a safety net.
- This project is a solid, working **starting point**, not a polished commercial product — voice
  activity detection, wake-word ("Hey Nova"), and more app mappings are natural next steps.

## 6. Packaging as a .exe (optional)

```bash
npm run dist
```

This uses `electron-builder` to produce a Windows installer in `dist/`.

## 7. Project structure

```
jarvis-assistant/
├─ main.js                 # Electron main process, IPC handlers
├─ src/
│  ├─ persona.js            # Personality system instruction
│  ├─ toolDeclarations.js   # Function-calling schema sent to Gemini
│  ├─ toolExecutor.js       # Real Windows automation logic
│  └─ authModule.js         # PIN login
├─ renderer/
│  ├─ login.html / login.js
│  ├─ index.html            # Main voice UI
│  ├─ style.css             # Dark futuristic theme
│  ├─ audioStreamer.js       # Mic capture (16kHz) + playback (24kHz)
│  ├─ liveSession.js         # Gemini Live API connection + persona + tool calls
│  └─ app.js                 # UI state wiring
├─ .env.example
└─ package.json
```
