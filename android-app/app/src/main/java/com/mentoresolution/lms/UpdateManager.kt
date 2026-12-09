package com.mentoresolution.lms

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.Gravity
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.FileProvider
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

class UpdateManager(private val activity: AppCompatActivity) {

    private val executor = Executors.newSingleThreadExecutor()
    private val mainHandler = Handler(Looper.getMainLooper())
    private var hasCheckedThisSession = false
    private var pendingInstallApk: File? = null
    private var progressDialog: AlertDialog? = null

    fun checkForUpdates() {
        if (hasCheckedThisSession) return
        hasCheckedThisSession = true

        executor.execute {
            try {
                val url = URL("${BuildConfig.LMS_BASE_URL}/api/app-version")
                val conn = (url.openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    connectTimeout = 8000
                    readTimeout = 8000
                    setRequestProperty("Accept", "application/json")
                }

                if (conn.responseCode !in 200..299) {
                    conn.disconnect()
                    return@execute
                }

                val body = conn.inputStream.bufferedReader().use { it.readText() }
                conn.disconnect()

                val json = JSONObject(body)
                val latestCode = json.optInt("latestVersionCode", BuildConfig.VERSION_CODE)
                val latestName = json.optString("latestVersionName", BuildConfig.VERSION_NAME)
                val apkUrl = json.optString("apkUrl", "")
                val releaseNotes = json.optString(
                    "releaseNotes",
                    "A new version of Mentore Solution is ready."
                )
                val forceUpdate = json.optBoolean("forceUpdate", false)

                if (latestCode > BuildConfig.VERSION_CODE && apkUrl.startsWith("https://")) {
                    mainHandler.post {
                        if (!activity.isFinishing && !activity.isDestroyed) {
                            showUpdateDialog(latestName, releaseNotes, apkUrl, forceUpdate)
                        }
                    }
                }
            } catch (_: Exception) {
                // Ignore silent update check failures (offline / timeout)
            }
        }
    }

    fun resumePendingInstallIfAllowed() {
        val apk = pendingInstallApk ?: return
        if (!apk.exists()) {
            pendingInstallApk = null
            return
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O ||
            activity.packageManager.canRequestPackageInstalls()
        ) {
            pendingInstallApk = null
            launchApkInstaller(apk)
        }
    }

    private fun showUpdateDialog(
        versionName: String,
        releaseNotes: String,
        apkUrl: String,
        forceUpdate: Boolean
    ) {
        val builder = MaterialAlertDialogBuilder(activity)
            .setTitle(activity.getString(R.string.update_title, "v$versionName"))
            .setMessage(releaseNotes)
            .setCancelable(!forceUpdate)
            .setPositiveButton(R.string.update_now) { _, _ ->
                downloadAndInstallApk(apkUrl, forceUpdate)
            }

        if (!forceUpdate) {
            builder.setNegativeButton(R.string.update_later, null)
        }

        builder.show()
    }

    private fun showDownloadProgressDialog(): Pair<ProgressBar, TextView> {
        val container = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            val pad = (24 * activity.resources.displayMetrics.density).toInt()
            setPadding(pad, pad, pad, pad)
        }

        val bar = ProgressBar(activity, null, android.R.attr.progressBarStyleHorizontal).apply {
            isIndeterminate = true
            max = 100
        }

        val label = TextView(activity).apply {
            text = activity.getString(R.string.downloading_update)
            gravity = Gravity.CENTER_HORIZONTAL
            val topPad = (12 * activity.resources.displayMetrics.density).toInt()
            setPadding(0, topPad, 0, 0)
        }

        container.addView(bar)
        container.addView(label)

        progressDialog = MaterialAlertDialogBuilder(activity)
            .setView(container)
            .setCancelable(false)
            .create()
        progressDialog?.show()

        return Pair(bar, label)
    }

    private fun openConnectionFollowingRedirects(startUrl: String): HttpURLConnection {
        var currentUrl = startUrl
        repeat(6) {
            val conn = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
                instanceFollowRedirects = false
                connectTimeout = 15000
                readTimeout = 30000
                setRequestProperty("User-Agent", "MentoreSolutionApp/1.0")
            }
            val code = conn.responseCode
            if (code in listOf(301, 302, 303, 307, 308)) {
                val location = conn.getHeaderField("Location")
                conn.disconnect()
                if (location.isNullOrBlank()) {
                    throw IllegalStateException("Redirect without location")
                }
                currentUrl = URL(URL(currentUrl), location).toString()
            } else {
                return conn
            }
        }
        throw IllegalStateException("Too many redirects while downloading update")
    }

    private fun downloadAndInstallApk(apkUrl: String, forceUpdate: Boolean) {
        val (bar, label) = showDownloadProgressDialog()

        executor.execute {
            try {
                val updatesDir = File(activity.cacheDir, "updates").apply { mkdirs() }
                val apkFile = File(updatesDir, "mentore-solution-update.apk")
                if (apkFile.exists()) apkFile.delete()

                val conn = openConnectionFollowingRedirects(apkUrl)
                if (conn.responseCode !in 200..299) {
                    conn.disconnect()
                    throw IllegalStateException("HTTP ${conn.responseCode}")
                }

                val totalBytes = conn.contentLengthLong
                var downloaded = 0L

                conn.inputStream.use { input ->
                    FileOutputStream(apkFile).use { output ->
                        val buffer = ByteArray(16 * 1024)
                        while (true) {
                            val read = input.read(buffer)
                            if (read <= 0) break
                            output.write(buffer, 0, read)
                            downloaded += read

                            if (totalBytes > 0) {
                                val pct = ((downloaded * 100) / totalBytes).toInt().coerceIn(0, 100)
                                mainHandler.post {
                                    bar.isIndeterminate = false
                                    bar.progress = pct
                                    label.text = "${activity.getString(R.string.downloading_update)} ($pct%)"
                                }
                            }
                        }
                    }
                }
                conn.disconnect()

                mainHandler.post {
                    progressDialog?.dismiss()
                    progressDialog = null
                    if (!activity.isFinishing && !activity.isDestroyed) {
                        installDownloadedApk(apkFile)
                    }
                }
            } catch (_: Exception) {
                mainHandler.post {
                    progressDialog?.dismiss()
                    progressDialog = null
                    Toast.makeText(
                        activity,
                        activity.getString(R.string.update_download_failed),
                        Toast.LENGTH_LONG
                    ).show()
                    if (forceUpdate && !activity.isFinishing && !activity.isDestroyed) {
                        showUpdateDialog(
                            BuildConfig.VERSION_NAME,
                            "Please update to continue.",
                            apkUrl,
                            true
                        )
                    }
                }
            }
        }
    }

    private fun installDownloadedApk(apkFile: File) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
            !activity.packageManager.canRequestPackageInstalls()
        ) {
            pendingInstallApk = apkFile
            Toast.makeText(
                activity,
                activity.getString(R.string.install_permission_prompt),
                Toast.LENGTH_LONG
            ).show()
            val settingsIntent = Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:${activity.packageName}")
            )
            activity.startActivity(settingsIntent)
            return
        }

        launchApkInstaller(apkFile)
    }

    private fun launchApkInstaller(apkFile: File) {
        val contentUri = FileProvider.getUriForFile(
            activity,
            "${activity.packageName}.fileprovider",
            apkFile
        )

        val installIntent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(contentUri, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        activity.startActivity(installIntent)
    }

    fun destroy() {
        progressDialog?.dismiss()
        progressDialog = null
        executor.shutdownNow()
    }
}
