'use strict';
// Hidden window that owns the microphone: Chromium's noise suppression, echo cancellation and auto gain, resampled to
// 16 kHz mono and cut into 20 ms frames for the voice engine. Audio never leaves this computer and is not stored.
const WORKLET = `class SvaraPcm extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Int16Array(320); this.n = 0; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch) for (let i = 0; i < ch.length; i++) {
      const v = Math.max(-1, Math.min(1, ch[i]));
      this.buf[this.n++] = v < 0 ? v * 32768 : v * 32767;
      if (this.n === 320) { this.port.postMessage(this.buf.buffer, [this.buf.buffer]); this.buf = new Int16Array(320); this.n = 0; }
    }
    return true;
  }
}
registerProcessor('svara-pcm', SvaraPcm);`;
let stream, ctx, token = 0;
async function start() {
  if (stream) return;
  const my = ++token;
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    if (my !== token) { s.getTracks().forEach(t => t.stop()); return; }
    stream = s;
    ctx = new AudioContext({ sampleRate: 16000 });
    await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' })));
    if (my !== token) return;
    const node = new AudioWorkletNode(ctx, 'svara-pcm');
    node.port.onmessage = e => window.audioBridge.frame(e.data);
    // A silent path to the output keeps the graph running; nothing is played.
    const mute = ctx.createGain(); mute.gain.value = 0;
    ctx.createMediaStreamSource(stream).connect(node).connect(mute).connect(ctx.destination);
    stream.getAudioTracks()[0].addEventListener('ended', () => { stop(); window.audioBridge.error('MIC_DISCONNECTED'); });
  } catch (e) {
    stop();
    window.audioBridge.error(e && e.name === 'NotAllowedError' ? 'MICROPHONE_DENIED' : 'MIC_UNAVAILABLE');
  }
}
function stop() {
  token++;
  if (stream) stream.getTracks().forEach(t => t.stop());
  if (ctx) ctx.close().catch(() => {});
  stream = undefined; ctx = undefined;
}
window.audioBridge.onCommand(c => (c === 'start' ? start() : stop()));
