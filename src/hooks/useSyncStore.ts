import { useCallback, useEffect, useRef, useState } from 'react'
import { syncApi, type AuthStatus, type SyncStatus } from '@/services/syncApi'

export function useSyncStore(onSyncedData?: () => Promise<void>) {
  const [authStatus, setAuthStatus] = useState<AuthStatus>({
    isSignedIn: false,
    email: null,
    name: null,
    hasClientId: false,
    clientIdPreview: null,
  })
  const [syncStatus, setSyncStatus] = useState<SyncStatus>({
    lastSyncedAt: null,
    pendingChanges: 0,
    lastError: null,
    folderName: 'Task Manager Data',
  })
  const [isSigningIn, setIsSigningIn] = useState(false)
  const [isSyncing, setIsSyncing] = useState(false)
  const [authError, setAuthError] = useState<string | null>(null)
  const isSyncingRef = useRef(false)

  const refreshStatus = useCallback(async () => {
    try {
      const [auth, sync] = await Promise.all([
        syncApi.getAuthStatus(),
        syncApi.getSyncStatus(),
      ])
      setAuthStatus(auth)
      setSyncStatus(sync)
    } catch {
      // ignore initial status errors
    }
  }, [])

  useEffect(() => {
    void refreshStatus()
  }, [refreshStatus])

  const triggerSync = useCallback(async () => {
    if (isSyncingRef.current) return
    isSyncingRef.current = true
    setIsSyncing(true)
    setAuthError(null)
    try {
      const nextSync = await syncApi.syncNow()
      setSyncStatus(nextSync)
      if (onSyncedData) {
        await onSyncedData()
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      setAuthError(msg)
      await refreshStatus()
    } finally {
      isSyncingRef.current = false
      setIsSyncing(false)
    }
  }, [onSyncedData, refreshStatus])

  useEffect(() => {
    if (!authStatus.isSignedIn) return
    const interval = window.setInterval(() => {
      if (navigator.onLine) {
        void triggerSync()
      }
    }, 120_000)

    const onOnline = () => {
      void triggerSync()
    }
    window.addEventListener('online', onOnline)

    return () => {
      window.clearInterval(interval)
      window.removeEventListener('online', onOnline)
    }
  }, [authStatus.isSignedIn, triggerSync])

  const saveClientConfig = useCallback(
    async (clientId: string, clientSecret?: string) => {
      setAuthError(null)
      try {
        const next = await syncApi.saveOauthClientConfig(clientId, clientSecret)
        setAuthStatus(next)
        return true
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : String(err))
        return false
      }
    },
    [],
  )

  const signIn = useCallback(async () => {
    setIsSigningIn(true)
    setAuthError(null)
    try {
      const next = await syncApi.signInWithGoogle()
      setAuthStatus(next)
      if (next.isSignedIn) {
        await triggerSync()
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : String(err))
    } finally {
      setIsSigningIn(false)
    }
  }, [triggerSync])

  const signOut = useCallback(async () => {
    setAuthError(null)
    try {
      const next = await syncApi.signOutGoogle()
      setAuthStatus(next)
      await refreshStatus()
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : String(err))
    }
  }, [refreshStatus])

  return {
    authStatus,
    syncStatus,
    isSigningIn,
    isSyncing,
    authError,
    saveClientConfig,
    signIn,
    signOut,
    triggerSync,
    refreshStatus,
  }
}
