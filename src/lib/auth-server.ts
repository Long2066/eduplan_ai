import "server-only";
import { cookies } from "next/headers";
import type { DecodedIdToken } from "firebase-admin/auth";
import { getFirebaseAdminAuth, getFirebaseDb } from "@/lib/firebase-admin";
import { normalizeSubscriptionPlan, type SubscriptionPlan } from "@/lib/model-strategy";
import { isPaidPlansEnabled } from "@/lib/feature-flags";
import { buildSubscriptionStatus, getSubscriptionSettings, initialSubscriptionFields, normalizeSubscriptionSettings, resolveRuntimeProfileData, type SubscriptionStatus } from "@/lib/subscription-policy";
import { accountBlockedMessage } from "@/lib/account-block";
import { isInternalPhoneEmail } from "@/lib/phone-utils";

export const SESSION_COOKIE_NAME = "eduplan_session";
export const DEFAULT_FREE_LIMIT = 3;
export const LESSON_TTL_DAYS = 7;

export type AuthUser = {
  uid: string;
  email: string;
  phoneNumber?: string;
  displayName: string;
  photoURL: string;
  emailVerified: boolean;
  disabled: boolean;
  blockedReason: string;
  blockedReasonDetail: string;
  role: "user" | "admin";
  plan: SubscriptionPlan;
  freeLimit: number;
  usedGenerations: number;
  remainingGenerations: number;
  subscription: SubscriptionStatus;
};

export function lessonExpiresAt() {
  return new Date(Date.now() + LESSON_TTL_DAYS * 24 * 60 * 60 * 1000);
}

async function sessionCookie() {
  return (await cookies()).get(SESSION_COOKIE_NAME)?.value;
}

export async function verifySessionCookie() {
  const session = await sessionCookie();
  if (!session) return null;
  try {
    return await getFirebaseAdminAuth().verifySessionCookie(session, true);
  } catch {
    return null;
  }
}

export async function ensureUserProfile(decoded: DecodedIdToken) {
  const db = getFirebaseDb();
  const userRecord = await getFirebaseAdminAuth().getUser(decoded.uid);
  const ref = db.collection("users").doc(decoded.uid);
  const snapshot = await ref.get();
  const now = new Date();
  const phoneNumber = userRecord.phoneNumber || (decoded.phone_number as string) || String(snapshot.get("phoneNumber") || "");
  const rawEmail = userRecord.email || decoded.email || "";
  const isInternal = isInternalPhoneEmail(rawEmail);
  const isPhoneOnlyVerified = Boolean((!rawEmail || isInternal) && phoneNumber);
  const baseProfile = {
    email: isInternal ? "" : rawEmail,
    phoneNumber,
    displayName: userRecord.displayName || decoded.name || (phoneNumber ? `Người dùng ${phoneNumber.slice(-4)}` : ""),
    photoURL: userRecord.photoURL || decoded.picture || "",
    emailVerified: Boolean(userRecord.emailVerified || isPhoneOnlyVerified),
    disabled: false,
    blockedReason: "",
    blockedReasonDetail: "",
    role: "user",
    plan: "free",
    freeLimit: DEFAULT_FREE_LIMIT,
    usedGenerations: 0,
    ...initialSubscriptionFields(true),
    createdAt: now,
    updatedAt: now,
  };

  if (!snapshot.exists) {
    try {
      const systemDoc = await db.collection("app_settings").doc("system").get();
      if (systemDoc.exists) {
        const systemData = systemDoc.data() || {};
        const settings = normalizeSubscriptionSettings(systemData);
        const newProfile = {
          ...baseProfile,
          freeLimit: settings.freeDailyLimit,
          freeDailyLimit: settings.freeDailyLimit,
          paidTrialDailyLimit: settings.paidTrialDailyCredits,
          trials: {
            plusRemaining: 0,
            proRemaining: 0,
          },
        };
        await ref.set(newProfile);
        return newProfile;
      }
    } catch (e) {
      console.error("[EduPlan AI] Failed to read system settings for new user initial fields, fallback to default:", e);
    }
    await ref.set(baseProfile);
    return baseProfile;
  }

  const storedPhotoURL = String(snapshot.get("photoURL") || "");
  const existingData = snapshot.data() || {};
  const paidEnabled = isPaidPlansEnabled();
  const shouldForceFree =
    !paidEnabled &&
    (existingData.activePlan !== "free" ||
      existingData.plan !== "free" ||
      existingData.planStatus !== "free");
  const needsInitBackfill =
    existingData.activePlan === undefined ||
    existingData.plan === undefined ||
    existingData.freeDailyLimit === undefined;

  const mergePatch: Record<string, unknown> = {
    email: baseProfile.email,
    phoneNumber: baseProfile.phoneNumber || String(snapshot.get("phoneNumber") || ""),
    displayName: baseProfile.displayName || snapshot.get("displayName") || "",
    photoURL: storedPhotoURL || baseProfile.photoURL,
    emailVerified: baseProfile.emailVerified || Boolean(snapshot.get("emailVerified")),
    disabled: Boolean(userRecord.disabled || snapshot.get("disabled")),
    updatedAt: now,
  };

  if (needsInitBackfill) {
    const initial = initialSubscriptionFields(true);
    mergePatch.role = existingData.role || "user";
    mergePatch.freeLimit = existingData.freeLimit ?? DEFAULT_FREE_LIMIT;
    mergePatch.usedGenerations = existingData.usedGenerations ?? 0;
    mergePatch.paidPlan = existingData.paidPlan ?? initial.paidPlan;
    mergePatch.freeDailyLimit = existingData.freeDailyLimit ?? initial.freeDailyLimit;
    mergePatch.freeDailyUsed = existingData.freeDailyUsed ?? initial.freeDailyUsed;
    mergePatch.freeDailyDayKey = existingData.freeDailyDayKey ?? initial.freeDailyDayKey;
    mergePatch.paidTrialDailyLimit = existingData.paidTrialDailyLimit ?? initial.paidTrialDailyLimit;
    mergePatch.paidTrialDailyUsed = existingData.paidTrialDailyUsed ?? initial.paidTrialDailyUsed;
    mergePatch.paidTrialDailyDayKey = existingData.paidTrialDailyDayKey ?? initial.paidTrialDailyDayKey;
    mergePatch.packageCredits = existingData.packageCredits ?? initial.packageCredits;
    mergePatch.topupCredits = existingData.topupCredits ?? initial.topupCredits;
    mergePatch.activePlan = paidEnabled ? normalizeSubscriptionPlan(existingData.activePlan ?? existingData.plan) : "free";
    mergePatch.plan = mergePatch.activePlan;
    mergePatch.planStatus = paidEnabled ? (existingData.planStatus || "free") : "free";
  } else if (shouldForceFree) {
    // Tạm khóa chế độ trả phí: tự động chuyển activePlan về "free", giữ nguyên paidPlan/credits/planExpiresAt lịch sử.
    mergePatch.activePlan = "free";
    mergePatch.plan = "free";
    mergePatch.planStatus = "free";
  }

  await ref.set(mergePatch, { merge: true });

  const nextSnapshot = await ref.get();
  return nextSnapshot.data() || baseProfile;
}

