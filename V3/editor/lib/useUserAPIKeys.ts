// lib/useUserAPIKeys.ts
'use client'

import { useState, useEffect } from 'react'
import { useUser } from '@clerk/nextjs'

export interface UserAPIKeys {
    openrouter?: string
    gemini?: string
    cloudflare?: string
}

// Storage is scoped per signed-in user. The previous unscoped key
// ('user-api-keys') survived logout, so keys could leak into the next
// account on a shared browser; it is removed on every read.
export const LEGACY_API_KEYS_STORAGE_KEY = 'user-api-keys'

export function getKeysStorageKey(userId?: string | null): string | null {
    return userId ? `user-api-keys:${userId}` : null
}

export function readStoredKeys(userId?: string | null): UserAPIKeys {
    if (typeof window === 'undefined') return {}

    try {
        localStorage.removeItem(LEGACY_API_KEYS_STORAGE_KEY)
    } catch {
        // ignore quota/permission errors
    }

    const storageKey = getKeysStorageKey(userId)
    if (!storageKey) return {}

    try {
        const stored = localStorage.getItem(storageKey)
        return stored ? (JSON.parse(stored) as UserAPIKeys) : {}
    } catch (e) {
        console.error('Failed to parse stored API keys:', e)
        return {}
    }
}

export function writeStoredKeys(userId: string | null | undefined, keys: UserAPIKeys): void {
    if (typeof window === 'undefined') return

    try {
        localStorage.removeItem(LEGACY_API_KEYS_STORAGE_KEY)
    } catch {
        // ignore
    }

    const storageKey = getKeysStorageKey(userId)
    if (!storageKey) return

    try {
        localStorage.setItem(storageKey, JSON.stringify(keys))
    } catch (e) {
        console.error('Failed to save API keys:', e)
    }
}

export function clearStoredKeys(userId: string | null | undefined): void {
    if (typeof window === 'undefined') return
    const storageKey = getKeysStorageKey(userId)
    if (storageKey) {
        try {
            localStorage.removeItem(storageKey)
        } catch {
            // ignore
        }
    }
}

export function useUserAPIKeys() {
    const { user, isLoaded } = useUser()
    const [apiKeys, setApiKeys] = useState<UserAPIKeys>({})

    useEffect(() => {
        if (!isLoaded) return
        setApiKeys(readStoredKeys(user?.id))
    }, [isLoaded, user?.id])

    const refreshKeys = () => {
        setApiKeys(readStoredKeys(user?.id))
    }

    return { apiKeys, refreshKeys }
}

export function getUserAPIKeysSync(userId?: string | null): UserAPIKeys {
    return readStoredKeys(userId)
}
