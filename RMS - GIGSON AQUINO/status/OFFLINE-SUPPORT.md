# Offline support: first milestone

The app now has an offline shell and a read-only cache for previously fetched Supabase records. Supabase remains the source of truth; the browser cache is not a second database or a replacement for Lab 33 backup and recovery.

## How to try it

1. Serve the project over `http://localhost` or `http://127.0.0.1` (the existing Python server instructions work); service workers do not run from `file://`.
2. Open the app while online and sign in. Let the pages and records you need load at least once so the browser can save their app files and successful read requests.
3. Disconnect the network and reload or navigate to a previously visited app page. The account session and the exact read requests that were previously loaded need to remain in this browser.
4. Reconnect before creating or editing records. Offline writes are not queued or synchronized in this milestone.

The service worker caches the app shell and the Supabase browser library. It also caches successful Supabase REST `GET` and `HEAD` responses per authenticated user, keyed by the request URL and response format. Cached records older than 30 days are not served. The app displays a banner when it is offline or falls back to saved data.

## Limits and data handling

- A first sign-in, registration, password reset, and any server-side write still need internet.
- Offline access relies on a previously persisted Supabase session and a profile/read response saved in this browser. The app cannot check account revocation while offline.
- Local browser storage is not encrypted by this feature. Use only on a trusted, access-controlled device; sign out to clear this user's cached reads. Clearing browser site data also removes the cache.
- This is read-only offline access. It does not merge edits or sync queued changes.
- This feature is not a disaster-recovery backup. Keep a separate database backup, restore test, integrity check, and recovery procedure for Laboratory Activity 33.
