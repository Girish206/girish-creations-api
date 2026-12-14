import { prisma } from "../../lib/prisma";
import { isFcmEnabled, sendToPhones } from "../../lib/fcm";

// The phones that get an account's notifications. The app registers its
// phone each time it opens signed in, and removes it on signing out.

export async function registerDevice(adminUserId: bigint, sessionVersion: number, token: string) {
  const data = { adminUserId, sessionVersion };
  await prisma.pushDevice.upsert({ where: { id: token }, create: { id: token, ...data }, update: data });
  return { enabled: isFcmEnabled() };
}

export async function removeDevice(adminUserId: bigint, token: string) {
  await prisma.pushDevice.deleteMany({ where: { id: token, adminUserId } });
}

type Account = {
  id: bigint;
  isActive: boolean;
  passwordHash: string | null;
  sessionVersion: number | null;
  hasExpensesAccess: boolean;
  hasSavingsAccess: boolean;
};

// Phones whose session still stands: signing out everywhere, a new password,
// deactivation or losing access to Pocket stops theirs, as it does their
// requests (currentSession in middleware/auth.ts).
export function devicesInUse<T extends { adminUserId: bigint; sessionVersion: number }>(devices: T[], accounts: Account[]) {
  const byId = new Map(accounts.map((account) => [account.id, account]));
  return devices.filter((device) => {
    const account = byId.get(device.adminUserId);
    return (
      account !== undefined &&
      account.isActive &&
      account.passwordHash !== null &&
      (account.hasExpensesAccess || account.hasSavingsAccess) &&
      (account.sessionVersion ?? 0) === device.sessionVersion
    );
  });
}

// Tells everyone concerned but whoever did it: the same as their bell shows
// (listNotifications), worded the same. Never throws.
export async function pushActivity(
  entry: { id: bigint; actorId: bigint; summary: string; involved: bigint[] },
  actorName: () => Promise<string>,
) {
  if (!isFcmEnabled()) return;
  const people = entry.involved.filter((id) => id !== entry.actorId);
  if (people.length === 0) return;
  try {
    const devices = await prisma.pushDevice.findMany({ where: { adminUserId: { in: people } } });
    if (devices.length === 0) return;
    const accounts = await prisma.adminUser.findMany({
      where: { id: { in: people } },
      select: {
        id: true,
        isActive: true,
        passwordHash: true,
        sessionVersion: true,
        hasExpensesAccess: true,
        hasSavingsAccess: true,
      },
    });
    const tokens = devicesInUse(devices, accounts).map((device) => device.id);
    if (tokens.length === 0) return;
    const gone = await sendToPhones(tokens, {
      title: "Pocket",
      body: `${await actorName()} ${entry.summary.charAt(0).toLowerCase()}${entry.summary.slice(1)}`,
      tag: `activity-${entry.id}`,
      channel: "activity",
      ttlSeconds: 3 * 24 * 60 * 60,
      data: { activityId: String(entry.id) },
    });
    if (gone.length > 0) await prisma.pushDevice.deleteMany({ where: { id: { in: gone } } });
  } catch (error) {
    console.error("Couldn't send phone notifications:", error);
  }
}
