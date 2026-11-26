/* JNI bridge for RNNoise (see rnnoise/COPYING, BSD-3-Clause). Used by in.picsecure.svara.voice.RnNoise. */
#include <jni.h>
#include <stdint.h>
#include "rnnoise/rnnoise.h"

#define FRAME 480

JNIEXPORT jlong JNICALL Java_in_picsecure_svara_voice_RnNoise_nativeCreate(JNIEnv *env, jclass cls) {
    (void)env; (void)cls;
    return (jlong)(intptr_t)rnnoise_create(NULL);
}

JNIEXPORT void JNICALL Java_in_picsecure_svara_voice_RnNoise_nativeDestroy(JNIEnv *env, jclass cls, jlong handle) {
    (void)env; (void)cls;
    if (handle) rnnoise_destroy((DenoiseState *)(intptr_t)handle);
}

/* One 10 ms frame: 480 floats at 48 kHz in int16 scale. Returns the frame's speech probability (0..1). */
JNIEXPORT jfloat JNICALL Java_in_picsecure_svara_voice_RnNoise_nativeProcess(JNIEnv *env, jclass cls, jlong handle, jfloatArray input, jfloatArray output) {
    (void)cls;
    float in[FRAME], out[FRAME];
    if (!handle || (*env)->GetArrayLength(env, input) < FRAME || (*env)->GetArrayLength(env, output) < FRAME) return 0.0f;
    (*env)->GetFloatArrayRegion(env, input, 0, FRAME, in);
    float vad = rnnoise_process_frame((DenoiseState *)(intptr_t)handle, out, in);
    (*env)->SetFloatArrayRegion(env, output, 0, FRAME, out);
    return vad;
}
