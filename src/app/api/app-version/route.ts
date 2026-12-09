import { connection, NextResponse } from "next/server";

const DEFAULT_APK_URL =
  "https://github.com/shubham-gayke/MentoreSolutionLMS/releases/latest/download/mentore-solution-lms.apk";

export async function GET() {
  await connection();

  const latestVersionCode = Number(
    process.env.ANDROID_LATEST_VERSION_CODE || "1"
  );
  const latestVersionName =
    process.env.ANDROID_LATEST_VERSION_NAME?.trim() || "1.0.0";
  const apkUrl = process.env.ANDROID_APK_URL?.trim() || DEFAULT_APK_URL;
  const releaseNotes =
    process.env.ANDROID_RELEASE_NOTES?.trim() ||
    "Mentore Solution LMS Android app with protected view and latest improvements.";
  const forceUpdate = process.env.ANDROID_FORCE_UPDATE === "true";

  return NextResponse.json(
    {
      latestVersionCode: Number.isFinite(latestVersionCode)
        ? latestVersionCode
        : 1,
      latestVersionName,
      apkUrl,
      releaseNotes,
      forceUpdate,
    },
    {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    }
  );
}
