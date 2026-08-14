/**
 * LiveSession
 * Wraps the Gemini Live API connection (@google/genai) for continuous
 * audio-to-audio conversation, persona system instruction, and function calling.
 */
const { GoogleGenAI, Modality } = require("@google/genai");
const { PERSONA_SYSTEM_INSTRUCTION } = require("../src/persona.js");
const { TOOL_DECLARATIONS } = require("../src/toolDeclarations.js");

const MODEL_NAME = "gemini-3.1-flash-live-preview";

class LiveSession {
  constructor({ apiKey, onStateChange, onAudioChunk, onToolCall, onTranscript }) {
    this.ai = new GoogleGenAI({ apiKey });
    this.onStateChange = onStateChange || (() => {});
    this.onAudioChunk = onAudioChunk || (() => {});
    this.onToolCall = onToolCall || (async () => ({ ok: false, message: "No handler." }));
    this.onTranscript = onTranscript || (() => {});
    this.session = null;
  }

  async connect() {
    this.onStateChange("connecting");

    const config = {
      responseModalities: [Modality.AUDIO],
      systemInstruction: PERSONA_SYSTEM_INSTRUCTION,
      speechConfig: {
        voiceConfig: { prebuiltVoiceConfig: { voiceName: "Aoede" } }
      },
      // "minimal" thinking = lowest latency = fastest spoken replies, as Boss asked for.
      thinkingConfig: { thinkingLevel: "minimal" },
      outputAudioTranscription: {},
      inputAudioTranscription: {},
      tools: [{ functionDeclarations: TOOL_DECLARATIONS }]
    };

    this.session = await this.ai.live.connect({
      model: MODEL_NAME,
      config,
      callbacks: {
        onopen: () => this.onStateChange("idle"),
        onmessage: (message) => this._handleMessage(message),
        onerror: (e) => {
          console.error("LiveSession error:", e?.message || e);
          this.onStateChange("idle");
        },
        onclose: (e) => {
          console.warn("LiveSession closed:", e?.reason || "");
          this.onStateChange("idle");
        }
      }
    });

    // Now that the session is fully connected, trigger Nova to greet Boss first
    // (before he says anything), per the persona's greeting rule.
    this.session.sendRealtimeInput({
      text: "[system trigger: session just started — greet Boss right now, in character, one short line]"
    });

    return this.session;
  }

  async _handleMessage(message) {
    // Audio output chunks
    const parts = message?.serverContent?.modelTurn?.parts || [];
    for (const part of parts) {
      if (part.inlineData?.data) {
        this.onAudioChunk(part.inlineData.data);
      }
    }

    // Transcripts (optional, useful for on-screen subtitle/debug — not required by spec,
    // but handy to wire into onTranscript if you add a subtitle UI later).
    if (message?.serverContent?.outputTranscription?.text) {
      this.onTranscript("assistant", message.serverContent.outputTranscription.text);
    }
    if (message?.serverContent?.inputTranscription?.text) {
      this.onTranscript("user", message.serverContent.inputTranscription.text);
    }

    // Turn complete -> back to idle/listening state handled by caller via onAudioChunk cadence.
    if (message?.serverContent?.turnComplete) {
      this.onStateChange("idle");
    }

    // Function calling
    if (message?.toolCall?.functionCalls?.length) {
      const functionResponses = [];
      for (const fc of message.toolCall.functionCalls) {
        const result = await this.onToolCall(fc.name, fc.args || {});
        functionResponses.push({
          id: fc.id,
          name: fc.name,
          response: { result }
        });
      }
      this.session.sendToolResponse({ functionResponses });
    }
  }

  sendAudioChunk(base64Pcm16) {
    if (!this.session) return;
    this.session.sendRealtimeInput({
      audio: { data: base64Pcm16, mimeType: "audio/pcm;rate=16000" }
    });
  }

  close() {
    if (this.session) {
      try {
        this.session.close();
      } catch (_) {}
      this.session = null;
    }
  }
}

window.LiveSession = LiveSession;
