import crypto from "crypto";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { ADMIN_DISPLAY_NAME, DEFAULT_ADMIN_USERNAME } from "./constants";

const IS_PROD = process.env.NODE_ENV === "production";
export const ADMIN_COOKIE_NAME = IS_PROD ? "__Host-lms_admin" : "lms_admin";

const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours
const VIEWER_TOKEN_TTL_MS = 1000 * 60 * 15; // 15 minutes

function getAuthSecret(): string {
  const secret = process.env.AUTH_SECRET?.trim();
  if (secret && secret.length >= 16) {
    return secret;
  }
  // Deterministic dev fallback so local dev works without crashing before env configuration
  return "personal-lms-dev-fallback-secret-shubham-gayke-2026";
}

function sha256(value: string): Buffer {
  return crypto.createHash("sha256").update(value, "utf8").digest();
}

export function safeEqualStrings(a: string, b: string): boolean {
  const hashA = sha256(a);
  const hashB = sha256(b);
  return crypto.timingSafeEqual(hashA, hashB);
}

export function getExpectedAdminUsername(): string {
  return (process.env.ADMIN_USERNAME?.trim() || DEFAULT_ADMIN_USERNAME).toLowerCase();
}

export function getExpectedAdminPassword(): string {
  return process.env.ADMIN_PASSWORD || "ChangeMe@2026!";
}

export function isUsingDefaultAdminPassword(): boolean {
  return !process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSWORD === "ChangeMe@2026!";
}

export function verifyAdminCredentials(username: string, password: string): boolean {
  const normalizedUser = username.trim().toLowerCase();
  const expectedUser = getExpectedAdminUsername();
  const expectedPassword = getExpectedAdminPassword();

  const userOk = safeEqualStrings(normalizedUser, expectedUser);
  const passOk = safeEqualStrings(password, expectedPassword);
  return userOk && passOk;
}

function signPayload(payloadB64: string): string {
  return crypto
    .createHmac("sha256", getAuthSecret())
    .update(payloadB64)
    .digest("base64url");
}

export interface AdminSession {
  username: string;
  displayName: string;
  role: "admin";
  exp: number;
}

export function createAdminSessionToken(): string {
  const payload: AdminSession = {
    username: getExpectedAdminUsername(),
    displayName: ADMIN_DISPLAY_NAME,
    role: "admin",
    exp: Date.now() + SESSION_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = signPayload(payloadB64);
  return `${payloadB64}.${sig}`;
}

export function verifyAdminSessionToken(token: string | undefined): AdminSession | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  const expectedSig = signPayload(payloadB64);
  if (!safeEqualStrings(sig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8")
    ) as AdminSession;
    if (
      parsed.role !== "admin" ||
      !parsed.exp ||
      parsed.exp < Date.now() ||
      !safeEqualStrings(parsed.username.toLowerCase(), getExpectedAdminUsername())
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function getAdminSession(): Promise<AdminSession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  if (!token) return null;
  await io();
  return verifyAdminSessionToken(token);
}

export function issueViewerToken(noteId: string): {
  token: string;
  maskKey: number;
  expiresAt: number;
} {
  const expiresAt = Date.now() + VIEWER_TOKEN_TTL_MS;
  const maskKey = crypto.randomInt(23, 241);
  const payload = {
    noteId,
    maskKey,
    exp: expiresAt,
    nonce: crypto.randomBytes(8).toString("hex"),
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = signPayload(payloadB64);
  return {
    token: `${payloadB64}.${sig}`,
    maskKey,
    expiresAt,
  };
}

export function verifyViewerToken(
  token: string | null | undefined,
  expectedNoteId: string
): { maskKey: number } | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  const expectedSig = signPayload(payloadB64);
  if (!safeEqualStrings(sig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8")
    ) as { noteId: string; maskKey: number; exp: number };
    if (
      parsed.noteId !== expectedNoteId ||
      !parsed.exp ||
      parsed.exp < Date.now() ||
      typeof parsed.maskKey !== "number"
    ) {
      return null;
    }
    return { maskKey: parsed.maskKey };
  } catch {
    return null;
  }
}

export function isSameSiteSafeRequest(request: Request): boolean {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "same-site" && fetchSite !== "none") {
    return false;
  }
  return true;
}
