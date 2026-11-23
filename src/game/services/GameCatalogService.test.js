import { clearGameCatalogCache, loadGameCatalog } from './GameCatalogService';

afterEach(() => clearGameCatalogCache());

test('loads and caches game definitions, placements, and inactive generation patterns', async () => {
  const fetcher = jest.fn(url => Promise.resolve({
    ok: true,
    json: async () => {
      if (url.endsWith('/objects')) return { categories: [{ key: 'hazard' }], definitions: [{ objectKey: 'hazard_spike_small_red' }] };
      if (url.endsWith('/levels')) return { data: [{ levelKey: 'lobby', placements: [{ objectKey: 'station_hat_shop' }] }] };
      return { data: [{ levelKey: 'run', patternKey: 'small-red-spike', isActive: false }] };
    }
  }));

  const result = await loadGameCatalog(fetcher);
  expect(result.source).toBe('api');
  expect(result.definitions[0].objectKey).toBe('hazard_spike_small_red');
  expect(result.levels[0].placements[0].objectKey).toBe('station_hat_shop');
  expect(result.patterns[0].isActive).toBe(false);
  await loadGameCatalog(fetcher);
  expect(fetcher).toHaveBeenCalledTimes(3);
});

test('returns an explicit empty fallback after catalog API failure', async () => {
  const result = await loadGameCatalog(jest.fn(() => Promise.reject(new Error('offline'))));
  expect(result).toMatchObject({ source: 'fallback', error: 'offline', categories: [], definitions: [], levels: [], patterns: [] });
});