export async function currentUser(): Promise<AuthUser | null> {
  const decoded = await verifySessionCookie();
  if (!decoded) return null;
  const profile = await ensureUserProfile(decoded);
  const settings = await getSubscriptionSettings();
  const now = new Date();
  const effectiveProfile = resolveRuntimeProfileData(profile, now, settings);
  const subscription = buildSubscriptionStatus(effectiveProfile, now, settings);
  const disabled = Boolean(profile.disabled);
  const freeLimit = subscription.free.limit;
  const usedGenerations = subscription.free.used;
  const activeCard = subscription.cards.find((card) => card.id === subscription.activePlan);
  const rawEmail = String(profile.email || decoded.email || "");
  const isInternal = isInternalPhoneEmail(rawEmail);
  const isPhoneOnlyUser = Boolean((!rawEmail || isInternal) && profile.phoneNumber);

  return {
    uid: decoded.uid,
    email: isInternal ? "" : rawEmail,
    phoneNumber: String(profile.phoneNumber || (decoded.phone_number as string) || ""),
    displayName: String(profile.displayName || decoded.name || ""),
    photoURL: String(profile.photoURL || decoded.picture || ""),
    emailVerified: Boolean(profile.emailVerified || isPhoneOnlyUser),
    disabled,
    blockedReason: String(profile.blockedReason || ""),
    blockedReasonDetail: String(profile.blockedReasonDetail || ""),
    role: profile.role === "admin" ? "admin" : "user",
    plan: normalizeSubscriptionPlan(subscription.activePlan),
    freeLimit,
    usedGenerations,
    remainingGenerations: disabled ? 0 : Math.max(0, activeCard?.remaining || 0),
    subscription,
  };
}

export async function requireUser() {
  const user = await currentUser();
  if (!user) {
    const error = new Error("Bạn cần đăng nhập để sử dụng tính năng này.");
    error.name = "UNAUTHENTICATED";
    throw error;
  }
  if (user.disabled) {
    const error = new Error(accountBlockedMessage(user.blockedReason, user.blockedReasonDetail));
    error.name = "ACCOUNT_DISABLED";
    throw error;
  }
  return user;
}
