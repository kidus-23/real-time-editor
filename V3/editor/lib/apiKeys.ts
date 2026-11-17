// lib/apiKeys.ts
import { readStoredKeys, type UserAPIKeys } from "./useUserAPIKeys";

export type { UserAPIKeys };

// Delegates to the per-user-scoped storage in useUserAPIKeys — the old
// unscoped 'user-api-keys' key leaked keys across accounts on shared
// browsers and is removed on every read there.
export function getUserAPIKeys(userId?: string | null): UserAPIKeys {
    return readStoredKeys(userId);
}
