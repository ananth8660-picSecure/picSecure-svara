package `in`.picsecure.svara

import android.content.Context
import android.content.Intent
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

/**
 * Full app updates outside Google Play (sideloaded installs): downloads the new APK named in the signed update
 * manifest, checks its SHA-256 and size, checks it is Svara, newer, and signed with the same key as the installed
 * app, then hands it to Android's own installer ("Update" → "Open / Done"). Nothing installs without the user's tap.
 *
 * Off for Google Play installs (Play updates the app itself) and when the build has no install permission.
 */
object SvaraAppUpdater {
    class UpdateError(val code: String, message: String) : Exception(message)

    private fun apkFile(ctx: Context) = File(File(ctx.cacheDir, "updates").apply { mkdirs() }, "svara-update.apk")

    private fun info(ctx: Context, flags: Int): PackageInfo =
        if (Build.VERSION.SDK_INT >= 33) ctx.packageManager.getPackageInfo(ctx.packageName, PackageManager.PackageInfoFlags.of(flags.toLong()))
        else @Suppress("DEPRECATION") ctx.packageManager.getPackageInfo(ctx.packageName, flags)

    /** Installed from Google Play: updates must come from Play. */
    fun fromPlay(ctx: Context): Boolean = try {
        val installer = if (Build.VERSION.SDK_INT >= 30) ctx.packageManager.getInstallSourceInfo(ctx.packageName).installingPackageName
        else @Suppress("DEPRECATION") ctx.packageManager.getInstallerPackageName(ctx.packageName)
        installer == "com.android.vending"
    } catch (_: Exception) { false }

    /** This build declares REQUEST_INSTALL_PACKAGES (sideload builds only; removed from Play bundles). */
    fun declared(ctx: Context): Boolean = try {
        info(ctx, PackageManager.GET_PERMISSIONS).requestedPermissions.orEmpty().contains("android.permission.REQUEST_INSTALL_PACKAGES")
    } catch (_: Exception) { false }

    fun supported(ctx: Context) = declared(ctx) && !fromPlay(ctx)

    /** "Install unknown apps" allowed for Svara (Android 8+ asks once per app). */
    fun allowed(ctx: Context) = Build.VERSION.SDK_INT < 26 || ctx.packageManager.canRequestPackageInstalls()

    fun permissionIntent(ctx: Context) = Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + ctx.packageName)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)

    fun installedVersionCode(ctx: Context): Long {
        val p = info(ctx, 0)
        return if (Build.VERSION.SDK_INT >= 28) p.longVersionCode else @Suppress("DEPRECATION") p.versionCode.toLong()
    }

    /** Downloads over HTTPS into the app's private cache, checking size and SHA-256 as it goes. Runs on a worker thread. */
    fun download(ctx: Context, url: String, sha256: String, size: Long, progress: (Int) -> Unit): File {
        if (!url.startsWith("https://")) throw UpdateError("BAD_URL", "Update address must be https")
        if (!Regex("^[0-9a-f]{64}$").matches(sha256) || size <= 0 || size > 600L * 1024 * 1024) throw UpdateError("BAD_MANIFEST", "Bad update details")
        val target = apkFile(ctx)
        val part = File(target.parentFile, target.name + ".part")
        part.delete()
        val conn = (URL(url).openConnection() as HttpURLConnection).apply { connectTimeout = 15_000; readTimeout = 30_000; instanceFollowRedirects = false }
        try {
            if (conn.responseCode != 200) throw UpdateError("DOWNLOAD_FAILED", "Download failed (${conn.responseCode})")
            val digest = MessageDigest.getInstance("SHA-256")
            var done = 0L; var lastPct = -1
            conn.inputStream.use { input ->
                part.outputStream().use { out ->
                    val buf = ByteArray(64 * 1024)
                    while (true) {
                        val n = input.read(buf); if (n < 0) break
                        done += n
                        if (done > size) throw UpdateError("BAD_SIZE", "Download is larger than expected")
                        digest.update(buf, 0, n); out.write(buf, 0, n)
                        val pct = ((done * 100) / size).toInt()
                        if (pct != lastPct) { lastPct = pct; progress(pct) }
                    }
                }
            }
            if (done != size) throw UpdateError("BAD_SIZE", "Download incomplete")
            val got = digest.digest().joinToString("") { "%02x".format(it) }
            if (got != sha256) throw UpdateError("BAD_CHECKSUM", "Download is damaged or was changed")
            target.delete()
            if (!part.renameTo(target)) throw UpdateError("STORAGE", "Could not save the update")
            return target
        } catch (e: UpdateError) { part.delete(); throw e }
        catch (e: Exception) { part.delete(); throw UpdateError("DOWNLOAD_FAILED", e.message ?: "Download failed") }
        finally { conn.disconnect() }
    }

    /** The downloaded APK must be Svara, newer than what is installed, and signed with the same key. */
    fun check(ctx: Context, apk: File) {
        val pm = ctx.packageManager
        val flags = if (Build.VERSION.SDK_INT >= 28) PackageManager.GET_SIGNING_CERTIFICATES else @Suppress("DEPRECATION") PackageManager.GET_SIGNATURES
        val archive = (if (Build.VERSION.SDK_INT >= 33) pm.getPackageArchiveInfo(apk.path, PackageManager.PackageInfoFlags.of(flags.toLong()))
            else @Suppress("DEPRECATION") pm.getPackageArchiveInfo(apk.path, flags)) ?: throw UpdateError("BAD_APK", "Not a valid app file")
        if (archive.packageName != ctx.packageName) throw UpdateError("BAD_APK", "This file is not Svara")
        val newCode = if (Build.VERSION.SDK_INT >= 28) archive.longVersionCode else @Suppress("DEPRECATION") archive.versionCode.toLong()
        if (newCode <= installedVersionCode(ctx)) throw UpdateError("NOT_NEWER", "This version is already installed")
        val installed = info(ctx, flags)
        val a = certs(archive); val b = certs(installed)
        // Some Android versions don't report an archive's certificates; the system installer still refuses a mismatch.
        if (a.isNotEmpty() && b.isNotEmpty() && a != b) throw UpdateError("SIGNATURE_MISMATCH", "The update is signed with a different key than this app")
    }

    private fun certs(p: PackageInfo): Set<String> {
        val sigs = if (Build.VERSION.SDK_INT >= 28) p.signingInfo?.let { if (it.hasMultipleSigners()) it.apkContentsSigners else it.signingCertificateHistory }
            else @Suppress("DEPRECATION") p.signatures
        val md = MessageDigest.getInstance("SHA-256")
        return sigs.orEmpty().map { s -> md.digest(s.toByteArray()).joinToString("") { "%02x".format(it) } }.toSet()
    }

    /** Opens Android's installer for the checked APK. */
    fun install(ctx: Context) {
        val apk = apkFile(ctx)
        if (!apk.exists()) throw UpdateError("NO_DOWNLOAD", "Download the update first")
        check(ctx, apk)
        val uri = FileProvider.getUriForFile(ctx, ctx.packageName + ".fileprovider", apk)
        ctx.startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive")
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    /** Removes a downloaded update (after it was installed, or when it is no longer needed). */
    fun clear(ctx: Context) { apkFile(ctx).delete() }
}
