# Mentore Solution Android App

Lightweight native Android WebView wrapper for `https://mentore-solution-lms.vercel.app` with OS-level screen security (`WindowManager.LayoutParams.FLAG_SECURE`) and an **in-app 1-tap APK updater**.

## Security Features Included
- Blocks `Volume Down + Power` hardware screenshots on Android.
- Blocks three-finger swipe screenshots and system screen capture.
- Blocks screen recording (produces a black screen) and hides Recent Apps thumbnail previews.
- Disables long-press copy/save menus and file downloads inside the WebView.
- Opens external links (like the AWS Cloud Computing Google Drive video playlist) in the student's Google Drive app / browser while keeping lecture notes inside the protected app.

## Direct Public APK Download Link
Once GitHub Actions completes, the `.apk` is published publicly at:
`https://github.com/shubham-gayke/MentoreSolutionLMS/releases/latest/download/mentore-solution-lms.apk`

## How to Release an App Update (In-App Popup + 1-Tap Install)
1. **Sign with a persistent keystore (recommended before sharing v1 with students):**
   Generate a keystore once on your PC:
   ```bash
   keytool -genkey -v -keystore mentore.jks -alias mentore -keyalg RSA -keysize 2048 -validity 10000
   ```
   Encode it to Base64 and add these 4 secrets in **GitHub Repository → Settings → Secrets and variables → Actions**:
   - `ANDROID_KEYSTORE_BASE64`
   - `ANDROID_KEYSTORE_PASSWORD`
   - `ANDROID_KEY_ALIAS` (`mentore`)
   - `ANDROID_KEY_PASSWORD`
2. **To publish v2 (e.g. `versionCode = 2`, `versionName = "1.0.1"`):**
   - Bump `versionCode` and `versionName` in `android-app/app/build.gradle.kts` and push to `main` (or trigger **Build Mentore Solution Android APK** manually with inputs).
   - Once the new release is published, set these in **Vercel → Environment Variables** and redeploy:
     - `ANDROID_LATEST_VERSION_CODE="2"`
     - `ANDROID_LATEST_VERSION_NAME="1.0.1"`
     - `ANDROID_RELEASE_NOTES="What changed in this update..."`
     - `ANDROID_FORCE_UPDATE="false"` (or `"true"` to require updating)
   - Every student opening the app will immediately get an **Update Available** popup with 1-tap download & install!
