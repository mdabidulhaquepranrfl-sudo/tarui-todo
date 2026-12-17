import { invoke } from '@tauri-apps/api/core'

export interface AuthStatus {
  isSignedIn: boolean
  email: string | null
  name: string | null
  hasClientId: boolean
  clientIdPreview: string | null
}

export interface SyncStatus {
  lastSyncedAt: string | null
  pendingChanges: number
  lastError: string | null
  folderName: string
}

function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

export const syncApi = {
  async getAuthStatus(): Promise<AuthStatus> {
    if (!isTauriRuntime()) {
      return {
        isSignedIn: false,
        email: null,
        name: null,
        hasClientId: false,
        clientIdPreview: null,
      }
    }
    return invoke<AuthStatus>('get_auth_status')
  },

  async saveOauthClientConfig(
    clientId: string,
    clientSecret?: string | null,
  ): Promise<AuthStatus> {
    if (!isTauriRuntime()) {
      throw new Error('Google Sign-In is only available in the desktop app.')
    }
    return invoke<AuthStatus>('save_oauth_client_config', {
      clientId,
      clientSecret: clientSecret ?? null,
    })
  },

  async signInWithGoogle(): Promise<AuthStatus> {
    if (!isTauriRuntime()) {
      throw new Error('Google Sign-In is only available in the desktop app.')
    }
    return invoke<AuthStatus>('sign_in_with_google')
  },

  async signOutGoogle(): Promise<AuthStatus> {
    if (!isTauriRuntime()) {
      return {
        isSignedIn: false,
        email: null,
        name: null,
        hasClientId: false,
        clientIdPreview: null,
      }
    }
    return invoke<AuthStatus>('sign_out_google')
  },

  async getSyncStatus(): Promise<SyncStatus> {
    if (!isTauriRuntime()) {
      return {
        lastSyncedAt: null,
        pendingChanges: 0,
        lastError: null,
        folderName: 'Task Manager Data',
      }
    }
    return invoke<SyncStatus>('get_sync_status')
  },

  async syncNow(): Promise<SyncStatus> {
    if (!isTauriRuntime()) {
      throw new Error('Google Drive Sync is only available in the desktop app.')
    }
    return invoke<SyncStatus>('sync_now')
  },
}
