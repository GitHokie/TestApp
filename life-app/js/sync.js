/**
 * sync.js — Cloud sync abstraction layer for Intentional app.
 *
 * This module defines a clean interface for syncing local data to a
 * remote backend.  The default implementation is a no-op stub so the
 * app works fully offline out of the box.
 *
 * To connect a real backend, replace the methods in SyncAdapter with
 * calls to your API.  The REST contract expected by this layer is:
 *
 *   GET  <BASE_URL>/data          → { ...AppData }
 *   POST <BASE_URL>/data          body: { ...AppData }  → { ok: true }
 *
 * Example backends that work with this shape:
 *   • Your own Node/Express/FastAPI server
 *   • Supabase (via table upsert or Edge Function)
 *   • Firebase Realtime Database (set/get a single JSON node)
 *   • Any JSON-over-HTTP endpoint
 */

const SyncAdapter = {
  /**
   * Base URL of your REST API.  Leave empty to disable cloud sync.
   * Set this via localStorage key "intentional_api_url" or hard-code
   * it here once you have a backend running.
   */
  get baseUrl() {
    return localStorage.getItem('intentional_api_url') || '';
  },

  /** Auth token (Bearer).  Set via "intentional_api_token" key. */
  get token() {
    return localStorage.getItem('intentional_api_token') || '';
  },

  /** True when a backend URL has been configured. */
  get isConfigured() {
    return Boolean(this.baseUrl);
  },

  _headers() {
    const h = { 'Content-Type': 'application/json' };
    if (this.token) h['Authorization'] = `Bearer ${this.token}`;
    return h;
  },

  /**
   * Pull remote data.
   * Returns null when sync is not configured or the request fails.
   */
  async pull() {
    if (!this.isConfigured) return null;
    try {
      const res = await fetch(`${this.baseUrl}/data`, {
        method: 'GET',
        headers: this._headers(),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      console.warn('[Sync] pull failed:', err.message);
      return null;
    }
  },

  /**
   * Push local data to remote.
   * Returns true on success, false on failure.
   */
  async push(data) {
    if (!this.isConfigured) return false;
    try {
      const res = await fetch(`${this.baseUrl}/data`, {
        method: 'POST',
        headers: this._headers(),
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return true;
    } catch (err) {
      console.warn('[Sync] push failed:', err.message);
      return false;
    }
  },

  /**
   * Full two-way sync: pull remote → merge with local → push merged.
   * Returns { success, synced, message }.
   */
  async sync() {
    if (!this.isConfigured) {
      return { success: false, synced: false, message: 'No backend configured.' };
    }

    // 1. Pull remote
    const remote = await this.pull();
    if (!remote) {
      return { success: false, synced: false, message: 'Could not reach server.' };
    }

    // 2. Merge into local
    const merged = DB.import(remote);

    // 3. Push merged back
    const pushed = await this.push(merged);
    if (!pushed) {
      return { success: false, synced: true, message: 'Merge succeeded but push failed.' };
    }

    DB.setLastSynced(new Date().toISOString());
    return { success: true, synced: true, message: 'Synced successfully.' };
  },

  /**
   * Configure the backend endpoint at runtime.
   * Call this from your settings page or onboarding flow.
   */
  configure(apiUrl, apiToken = '') {
    if (apiUrl) {
      localStorage.setItem('intentional_api_url', apiUrl.replace(/\/$/, ''));
    } else {
      localStorage.removeItem('intentional_api_url');
    }
    if (apiToken) {
      localStorage.setItem('intentional_api_token', apiToken);
    } else {
      localStorage.removeItem('intentional_api_token');
    }
  },
};
