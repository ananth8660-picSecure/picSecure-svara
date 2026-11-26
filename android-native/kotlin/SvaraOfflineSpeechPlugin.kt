package `in`.picsecure.svara

import android.Manifest
import org.vosk.Model
import org.vosk.Recognizer
import org.vosk.android.SpeechService
import org.vosk.android.RecognitionListener as VoskListener
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.Executors
import android.content.Intent
import android.os.Build
import android.speech.RecognizerIntent
import android.speech.RecognitionListener
import android.speech.SpeechRecognizer
import android.speech.RecognitionSupport
import android.speech.RecognitionSupportCallback
import android.speech.ModelDownloadListener
import androidx.core.content.ContextCompat
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback

/** User-triggered speech only. Does not stream, record or persist audio. */
@CapacitorPlugin(name="SvaraOfflineSpeech", permissions=[Permission(alias="microphone", strings=[Manifest.permission.RECORD_AUDIO])])
class SvaraOfflineSpeechPlugin : Plugin() {
    private var recognizer: SpeechRecognizer? = null
    private var voskService: SpeechService? = null
    private var voskModel: Model? = null
    private val modelWorker = Executors.newSingleThreadExecutor()
    private val offlineCodes = mapOf("te-IN" to "te", "hi-IN" to "hi", "en-IN" to "en")
    private fun modelFolder(language: String): File = File(context.filesDir, "vosk-models/${offlineCodes[language]}")
    private fun validModelFolder(folder: File): Boolean =
        File(folder, "am").isDirectory &&
        File(folder, "conf").isDirectory &&
        File(folder, "conf/model.conf").isFile &&
        File(folder, "am/final.mdl").isFile

    private fun hasModel(language: String): Boolean = validModelFolder(modelFolder(language))

    /** Install a bundled model once, from android/app/src/main/assets/vosk-models/{en,hi,te}.
     * Models are not included in source control. A failed copy is never marked installed. */
    private fun provisionBundledModel(language: String): Boolean {
        if (hasModel(language)) return true
        val code = offlineCodes[language] ?: return false
        val assetRoot = "vosk-models/$code"
        val entries = try { context.assets.list(assetRoot) ?: emptyArray() } catch (_: Exception) { emptyArray() }
        if (entries.isEmpty()) return false
        val dest = modelFolder(language)
        val staging = File(dest.parentFile, "$code.installing")
        staging.deleteRecursively()
        try {
            fun copyTree(assetPath: String, target: File) {
                val children = context.assets.list(assetPath) ?: emptyArray()
                if (children.isNotEmpty()) {
                    if (!target.mkdirs() && !target.isDirectory) error("Cannot create model directory")
                    for (child in children) copyTree("$assetPath/$child", File(target, child))
                } else {
                    target.parentFile?.mkdirs()
                    context.assets.open(assetPath).use { input ->
                        FileOutputStream(target).use { output -> input.copyTo(output) }
                    }
                }
            }
            copyTree(assetRoot, staging)
            if (!validModelFolder(staging)) error("Incomplete Vosk model")
            // Keep the previous model until the replacement has been validated.
            val backup = File(dest.parentFile, "$code.backup")
            backup.deleteRecursively()
            if (dest.exists() && !dest.renameTo(backup)) error("Cannot back up model")
            if (!staging.renameTo(dest)) {
                if (backup.exists()) backup.renameTo(dest)
                error("Model installation failed")
            }
            if (!hasModel(language)) {
                dest.deleteRecursively()
                if (backup.exists()) backup.renameTo(dest)
                error("Installed model failed validation")
            }
            backup.deleteRecursively()
            return true
        } catch (_: Exception) {
            staging.deleteRecursively()
            return false
        }
    }

