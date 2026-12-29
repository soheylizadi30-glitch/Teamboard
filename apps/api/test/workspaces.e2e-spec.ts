import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { Role } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { registerUser, TestUser } from './utils/auth';
import { createTestApp, resetDatabase } from './utils/test-app';

interface WorkspaceBody {
  id: string;
  name: string;
  role: Role;
}

describe('Workspaces (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let alice: TestUser; // owner of "Alice's team"
  let bob: TestUser; // not a member unless a test adds him
  let workspaceId: string;

  /** An authenticated request as `user`. */
  const as = (user: TestUser) => {
    const auth = (req: request.Test) =>
      req.set('Authorization', `Bearer ${user.accessToken}`);
    const server = app.getHttpServer();
    return {
      get: (url: string) => auth(request(server).get(url)),
      post: (url: string, body?: object) =>
        auth(request(server).post(url)).send(body),
      patch: (url: string, body?: object) =>
        auth(request(server).patch(url)).send(body),
      delete: (url: string) => auth(request(server).delete(url)),
    };
  };

  /** Adds `user` to the workspace with `role` (invitations come later). */
  const addMember = (user: TestUser, role: Role) =>
    prisma.membership.create({
      data: { userId: user.id, workspaceId, role },
    });

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    alice = await registerUser(app, 'alice@example.com');
    bob = await registerUser(app, 'bob@example.com');

    const res = await as(alice)
      .post('/api/workspaces', { name: "Alice's team" })
      .expect(201);
    ({ id: workspaceId } = res.body as WorkspaceBody);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('POST /workspaces', () => {
    it('makes the creator the OWNER', async () => {
      const membership = await prisma.membership.findUniqueOrThrow({
        where: { userId_workspaceId: { userId: alice.id, workspaceId } },
      });
      expect(membership.role).toBe(Role.OWNER);
    });

    it('returns the workspace with the caller role', async () => {
      const res = await as(bob)
        .post('/api/workspaces', { name: '  Bob HQ  ' })
        .expect(201);
      expect(res.body).toMatchObject({ name: 'Bob HQ', role: Role.OWNER });
    });

    it('rejects an empty name', async () => {
      await as(alice).post('/api/workspaces', { name: '   ' }).expect(400);
    });

    it('requires authentication', async () => {
      await request(app.getHttpServer())
        .post('/api/workspaces')
        .send({ name: 'No auth' })
        .expect(401);
    });
  });

  describe('GET /workspaces', () => {
    it('lists only the workspaces the caller belongs to', async () => {
      await as(bob).post('/api/workspaces', { name: 'Bob HQ' }).expect(201);

      const aliceList = (await as(alice).get('/api/workspaces').expect(200))
        .body as WorkspaceBody[];
      const bobList = (await as(bob).get('/api/workspaces').expect(200))
        .body as WorkspaceBody[];

      expect(aliceList.map((w) => w.name)).toEqual(["Alice's team"]);
      expect(bobList.map((w) => w.name)).toEqual(['Bob HQ']);
    });
  });

  describe('isolation: a non-member cannot reach the workspace', () => {
    it('gets 404 on every route, as if it did not exist', async () => {
      const url = `/api/workspaces/${workspaceId}`;
      await as(bob).get(url).expect(404);
      await as(bob).get(`${url}/members`).expect(404);
      await as(bob).patch(url, { name: 'Hacked' }).expect(404);
      await as(bob).delete(url).expect(404);

      const workspace = await prisma.workspace.findUniqueOrThrow({
        where: { id: workspaceId },
      });
      expect(workspace.name).toBe("Alice's team");
    });

    it('cannot tell a hidden workspace from a missing one', async () => {
      const hidden = await as(bob).get(`/api/workspaces/${workspaceId}`);
      const missing = await as(bob).get(
        '/api/workspaces/00000000-0000-4000-8000-000000000000',
      );

      expect(hidden.status).toBe(404);
      expect(hidden.body).toEqual(missing.body);
    });

    it('answers 404, not 500, for an id that is not a UUID', async () => {
      await as(alice).get('/api/workspaces/not-a-uuid').expect(404);
    });
  });

  describe('role permissions', () => {
    it('MEMBER can read but not rename or delete', async () => {
      await addMember(bob, Role.MEMBER);
      const url = `/api/workspaces/${workspaceId}`;

      const res = await as(bob).get(url).expect(200);
      expect(res.body).toMatchObject({ id: workspaceId, role: Role.MEMBER });
      await as(bob).get(`${url}/members`).expect(200);

      await as(bob).patch(url, { name: 'Renamed' }).expect(403);
      await as(bob).delete(url).expect(403);
    });

    it('ADMIN can rename but not delete', async () => {
      await addMember(bob, Role.ADMIN);
      const url = `/api/workspaces/${workspaceId}`;

      const res = await as(bob).patch(url, { name: 'Renamed' }).expect(200);
      expect(res.body).toMatchObject({ name: 'Renamed', role: Role.ADMIN });

      await as(bob).delete(url).expect(403);
    });

    it('OWNER can delete, which also removes the memberships', async () => {
      await addMember(bob, Role.MEMBER);

      await as(alice).delete(`/api/workspaces/${workspaceId}`).expect(204);

      await as(alice).get(`/api/workspaces/${workspaceId}`).expect(404);
      expect(await prisma.membership.count({ where: { workspaceId } })).toBe(
        0,
      );
    });
  });

  describe('GET /workspaces/:workspaceId/members', () => {
    it('lists members with their roles and without password hashes', async () => {
      await addMember(bob, Role.ADMIN);

      const res = await as(bob)
        .get(`/api/workspaces/${workspaceId}/members`)
        .expect(200);
      const members = res.body as {
        role: Role;
        user: Record<string, unknown>;
      }[];

      expect(members.map((m) => [m.user.email, m.role])).toEqual([
        ['alice@example.com', Role.OWNER],
        ['bob@example.com', Role.ADMIN],
      ]);
      for (const m of members) {
        expect(m.user).not.toHaveProperty('passwordHash');
      }
    });
  });
});
