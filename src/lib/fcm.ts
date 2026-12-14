import jwt from "jsonwebtoken";

// Notifications to the Android app, through Firebase Cloud Messaging's HTTP
// API. FIREBASE_SERVICE_ACCOUNT is the whole JSON key file from Firebase
// (Project settings > Service accounts). Without it nothing is sent.
interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

export interface AppMessage {
  title: string;
  body: string;
  // A later notification with the same tag replaces the earlier one.
  tag: string;
  // The app's notification channel (it creates it when it registers).
  channel: string;
  // Not delivered within this long (phone off or offline): no longer news.
  ttlSeconds: number;
  // Handed to the app when the notification is tapped. Strings only.
  data?: Record<string, string>;
}

export function parseServiceAccount(raw: string | undefined): ServiceAccount | null {
  if (!raw?.trim()) return null;
  try {
    const key = JSON.parse(raw) as Partial<ServiceAccount>;
    if (key.project_id && key.client_email && key.private_key) return key as ServiceAccount;
  } catch {
    // Said below, without the value: it's a secret.
  }
  console.error("FIREBASE_SERVICE_ACCOUNT isn't a Firebase key file, so app notifications are off");
  return null;
}

const account = parseServiceAccount(process.env.FIREBASE_SERVICE_ACCOUNT);
export const isFcmEnabled = () => account !== null;

const TOKEN_URL = "https://oauth2.googleapis.com/token";
// Sending runs inside someone's request, so it gives up after this long.
const SEND_TIMEOUT_MS = 4000;

let access: { token: string; expiresAt: number } | null = null;

// Google's access token, good for an hour and reused until nearly then.
async function accessToken(key: ServiceAccount, signal: AbortSignal) {
  if (access && access.expiresAt > Date.now() + 60_000) return access.token;
  const assertion = jwt.sign({ scope: "https://www.googleapis.com/auth/firebase.messaging" }, key.private_key, {
    algorithm: "RS256",
    issuer: key.client_email,
    audience: TOKEN_URL,
    expiresIn: "1h",
  });
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
    signal,
  });
  if (!res.ok) throw new Error(`Google refused the Firebase key (${res.status})`);
  const data = (await res.json()) as { access_token: string; expires_in: number };
  access = { token: data.access_token, expiresAt: Date.now() + data.expires_in * 1000 };
  return access.token;
}

export function fcmBody(token: string, message: AppMessage) {
  return {
    message: {
      token,
      notification: { title: message.title, body: message.body },
      data: message.data ?? {},
      android: {
        priority: "HIGH",
        ttl: `${message.ttlSeconds}s`,
        notification: { tag: message.tag, channel_id: message.channel },
      },
    },
  };
}

// Whether Firebase's answer means this phone will never get one again: the
// app was uninstalled or signed out, or the token is another project's.
export function isGone(status: number, body: string) {
  return (status === 404 && body.includes("UNREGISTERED")) || (status === 403 && body.includes("SENDER_ID_MISMATCH"));
}

// Sends it to these phones and returns the tokens that no longer work, for
// the caller to forget. Never throws: what happened matters more than
// telling people about it.
export async function sendToPhones(tokens: string[], message: AppMessage): Promise<string[]> {
  if (!account || tokens.length === 0) return [];
  const signal = AbortSignal.timeout(SEND_TIMEOUT_MS);
  const gone: string[] = [];
  try {
    const bearer = await accessToken(account, signal);
    const results = await Promise.allSettled(
      tokens.map(async (token) => {
        const res = await fetch(`https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`, {
          method: "POST",
          headers: { Authorization: `Bearer ${bearer}`, "Content-Type": "application/json" },
          body: JSON.stringify(fcmBody(token, message)),
          signal,
        });
        if (res.ok) return;
        const body = await res.text();
        if (isGone(res.status, body)) gone.push(token);
        else throw new Error(`Firebase answered ${res.status}: ${body.slice(0, 300)}`);
      }),
    );
    for (const result of results) if (result.status === "rejected") console.error("App notification failed:", result.reason);
  } catch (err) {
    console.error("App notifications failed:", err);
  }
  return gone;
}
