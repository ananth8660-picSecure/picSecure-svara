/* JNI for WakeNet.kt (in.picsecure.svara.voice.WakeNet). */
#include <jni.h>
#include <stdint.h>
#include "wakenet/wakenet.h"

#define FN(name) Java_in_picsecure_svara_voice_WakeNet_##name

__attribute__((visibility("default"))) JNIEXPORT jlong JNICALL FN(nativeCreate)(JNIEnv *env, jclass cls, jbyteArray blob) {
    jsize n = (*env)->GetArrayLength(env, blob);
    jbyte *b = (*env)->GetByteArrayElements(env, blob, NULL);
    if (!b) return 0;
    WakeNet *w = wakenet_create(b, (size_t)n);
    (*env)->ReleaseByteArrayElements(env, blob, b, JNI_ABORT);
    return (jlong)(intptr_t)w;
}

__attribute__((visibility("default"))) JNIEXPORT void JNICALL FN(nativeDestroy)(JNIEnv *env, jclass cls, jlong h) {
    wakenet_destroy((WakeNet *)(intptr_t)h);
}

__attribute__((visibility("default"))) JNIEXPORT void JNICALL FN(nativeReset)(JNIEnv *env, jclass cls, jlong h) {
    if (h) wakenet_reset((WakeNet *)(intptr_t)h);
}

__attribute__((visibility("default"))) JNIEXPORT jfloat JNICALL FN(nativePush)(JNIEnv *env, jclass cls, jlong h, jshortArray chunk, jboolean compute) {
    if (!h || (*env)->GetArrayLength(env, chunk) != 1280) return -1.0f;
    jshort s[1280];
    (*env)->GetShortArrayRegion(env, chunk, 0, 1280, s);
    return wakenet_push((WakeNet *)(intptr_t)h, (const int16_t *)s, compute ? 1 : 0);
}
