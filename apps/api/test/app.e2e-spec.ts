import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { createTestApp } from './utils/test-app';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    ({ app } = await createTestApp());
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api is public', () => {
    return request(app.getHttpServer())
      .get('/api')
      .expect(200)
      .expect('Hello World!');
  });

  it('serves routes only under the /api prefix', async () => {
    const server = app.getHttpServer();
    await request(server).get('/').expect(404);
    await request(server)
      .post('/auth/login')
      .send({ email: 'a@example.com', password: 'password123' })
      .expect(404);
  });
});
