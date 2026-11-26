/*
 * "Hey Svara" wake-word network — Svara's own, runs entirely on the phone (no Google, no cloud).
 *
 * Pipeline (same as openWakeWord, Apache-2.0, whose feature models it executes):
 *   16 kHz audio → every 80 ms (1280 samples): log-mel spectrogram of the last 1760 samples (8 frames × 32 bins)
 *   → speech embedding (Google speech_embedding CNN, 96 numbers) of the last 76 mel frames
 *   → Svara's classifier over the last 16 embeddings (~1.3 s) → probability that "Hey Svara" was just said.
 *
 * The weights come from one blob (assets/svara-wake.bin, written by tools/wake-model/export.py). Embeddings are
 * computed only while someone may be speaking (the caller decides); when it resumes, the missing recent ones are
 * filled in from the kept mel frames, so the classifier always sees a complete 1.3 s.
 */
#include "wakenet.h"
#include <math.h>
#include <stdlib.h>
#include <string.h>

#define MAGIC 0x4E575653u /* "SVWN" */
#define N_FFT 512
#define HOP 160
#define N_BINS 257
#define N_MEL 32
#define CHUNK 1280
#define RAW_KEEP (CHUNK + 480)
#define MEL_WIN 76
#define EMB 96
#define EMB_FRAMES 16
#define MEL_KEEP (MEL_WIN + 8 * (EMB_FRAMES - 1)) /* 196: enough to rebuild all 16 embeddings */
#define MAX_LAYERS 80

enum { L_CONV = 1, L_LRELU = 2, L_MAX = 3, L_POOL = 4 };

typedef struct {
    int type;
    int co, ci, kh, kw, pt, pl, pb, pr; /* conv */
    const float *w, *b;
    int owned;                           /* w was reordered into its own buffer */
    float a;                             /* lrelu alpha / max floor */
    int ph, pw;                          /* pool */
} Layer;

struct WakeNet {
    float *blob;
    const float *wr, *wi, *melw;
    float clip_min, top_max;
    Layer layers[MAX_LAYERS];
    int n_layers;
    /* classifier */
    int h1, h2;
    const float *mean, *inv_std, *w1, *b1, *w2, *b2, *w3, *b3;
    /* streaming state */
    float raw[RAW_KEEP];
    int raw_len;
    float mel[MEL_KEEP][N_MEL];
    int mel_len;               /* valid frames in mel (<= MEL_KEEP), newest last */
    float emb[EMB_FRAMES][EMB];
    int emb_valid[EMB_FRAMES]; /* emb[i] is the embedding for step (newest - (EMB_FRAMES-1-i)) */
    int steps;                 /* 80 ms steps seen */
    float *buf_a, *buf_b;      /* CNN scratch */
};

static const float *take(const float **p, const float *end, size_t n) {
    if (*p + n > end) return NULL;
    const float *r = *p; *p += n; return r;
}
static int take_int(const float **p, const float *end, int *out) {
    if (*p + 1 > end) return 0;
    int32_t v; memcpy(&v, *p, 4); *out = v; *p += 1; return 1;
}

