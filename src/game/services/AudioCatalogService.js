import { apiFetch } from '../../api/client';

const CACHE_DURATION = 5 * 60 * 1000;

let cachedCatalog = null;
let cacheExpiresAt = 0;
let pendingCatalog = null;

export async function loadAudioCatalog(fetchImpl = apiFetch) {
  if (cachedCatalog && Date.now() < cacheExpiresAt) return { ...cachedCatalog };
  if (pendingCatalog) return pendingCatalog;
  pendingCatalog = fetchImpl('/api/catalog/sounds').then(response => {
    if (!response.ok) throw new Error('Failed to load sound catalog.');
    return response.json();
  }).then(result => {
    cachedCatalog = {
      sounds: Array.isArray(result.data) ? result.data : [],
      music: Array.isArray(result.music) ? result.music : [],
      source: 'api',
      error: ''
    };
    cacheExpiresAt = Date.now() + CACHE_DURATION;
    return { ...cachedCatalog };
  }).catch(error => ({ sounds: [], music: [], source: 'fallback', error: error.message || 'Sound catalog is unavailable.' }))
    .finally(() => { pendingCatalog = null; });
  return pendingCatalog;
}

export function clearAudioCatalogCache() {
  cachedCatalog = null;
  cacheExpiresAt = 0;
  pendingCatalog = null;
}