    @PluginMethod fun installedStandaloneModels(call: PluginCall) {
        call.resolve(JSObject().apply {
            for ((locale, _) in offlineCodes) put(locale, hasModel(locale))
        })
    }
    /** Install an extracted, licensed Vosk model under files/vosk-models/{te,hi,en}.
     * No cloud recognizer or network fallback is used in standalone mode. */
    @PluginMethod fun listenStandalone(call: PluginCall) {
        val language = call.getString("language") ?: "en-IN"
        if (!offlineCodes.containsKey(language)) { call.reject("UNSUPPORTED_LANGUAGE_CODE"); return }
        if (pending != null) { call.reject("ALREADY_LISTENING"); return }
        if (getPermissionState("microphone") != com.getcapacitor.PermissionState.GRANTED) {
            requestPermissionForAlias("microphone", call, "standalonePermissionResult"); return
        }
        startStandalone(call)
    }
    @PermissionCallback fun standalonePermissionResult(call: PluginCall) {
        if (getPermissionState("microphone") == com.getcapacitor.PermissionState.GRANTED) startStandalone(call)
        else call.reject("MICROPHONE_PERMISSION_DENIED")
    }
    private fun startStandalone(call: PluginCall) {
        pending = call
        val token = ++generation
        modelWorker.execute {
            try {
                val locale = call.getString("language") ?: "en-IN"
                if (!provisionBundledModel(locale)) {
                    mainHandler.post { if (token == generation) finish(null, "STANDALONE_MODEL_NOT_INSTALLED_$locale") }
                    return@execute
                }
                val model = Model(modelFolder(locale).absolutePath)
                val decoder = Recognizer(model, 16000.0f)
                mainHandler.post {
                    if (token != generation) { decoder.close(); model.close(); return@post }
                    try {
                        voskModel = model
                        val service = SpeechService(decoder, 16000.0f)
                        voskService = service
                        val timeout = Runnable { mainHandler.post { if (token == generation) finish(null, "RECOGNITION_TIMEOUT") } }
                        speechTimeout = timeout
                        mainHandler.postDelayed(timeout, 25_000L)
                        service.startListening(object : VoskListener {
                            override fun onPartialResult(hypothesis: String?) {}
                            override fun onResult(hypothesis: String?) {
                                // Vosk emits completed utterances here while the microphone is active.
                                // Waiting only for onFinalResult can leave short commands hanging until timeout.
                                mainHandler.post { if (token == generation) resolveStandaloneHypothesis(hypothesis) }
                            }
                            override fun onFinalResult(hypothesis: String?) {
                                mainHandler.post { if (token == generation) resolveStandaloneHypothesis(hypothesis) }
                            }
                            override fun onError(exception: Exception?) { mainHandler.post { if (token == generation) finish(null, "STANDALONE_RECOGNITION_FAILED") } }
                            override fun onTimeout() { mainHandler.post { if (token == generation) finish(null, "RECOGNITION_TIMEOUT") } }
                        }, 20000)
                    } catch (_: Exception) { decoder.close(); model.close(); finish(null, "STANDALONE_START_FAILED") }
                }
            } catch (_: Exception) { mainHandler.post { if (token == generation) finish(null, "STANDALONE_MODEL_LOAD_FAILED") } }
        }
    }

    private fun resolveStandaloneHypothesis(hypothesis: String?) {
        val words = try { JSONObject(hypothesis ?: "{}").optString("text").trim() } catch (_: Exception) { "" }
        if (words.isNotEmpty()) finish(words, null)
    }

    private var pending: PluginCall? = null
    private var generation = 0
    private val mainHandler = Handler(Looper.getMainLooper())
    private var speechTimeout: Runnable? = null
    private val packDownloadRecognizers = mutableMapOf<String, SpeechRecognizer>()

