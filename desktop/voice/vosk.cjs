'use strict';
// libvosk through koffi (Node-API FFI: works in Electron without a compiler). Same Vosk version family and models as
// Android. On Windows the official DLLs in desktop/native/win32-x64 are verified against SHA256SUMS before loading.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

let api = null;

function verify(dir, files) {
  const sums = path.join(dir, 'SHA256SUMS');
  if (!fs.existsSync(sums)) throw new Error('VOSK_LIBRARY_MISSING');
  const expected = Object.fromEntries(fs.readFileSync(sums, 'utf8').trim().split(/\r?\n/).map(l => { const [h, f] = l.trim().split(/\s+\*?/); return [f, h]; }));
  for (const f of files) {
    const p = path.join(dir, f);
    if (!fs.existsSync(p)) throw new Error('VOSK_LIBRARY_MISSING');
    const h = crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
    if (expected[f] !== h) throw new Error('VOSK_LIBRARY_TAMPERED');
  }
}

/** Loads libvosk once. `dir` holds the platform's native files; SVARA_LIBVOSK may point to a libvosk for tests. */
function load(dir) {
  if (api) return api;
  const koffi = require('koffi');
  let lib;
  if (process.env.SVARA_LIBVOSK) lib = koffi.load(process.env.SVARA_LIBVOSK);
  else if (process.platform === 'win32') {
    const deps = ['libwinpthread-1.dll', 'libgcc_s_seh-1.dll', 'libstdc++-6.dll'];
    verify(dir, [...deps, 'libvosk.dll']);
    // Load the MinGW runtime first so libvosk.dll resolves it by name from this folder.
    for (const d of deps) koffi.load(path.join(dir, d));
    lib = koffi.load(path.join(dir, 'libvosk.dll'));
  } else throw new Error('VOSK_UNSUPPORTED_PLATFORM');
  const P = 'void *';
  api = {
    setLogLevel: lib.func('void vosk_set_log_level(int)'),
    modelNew: lib.func(`${P} vosk_model_new(const char *)`),
    modelFree: lib.func(`void vosk_model_free(${P})`),
    spkModelNew: lib.func(`${P} vosk_spk_model_new(const char *)`),
    spkModelFree: lib.func(`void vosk_spk_model_free(${P})`),
    recognizerNew: lib.func(`${P} vosk_recognizer_new(${P}, float)`),
    recognizerNewSpk: lib.func(`${P} vosk_recognizer_new_spk(${P}, float, ${P})`),
    acceptWaveform: lib.func(`int vosk_recognizer_accept_waveform_s(${P}, const int16_t *, int)`),
    result: lib.func(`const char *vosk_recognizer_result(${P})`),
    partialResult: lib.func(`const char *vosk_recognizer_partial_result(${P})`),
    finalResult: lib.func(`const char *vosk_recognizer_final_result(${P})`),
    recognizerFree: lib.func(`void vosk_recognizer_free(${P})`),
    setWords: lib.func(`void vosk_recognizer_set_words(${P}, int)`),
  };
  api.setLogLevel(-1);
  return api;
}

class Model {
  constructor(a, dir) { this.a = a; this.ptr = a.modelNew(dir); if (!this.ptr) throw new Error('MODEL_LOAD_FAILED'); }
  free() { if (this.ptr) { this.a.modelFree(this.ptr); this.ptr = null; } }
}
class SpkModel {
  constructor(a, dir) { this.a = a; this.ptr = a.spkModelNew(dir); if (!this.ptr) throw new Error('SPEAKER_MODEL_LOAD_FAILED'); }
  free() { if (this.ptr) { this.a.spkModelFree(this.ptr); this.ptr = null; } }
}
class Recognizer {
  constructor(a, model, spk) {
    this.a = a;
    this.ptr = spk ? a.recognizerNewSpk(model.ptr, 16000, spk.ptr) : a.recognizerNew(model.ptr, 16000);
    if (!this.ptr) throw new Error('RECOGNIZER_FAILED');
    // Per-word confidence in results: tells which language model really understood the speech.
    try { a.setWords?.(this.ptr, 1); } catch { /* older libvosk */ }
  }
  /** Returns true when an utterance segment ended (then read result()). */
  accept(int16) { return this.a.acceptWaveform(this.ptr, int16, int16.length) !== 0; }
  result() { return parse(this.a.result(this.ptr)); }
  partial() { return parse(this.a.partialResult(this.ptr)).partial ?? ''; }
  final() { return parse(this.a.finalResult(this.ptr)); }
  free() { if (this.ptr) { this.a.recognizerFree(this.ptr); this.ptr = null; } }
}
function parse(s) { try { return JSON.parse(s || '{}'); } catch { return {}; } }

module.exports = { load, Model, SpkModel, Recognizer, verify };
