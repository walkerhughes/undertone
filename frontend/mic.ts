import type { Reading } from "./session";
type DictationEvent =
  | { listening: true }
  | { stopping: true }
  | { text: string; revision: number }
  | (Reading & { revision: number });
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
  update: (event: DictationEvent) => void,
  finish: (message: string) => void,
) {
  const socket = new WebSocket("ws://127.0.0.1:8765/live");
  let context: AudioContext | undefined, stream: MediaStream | undefined;
  let ended = false,
    recording = false,
    stopping = false;
  let timeout = window.setTimeout(
    () => close("Connection timed out. Try again."),
    15000,
  );
  function release() {
    stream?.getTracks().forEach((track) => track.stop());
    if (context && context.state !== "closed") void context.close();
  }
  function close(message: string) {
    if (ended) return;
    ended = true;
    clearTimeout(timeout);
    release();
    socket.close();
    window.removeEventListener("pagehide", leave);
    finish(message);
  }
  function leave() {
    close("Stopped");
  }
  window.addEventListener("pagehide", leave);
  socket.onclose = () =>
    close("Disconnected. Check the local server and try again.");
  socket.onmessage = async (event) => {
    const data = JSON.parse(event.data);
    if (data.error) return close(data.error);
    if (data.done) return close("Dictation complete");
    if (!data.ready) return update(data);
    clearTimeout(timeout);
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1 },
      });
      if (ended) return release();
      context = new AudioContext({ sampleRate: 24000 });
      await context.resume();
      const url = URL.createObjectURL(
        new Blob([processor], { type: "text/javascript" }),
      );
      try {
        await context.audioWorklet.addModule(url);
      } finally {
        URL.revokeObjectURL(url);
      }
      if (ended) return;
      const node = new AudioWorkletNode(context, "pcm");
      node.port.onmessage = (e) => {
        if (recording && socket.readyState === WebSocket.OPEN)
          socket.send(e.data.buffer);
      };
      context
        .createMediaStreamSource(stream)
        .connect(node)
        .connect(context.destination);
      stream.getAudioTracks()[0].onended = stop;
      recording = true;
      update({ listening: true });
    } catch (e) {
      close(
        e instanceof DOMException && e.name === "NotAllowedError"
          ? "Allow microphone access in your browser and try again."
          : "Could not open the microphone. Check your input device.",
      );
    }
  };
  function stop() {
    if (stopping || ended) return;
    if (!recording) return close("Cancelled");
    stopping = true;
    update({ stopping: true });
    timeout = window.setTimeout(
      () => close("Final transcript timed out."),
      22000,
    );
    window.setTimeout(() => {
      recording = false;
      release();
      if (socket.readyState === WebSocket.OPEN) socket.send("stop");
    }, 100);
  }
  return stop;
}
