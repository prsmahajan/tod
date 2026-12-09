import assert from 'node:assert/strict';
import test from 'node:test';

test('the configured Google callback is independent of the session origin', async () => {
  process.env.RESEND_API_KEY = 'test-resend-key';
  process.env.GOOGLE_CLIENT_ID = 'test-client';
  process.env.GOOGLE_CLIENT_SECRET = 'test-secret';
  process.env.BETTER_AUTH_URL = 'https://www.example.com';
  process.env.GOOGLE_OAUTH_REDIRECT_URI = 'https://example.com/api/session/callback/google';

  const { getAuth } = await import('../lib/neon/auth-server');
  const { baseURL, socialProviders } = getAuth().options;

  assert.equal(baseURL, 'https://www.example.com');
  assert.equal(socialProviders?.google?.redirectURI, 'https://example.com/api/session/callback/google');
});
