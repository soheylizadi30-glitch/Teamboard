import { INestApplication } from '@nestjs/common';
import request, { Response } from 'supertest';
import { App } from 'supertest/types';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp, resetDatabase } from './utils/test-app';

const USER = {
  email: 'soheyl@example.com',
  name: 'Soheyl',
  password: 'password123',
};

/** Returns "refresh_token=<value>" from a response's Set-Cookie header. */
function refreshCookie(res: Response): string {
  const cookies = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
  const cookie = cookies.find((c) => c.startsWith('refresh_token='));
  if (!cookie) {
    throw new Error('No refresh_token cookie in response');
  }
  return cookie.split(';')[0];
}

describe('Auth (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  const register = (body: object = USER) =>
    request(app.getHttpServer()).post('/api/auth/register').send(body);
  const login = (body: object) =>
    request(app.getHttpServer()).post('/api/auth/login').send(body);
  const refresh = (cookie?: string) => {
    const req = request(app.getHttpServer()).post('/api/auth/refresh');
    return cookie ? req.set('Cookie', cookie) : req;
  };

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('POST /auth/register', () => {
    it('creates the user, returns an access token and sets a secure refresh cookie', async () => {
      const res = await register({
        ...USER,
        email: '  Soheyl@Example.COM ',
      }).expect(201);

      const body = res.body as { user: Record<string, unknown>; accessToken: string };
      expect(body.user).toMatchObject({ email: USER.email, name: USER.name });
      expect(body.user).not.toHaveProperty('passwordHash');
      expect(typeof body.accessToken).toBe('string');

      const setCookie = String(res.headers['set-cookie']);
      expect(setCookie).toContain('HttpOnly');
      expect(setCookie).toContain('Path=/api/auth');
      expect(setCookie).toContain('SameSite=Lax');
    });

    it('stores an argon2id hash, never the password', async () => {
      await register().expect(201);

      const user = await prisma.user.findUniqueOrThrow({
        where: { email: USER.email },
      });
      expect(user.passwordHash).toMatch(/^\$argon2id\$/);
      expect(user.passwordHash).not.toContain(USER.password);
    });

    it('rejects an email that is already registered (case-insensitive)', async () => {
      await register().expect(201);
      await register({ ...USER, email: 'SOHEYL@example.com' }).expect(409);
    });

    it('rejects invalid input and unknown fields (mass assignment)', async () => {
      const res = await register({
        email: 'not-an-email',
        name: 'X',
        password: 'short',
        role: 'OWNER',
      }).expect(400);

      const { message } = res.body as { message: string[] };
      expect(message).toEqual(
        expect.arrayContaining([
          'property role should not exist',
          'email must be an email',
        ]),
      );
    });
  });

  describe('POST /auth/login', () => {
    beforeEach(async () => {
      await register().expect(201);
    });

    it('logs in with the right password', async () => {
      const res = await login({
        email: USER.email,
        password: USER.password,
      }).expect(200);

      expect(res.body).toHaveProperty('accessToken');
      expect(refreshCookie(res)).toMatch(/^refresh_token=.+/);
    });

    it('gives the same error for a wrong password and an unknown email', async () => {
      const wrongPassword = await login({
        email: USER.email,
        password: 'wrong-password',
      }).expect(401);
      const unknownEmail = await login({
        email: 'nobody@example.com',
        password: USER.password,
      }).expect(401);

      expect(wrongPassword.body).toEqual(unknownEmail.body);
    });
  });

  describe('JwtAuthGuard and GET /auth/me', () => {
    let accessToken: string;

    beforeEach(async () => {
      const res = await register().expect(201);
      ({ accessToken } = res.body as { accessToken: string });
    });

    const me = (token?: string) => {
      const req = request(app.getHttpServer()).get('/api/auth/me');
      return token ? req.set('Authorization', `Bearer ${token}`) : req;
    };

    it('rejects a request without a token', async () => {
      await me().expect(401);
    });

    it('rejects a malformed token', async () => {
      await me('not.a.jwt').expect(401);
    });

    it('rejects a token whose payload was changed (signature no longer matches)', async () => {
      const [header, payload, signature] = accessToken.split('.');
      const claims = JSON.parse(
        Buffer.from(payload, 'base64url').toString(),
      ) as Record<string, unknown>;
      const forged = Buffer.from(
        JSON.stringify({ ...claims, email: 'admin@example.com' }),
      ).toString('base64url');

      await me(`${header}.${forged}.${signature}`).expect(401);
    });

    it('returns the current user for a valid token', async () => {
      const res = await me(accessToken).expect(200);
      expect(res.body).toMatchObject({ email: USER.email, name: USER.name });
      expect(res.body).not.toHaveProperty('passwordHash');
    });
  });

  describe('POST /auth/refresh', () => {
    let cookie: string;

    beforeEach(async () => {
      cookie = refreshCookie(await register().expect(201));
    });

    it('rotates the refresh token and returns a new access token', async () => {
      const res = await refresh(cookie).expect(200);

      expect(res.body).toHaveProperty('accessToken');
      expect(refreshCookie(res)).not.toEqual(cookie);
    });

    it('detects reuse of a rotated token and revokes the whole session', async () => {
      const rotated = refreshCookie(await refresh(cookie).expect(200));

      // An attacker replays the old token...
      const reuse = await refresh(cookie).expect(401);
      expect(reuse.body).toMatchObject({
        message: 'Refresh token reuse detected',
      });

      // ...so the legitimate newer token stops working too.
      await refresh(rotated).expect(401);
    });

    it('stores only a hash of the refresh token', async () => {
      const raw = cookie.split('=')[1];
      const stored = await prisma.refreshToken.findMany();

      expect(stored).toHaveLength(1);
      expect(stored[0].tokenHash).not.toEqual(raw);
    });

    it('rejects a request without the cookie', async () => {
      await refresh().expect(401);
    });

    it('rejects an unknown token', async () => {
      await refresh('refresh_token=made-up-token').expect(401);
    });
  });

  describe('POST /auth/logout', () => {
    it('ends the session and clears the cookie', async () => {
      const cookie = refreshCookie(await register().expect(201));

      const res = await request(app.getHttpServer())
        .post('/api/auth/logout')
        .set('Cookie', cookie)
        .expect(204);
      expect(String(res.headers['set-cookie'])).toContain(
        'Expires=Thu, 01 Jan 1970',
      );

      await refresh(cookie).expect(401);
    });

    it('succeeds even without a session', async () => {
      await request(app.getHttpServer()).post('/api/auth/logout').expect(204);
    });
  });
});