WakeNet *wakenet_create(const void *data, size_t bytes) {
    if (!data || bytes < 16 || bytes % 4) return NULL;
    WakeNet *n = calloc(1, sizeof(WakeNet));
    if (!n) return NULL;
    n->blob = malloc(bytes);
    if (!n->blob) { free(n); return NULL; }
    memcpy(n->blob, data, bytes);
    const float *p = n->blob, *end = n->blob + bytes / 4;
    int magic, version, nl;
    if (!take_int(&p, end, &magic) || (unsigned)magic != MAGIC || !take_int(&p, end, &version) || version != 1) goto fail;
    if (!(n->wr = take(&p, end, N_BINS * N_FFT)) || !(n->wi = take(&p, end, N_BINS * N_FFT)) || !(n->melw = take(&p, end, N_BINS * N_MEL))) goto fail;
    const float *c = take(&p, end, 2); if (!c) goto fail;
    n->clip_min = c[0]; n->top_max = c[1];
    if (!take_int(&p, end, &nl) || nl <= 0 || nl > MAX_LAYERS) goto fail;
    for (int i = 0; i < nl; i++) {
        Layer *L = &n->layers[i];
        n->n_layers = i + 1;
        if (!take_int(&p, end, &L->type)) goto fail;
        if (L->type == L_CONV) {
            int *f[] = {&L->co, &L->ci, &L->kh, &L->kw, &L->pt, &L->pl, &L->pb, &L->pr};
            for (int k = 0; k < 8; k++) if (!take_int(&p, end, f[k])) goto fail;
            const float *w = take(&p, end, (size_t)L->co * L->ci * L->kh * L->kw);
            if (!w || !(L->b = take(&p, end, L->co))) goto fail;
            float *r = malloc(sizeof(float) * L->co * L->ci * L->kh * L->kw);
            if (!r) goto fail;
            for (int co = 0; co < L->co; co++) for (int ci = 0; ci < L->ci; ci++) for (int ki = 0; ki < L->kh; ki++) for (int kj = 0; kj < L->kw; kj++)
                r[(((size_t)ki * L->kw + kj) * L->ci + ci) * L->co + co] = w[(((size_t)co * L->ci + ci) * L->kh + ki) * L->kw + kj];
            L->w = r; L->owned = 1;
        } else if (L->type == L_LRELU || L->type == L_MAX) {
            const float *a = take(&p, end, 1); if (!a) goto fail; L->a = a[0];
        } else if (L->type == L_POOL) {
            if (!take_int(&p, end, &L->ph) || !take_int(&p, end, &L->pw)) goto fail;
        } else goto fail;
    }
    int in;
    if (!take_int(&p, end, &in) || in != EMB_FRAMES * EMB || !take_int(&p, end, &n->h1) || !take_int(&p, end, &n->h2)) goto fail;
    if (n->h1 <= 0 || n->h1 > 512 || n->h2 <= 0 || n->h2 > 512) goto fail;
    if (!(n->mean = take(&p, end, in)) || !(n->inv_std = take(&p, end, in)) ||
        !(n->w1 = take(&p, end, (size_t)in * n->h1)) || !(n->b1 = take(&p, end, n->h1)) ||
        !(n->w2 = take(&p, end, (size_t)n->h1 * n->h2)) || !(n->b2 = take(&p, end, n->h2)) ||
        !(n->w3 = take(&p, end, n->h2)) || !(n->b3 = take(&p, end, 1))) goto fail;
    if (p != end) goto fail;
    /* Largest activation: 24 channels × 74 × 32 (first layers). */
    n->buf_a = malloc(sizeof(float) * 96 * 76 * 34);
    n->buf_b = malloc(sizeof(float) * 96 * 76 * 34);
    if (!n->buf_a || !n->buf_b) goto fail;
    wakenet_reset(n);
    return n;
fail:
    wakenet_destroy(n);
    return NULL;
}

void wakenet_destroy(WakeNet *n) {
    if (!n) return;
    for (int i = 0; i < n->n_layers; i++) if (n->layers[i].owned) free((void *)n->layers[i].w);
    free(n->buf_a); free(n->buf_b); free(n->blob); free(n);
}

void wakenet_reset(WakeNet *n) {
    n->raw_len = 0; n->mel_len = 0; n->steps = 0;
    memset(n->emb_valid, 0, sizeof(n->emb_valid));
}

