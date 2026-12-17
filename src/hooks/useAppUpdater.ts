import { useCallback, useEffect, useRef, useState } from 'react'
import { relaunch } from '@tauri-apps/plugin-process'
import { check, type Update } from '@tauri-apps/plugin-updater'

function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

export function useAppUpdater() {
  const [availableVersion, setAvailableVersion] = useState<string | null>(null)
  const [isChecking, setIsChecking] = useState(false)
  const [isInstalling, setIsInstalling] = useState(false)
  const [progressPct, setProgressPct] = useState<number | null>(null)
  const [updateError, setUpdateError] = useState<string | null>(null)
  const pendingUpdateRef = useRef<Update | null>(null)

  const checkForUpdates = useCallback(async () => {
    if (!isTauriRuntime() || isChecking) return
    setIsChecking(true)
    setUpdateError(null)
    try {
      const update = await check()
      if (update) {
        pendingUpdateRef.current = update
        setAvailableVersion(update.version)
      } else {
        pendingUpdateRef.current = null
        setAvailableVersion(null)
      }
    } catch {
      // Silently ignore offline/network errors during background update check
    } finally {
      setIsChecking(false)
    }
  }, [isChecking])

  useEffect(() => {
    if (!isTauriRuntime()) return
    const timer = window.setTimeout(() => {
      void checkForUpdates()
    }, 3000)
    return () => window.clearTimeout(timer)
  }, [checkForUpdates])

  const installUpdate = useCallback(async () => {
    const update = pendingUpdateRef.current
    if (!update || isInstalling) return
    setIsInstalling(true)
    setUpdateError(null)
    setProgressPct(0)

    let downloaded = 0
    let contentLength = 0

    try {
      await update.downloadAndInstall((event) => {
        if (event.event === 'Started') {
          contentLength = event.data.contentLength ?? 0
        } else if (event.event === 'Progress') {
          downloaded += event.data.chunkLength
          if (contentLength > 0) {
            setProgressPct(Math.min(100, Math.round((downloaded / contentLength) * 100)))
          }
        } else if (event.event === 'Finished') {
          setProgressPct(100)
        }
      })
      await relaunch()
    } catch (err) {
      setUpdateError(err instanceof Error ? err.message : String(err))
      setIsInstalling(false)
    }
  }, [isInstalling])

  return {
    availableVersion,
    isChecking,
    isInstalling,
    progressPct,
    updateError,
    checkForUpdates,
    installUpdate,
  }
}
