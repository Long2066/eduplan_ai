import { beforeEach, describe, expect, it, vi } from "vitest";

const firestoreMocks = vi.hoisted(() => {
  const setMock = vi.fn(async () => undefined);
  const docMock = vi.fn(() => ({ set: setMock }));
  const collectionMock = vi.fn(() => ({ doc: docMock }));
  const runTransactionMock = vi.fn();
  const revokeRefreshTokensMock = vi.fn();
  return { setMock, docMock, collectionMock, runTransactionMock, revokeRefreshTokensMock };
});

vi.mock("@/lib/firebase-admin", () => ({
  getFirebaseDb: () => ({
    collection: firestoreMocks.collectionMock,
    runTransaction: firestoreMocks.runTransactionMock,
  }),
  getFirebaseAdminAuth: () => ({
    revokeRefreshTokens: firestoreMocks.revokeRefreshTokensMock,
  }),
}));

import {
  clearLegacyIpLimitBlockIfDisabled,
  enforceFreeTrialIpLimit,
  isIpAutoBlockEnabled,
} from "./ip-abuse-policy";

describe("IP abuse policy (auto-block temporarily disabled for shared school Wi-Fi)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.ENABLE_IP_ACCOUNT_AUTO_BLOCK;
  });

  it("disables automatic IP account blocking by default and never locks users on shared IP", async () => {
    expect(isIpAutoBlockEnabled()).toBe(false);
    const req = new Request("https://eduplan-ai.id.vn/api/auth/session", {
      headers: { "x-forwarded-for": "113.160.10.20" },
    });

    await expect(enforceFreeTrialIpLimit(req, "teacher-uid-3")).resolves.toBeUndefined();
    expect(firestoreMocks.runTransactionMock).not.toHaveBeenCalled();
    expect(firestoreMocks.revokeRefreshTokensMock).not.toHaveBeenCalled();
  });

  it("auto-clears legacy ip_account_limit blocks on login while keeping manual admin locks intact", async () => {
    const clearedIpBlock = await clearLegacyIpLimitBlockIfDisabled("teacher-uid-3", {
      disabled: true,
      blockedReason: "ip_account_limit",
    });
    expect(clearedIpBlock).toBe(true);
    expect(firestoreMocks.setMock).toHaveBeenCalledWith(
      expect.objectContaining({ disabled: false, blockedReason: "" }),
      { merge: true },
    );

    firestoreMocks.setMock.mockClear();
    const keptManualBlock = await clearLegacyIpLimitBlockIfDisabled("banned-uid", {
      disabled: true,
      blockedReason: "admin_manual",
    });
    expect(keptManualBlock).toBe(false);
    expect(firestoreMocks.setMock).not.toHaveBeenCalled();
  });
});
