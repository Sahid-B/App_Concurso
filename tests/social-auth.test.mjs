import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createApp } from '../server/app.mjs';
import { testFetch as fetch } from './http-client.mjs';

const origin = 'http://localhost:4317';
const identity = {
  sub: 'google-user-123',
  email: 'familia@example.com',
  email_verified: true,
  name: 'Familia de prueba',
};

async function fixture(t, social = {}) {
  const runtime = createApp({ databasePath: ':memory:', seed: false, appUrl: origin, social });
  const server = runtime.app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    runtime.close();
  });
  const base = `http://127.0.0.1:${server.address().port}/api`;
  function client() {
    const cookies = new Map();
    return async (path, method = 'GET', body, headers = {}) => {
      const response = await fetch(base + path, {
        method,
        redirect: 'manual',
        headers: {
          cookie: [...cookies].map(([name, value]) => `${name}=${value}`).join('; '),
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
          ...headers,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      for (const cookie of response.headers.getSetCookie()) {
        const [name, value] = cookie.split(';')[0].split('=');
        if (value) cookies.set(name, value);
        else cookies.delete(name);
      }
      const text = await response.text();
      return {
        status: response.status,
        data: response.headers.get('content-type')?.includes('json') ? JSON.parse(text) : text,
        headers: response.headers,
      };
    };
  }
  return { client };
}

test('sin configuración no se anuncian accesos sociales disponibles', async (t) => {
  const { client } = await fixture(t);
  const request = client();
  assert.deepEqual((await request('/auth/config')).data, {
    googleClientId: '',
    githubEnabled: false,
  });
  assert.equal((await request('/auth/google/start', 'POST', {})).status, 503);
  assert.equal((await request('/auth/github/start')).status, 503);
});

test('Google verifica audiencia y nonce, crea sesión y reutiliza la identidad estable', async (t) => {
  let nonce;
  const { client } = await fixture(t, {
    googleClientId: 'google-client.example',
    verifyGoogleToken: async (credential, audience) => {
      assert.equal(audience, 'google-client.example');
      assert.equal(credential, 'signed-token');
      return { ...identity, nonce };
    },
  });
  const request = client();
  const start = await request('/auth/google/start', 'POST', {});
  nonce = start.data.nonce;
  assert.match(nonce, /^[A-Za-z0-9_-]{43}$/);
  assert.match(start.headers.get('set-cookie'), /HttpOnly/i);
  assert.match(start.headers.get('set-cookie'), /SameSite=Lax/i);
  const signedIn = await request('/auth/google', 'POST', { credential: 'signed-token' });
  assert.equal(signedIn.status, 200);
  assert.equal(signedIn.data.email, identity.email);
  for (const field of ['password', 'credential', 'nonce'])
    assert.equal(field in signedIn.data, false);
  const dashboard = await request('/dashboard');
  assert.equal(dashboard.data.user.id, signedIn.data.id);
  assert.deepEqual(dashboard.data.pets, []);
  assert.equal((await request('/auth/google', 'POST', { credential: 'signed-token' })).status, 401);
  await request('/logout', 'POST');
  assert.equal((await request('/dashboard')).status, 401);
  nonce = (await request('/auth/google/start', 'POST', {})).data.nonce;
  assert.equal(
    (await request('/auth/google', 'POST', { credential: 'signed-token' })).data.id,
    signedIn.data.id,
  );
});

test('Google rechaza nonce incorrecto, correos sin verificar y tokens inválidos', async (t) => {
  let payload;
  const { client } = await fixture(t, {
    googleClientId: 'client',
    verifyGoogleToken: async () => {
      if (!payload) throw new Error('Detalle interno que nunca debe exponerse');
      return payload;
    },
  });
  const request = client();
  let start = await request('/auth/google/start', 'POST', {});
  payload = { ...identity, nonce: 'otro-nonce' };
  assert.equal((await request('/auth/google', 'POST', { credential: 'token' })).status, 401);
  start = await request('/auth/google/start', 'POST', {});
  payload = { ...identity, nonce: start.data.nonce, email_verified: false };
  assert.equal((await request('/auth/google', 'POST', { credential: 'token' })).status, 401);
  await request('/auth/google/start', 'POST', {});
  payload = null;
  const invalid = await request('/auth/google', 'POST', { credential: 'token' });
  assert.equal(invalid.status, 401);
  assert.equal(JSON.stringify(invalid.data).includes('Detalle interno'), false);
  assert.equal((await request('/dashboard')).status, 401);
});

test('un token de Google no sirve sin el navegador que inició la solicitud', async (t) => {
  let nonce;
  const { client } = await fixture(t, {
    googleClientId: 'client',
    verifyGoogleToken: async () => ({ ...identity, nonce }),
  });
  const owner = client();
  const stranger = client();
  nonce = (await owner('/auth/google/start', 'POST', {})).data.nonce;
  assert.equal((await stranger('/auth/google', 'POST', { credential: 'token' })).status, 401);
  assert.equal((await owner('/auth/google', 'POST', { credential: 'token' })).status, 200);
});

test('un correo local no se vincula automáticamente con una identidad social', async (t) => {
  let nonce;
  const { client } = await fixture(t, {
    googleClientId: 'client',
    verifyGoogleToken: async () => ({ ...identity, nonce }),
  });
  const local = client();
  const social = client();
  const account = await local('/register', 'POST', {
    name: 'Cuenta local',
    email: identity.email,
    password: 'Clave-prueba-2026',
  });
  assert.equal(account.status, 201);
  nonce = (await social('/auth/google/start', 'POST', {})).data.nonce;
  const attempt = await social('/auth/google', 'POST', { credential: 'token' });
  assert.equal(attempt.status, 409);
  assert.equal((await social('/dashboard')).status, 401);
  assert.equal((await local('/session')).data.id, account.data.id);
});

function githubProvider() {
  let exchange;
  let calls = 0;
  return {
    social: {
      githubClientId: 'github-client',
      githubClientSecret: 'test-only-secret',
      providerFetch: async (url, options) => {
        calls++;
        if (url === 'https://github.com/login/oauth/access_token') {
          exchange = JSON.parse(options.body);
          assert.equal(exchange.client_secret, 'test-only-secret');
          assert.equal(exchange.redirect_uri, `${origin}/api/auth/github/callback`);
          return Response.json({ access_token: 'test-only-token' });
        }
        assert.equal(options.headers.Authorization, 'Bearer test-only-token');
        if (url === 'https://api.github.com/user')
          return Response.json({ id: 100, name: 'Familia GitHub', login: 'familia' });
        if (url === 'https://api.github.com/user/emails')
          return Response.json([{ email: 'github@example.com', verified: true, primary: true }]);
        throw new Error('URL inesperada');
      },
    },
    get exchange() {
      return exchange;
    },
    get calls() {
      return calls;
    },
  };
}

test('GitHub usa state, PKCE y correo verificado para abrir una sesión', async (t) => {
  const provider = githubProvider();
  const { client } = await fixture(t, provider.social);
  const request = client();
  const config = await request('/auth/config');
  assert.equal(config.data.githubEnabled, true);
  assert.equal(JSON.stringify(config.data).includes('test-only-secret'), false);
  const start = await request('/auth/github/start');
  assert.equal(start.status, 302);
  const authorize = new URL(start.headers.get('location'));
  assert.equal(authorize.origin, 'https://github.com');
  assert.equal(authorize.searchParams.get('scope'), 'read:user user:email');
  assert.equal(authorize.searchParams.get('code_challenge_method'), 'S256');
  const state = authorize.searchParams.get('state');
  const callback = `/auth/github/callback?code=auth-code&state=${state}`;
  const result = await request(callback);
  assert.equal(result.status, 303);
  assert.equal(result.headers.get('location'), `${origin}/`);
  assert.equal(provider.exchange.code, 'auth-code');
  assert.equal(
    createHash('sha256').update(provider.exchange.code_verifier).digest('base64url'),
    authorize.searchParams.get('code_challenge'),
  );
  assert.equal((await request('/session')).data.email, 'github@example.com');
  assert.equal((await request('/dashboard')).data.user.demo, false);
  assert.equal(provider.calls, 3);
  const repeated = await request(callback);
  assert.equal(new URL(repeated.headers.get('location')).searchParams.get('auth_error'), 'state');
  assert.equal(provider.calls, 3);
});

test('GitHub rechaza estado ajeno sin intercambiar el código y permite cancelar', async (t) => {
  const provider = githubProvider();
  const { client } = await fixture(t, provider.social);
  const request = client();
  const stranger = client();
  const start = await request('/auth/github/start');
  const state = new URL(start.headers.get('location')).searchParams.get('state');
  const wrong = await request('/auth/github/callback?code=code&state=incorrecto');
  assert.equal(new URL(wrong.headers.get('location')).searchParams.get('auth_error'), 'state');
  const stolen = await stranger(`/auth/github/callback?code=code&state=${state}`);
  assert.equal(new URL(stolen.headers.get('location')).searchParams.get('auth_error'), 'state');
  const cancelled = await request(`/auth/github/callback?error=access_denied&state=${state}`);
  assert.equal(
    new URL(cancelled.headers.get('location')).searchParams.get('auth_error'),
    'cancelled',
  );
  assert.equal(provider.calls, 0);
  assert.equal((await request('/dashboard')).status, 401);
});

test('GitHub rechaza correos no verificados y no expone errores del proveedor', async (t) => {
  for (const broken of [false, true]) {
    const { client } = await fixture(t, {
      githubClientId: 'client',
      githubClientSecret: 'test-secret',
      providerFetch: async (url) => {
        if (broken) throw new Error('token-interno-privado');
        if (url.includes('access_token')) return Response.json({ access_token: 'token' });
        if (url.endsWith('/emails'))
          return Response.json([
            { email: 'unverified@example.com', primary: true, verified: false },
          ]);
        return Response.json({ id: 123 });
      },
    });
    const request = client();
    const start = await request('/auth/github/start');
    const state = new URL(start.headers.get('location')).searchParams.get('state');
    const callback = await request(`/auth/github/callback?code=code&state=${state}`);
    assert.equal(
      new URL(callback.headers.get('location')).searchParams.get('auth_error'),
      broken ? 'failed' : 'verified',
    );
    assert.equal(callback.headers.get('location').includes('token-interno'), false);
    assert.equal((await request('/session')).status, 401);
  }
});
