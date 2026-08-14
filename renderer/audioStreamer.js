/**
 * AudioStreamer
 * Handles microphone capture (downsampled to 16kHz PCM16) and
 * playback of model audio responses (24kHz PCM16), with barge-in support.
 */
class AudioStreamer {
  constructor({ onMicChunk, onLevel } = {}) {
    this.onMicChunk = onMicChunk; // (base64Pcm16) => void
    this.onLevel = onLevel; // (0..1 amplitude) => void, used to drive waveform UI

    this.inputCtx = null;
    this.outputCtx = null;
    this.micStream = null;
    this.micSourceNode = null;
    this.micProcessor = null;

    this.playbackQueue = [];
    this.isPlaying = false;
    this.currentSource = null;
  }

  async startMic() {
    this.micStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      }
    });

    // Try to open the input context at 16kHz directly (Chromium/Electron supports this).
    this.inputCtx = new AudioContext({ sampleRate: 16000 });
    this.micSourceNode = this.inputCtx.createMediaStreamSource(this.micStream);

    // Boost quiet/soft speech before it's encoded, so Nova can pick up Boss even when he
    // talks softly or quickly. Gain is clamped later in floatTo16BitPCM to avoid clipping.
    this.inputGainNode = this.inputCtx.createGain();
    this.inputGainNode.gain.value = 1.4;

    // ScriptProcessorNode is deprecated but is the most broadly-compatible way to get raw
    // PCM frames synchronously without shipping a separate AudioWorklet build step.
    const bufferSize = 2048;
    this.micProcessor = this.inputCtx.createScriptProcessor(bufferSize, 1, 1);

    this.micProcessor.onaudioprocess = (event) => {
      const input = event.inputBuffer.getChannelData(0);

      // Compute a quick RMS level for the UI waveform.
      let sum = 0;
      for (let i = 0; i < input.length; i++) sum += input[i] * input[i];
      const rms = Math.sqrt(sum / input.length);
      if (this.onLevel) this.onLevel(Math.min(1, rms * 6));

      const pcm16 = floatTo16BitPCM(input);
      const base64 = arrayBufferToBase64(pcm16.buffer);
      if (this.onMicChunk) this.onMicChunk(base64);
    };

    this.micSourceNode.connect(this.inputGainNode);
    this.inputGainNode.connect(this.micProcessor);
    // Must connect to a destination for onaudioprocess to fire; use a silent gain node.
    const silentGain = this.inputCtx.createGain();
    silentGain.gain.value = 0;
    this.micProcessor.connect(silentGain);
    silentGain.connect(this.inputCtx.destination);
  }

  stopMic() {
    if (this.micProcessor) this.micProcessor.disconnect();
    if (this.inputGainNode) this.inputGainNode.disconnect();
    if (this.micSourceNode) this.micSourceNode.disconnect();
    if (this.micStream) this.micStream.getTracks().forEach((t) => t.stop());
    if (this.inputCtx) this.inputCtx.close();
    this.micProcessor = null;
    this.inputGainNode = null;
    this.micSourceNode = null;
    this.micStream = null;
    this.inputCtx = null;
  }

  ensureOutputCtx() {
    if (!this.outputCtx) {
      this.outputCtx = new AudioContext({ sampleRate: 24000 });
    }
    return this.outputCtx;
  }

  /** Queue a base64-encoded PCM16 24kHz chunk for playback. */
  pushPlaybackChunk(base64Pcm16) {
    const ctx = this.ensureOutputCtx();
    const bytes = base64ToArrayBuffer(base64Pcm16);
    const float32 = pcm16ToFloat32(new Int16Array(bytes));

    const audioBuffer = ctx.createBuffer(1, float32.length, 24000);
    audioBuffer.copyToChannel(float32, 0);

    this.playbackQueue.push(audioBuffer);
    if (!this.isPlaying) this._playNext();
  }

  _playNext() {
    const ctx = this.ensureOutputCtx();
    if (this.playbackQueue.length === 0) {
      this.isPlaying = false;
      return;
    }
    this.isPlaying = true;
    const buffer = this.playbackQueue.shift();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    this.currentSource = source;
    source.onended = () => this._playNext();
    source.start();
  }

  /** Barge-in: stop all queued/playing assistant audio immediately when user starts speaking. */
  interruptPlayback() {
    this.playbackQueue = [];
    if (this.currentSource) {
      try {
        this.currentSource.onended = null;
        this.currentSource.stop();
      } catch (_) {}
      this.currentSource = null;
    }
    this.isPlaying = false;
  }
}

// ---------- helpers ----------
function floatTo16BitPCM(float32Array) {
  const out = new Int16Array(float32Array.length);
  for (let i = 0; i < float32Array.length; i++) {
    const s = Math.max(-1, Math.min(1, float32Array[i]));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

function pcm16ToFloat32(int16Array) {
  const out = new Float32Array(int16Array.length);
  for (let i = 0; i < int16Array.length; i++) {
    out[i] = int16Array[i] / (int16Array[i] < 0 ? 0x8000 : 0x7fff);
  }
  return out;
}

function arrayBufferToBase64(buffer) {
  let binary = "";
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function base64ToArrayBuffer(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

window.AudioStreamer = AudioStreamer;