/* Log-mel of frames from x[0..len): DFT by the model's own window/basis (exact), power → mel → dB, top-80 dB clip. */
static int melspec(const WakeNet *n, const float *x, int len, float out[][N_MEL]) {
    int frames = (len - N_FFT) / HOP + 1;
    float mx = -1e30f;
    for (int f = 0; f < frames; f++) {
        const float *s = x + f * HOP;
        float pw[N_BINS];
        for (int k = 0; k < N_BINS; k++) {
            const float *wr = n->wr + (size_t)k * N_FFT, *wi = n->wi + (size_t)k * N_FFT;
            float re = 0, im = 0;
            for (int t = 0; t < N_FFT; t++) { re += wr[t] * s[t]; im += wi[t] * s[t]; }
            pw[k] = re * re + im * im;
        }
        for (int m = 0; m < N_MEL; m++) {
            float v = 0;
            for (int k = 0; k < N_BINS; k++) v += pw[k] * n->melw[k * N_MEL + m];
            if (v < n->clip_min) v = n->clip_min;
            v = 10.0f * log10f(v);
            out[f][m] = v;
            if (v > mx) mx = v;
        }
    }
    float lo = mx - 80.0f;
    for (int f = 0; f < frames; f++) for (int m = 0; m < N_MEL; m++) {
        float v = out[f][m];
        if (v < lo) v = lo;
        if (v > n->top_max) v = n->top_max;
        out[f][m] = v / 10.0f + 2.0f;
    }
    return frames;
}

/* speech_embedding CNN on 76 × 32 mel frames. Activations are kept height × width × channels so the innermost loop
   runs over output channels (24–96, contiguous): it vectorises well on ARM NEON. Weights were reordered at load. */
static void embed(WakeNet *n, const float win[][N_MEL], float out[EMB]) {
    float *a = n->buf_a, *b = n->buf_b;
    int C = 1, H = MEL_WIN, W = N_MEL;
    memcpy(a, win, sizeof(float) * MEL_WIN * N_MEL);
    for (int li = 0; li < n->n_layers; li++) {
        const Layer *L = &n->layers[li];
        if (L->type == L_CONV) {
            int Ho = H + L->pt + L->pb - L->kh + 1, Wo = W + L->pl + L->pr - L->kw + 1, Co = L->co;
            for (int i = 0; i < Ho; i++) for (int j = 0; j < Wo; j++) {
                float *d = b + ((size_t)i * Wo + j) * Co;
                memcpy(d, L->b, sizeof(float) * Co);
                for (int ki = 0; ki < L->kh; ki++) {
                    int y = i + ki - L->pt; if (y < 0 || y >= H) continue;
                    for (int kj = 0; kj < L->kw; kj++) {
                        int x = j + kj - L->pl; if (x < 0 || x >= W) continue;
                        const float *s = a + ((size_t)y * W + x) * C;
                        const float *w = L->w + ((size_t)ki * L->kw + kj) * C * Co; /* [ki][kj][ci][co] */
                        for (int ci = 0; ci < C; ci++) {
                            float v = s[ci]; const float *wc = w + (size_t)ci * Co;
                            for (int co = 0; co < Co; co++) d[co] += v * wc[co];
                        }
                    }
                }
            }
            C = Co; H = Ho; W = Wo; float *t = a; a = b; b = t;
        } else if (L->type == L_LRELU) {
            for (int t = 0; t < C * H * W; t++) if (a[t] < 0) a[t] *= L->a;
        } else if (L->type == L_MAX) {
            for (int t = 0; t < C * H * W; t++) if (a[t] < L->a) a[t] = L->a;
        } else if (L->type == L_POOL) {
            int Ho = H / L->ph, Wo = W / L->pw;
            for (int i = 0; i < Ho; i++) for (int j = 0; j < Wo; j++) {
                float *d = b + ((size_t)i * Wo + j) * C;
                for (int c = 0; c < C; c++) d[c] = -1e30f;
                for (int u = 0; u < L->ph; u++) for (int v = 0; v < L->pw; v++) {
                    const float *s = a + ((size_t)(i * L->ph + u) * W + j * L->pw + v) * C;
                    for (int c = 0; c < C; c++) if (s[c] > d[c]) d[c] = s[c];
                }
            }
            H = Ho; W = Wo; float *t = a; a = b; b = t;
        }
    }
    for (int k = 0; k < EMB; k++) out[k] = a[k]; /* 1 × 1 × 96 */
}

