/**
 * Multi-API-Key Pool with Round-Robin Rotation & Automatic 429 Rate-Limit Cooldown.
 * Shared across Main App and Admin App.
 *
 * Accepts either a single key ("sk-abc") or multiple keys separated by newlines, commas, or semicolons.
 */

const DEFAULT_COOLDOWN_MS = 60_000;

const roundRobinCursors = new Map<string, number>();
const cooldownUntilByKey = new Map<string, number>();

export function parseApiKeyPool(raw: string | undefined | null): string[] {
  if (!raw || typeof raw !== "string") return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(/[\r\n,;]+/)) {
    const trimmed = part.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
  }
  return out;
}

export function countApiKeys(raw: string | undefined | null): number {
  return parseApiKeyPool(raw).length;
}

function cooldownKey(poolId: string, apiKey: string): string {
  return `${poolId}::${apiKey}`;
}

export function markApiKeyRateLimited(
  poolId: string,
  apiKey: string,
  cooldownMs = DEFAULT_COOLDOWN_MS,
): void {
  if (!apiKey) return;
  const safeMs = Math.max(5_000, Math.min(300_000, Math.floor(cooldownMs)));
  cooldownUntilByKey.set(cooldownKey(poolId, apiKey), Date.now() + safeMs);
}

export function isApiKeyCoolingDown(poolId: string, apiKey: string, now = Date.now()): boolean {
  const until = cooldownUntilByKey.get(cooldownKey(poolId, apiKey));
  if (!until) return false;
  if (until <= now) {
    cooldownUntilByKey.delete(cooldownKey(poolId, apiKey));
    return false;
  }
  return true;
}

export function pickPoolApiKey(
  poolId: string,
  rawKeys: string | undefined | null,
  exclude?: ReadonlySet<string>,
): string {
  const keys = parseApiKeyPool(rawKeys);
  if (keys.length === 0) return "";
  if (keys.length === 1) {
    const only = keys[0]!;
    return exclude?.has(only) ? "" : only;
  }

  const now = Date.now();
  const eligible = exclude ? keys.filter((k) => !exclude.has(k)) : keys;
  if (eligible.length === 0) return "";

  const healthy = eligible.filter((k) => !isApiKeyCoolingDown(poolId, k, now));
  if (healthy.length > 0) {
    const cursor = roundRobinCursors.get(poolId) ?? 0;
    const picked = healthy[cursor % healthy.length]!;
    roundRobinCursors.set(poolId, (cursor + 1) % 1_000_000);
    return picked;
  }

  // All eligible keys are cooling down: choose the one closest to expiry so requests can still proceed.
  let bestKey = eligible[0]!;
  let earliestUntil = cooldownUntilByKey.get(cooldownKey(poolId, bestKey)) ?? 0;
  for (let i = 1; i < eligible.length; i += 1) {
    const k = eligible[i]!;
    const until = cooldownUntilByKey.get(cooldownKey(poolId, k)) ?? 0;
    if (until < earliestUntil) {
      bestKey = k;
      earliestUntil = until;
    }
  }
  return bestKey;
}

export function resetApiKeyPoolStateForTests(): void {
  roundRobinCursors.clear();
  cooldownUntilByKey.clear();
}
