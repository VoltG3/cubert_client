import { clearAudioCatalogCache, loadAudioCatalog } from './AudioCatalogService';

afterEach(() => clearAudioCatalogCache());

test('loads and caches server sound recipes with the background sequence', async () => {
  const fetcher = jest.fn(() => Promise.resolve({
    ok: true,
    json: async () => ({ data: [{ soundKey: 'err', aliases: ['error'], recipe: { events: [] } }], music: [{ sequenceKey: 'background', intervalMs: 300 }] })
  }));
  const catalog = await loadAudioCatalog(fetcher);
  expect(catalog).toMatchObject({ source: 'api', sounds: [{ soundKey: 'err', aliases: ['error'] }], music: [{ sequenceKey: 'background', intervalMs: 300 }] });
  await loadAudioCatalog(fetcher);
  expect(fetcher).toHaveBeenCalledTimes(1);
});

test('returns a fallback catalog when the sound API is unavailable', async () => {
  const catalog = await loadAudioCatalog(jest.fn(() => Promise.reject(new Error('offline'))));
  expect(catalog).toEqual({ sounds: [], music: [], source: 'fallback', error: 'offline' });
});