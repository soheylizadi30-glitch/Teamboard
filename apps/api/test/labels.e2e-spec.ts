import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { Role } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { registerUser, TestUser } from './utils/auth';
import { createTestApp, resetDatabase } from './utils/test-app';

interface LabelBody {
  id: string;
  name: string;
  color: string;
  workspaceId: string;
}

interface TaskBody {
  id: string;
  labels: LabelBody[];
}

describe('Labels (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  // Alice owns workspace A; Bob owns workspace B; Carol is a MEMBER of A.
  let alice: TestUser;
  let bob: TestUser;
  let carol: TestUser;
  let workspaceA: string;
  let workspaceB: string;
  let taskA: string;
  let bug: LabelBody; // label of workspace A
  let foreignLabel: LabelBody; // label of workspace B

  const as = (user: TestUser) => {
    const auth = (req: request.Test) =>
      req.set('Authorization', `Bearer ${user.accessToken}`);
    const server = app.getHttpServer();
    return {
      get: (url: string) => auth(request(server).get(url)),
      post: (url: string, body?: object) =>
        auth(request(server).post(url)).send(body),
      put: (url: string) => auth(request(server).put(url)),
      patch: (url: string, body?: object) =>
        auth(request(server).patch(url)).send(body),
      delete: (url: string) => auth(request(server).delete(url)),
    };
  };

  const createLabel = async (
    user: TestUser,
    workspaceId: string,
    body: object,
  ): Promise<LabelBody> =>
    (await as(user).post(`/api/workspaces/${workspaceId}/labels`, body).expect(201))
      .body as LabelBody;

  const taskLabels = async (taskId: string) =>
    ((await as(alice).get(`/api/tasks/${taskId}`).expect(200)).body as TaskBody)
      .labels;

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    alice = await registerUser(app, 'alice@example.com');
    bob = await registerUser(app, 'bob@example.com');
    carol = await registerUser(app, 'carol@example.com');

    workspaceA = (
      (await as(alice).post('/api/workspaces', { name: 'A' }).expect(201))
        .body as { id: string }
    ).id;
    workspaceB = (
      (await as(bob).post('/api/workspaces', { name: 'B' }).expect(201))
        .body as { id: string }
    ).id;
    await prisma.membership.create({
      data: { userId: carol.id, workspaceId: workspaceA, role: Role.MEMBER },
    });

    const projectA = (
      (
        await as(alice)
          .post(`/api/workspaces/${workspaceA}/projects`, { name: 'P' })
          .expect(201)
      ).body as { id: string }
    ).id;
    taskA = (
      (
        await as(alice)
          .post(`/api/projects/${projectA}/tasks`, { title: 'Fix login' })
          .expect(201)
      ).body as { id: string }
    ).id;

    bug = await createLabel(alice, workspaceA, { name: 'bug', color: '#EF4444' });
    foreignLabel = await createLabel(bob, workspaceB, {
      name: 'secret',
      color: '#000000',
    });
  });

  afterAll(async () => {
    await app.close();
  });

  describe('managing labels', () => {
    it('creates a label with a normalized color', () => {
      expect(bug).toMatchObject({
        name: 'bug',
        color: '#ef4444',
        workspaceId: workspaceA,
      });
    });

    it('rejects a duplicate name in the same workspace with 409', async () => {
      await as(alice)
        .post(`/api/workspaces/${workspaceA}/labels`, {
          name: 'bug',
          color: '#22c55e',
        })
        .expect(409);
    });

    it('allows the same name in another workspace', async () => {
      await createLabel(bob, workspaceB, { name: 'bug', color: '#22c55e' });
    });

    it('rejects an invalid color', async () => {
      await as(alice)
        .post(`/api/workspaces/${workspaceA}/labels`, { name: 'x', color: 'red' })
        .expect(400);
    });

    it('lists only the workspace’s labels', async () => {
      const res = await as(carol)
        .get(`/api/workspaces/${workspaceA}/labels`)
        .expect(200);
      expect((res.body as LabelBody[]).map((l) => l.name)).toEqual(['bug']);
    });

    it('renaming to an existing name is a 409', async () => {
      const urgent = await createLabel(alice, workspaceA, {
        name: 'urgent',
        color: '#f97316',
      });
      await as(alice)
        .patch(`/api/labels/${urgent.id}`, { name: 'bug' })
        .expect(409);
    });

    it('MEMBER can read labels but not create, edit or delete them', async () => {
      await as(carol)
        .post(`/api/workspaces/${workspaceA}/labels`, {
          name: 'x',
          color: '#111111',
        })
        .expect(403);
      await as(carol).patch(`/api/labels/${bug.id}`, { name: 'x' }).expect(403);
      await as(carol).delete(`/api/labels/${bug.id}`).expect(403);
    });

    it('another workspace’s label is not found', async () => {
      await as(alice)
        .patch(`/api/labels/${foreignLabel.id}`, { name: 'hacked' })
        .expect(404);
      await as(alice).delete(`/api/labels/${foreignLabel.id}`).expect(404);
    });
  });

  describe('labels on tasks', () => {
    it('a MEMBER attaches and detaches a label', async () => {
      await as(carol).put(`/api/tasks/${taskA}/labels/${bug.id}`).expect(204);
      expect((await taskLabels(taskA)).map((l) => l.name)).toEqual(['bug']);

      await as(carol).delete(`/api/tasks/${taskA}/labels/${bug.id}`).expect(204);
      expect(await taskLabels(taskA)).toEqual([]);
    });

    it('attaching twice and detaching twice are idempotent', async () => {
      const url = `/api/tasks/${taskA}/labels/${bug.id}`;
      await as(carol).put(url).expect(204);
      await as(carol).put(url).expect(204);
      expect(await prisma.taskLabel.count()).toBe(1);

      await as(carol).delete(url).expect(204);
      await as(carol).delete(url).expect(204);
      expect(await prisma.taskLabel.count()).toBe(0);
    });

    it('shows labels on board cards, as plain label objects', async () => {
      await as(alice).put(`/api/tasks/${taskA}/labels/${bug.id}`).expect(204);

      const task = await prisma.task.findUniqueOrThrow({ where: { id: taskA } });
      const board = (
        await as(alice).get(`/api/projects/${task.projectId}/tasks`).expect(200)
      ).body as TaskBody[];

      expect(board[0].labels).toEqual([
        expect.objectContaining({ id: bug.id, name: 'bug', color: '#ef4444' }),
      ]);
    });

    it('a label of another workspace cannot be attached (IDOR) and looks missing', async () => {
      const foreign = await as(alice).put(
        `/api/tasks/${taskA}/labels/${foreignLabel.id}`,
      );
      const missing = await as(alice).put(
        `/api/tasks/${taskA}/labels/00000000-0000-4000-8000-000000000000`,
      );

      expect(foreign.status).toBe(404);
      expect(foreign.body).toEqual(missing.body);
      expect(await prisma.taskLabel.count()).toBe(0);
    });

    it('a malformed label id is a 404, not a 500', async () => {
      await as(alice).put(`/api/tasks/${taskA}/labels/not-a-uuid`).expect(404);
    });

    it('an outsider cannot label the task', async () => {
      await as(bob)
        .put(`/api/tasks/${taskA}/labels/${foreignLabel.id}`)
        .expect(404);
    });

    it('deleting a label removes it from every task', async () => {
      await as(alice).put(`/api/tasks/${taskA}/labels/${bug.id}`).expect(204);
      await as(alice).delete(`/api/labels/${bug.id}`).expect(204);

      expect(await taskLabels(taskA)).toEqual([]);
    });
  });
});
