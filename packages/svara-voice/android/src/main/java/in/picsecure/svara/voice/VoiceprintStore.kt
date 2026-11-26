package `in`.picsecure.svara.voice

import android.content.Context
import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * One encrypted voiceprint per user. Each user has their own non-exportable AES-256-GCM key in the Android Keystore
 * (StrongBox when available); the file is bound to that user through GCM additional data. Voiceprints never leave
 * this class: JavaScript only ever receives match results.
 */
class VoiceprintStore(context: Context) {
    data class Profile(val centroid: FloatArray, val threshold: Double, val quality: Double, val samples: Int, val createdAt: Long)

    private val dir = File(context.noBackupFilesDir, "svara-voice").apply { mkdirs() }

    private fun check(userKey: String) = require(USER_KEY.matches(userKey)) { "Invalid user key" }
    private fun file(userKey: String) = File(dir, "$userKey.vp")
    private fun alias(userKey: String) = "svara.voiceprint.$userKey"

    private fun keyStore(): KeyStore = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }

    private fun key(userKey: String, create: Boolean): SecretKey? {
        val ks = keyStore()
        (ks.getKey(alias(userKey), null) as? SecretKey)?.let { return it }
        if (!create) return null
        fun generate(strongBox: Boolean): SecretKey {
            val spec = KeyGenParameterSpec.Builder(alias(userKey), KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .setRandomizedEncryptionRequired(true)
            if (strongBox && Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) spec.setIsStrongBoxBacked(true)
            return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").run { init(spec.build()); generateKey() }
        }
        // StrongBox (secure element) when present; otherwise the TEE-backed keystore.
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            try { generate(true) } catch (_: Exception) { generate(false) }
        } else generate(false)
    }

    fun exists(userKey: String): Boolean { check(userKey); return file(userKey).isFile }

    @Synchronized
    fun save(userKey: String, profile: Profile) {
        check(userKey)
        val json = JSONObject()
            .put("v", 1).put("threshold", profile.threshold).put("quality", profile.quality)
            .put("samples", profile.samples).put("createdAt", profile.createdAt)
            .put("centroid", JSONArray().apply { profile.centroid.forEach { put(it.toDouble()) } })
        write(userKey, file(userKey), aad(userKey), json.toString().toByteArray(Charsets.UTF_8))
    }

    private fun write(userKey: String, target: File, aad: ByteArray, plain: ByteArray) {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, key(userKey, create = true))
        cipher.updateAAD(aad)
        val ct = cipher.doFinal(plain)
        val iv = cipher.iv
        val tmp = File(dir, target.name + ".tmp")
        tmp.writeBytes(byteArrayOf(FORMAT, iv.size.toByte()) + iv + ct)
        if (!tmp.renameTo(target)) { tmp.delete(); error("Could not store voice profile") }
    }

    private fun read(userKey: String, source: File, aad: ByteArray): ByteArray {
        val bytes = source.readBytes()
        require(bytes.size > 2 && bytes[0] == FORMAT) { "Unknown format" }
        val ivLen = bytes[1].toInt()
        require(ivLen in 12..16 && bytes.size > 2 + ivLen) { "Corrupt profile" }
        val iv = bytes.copyOfRange(2, 2 + ivLen)
        val key = key(userKey, create = false) ?: error("Missing key")
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, iv))
        cipher.updateAAD(aad)
        return cipher.doFinal(bytes, 2 + ivLen, bytes.size - 2 - ivLen)
    }

    // Other per-user voice data (e.g. the "Hey Svara" templates), sealed with the same user key and its own AAD.
    private fun sealedFile(userKey: String, name: String): File { check(userKey); require(NAME.matches(name)) { "Invalid name" }; return File(dir, "$userKey.$name") }
    private fun sealedAad(userKey: String, name: String) = "svara.$name.v1:$userKey".toByteArray(Charsets.UTF_8)

    fun hasSealed(userKey: String, name: String) = sealedFile(userKey, name).isFile

    @Synchronized
    fun saveSealed(userKey: String, name: String, plain: ByteArray) = write(userKey, sealedFile(userKey, name), sealedAad(userKey, name), plain)

    /** Null when missing or unreadable (an unreadable file is removed so setup is simply offered again). */
    @Synchronized
    fun loadSealed(userKey: String, name: String): ByteArray? {
        val f = sealedFile(userKey, name)
        if (!f.isFile) return null
        return try { read(userKey, f, sealedAad(userKey, name)) } catch (_: Exception) { f.delete(); null }
    }

    @Synchronized
    fun deleteSealed(userKey: String, name: String): Boolean = sealedFile(userKey, name).delete()

    /**
     * Returns null when there is no usable profile. If the Keystore key was invalidated (e.g. device credentials reset)
     * the unreadable profile is removed so the user is simply asked to set up Voice ID again — never an error screen.
     */
    @Synchronized
    fun load(userKey: String): Profile? {
        check(userKey)
        val f = file(userKey)
        if (!f.isFile) return null
        return try {
            val json = JSONObject(String(read(userKey, f, aad(userKey)), Charsets.UTF_8))
            val arr = json.getJSONArray("centroid")
            Profile(FloatArray(arr.length()) { arr.getDouble(it).toFloat() }, json.getDouble("threshold"), json.optDouble("quality", 0.0), json.optInt("samples"), json.optLong("createdAt"))
        } catch (_: Exception) {
            delete(userKey)
            null
        }
    }

    @Synchronized
    fun delete(userKey: String): Boolean {
        check(userKey)
        val existed = file(userKey).delete()
        // Everything sealed with this user's key goes too (it could not be decrypted without the key anyway).
        dir.listFiles { f -> f.name.startsWith("$userKey.") }?.forEach { it.delete() }
        try { keyStore().deleteEntry(alias(userKey)) } catch (_: Exception) { /* already gone */ }
        return existed
    }

    private fun aad(userKey: String) = "svara.voiceprint.v1:$userKey".toByteArray(Charsets.UTF_8)

    companion object {
        private const val FORMAT: Byte = 1
        /** Opaque SHA-256-derived key from the SDK (userKeyFor); never a raw user id. */
        val USER_KEY = Regex("^[0-9a-f]{16,64}$")
        private val NAME = Regex("^[a-z]{2,16}$")
    }
}
