/* Svara's on-device "Hey Svara" wake-word network (see wakenet.c). */
#ifndef SVARA_WAKENET_H
#define SVARA_WAKENET_H
#include <stddef.h>
#include <stdint.h>
typedef struct WakeNet WakeNet;
/* Weights blob (assets/svara-wake.bin); NULL if it is malformed. */
WakeNet *wakenet_create(const void *data, size_t bytes);
void wakenet_destroy(WakeNet *n);
/* Forget the audio history (after a pause). */
void wakenet_reset(WakeNet *n);
/* Feed the next 80 ms (1280 samples, 16 kHz). compute=0 keeps only the cheap spectrogram (silence).
   Returns the "Hey Svara" probability for the last ~1.3 s, or -1 while there isn't enough audio/embeddings yet. */
float wakenet_push(WakeNet *n, const int16_t *chunk1280, int compute);
/* For tests: log-mel frames of x (returns the frame count) and one embedding of 76 × 32 mel frames. */
int wakenet_mel(const WakeNet *n, const float *x, int len, float *out);
void wakenet_embed_window(WakeNet *n, const float *mel76x32, float *out96);
#endif
