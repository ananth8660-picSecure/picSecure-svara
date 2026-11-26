'use strict';
// Worker thread hosting the voice engine: Vosk decoding never blocks Electron's main (window) thread.
const { parentPort, workerData } = require('node:worker_threads');
const { VoiceEngine } = require('./engine.cjs');

const METHODS = new Set(['getStatus', 'isEnrolled', 'deleteVoiceProfile', 'listen', 'stop', 'startEnrollment', 'recordEnrollmentSample',
  'finishEnrollment', 'cancelEnrollment', 'startWakeEnrollment', 'recordWakeSample', 'finishWakeEnrollment', 'cancelWakeEnrollment',
  'deleteWakeProfile', 'startWake', 'stopWake', 'getWakeStatus', 'resumeWake', 'setLocked']);

const engine = new VoiceEngine({
  ...workerData, masterKey: Buffer.from(workerData.masterKey, 'hex'),
  emit: (event, data) => parentPort.postMessage({ event, data }),
  setCapture: on => parentPort.postMessage({ capture: on })
});

parentPort.on('message', async msg => {
  if (msg.frame) { engine.frame(new Int16Array(msg.frame)); return; }
  if (msg.captureFailed) { engine.captureFailed(msg.captureFailed); return; }
  if (!msg.id) return;
  if (!METHODS.has(msg.method)) { parentPort.postMessage({ id: msg.id, error: { message: 'Unknown method', code: 'UNIMPLEMENTED' } }); return; }
  try {
    const result = await engine[msg.method](msg.options ?? {});
    parentPort.postMessage({ id: msg.id, result: result ?? {} });
  } catch (e) {
    parentPort.postMessage({ id: msg.id, error: { message: e.message, code: e.code || e.message } });
  }
});