void wakenet_embed_window(WakeNet *n, const float *mel76x32, float *out96) { embed(n, (const float (*)[N_MEL])mel76x32, out96); }

int wakenet_mel(const WakeNet *n, const float *x, int len, float *out) { return melspec(n, x, len, (float (*)[N_MEL])out); }

static float classify(const WakeNet *n) {
    float x[EMB_FRAMES * EMB], h1[512], h2[512];
    for (int f = 0; f < EMB_FRAMES; f++) for (int k = 0; k < EMB; k++) {
        int i = f * EMB + k; x[i] = (n->emb[f][k] - n->mean[i]) * n->inv_std[i];
    }
    for (int j = 0; j < n->h1; j++) h1[j] = n->b1[j];
    for (int i = 0; i < EMB_FRAMES * EMB; i++) { float v = x[i]; const float *w = n->w1 + (size_t)i * n->h1; for (int j = 0; j < n->h1; j++) h1[j] += v * w[j]; }
    for (int j = 0; j < n->h1; j++) if (h1[j] < 0) h1[j] = 0;
    for (int j = 0; j < n->h2; j++) h2[j] = n->b2[j];
    for (int i = 0; i < n->h1; i++) { float v = h1[i]; const float *w = n->w2 + (size_t)i * n->h2; for (int j = 0; j < n->h2; j++) h2[j] += v * w[j]; }
    float z = n->b3[0];
    for (int j = 0; j < n->h2; j++) if (h2[j] > 0) z += h2[j] * n->w3[j];
    return 1.0f / (1.0f + expf(-z));
}

float wakenet_push(WakeNet *n, const int16_t *chunk, int compute) {
    /* keep the last 1760 samples */
    if (n->raw_len + CHUNK > RAW_KEEP) {
        int drop = n->raw_len + CHUNK - RAW_KEEP;
        memmove(n->raw, n->raw + drop, sizeof(float) * (n->raw_len - drop));
        n->raw_len -= drop;
    }
    for (int i = 0; i < CHUNK; i++) n->raw[n->raw_len + i] = (float)chunk[i];
    n->raw_len += CHUNK;
    n->steps++;
    /* shift the embedding history by one step */
    memmove(n->emb[0], n->emb[1], sizeof(float) * EMB * (EMB_FRAMES - 1));
    memmove(n->emb_valid, n->emb_valid + 1, sizeof(int) * (EMB_FRAMES - 1));
    n->emb_valid[EMB_FRAMES - 1] = 0;
    if (n->raw_len < RAW_KEEP) return -1.0f;
    float fr[16][N_MEL];
    int got = melspec(n, n->raw, n->raw_len, fr);
    if (n->mel_len + got > MEL_KEEP) {
        int drop = n->mel_len + got - MEL_KEEP;
        memmove(n->mel[0], n->mel[drop], sizeof(float) * N_MEL * (n->mel_len - drop));
        n->mel_len -= drop;
    }
    memcpy(n->mel[n->mel_len], fr, sizeof(float) * N_MEL * got);
    n->mel_len += got;
    if (!compute || n->mel_len < MEL_WIN) return -1.0f;
    /* fill every missing embedding of the last 16 steps that the kept mel frames allow (oldest first) */
    for (int i = 0; i < EMB_FRAMES; i++) {
        if (n->emb_valid[i]) continue;
        int back = EMB_FRAMES - 1 - i;              /* steps before the newest */
        int endf = n->mel_len - 8 * back;            /* mel window ends here */
        if (endf - MEL_WIN < 0) continue;
        embed(n, (const float (*)[N_MEL])n->mel[endf - MEL_WIN], n->emb[i]);
        n->emb_valid[i] = 1;
    }
    for (int i = 0; i < EMB_FRAMES; i++) if (!n->emb_valid[i]) return -1.0f;
    return classify(n);
}