    @PluginMethod fun availability(call: PluginCall) {
        activity.runOnUiThread {
            val supported = SpeechRecognizer.isRecognitionAvailable(context)
            val onDevice = Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(context)
            call.resolve(JSObject().apply { put("supported",supported); put("onDevice",onDevice) })
        }
    }
    /** API 33+ checks the requested language with the on-device engine, without starting the mic. */
    @PluginMethod fun checkLanguage(call: PluginCall) {
        val language = call.getString("language") ?: "en-IN"
        if (language !in setOf("en-IN", "hi-IN", "te-IN")) { call.reject("UNSUPPORTED_LANGUAGE_CODE"); return }
        if (Build.VERSION.SDK_INT < 33 || !SpeechRecognizer.isOnDeviceRecognitionAvailable(context)) {
            call.resolve(JSObject().apply { put("supported", false); put("diagnosticAvailable", false); put("language", language); put("reason", if (Build.VERSION.SDK_INT < 33) "ANDROID_13_REQUIRED_FOR_DIAGNOSTICS" else "ON_DEVICE_ENGINE_UNAVAILABLE") }); return
        }
        activity.runOnUiThread {
            var diagnostic: SpeechRecognizer? = null
            try {
                diagnostic = SpeechRecognizer.createOnDeviceSpeechRecognizer(context)
                val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE, language)
                    putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
                }
                val recognizerToDestroy = diagnostic
                diagnostic.checkRecognitionSupport(intent, ContextCompat.getMainExecutor(context), object : RecognitionSupportCallback {
                    override fun onSupportResult(support: RecognitionSupport) {
                        val installed = support.installedOnDeviceLanguages.contains(language)
                        val downloadable = support.pendingOnDeviceLanguages.contains(language) || support.supportedOnDeviceLanguages.contains(language)
                        call.resolve(JSObject().apply {
                            put("supported", installed); put("diagnosticAvailable", true)
                            put("downloadable", downloadable); put("language", language)
                        })
                        recognizerToDestroy.destroy()
                    }
                    override fun onError(error: Int) {
                        recognizerToDestroy.destroy()
                        call.reject("LANGUAGE_SUPPORT_CHECK_FAILED_" + error)
                    }
                })
            } catch (e: Exception) { diagnostic?.destroy(); call.reject("LANGUAGE_SUPPORT_CHECK_FAILED", e) }
        }
    }
    /** Request a language pack through Android's speech engine. The engine may require
     *  confirmation or network access. This does NOT claim installation succeeded. */
    @PluginMethod fun requestLanguagePack(call: PluginCall) {
        val language = call.getString("language") ?: "en-IN"
        if (language !in setOf("en-IN", "hi-IN", "te-IN")) {
            call.reject("UNSUPPORTED_LANGUAGE_CODE"); return
        }
        if (Build.VERSION.SDK_INT < 33 || !SpeechRecognizer.isOnDeviceRecognitionAvailable(context)) {
            call.reject("LANGUAGE_DOWNLOAD_UNAVAILABLE"); return
        }
        activity.runOnUiThread {
            var downloadRecognizer: SpeechRecognizer? = null
            try {
                downloadRecognizer = SpeechRecognizer.createOnDeviceSpeechRecognizer(context)
                val request = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE, language)
                    putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
                }
                // Android 14+ exposes a real completion callback. A download request
                // is never reported as an installed language until Android confirms it.
                packDownloadRecognizers.remove(language)?.destroy()
                packDownloadRecognizers[language] = downloadRecognizer
                if (Build.VERSION.SDK_INT >= 34) {
                    val owned = downloadRecognizer
                    downloadRecognizer.triggerModelDownload(request, ContextCompat.getMainExecutor(context), object : ModelDownloadListener {
                        override fun onProgress(completedPercent: Int) {
                            notifyListeners("offlinePackProgress", JSObject().apply {
                                put("language", language); put("progress", completedPercent)
                            })
                        }
                        override fun onSuccess() {
                            notifyListeners("offlinePackStatus", JSObject().apply {
                                put("language", language); put("downloadCompleted", true)
                                put("verificationRequired", true)
                            })
                            if (packDownloadRecognizers[language] === owned) packDownloadRecognizers.remove(language)
                            owned.destroy()
                        }
                        override fun onScheduled() {
                            notifyListeners("offlinePackStatus", JSObject().apply {
                                put("language", language); put("scheduled", true)
                            })
                        }
                        override fun onError(error: Int) {
                            notifyListeners("offlinePackStatus", JSObject().apply {
                                put("language", language); put("downloadError", error)
                            })
                            if (packDownloadRecognizers[language] === owned) packDownloadRecognizers.remove(language)
                            owned.destroy()
                        }
                    })
                } else {
                    // API 33 has no completion callback. Keep the request alive and
                    // require checkLanguage() to confirm the pack later.
                    downloadRecognizer.triggerModelDownload(request)
                }
                call.resolve(JSObject().apply {
                    put("requested", true)
                    put("installed", false)
                    put("language", language)
                    put("completionEventsAvailable", Build.VERSION.SDK_INT >= 34)
                })
            } catch (e: Exception) {
                downloadRecognizer?.destroy()
                if (packDownloadRecognizers[language] === downloadRecognizer) packDownloadRecognizers.remove(language)
                call.reject("LANGUAGE_DOWNLOAD_REQUEST_FAILED", e)
            }
        }
    }
    /** Opens Android speech input settings; user controls any language pack installation. */
    @PluginMethod fun openSpeechSettings(call: PluginCall) {
        try {
            val intent = Intent("android.settings.VOICE_INPUT_SETTINGS")
            if (intent.resolveActivity(context.packageManager) == null) {
                call.reject("VOICE_SETTINGS_UNAVAILABLE"); return
            }
            activity.startActivity(intent)
            call.resolve()
        } catch (e: Exception) { call.reject("VOICE_SETTINGS_UNAVAILABLE", e) }
    }
    @PluginMethod fun listen(call: PluginCall) {
        val language = call.getString("language") ?: "en-IN"
        if (language !in setOf("en-IN", "hi-IN", "te-IN")) {
            call.reject("UNSUPPORTED_LANGUAGE_CODE"); return
        }
        if (pending != null) { call.reject("ALREADY_LISTENING"); return }
        if (getPermissionState("microphone") != com.getcapacitor.PermissionState.GRANTED) {
            requestPermissionForAlias("microphone", call, "permissionResult"); return
        }
        startListening(call)
    }
    @PermissionCallback fun permissionResult(call: PluginCall) {
        if (getPermissionState("microphone") == com.getcapacitor.PermissionState.GRANTED) startListening(call)
        else call.reject("MICROPHONE_PERMISSION_DENIED")
    }
    private fun startListening(call: PluginCall) {
        if (Build.VERSION.SDK_INT < 31 || !SpeechRecognizer.isOnDeviceRecognitionAvailable(context)) {
            call.reject("ON_DEVICE_RECOGNITION_UNAVAILABLE"); return
        }
        activity.runOnUiThread {
            try {
                val sr = SpeechRecognizer.createOnDeviceSpeechRecognizer(context)
                val token = ++generation
                recognizer = sr; pending = call
                sr.setRecognitionListener(object : RecognitionListener {
                    override fun onReadyForSpeech(params: Bundle?) {}
                    override fun onBeginningOfSpeech() {}
                    override fun onRmsChanged(rmsdB: Float) {}
                    override fun onBufferReceived(buffer: ByteArray?) {}
                    override fun onEndOfSpeech() {}
                    override fun onPartialResults(partialResults: Bundle?) {}
                    override fun onEvent(eventType: Int, params: Bundle?) {}
                    override fun onError(error: Int) { if (token == generation) finish(null, if (error == SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED || error == SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE) "OFFLINE_LANGUAGE_PACK_UNAVAILABLE" else "RECOGNITION_ERROR_" + error) }
                    override fun onResults(results: Bundle?) {
                        if (token != generation) return
                        val text = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()
                        if (text.isNullOrBlank()) finish(null, "NO_SPEECH")
                        else finish(text, null)
                    }
                })
                val language = call.getString("language") ?: "en-IN"
                if (language !in setOf("en-IN", "hi-IN", "te-IN")) { finish(null, "UNSUPPORTED_LANGUAGE_CODE"); return@runOnUiThread }
                val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE, language)
                    putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false)
                    putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
                }
                val timeout = Runnable { if (token == generation) { sr.cancel(); finish(null, "RECOGNITION_TIMEOUT") } }
                speechTimeout = timeout
                mainHandler.postDelayed(timeout, 20_000L)
                sr.startListening(intent)
            } catch (e: Exception) { finish(null, "OFFLINE_SPEECH_START_FAILED") }
        }
    }
    private fun finish(text: String?, error: String?) {
        val call = pending; pending = null
        generation++
        speechTimeout?.let { mainHandler.removeCallbacks(it) }; speechTimeout = null
        recognizer?.destroy(); recognizer = null
        voskService?.stop(); voskService?.shutdown(); voskService = null
        voskModel?.close(); voskModel = null
        if (call != null) {
            if (error != null) call.reject(error)
            else call.resolve(JSObject().apply { put("text", text) })
        }
    }
    @PluginMethod fun stop(call: PluginCall) {
        activity.runOnUiThread { recognizer?.cancel(); finish(null, "CANCELLED"); call.resolve() }
    }
    override fun handleOnDestroy() {
        generation++; speechTimeout?.let { mainHandler.removeCallbacks(it) }; speechTimeout = null; recognizer?.destroy(); recognizer = null; packDownloadRecognizers.values.forEach { it.destroy() }; packDownloadRecognizers.clear(); pending?.reject("ACTIVITY_DESTROYED"); pending = null
        voskService?.stop(); voskService?.shutdown(); voskService = null; voskModel?.close(); voskModel = null; modelWorker.shutdownNow()
        super.handleOnDestroy()
    }
}
