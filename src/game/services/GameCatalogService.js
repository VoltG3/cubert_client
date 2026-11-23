const CACHE_DURATION = 5 * 60 * 1000;
const EMPTY_CATALOG = { categories: [], definitions: [], levels: [], patterns: [] };

let cachedCatalog = null;
let cacheExpiresAt = 0;
let pendingCatalog = null;

async function getJson(fetchImpl, url) {
  const response = await fetchImpl(url);
  if (!response.ok) throw new Error(`Failed to load ${url}.`);
  return response.json();
}

export async function loadGameCatalog(fetchImpl = window.fetch.bind(window)) {
  if (cachedCatalog && Date.now() < cacheExpiresAt) return { ...cachedCatalog };
  if (pendingCatalog) return pendingCatalog;
  pendingCatalog = Promise.all([
    getJson(fetchImpl, '/api/catalog/objects'),
    getJson(fetchImpl, '/api/catalog/levels'),
    getJson(fetchImpl, '/api/catalog/generation-patterns')
  ]).then(([objects, levels, patterns]) => {
    cachedCatalog = {
      categories: Array.isArray(objects.categories) ? objects.categories : [],
      definitions: Array.isArray(objects.definitions) ? objects.definitions : [],
      levels: Array.isArray(levels.data) ? levels.data : [],
      patterns: Array.isArray(patterns.data) ? patterns.data : [],
      source: 'api',
      error: ''
    };
    cacheExpiresAt = Date.now() + CACHE_DURATION;
    return { ...cachedCatalog };
  }).catch(error => ({ ...EMPTY_CATALOG, source: 'fallback', error: error.message || 'Game catalog is unavailable.' }))
    .finally(() => { pendingCatalog = null; });
  return pendingCatalog;
}

export function clearGameCatalogCache() {
  cachedCatalog = null;
  cacheExpiresAt = 0;
  pendingCatalog = null;
}