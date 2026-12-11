import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { OAuth2Client } from 'google-auth-library';
import { z } from 'zod';

const hash = (value) => createHash('sha256').update(value).digest('hex');
const randomToken = () => randomBytes(32).toString('base64url');
const google = new OAuth2Client();

async function verifyGoogle(credential, audience) {
  const ticket = await google.verifyIdToken({ idToken: credential, audience });
  return ticket.getPayload();
}

class SignInError extends Error {
  constructor(message, status = 401, code = 'failed') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function installSocialAuth(
  app,
  {
    db,
    session,
    safeUser,
    limit,
    appUrl,
    production,
    googleClientId = '',
    githubClientId = '',
    githubClientSecret = '',
    verifyGoogleToken = verifyGoogle,
    providerFetch = fetch,
  },
) {
  const origin = new URL(appUrl).origin;
  const callback = new URL('/api/auth/github/callback', origin).href;
  const githubEnabled = Boolean(githubClientId && githubClientSecret);
  const cookieOptions = {
    httpOnly: true,
    secure: production,
    sameSite: 'lax',
    path: '/api/auth',
    maxAge: 600_000,
  };

  db.exec(`
    CREATE TABLE IF NOT EXISTS oauth_identities (
      provider TEXT NOT NULL, subject TEXT NOT NULL,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      PRIMARY KEY(provider, subject)
    );
    CREATE TABLE IF NOT EXISTS oauth_requests (
      key_hash TEXT PRIMARY KEY, provider TEXT NOT NULL,
      value TEXT NOT NULL, expires_at INTEGER NOT NULL
    );
  `);

  function begin(res, provider, value) {
    const state = randomToken();
    db.prepare('DELETE FROM oauth_requests WHERE expires_at <= ?').run(Date.now());
    db.prepare('INSERT INTO oauth_requests VALUES(?,?,?,?)').run(
      hash(state),
      provider,
      value,
      Date.now() + 600_000,
    );
    res.cookie(`huella_${provider}`, state, cookieOptions);
    return state;
  }

  function consume(req, res, provider, expectedState) {
    const cookie = req.headers.cookie
      ?.split(';')
      .map((value) => value.trim())
      .find((value) => value.startsWith(`huella_${provider}=`))
      ?.split('=')[1];
    if (
      !cookie ||
      !/^[A-Za-z0-9_-]{43}$/.test(cookie) ||
      (expectedState !== undefined && cookie !== expectedState)
    ) {
      throw new SignInError(
        'El acceso venció o pertenece a otra sesión. Vuelve a intentar.',
        401,
        'state',
      );
    }
    const request = db
      .prepare('DELETE FROM oauth_requests WHERE key_hash=? AND provider=? RETURNING *')
      .get(hash(cookie), provider);
    res.clearCookie(`huella_${provider}`, { path: cookieOptions.path });
    if (!request || request.expires_at <= Date.now()) {
      throw new SignInError('El acceso venció. Vuelve a intentar.', 401, 'state');
    }
    return request.value;
  }

  function account(provider, subject, email, name) {
    const existing = db
      .prepare(
        'SELECT u.* FROM oauth_identities i JOIN users u ON u.id=i.user_id WHERE i.provider=? AND i.subject=?',
      )
      .get(provider, subject);
    if (existing) return existing;
    const normalizedEmail = z.string().email().max(254).parse(email.toLowerCase());
    // El correo de una cuenta local aún no está verificado. La identidad del
    // proveedor se asocia por su ID estable, nunca automáticamente por correo.
    if (db.prepare('SELECT id FROM users WHERE email=?').get(normalizedEmail)) {
      throw new SignInError(
        'Este correo ya tiene una cuenta. Entra con el método con el que la creaste.',
        409,
        'email',
      );
    }
    const id = randomUUID();
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('INSERT INTO users VALUES(?,?,?,?,?,?)').run(
        id,
        String(name || normalizedEmail.split('@')[0]).slice(0, 80),
        normalizedEmail,
        null,
        0,
        new Date().toISOString(),
      );
      db.prepare('INSERT INTO oauth_identities VALUES(?,?,?)').run(provider, subject, id);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    return db.prepare('SELECT * FROM users WHERE id=?').get(id);
  }

  async function githubJson(url, options = {}) {
    const response = await providerFetch(url, {
      ...options,
      headers: { Accept: 'application/json', 'User-Agent': 'Huella-SD', ...options.headers },
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok)
      throw new SignInError('GitHub no pudo completar el acceso. Vuelve a intentar.');
    return response.json();
  }

  app.get('/api/auth/config', (_, res) => res.json({ googleClientId, githubEnabled }));

  app.post('/api/auth/google/start', limit('google-start', 30), (_, res) => {
    if (!googleClientId)
      return res.status(503).json({ error: 'El acceso con Google aún no está configurado.' });
    const nonce = randomToken();
    begin(res, 'google', nonce);
    res.json({ nonce });
  });

  app.post('/api/auth/google', limit('google', 15), async (req, res, next) => {
    try {
      if (!googleClientId)
        throw new SignInError('El acceso con Google aún no está configurado.', 503);
      const { credential } = z
        .object({ credential: z.string().min(1).max(16_000) })
        .parse(req.body);
      const nonce = consume(req, res, 'google');
      let payload;
      try {
        payload = await verifyGoogleToken(credential, googleClientId);
      } catch {
        throw new SignInError('No pudimos verificar tu cuenta de Google. Vuelve a intentar.');
      }
      if (
        !payload?.sub ||
        typeof payload.sub !== 'string' ||
        payload.nonce !== nonce ||
        payload.email_verified !== true ||
        typeof payload.email !== 'string'
      ) {
        throw new SignInError('Google no devolvió una identidad válida para este acceso.');
      }
      const user = account('google', payload.sub, payload.email, payload.name);
      session(req, res, user.id);
      res.json(safeUser(user));
    } catch (error) {
      if (error instanceof SignInError)
        return res.status(error.status).json({ error: error.message });
      next(error);
    }
  });

  app.get('/api/auth/github/start', limit('github-start', 30), (_, res) => {
    if (!githubEnabled)
      return res.status(503).json({ error: 'El acceso con GitHub aún no está configurado.' });
    const verifier = randomToken();
    const state = begin(res, 'github', verifier);
    const authorize = new URL('https://github.com/login/oauth/authorize');
    authorize.search = new URLSearchParams({
      client_id: githubClientId,
      redirect_uri: callback,
      scope: 'read:user user:email',
      state,
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      code_challenge_method: 'S256',
    }).toString();
    res.redirect(302, authorize.href);
  });

  app.get('/api/auth/github/callback', limit('github-callback', 15), async (req, res) => {
    try {
      if (!githubEnabled) throw new SignInError('GitHub no está configurado.', 503);
      const verifier = consume(req, res, 'github', String(req.query.state || ''));
      if (req.query.error) throw new SignInError('Acceso cancelado.', 401, 'cancelled');
      const code = z.string().min(1).max(512).parse(req.query.code);
      const access = await githubJson('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: githubClientId,
          client_secret: githubClientSecret,
          code,
          code_verifier: verifier,
          redirect_uri: callback,
        }),
      });
      if (typeof access.access_token !== 'string' || !access.access_token)
        throw new SignInError('GitHub rechazó este acceso.');
      const headers = {
        Authorization: `Bearer ${access.access_token}`,
        'X-GitHub-Api-Version': '2022-11-28',
      };
      const profile = await githubJson('https://api.github.com/user', { headers });
      const emails = await githubJson('https://api.github.com/user/emails', { headers });
      const email =
        Array.isArray(emails) &&
        emails.find(
          (item) =>
            item.verified === true && item.primary === true && typeof item.email === 'string',
        );
      if (!email || !Number.isSafeInteger(profile.id) || profile.id <= 0)
        throw new SignInError(
          'Necesitas un correo principal verificado en GitHub.',
          401,
          'verified',
        );
      const user = account(
        'github',
        String(profile.id),
        email.email,
        profile.name || profile.login,
      );
      session(req, res, user.id);
      res.redirect(303, new URL('/', origin).href);
    } catch (error) {
      const destination = new URL('/', origin);
      destination.searchParams.set(
        'auth_error',
        error instanceof SignInError ? error.code : 'failed',
      );
      res.redirect(303, destination.href);
    }
  });
}
