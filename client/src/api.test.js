import { createApi, unreachable } from './api';

jest.mock('axios', () => ({ get: jest.fn(), post: jest.fn() }));

const reply = data => ({ data });
const serverError = (status, error) => ({ response: { status, data: { error } } });

const fakes = () => ({
  http: { get: jest.fn(), post: jest.fn() },
  local: { get: jest.fn().mockResolvedValue(reply({ local: true })), post: jest.fn().mockResolvedValue(reply({ local: true })) }
});

test('the server edition talks to the server and passes request options through', async () => {
  const { http, local } = fakes();
  http.post.mockResolvedValue(reply({ ok: 1 }));
  const api = createApi({ http, local, staticEdition: false });
  await expect(api.post('/api/narrator', { message: 'hi' }, { timeout: 5 })).resolves.toEqual({ data: { ok: 1 } });
  expect(http.post).toHaveBeenCalledWith('/api/narrator', { message: 'hi' }, { timeout: 5 });
  expect(local.post).not.toHaveBeenCalled();
  expect(api.isOffline()).toBe(false);
});

test('when no server answers, it switches to the in-browser storyteller for the rest of the visit', async () => {
  const { http, local } = fakes();
  http.get.mockRejectedValue(Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' }));
  const api = createApi({ http, local, staticEdition: false });
  const seen = jest.fn();
  api.onOffline(seen);
  await expect(api.get('/api/config')).resolves.toEqual({ data: { local: true } });
  expect(seen).toHaveBeenCalledWith(true);
  expect(api.isOffline()).toBe(true);
  await api.post('/api/story/start', { setup: {} });
  expect(http.post).not.toHaveBeenCalled();
  expect(local.post).toHaveBeenCalledWith('/api/story/start', { setup: {} });
});

test('real server errors, timeouts and cancels reach the reader instead of a silent switch', async () => {
  const { http, local } = fakes();
  const api = createApi({ http, local, staticEdition: false });
  for (const failure of [
    serverError(429, 'The free model is busy.'),
    serverError(502, 'The storyteller failed.'),
    serverError(404, 'No API route for POST /api/x'),
    Object.assign(new Error('timeout'), { code: 'ECONNABORTED' })
  ]) {
    http.post.mockRejectedValueOnce(failure);
    // eslint-disable-next-line no-await-in-loop
    await expect(api.post('/api/story/continue', {})).rejects.toBe(failure);
  }
  expect(local.post).not.toHaveBeenCalled();
  expect(api.isOffline()).toBe(false);
});

test('a static host 404 or a dev proxy error page means there is no story server here', () => {
  expect(unreachable({ response: { status: 404, data: '<html>Not found</html>' } })).toBe(true);
  expect(unreachable({ response: { status: 500, data: 'Proxy error: Could not proxy request' } })).toBe(true);
  expect(unreachable({ response: { status: 500, data: { error: 'Could not build the story prompt.' } } })).toBe(false);
  expect(unreachable({ response: { status: 400, data: 'bad' } })).toBe(false);
  expect(unreachable({ code: 'ERR_CANCELED' })).toBe(false);
});

test('the static edition never touches the network', async () => {
  const { http, local } = fakes();
  const api = createApi({ http, local, staticEdition: true });
  expect(api.isStatic()).toBe(true);
  expect(api.isOffline()).toBe(true);
  await api.get('/api/config');
  await api.post('/api/story/start', {});
  expect(http.get).not.toHaveBeenCalled();
  expect(http.post).not.toHaveBeenCalled();
});
