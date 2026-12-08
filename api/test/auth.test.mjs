import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { PASSWORD, client, login, signup, startServer, uniqueEmail } from './helpers.mjs';

let server;
const anon = () => client(server.api);
const tokenIn = (body) => /token=([A-Za-z0-9_-]+)/.exec(body)[1];

before(async () => {
  server = await startServer();
});
after(() => server?.stop());

describe('signup', () => {
  test('validates every field', async () => {
    const response = await anon().post('/auth/signup', { name: 'A', email: 'nope', password: 'short', phone: '123', turnstileToken: 'ok:signup' });
    assert.equal(response.status, 400);
    const paths = response.body.issues.map((issue) => issue.path);
    for (const field of ['name', 'email', 'password', 'phone', 'acceptTerms']) assert.ok(paths.includes(field), `${field} in ${paths}`);
  });

  test('needs a valid Turnstile token issued for the signup action', async () => {
    for (const turnstileToken of [false, 'garbage', 'ok:login']) {
      const response = await signup(anon(), { turnstileToken });
      assert.equal(response.status, 403, String(turnstileToken));
      assert.equal(response.body.code, 'VERIFICATION_FAILED');
    }
  });

  test('creates the account, signs in, stores only hashes, and e-mails a confirmation link', async () => {
    const c = anon();
    const email = uniqueEmail('Fresh');
    const response = await signup(c, { email, name: 'Mary Mwakio', phone: '0722 000 111' });
    assert.equal(response.status, 201, JSON.stringify(response.body));
    assert.equal(response.body.user.email, email.toLowerCase());
    assert.equal(response.body.user.role, 'APPLICANT');
    assert.equal(response.body.user.emailVerified, false);
    assert.equal(JSON.stringify(response.body).includes('passwordHash'), false);

    const cookie = response.setCookie.find((header) => header.startsWith('ignite_session='));
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=Lax/i);

    const me = await c.get('/auth/me');
    assert.equal(me.body.user.email, email.toLowerCase());
    assert.equal(me.body.user.phone, '+254722000111');

    const { rows } = await server.db.query('select password_hash from users where email = $1', [email.toLowerCase()]);
    assert.match(rows[0].password_hash, /^scrypt\$32768\$8\$1\$/);
    assert.equal(rows[0].password_hash.includes(PASSWORD), false);
    const session = await server.db.query('select token_hash from sessions s join users u on u.id = s.user_id where u.email = $1', [email.toLowerCase()]);
    assert.equal(session.rows.length, 1);
    assert.notEqual(session.rows[0].token_hash, c.jar.get('ignite_session'), 'the cookie token itself is never stored');

    assert.ok(await server.mail(email.toLowerCase(), 'Confirm your email address'), 'confirmation e-mail sent');
  });

  test('rejects an e-mail that already has an account, ignoring case', async () => {
    const email = uniqueEmail('dup');
    assert.equal((await signup(anon(), { email })).status, 201);
    const again = await signup(anon(), { email: email.toUpperCase() });
    assert.equal(again.status, 409);
    assert.equal(again.body.code, 'EMAIL_IN_USE');
  });
});

describe('login and logout', () => {
  test('wrong password and unknown e-mail look identical', async () => {
    const { email } = await signup(anon());
    const wrong = await login(anon(), email, 'Wrong-Password-1');
    const unknown = await login(anon(), uniqueEmail('ghost'), 'Wrong-Password-1');
    assert.equal(wrong.status, 401);
    assert.equal(unknown.status, 401);
    assert.deepEqual(wrong.body, unknown.body);
    assert.equal(wrong.body.message, 'Incorrect email or password.');
  });

  test('login needs a Turnstile token for the login action', async () => {
    const { email } = await signup(anon());
    assert.equal((await login(anon(), email, PASSWORD, 'ok:signup')).status, 403);
    assert.equal((await login(anon(), email, PASSWORD, false)).status, 403);
  });

  test('log in, log out, and a stolen cookie stops working after logout', async () => {
    const { email } = await signup(anon());
    const c = anon();
    const response = await login(c, email.toUpperCase());
    assert.equal(response.status, 200);
    assert.equal((await c.get('/auth/me')).body.user.email, email);

    const copy = anon();
    copy.cookie = c.cookie;
    assert.equal((await c.post('/auth/logout')).status, 200);
    assert.equal((await c.get('/auth/me')).body.user, null);
    assert.equal((await copy.get('/auth/me')).body.user, null, 'the session is revoked on the server, not just cleared in the browser');
  });

  test('anonymous requests get user: null and protected routes answer 401', async () => {
    const c = anon();
    assert.equal((await c.get('/auth/me')).body.user, null);
    assert.equal((await c.get('/me/applications')).status, 401);
    assert.equal((await c.post('/auth/resend-verification')).status, 401);
  });

  test('an account is locked for a while after repeated wrong passwords', async () => {
    const { email } = await signup(anon());
    for (let attempt = 0; attempt < 8; attempt += 1) assert.equal((await login(anon(), email, 'Wrong-Password-1')).status, 401);
    const locked = await login(anon(), email, PASSWORD);
    assert.equal(locked.status, 429);
    assert.equal(locked.body.code, 'TOO_MANY_ATTEMPTS');
    const { rows } = await server.db.query('select locked_until from users where email = $1', [email]);
    assert.ok(rows[0].locked_until > new Date());
  });
});

