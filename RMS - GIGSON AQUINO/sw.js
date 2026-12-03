'use strict';

const SHELL_CACHE = 'rms-shell-v4';
const DATA_DB = 'rms-offline-cache-v1';
const DATA_STORE = 'reads';
const MAX_STALE_MS = 30 * 24 * 60 * 60 * 1000;
const SHELL_FILES = [
  'index.html', 'login.html', 'dashboard.html', 'jobs.html', 'applicants.html',
  'applications.html', 'screening.html', 'interviews.html', 'hiring.html',
  'employees.html', 'users.html', 'reports.html', 'my-profile.html',
  'my-applications.html', 'manuals.html', 'favicon.svg', 'css/app.css',
  'js/config.js', 'js/page-views.js', 'js/record-actions.js',
  'js/demo-client.js', 'js/app.js', 'js/record-actions.js', 'js/labs/lab-03-09-jobs-applications.js',
  'js/labs/lab-10-15-screening-interviews.js',
  'js/labs/lab-16-18-hiring-employees.js'
];
const SUPABASE_CLIENT = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.3';

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    await Promise.all(SHELL_FILES.map(async path => {
      const url = new URL(path, self.registration.scope).href;
      try { await cache.add(url); } catch {}
    }));
    try {
      const request = new Request(SUPABASE_CLIENT, { mode: 'no-cors' });
      const response = await fetch(request);
      if (response.ok || response.type === 'opaque') await cache.put(request, response);
    } catch {}
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith('rms-shell-') && name !== SHELL_CACHE).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

function openDataDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATA_DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(DATA_STORE, { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function dataTransaction(mode, action) {
  const db = await openDataDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DATA_STORE, mode);
    const store = tx.objectStore(DATA_STORE);
    let result;
    try { result = action(store); } catch (error) { db.close(); reject(error); return; }
    tx.oncomplete = () => { db.close(); resolve(result?.result); };
    tx.onerror = tx.onabort = () => { const error = tx.error; db.close(); reject(error); };
  });
}

function userIdFromRequest(request) {
  const authorization = request.headers.get('Authorization') || '';
  const token = authorization.match(/^Bearer\s+([\w.-]+)$/i)?.[1];
  if (!token) return '';
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(payload.padEnd(Math.ceil(payload.length / 4) * 4, '='))).sub || '';
  } catch { return ''; }
}

function readKey(request, userId) {
  return `${userId}|${request.method}|${request.url}|${request.headers.get('Accept') || ''}`;
}

async function saveRead(request, userId, response) {
  if (!response.ok || response.status !== 200) return;
  const body = await response.clone().text();
  if (body.length > 2_000_000) return;
  const entry = {
    id: readKey(request, userId), userId, url: request.url,
    accept: request.headers.get('Accept') || '', body,
    headers: [...response.headers.entries()], status: response.status,
    statusText: response.statusText, updatedAt: Date.now()
  };
  await dataTransaction('readwrite', store => store.put(entry));
}

async function cachedRead(request, userId) {
  const entry = await dataTransaction('readonly', store => store.get(readKey(request, userId)));
  if (!entry) return null;
  if (Date.now() - entry.updatedAt > MAX_STALE_MS) {
    await dataTransaction('readwrite', store => store.delete(entry.id));
    return null;
  }
  const headers = new Headers(entry.headers);
  headers.set('X-RMS-Offline-Cache', 'true');
  return new Response(request.method === 'HEAD' ? null : entry.body, {
    status: entry.status, statusText: entry.statusText,
    headers
  });
}

async function clearUserReads(userId) {
  if (!userId) return;
  await dataTransaction('readwrite', store => {
    const cursorRequest = store.openCursor();
    cursorRequest.onsuccess = () => {
      const cursor = cursorRequest.result;
      if (!cursor) return;
      if (cursor.value.userId === userId) cursor.delete();
      cursor.continue();
    };
    return cursorRequest;
  });
}

self.addEventListener('message', event => {
  if (event.data?.type === 'CLEAR_USER_READS') {
    event.waitUntil(clearUserReads(event.data.userId).catch(() => {}));
  }
});

async function handleSupabaseRead(request) {
  const userId = userIdFromRequest(request);
  if (!userId) return fetch(request);
  try {
    const response = await fetch(request);
    if (response.ok) await saveRead(request, userId, response).catch(() => {});
    return response;
  } catch (error) {
    const cached = await cachedRead(request, userId).catch(() => null);
    if (cached) return cached;
    throw error;
  }
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' && request.method !== 'HEAD') return;
  const url = new URL(request.url);
  if (url.hostname.endsWith('.supabase.co') && url.pathname.startsWith('/rest/v1/')) {
    event.respondWith(handleSupabaseRead(request));
    return;
  }
  if (request.method !== 'GET') return;
  if (url.origin === self.location.origin) {
    event.respondWith((async () => {
      const cache = await caches.open(SHELL_CACHE);
      try {
        const response = await fetch(request);
        if (response.ok && response.type === 'basic') await cache.put(request, response.clone());
        return response;
      } catch {
        return await cache.match(request, { ignoreSearch: true })
          || (request.mode === 'navigate' ? await cache.match(new URL('index.html', self.registration.scope).href) : null)
          || Response.error();
      }
    })());
    return;
  }
  if (url.href === SUPABASE_CLIENT) {
    event.respondWith((async () => {
      const cache = await caches.open(SHELL_CACHE);
      try {
        const response = await fetch(request);
        await cache.put(request, response.clone());
        return response;
      } catch { return await cache.match(request) || Response.error(); }
    })());
  }
});
