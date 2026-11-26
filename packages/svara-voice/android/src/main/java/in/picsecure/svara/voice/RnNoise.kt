package `in`.picsecure.svara.voice

/**
 * RNNoise (Xiph.Org / Mozilla, BSD-3-Clause): a small recurrent neural network that removes steady and changing
 * background noise — traffic, engines, wind, fans, crowds — from speech, on the phone, in real time. 48 kHz, 10 ms
 * frames (480 samples, int16 scale). If the native library is missing (an ABI it wasn't built for), Svara simply
 * listens without it.
 */
object RnNoise {
    val available: Boolean by lazy { try { System.loadLibrary("svara_denoise"); true } catch (_: Throwable) { false } }

    // JNI: Java_in_picsecure_svara_voice_RnNoise_native* in src/main/cpp/svara_denoise_jni.c
    @JvmStatic external fun nativeCreate(): Long
    @JvmStatic external fun nativeDestroy(handle: Long)
    @JvmStatic external fun nativeProcess(handle: Long, input: FloatArray, output: FloatArray): Float

    /** One noise-filter state (one per microphone stream). Close it when the stream ends. */
    class State internal constructor(private var handle: Long) : AutoCloseable {
        fun process(input: FloatArray, output: FloatArray): Float = if (handle == 0L) { input.copyInto(output); 0f } else nativeProcess(handle, input, output)
        override fun close() { val h = handle; handle = 0L; if (h != 0L) nativeDestroy(h) }
    }

    fun open(): State? = if (!available) null else try { nativeCreate().takeIf { it != 0L }?.let(::State) } catch (_: Throwable) { null }
}