describe('email verification', () => {
  test('the link verifies the address once', async () => {
    const c = anon();
    const { email } = await signup(c);
    const link = tokenIn(await server.mail(email, 'Confirm your email address'));
    assert.equal((await c.post('/auth/verify-email', { token: link })).status, 200);
    assert.equal((await c.get('/auth/me')).body.user.emailVerified, true);
    const reuse = await c.post('/auth/verify-email', { token: link });
    assert.equal(reuse.status, 400);
    assert.equal(reuse.body.code, 'INVALID_TOKEN');
    assert.equal((await anon().post('/auth/verify-email', { token: 'x'.repeat(43) })).status, 400);
  });

  test('a new link replaces the old one', async () => {
    const c = anon();
    const { email } = await signup(c);
    const first = tokenIn(await server.mail(email, 'Confirm your email address'));
    assert.equal((await c.post('/auth/resend-verification')).status, 200);
    await new Promise((resolve) => setTimeout(resolve, 400));
    const mails = [...server.log().matchAll(new RegExp(`to=${email.replace(/[.+]/g, '\\$&')} subject="Confirm`, 'g'))];
    assert.equal(mails.length, 2);
    assert.equal((await c.post('/auth/verify-email', { token: first })).status, 400, 'the earlier link no longer works');
  });
});

describe('password reset', () => {
  test('full flow: request, reset, old sessions and old password stop working, link is single-use', async () => {
    const c = anon();
    const { email } = await signup(c);

    const unknown = await anon().post('/auth/forgot-password', { email: uniqueEmail('nobody'), turnstileToken: 'ok:forgot_password' });
    assert.equal(unknown.status, 200, 'same answer whether or not the address has an account');
    assert.equal((await anon().post('/auth/forgot-password', { email, turnstileToken: 'ok:login' })).status, 403);
    assert.equal((await anon().post('/auth/forgot-password', { email, turnstileToken: 'ok:forgot_password' })).status, 200);

    const token = tokenIn(await server.mail(email, 'Reset your password'));
    assert.equal((await anon().post('/auth/reset-password', { token, password: 'short' })).status, 400);

    const newPassword = 'Brand-New-Pass-7';
    assert.equal((await anon().post('/auth/reset-password', { token, password: newPassword })).status, 200);
    assert.equal((await c.get('/auth/me')).body.user, null, 'every existing session is signed out');
    assert.equal((await login(anon(), email, PASSWORD)).status, 401);
    const fresh = anon();
    assert.equal((await login(fresh, email, newPassword)).status, 200);
    assert.equal((await fresh.get('/auth/me')).body.user.emailVerified, true, 'resetting by e-mail proves the address');
    assert.equal((await anon().post('/auth/reset-password', { token, password: 'Another-Pass-1' })).status, 400, 'single use');
  });

  test('an unknown address gets no e-mail', async () => {
    const ghost = uniqueEmail('ghost');
    await anon().post('/auth/forgot-password', { email: ghost, turnstileToken: 'ok:forgot_password' });
    await new Promise((resolve) => setTimeout(resolve, 400));
    assert.equal(server.log().includes(ghost), false);
  });
});

describe('cross-site requests', () => {
  test('a POST from another origin is refused, even with a valid session', async () => {
    const { email } = await signup(anon());
    const c = anon();
    await login(c, email);
    const evil = await c.post('/auth/logout', undefined, { headers: { Origin: 'https://evil.example' } });
    assert.equal(evil.status, 403);
    assert.equal(evil.body.code, 'BAD_ORIGIN');
    assert.equal((await c.get('/auth/me')).body.user.email, email, 'still signed in');

    const origin = new URL(server.api).origin;
    assert.equal((await c.post('/auth/logout', undefined, { headers: { Origin: origin } })).status, 200);
  });
});
