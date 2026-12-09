# Mentore Solution Android App

Lightweight native Android WebView wrapper for `https://mentore-solution-lms.vercel.app` with OS-level screen security (`WindowManager.LayoutParams.FLAG_SECURE`).

## Security Features Included
- Blocks `Volume Down + Power` hardware screenshots on Android.
- Blocks three-finger swipe screenshots and system screen capture.
- Blocks screen recording (produces a black screen) and hides Recent Apps thumbnail previews.
- Disables long-press copy/save menus and file downloads inside the WebView.
- Opens external links (like the AWS Cloud Computing Google Drive video playlist) in the student's Google Drive app / browser while keeping lecture notes inside the protected app.

## Option 1: Download Built APK from GitHub Actions
1. Push to `main` (done automatically) and open your GitHub repository → **Actions** → **Build Mentore Solution Android APK**.
2. Open the completed run and download the `mentore-solution-lms-apk` artifact (`mentore-solution-lms.apk`).
3. Share the `.apk` with students (or upload to Google Drive and put its URL in `NEXT_PUBLIC_ANDROID_APK_URL` on Vercel, then set `NEXT_PUBLIC_MOBILE_APP_ONLY=true`).

## Option 2: Build Locally in Android Studio
1. Open the `android-app` folder in **Android Studio**.
2. Wait for Gradle sync, then click **Build → Build Bundle(s) / APK(s) → Build APK(s)** (or **Generate Signed Bundle / APK** for a production-signed release).
