import { describe, it, expect, beforeEach } from 'vitest';
import api, { TOKEN_KEY } from './client';

beforeEach(() => {
  localStorage.clear();
});

// Sends a request without contacting the server. It returns the request
// exactly as axios built it, so the test can read its headers.
async function buildRequest() {
  let sent;
  await api.get('/ping', {
    adapter: (config) => {
      sent = config;
      return Promise.resolve({ data: {}, status: 200, headers: {}, config });
    },
  });
  return sent;
}

describe('API client', () => {
  it('adds the Bearer token to requests when a token is saved', async () => {
    localStorage.setItem(TOKEN_KEY, 'abc.def.ghi');

    const sent = await buildRequest();

    expect(sent.headers.Authorization).toBe('Bearer abc.def.ghi');
  });

  it('sends no Authorization header when nobody is logged in', async () => {
    const sent = await buildRequest();

    expect(sent.headers.Authorization).toBeUndefined();
  });
});