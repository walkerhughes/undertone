import type { Reading } from "./session";

const endpoint = import.meta.env.VITE_LIVE_URL;
export const hosted = Boolean(endpoint);
const liveUrl =
  endpoint ||
  (location.port === "5173"
    ? "ws://127.0.0.1:8787/live"
    : "ws://127.0.0.1:8765/live");
export type CapturePhase = "connecting" | "listening" | "stopping" | "finished";
export type Update =
  { text: string; revision: number } | (Reading & { revision: number });

// Capture mono PCM in 50 ms chunks at the transcription session's sample rate.
const processor = `
class PCM extends AudioWorkletProcessor {
  samples = new Int16Array(1200)
  offset = 0
  process(inputs) {
    for (const sample of inputs[0][0] || []) {
      this.samples[this.offset++] = Math.max(-1, Math.min(1, sample)) * 32767
      if (this.offset === this.samples.length) {
        this.port.postMessage(this.samples)
        this.offset = 0
      }
    }
    return true
  }
}
registerProcessor("pcm", PCM)`;

export function dictate(
  onPhase: (phase: CapturePhase, message: string) => void,
  onUpdate: (update: Update) => void,
) {
  const socket = new WebSocket(liveUrl);
  let phase: CapturePhase = "connecting";
  onPhase(phase, "Allow microphone access to begin.");
  let context: AudioContext | undefined;
  let stream: MediaStream | undefined;
  let timer = window.setTimeout(
    () => close("Connection timed out. Try again."),
    15000,
  );

  // connecting -> listening -> stopping -> finished. Any phase can close.
  function transition(next: CapturePhase, message: string) {
    clearTimeout(timer);
    phase = next;
    onPhase(next, message);
  }
  function release() {
    stream?.getTracks().forEach((track) => track.stop());
    if (context && context.state !== "closed") void context.close();
  }
  function close(message: string) {
    if (phase === "finished") return;
    transition("finished", message);
    release();
    socket.close();
    window.removeEventListener("pagehide", leave);
  }
  function leave() {
    close("Stopped");
  }

  function stop() {
    if (phase === "connecting") return close("Cancelled");
    if (phase !== "listening") return;
    transition("stopping", "Finishing transcript…");
    // Flush the last two PCM chunks before committing the audio turn.
    timer = window.setTimeout(() => {
      release();
      if (socket.readyState === WebSocket.OPEN) socket.send("stop");
      timer = window.setTimeout(
        () => close("Final transcript timed out."),
        22000,
      );
    }, 100);
  }

  async function openMicrophone() {
    const input = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1 },
    });
    stream = input;
    if (phase !== "connecting") return release();
    const audio = new AudioContext({ sampleRate: 24000 });
    context = audio;
    await audio.resume();
    const url = URL.createObjectURL(
      new Blob([processor], { type: "text/javascript" }),
    );
    try {
      await audio.audioWorklet.addModule(url);
    } finally {
      URL.revokeObjectURL(url);
    }
    if (phase !== "connecting") return;
    const node = new AudioWorkletNode(audio, "pcm");
    node.port.onmessage = (event) => {
      if (audio.state === "running" && socket.readyState === WebSocket.OPEN)
        socket.send(event.data.buffer);
    };
    audio
      .createMediaStreamSource(input)
      .connect(node)
      .connect(audio.destination);
    input.getAudioTracks()[0].onended = stop;
    transition("listening", "Listening… · 60s max");
    timer = window.setTimeout(stop, 60_000);
  }

  window.addEventListener("pagehide", leave);
  socket.onclose = () => close("Disconnected. Please try again.");
  socket.onmessage = async (event) => {
    if (phase === "finished") return;
    const data = JSON.parse(event.data);
    if (data.error) return close(data.error);
    if (data.done) return close("Dictation complete");
    if (!data.ready) return onUpdate(data);
    if (phase !== "connecting") return;
    clearTimeout(timer);
    try {
      await openMicrophone();
    } catch (error) {
      close(
        error instanceof DOMException && error.name === "NotAllowedError"
          ? "Allow microphone access in your browser and try again."
          : "Could not open the microphone. Check your input device.",
      );
    }
  };
  return stop;
}
