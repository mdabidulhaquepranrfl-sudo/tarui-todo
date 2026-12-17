import { Cloud, CloudOff, LogOut, RefreshCw, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { AuthStatus, SyncStatus } from '@/services/syncApi'

interface GoogleSyncModalProps {
  open: boolean
  onClose: () => void
  authStatus: AuthStatus
  syncStatus: SyncStatus
  isSigningIn: boolean
  isSyncing: boolean
  error: string | null
  onSignIn: () => Promise<void>
  onSignOut: () => Promise<void>
  onSyncNow: () => Promise<void>
}

function formatSyncTime(iso: string | null): string {
  if (!iso) return 'Never'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function GoogleSyncModal({
  open,
  onClose,
  authStatus,
  syncStatus,
  isSigningIn,
  isSyncing,
  error,
  onSignIn,
  onSignOut,
  onSyncNow,
}: GoogleSyncModalProps) {
  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="w-full max-w-md rounded-xl border border-border bg-card shadow-2xl">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            {authStatus.isSignedIn ? (
              <Cloud className="h-4 w-4 text-primary" />
            ) : (
              <CloudOff className="h-4 w-4 text-muted-foreground" />
            )}
            Google Drive Sync
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-4">
          {(error || syncStatus.lastError) && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error || syncStatus.lastError}
            </div>
          )}

          {authStatus.isSignedIn ? (
            <div className="space-y-3">
              <div className="rounded-lg border border-border bg-background/50 p-3">
                <div className="text-sm font-medium text-foreground">
                  {authStatus.name || 'Google Account'}
                </div>
                {authStatus.email && (
                  <div className="text-xs text-muted-foreground">{authStatus.email}</div>
                )}
              </div>

              <div className="space-y-1.5 rounded-lg border border-border bg-background/40 p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Drive Folder</span>
                  <span className="font-medium text-foreground">{syncStatus.folderName}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Last Synced</span>
                  <span className="text-foreground">
                    {formatSyncTime(syncStatus.lastSyncedAt)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Pending Changes</span>
                  <span className="tabular-nums text-foreground">
                    {syncStatus.pendingChanges}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void onSignOut()}
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                >
                  <LogOut className="mr-1.5 h-3.5 w-3.5" />
                  Sign Out
                </Button>

                <Button
                  type="button"
                  size="sm"
                  disabled={isSyncing}
                  onClick={() => void onSyncNow()}
                >
                  <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                  {isSyncing ? 'Syncing...' : 'Sync Now'}
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs leading-relaxed text-muted-foreground">
                Sign in with your Google account to automatically back up and sync your
                tasks across PCs using your Google Drive (<strong>Task Manager Data</strong>).
              </p>

              <Button
                type="button"
                className="w-full"
                disabled={isSigningIn}
                onClick={() => void onSignIn()}
              >
                <Cloud className="mr-2 h-4 w-4" />
                {isSigningIn ? 'Waiting for Google Sign-In...' : 'Sign in with Google'}
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
