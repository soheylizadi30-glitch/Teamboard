import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';

export interface TestUser {
  id: string;
  email: string;
  accessToken: string;
}

/** Registers a user through the real API and returns its id and access token. */
export async function registerUser(
  app: INestApplication<App>,
  email: string,
  name = email.split('@')[0],
): Promise<TestUser> {
  const res = await request(app.getHttpServer())
    .post('/api/auth/register')
    .send({ email, name, password: 'password123' })
    .expect(201);

  const body = res.body as { user: { id: string }; accessToken: string };
  return { id: body.user.id, email, accessToken: body.accessToken };
}
