import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { Role, TaskStatus } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { registerUser, TestUser } from './utils/auth';
import { createTestApp, resetDatabase } from './utils/test-app';

interface TaskBody {
  id: string;
  title: string;
  status: TaskStatus;
  position: number;
  parentId: string | null;
  assigneeId: string | null;
  createdById: string | null;
  dueDate: string | null;
  assignee: Record<string, unknown> | null;
  _count?: { subtasks: number };
  subtasks?: TaskBody[];
}

describe('Tasks (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  // Alice owns workspace A (project A); Bob owns workspace B (project B).
  // Carol and Dave are MEMBERs of workspace A.
  let alice: TestUser;
  let bob: TestUser;
  let carol: TestUser;
  let dave: TestUser;
  let projectA: string;
  let projectB: string;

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

  const createTask = async (
    user: TestUser,
    projectId: string,
    body: object,
  ): Promise<TaskBody> =>
    (await as(user).post(`/api/projects/${projectId}/tasks`, body).expect(201))
      .body as TaskBody;

  const move = (
    user: TestUser,
    taskId: string,
    status: TaskStatus,
    afterTaskId: string | null = null,
  ) => as(user).post(`/api/tasks/${taskId}/move`, { status, afterTaskId });

  /** Titles of the board, column by column, in order. */
  const boardTitles = async (projectId: string) => {
    const tasks = (
      await as(alice).get(`/api/projects/${projectId}/tasks`).expect(200)
    ).body as TaskBody[];
    const columns: Record<string, string[]> = {};
    for (const t of tasks) {
      (columns[t.status] ??= []).push(t.title);
    }
    return columns;
  };

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    alice = await registerUser(app, 'alice@example.com');
    bob = await registerUser(app, 'bob@example.com');
    carol = await registerUser(app, 'carol@example.com');
    dave = await registerUser(app, 'dave@example.com');

    const workspaceA = (
      (await as(alice).post('/api/workspaces', { name: 'A' }).expect(201))
        .body as { id: string }
    ).id;
    const workspaceB = (
      (await as(bob).post('/api/workspaces', { name: 'B' }).expect(201))
        .body as { id: string }
    ).id;
    await prisma.membership.createMany({
      data: [
        { userId: carol.id, workspaceId: workspaceA, role: Role.MEMBER },
        { userId: dave.id, workspaceId: workspaceA, role: Role.MEMBER },
      ],
    });

    projectA = (
      (
        await as(alice)
          .post(`/api/workspaces/${workspaceA}/projects`, { name: 'Project A' })
          .expect(201)
      ).body as { id: string }
    ).id;
    projectB = (
      (
        await as(bob)
          .post(`/api/workspaces/${workspaceB}/projects`, { name: 'Project B' })
          .expect(201)
      ).body as { id: string }
    ).id;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('create and board', () => {
    it('a MEMBER creates a task: TODO by default, creator recorded', async () => {
      const task = await createTask(carol, projectA, { title: '  Write spec ' });

      expect(task).toMatchObject({
        title: 'Write spec',
        status: TaskStatus.TODO,
        createdById: carol.id,
        parentId: null,
      });
    });

    it('appends new tasks to the bottom of their column', async () => {
      await createTask(alice, projectA, { title: 'First' });
      await createTask(alice, projectA, { title: 'Second' });
      await createTask(alice, projectA, {
        title: 'Doing',
        status: TaskStatus.IN_PROGRESS,
      });

      expect(await boardTitles(projectA)).toEqual({
        TODO: ['First', 'Second'],
        IN_PROGRESS: ['Doing'],
      });
    });

    it('stores the due date', async () => {
      const task = await createTask(alice, projectA, {
        title: 'Deadline',
        dueDate: '2027-01-15T17:00:00Z',
      });
      expect(task.dueDate).toBe('2027-01-15T17:00:00.000Z');
    });

    it('rejects an invalid status, due date or empty title', async () => {
      const url = `/api/projects/${projectA}/tasks`;
      await as(alice).post(url, { title: 'x', status: 'BLOCKED' }).expect(400);
      await as(alice).post(url, { title: 'x', dueDate: 'tomorrow' }).expect(400);
      await as(alice).post(url, { title: '' }).expect(400);
    });

    it('rejects a position sent by the client', async () => {
      await as(alice)
        .post(`/api/projects/${projectA}/tasks`, { title: 'x', position: -1 })
        .expect(400);
    });
  });

  describe('IDOR: tasks of another workspace are unreachable', () => {
    it('Alice gets 404 on every route of Bob’s task', async () => {
      const task = await createTask(bob, projectB, { title: 'Secret' });
      const url = `/api/tasks/${task.id}`;

      await as(alice).get(url).expect(404);
      await as(alice).patch(url, { title: 'Hacked' }).expect(404);
      await move(alice, task.id, TaskStatus.DONE).expect(404);
      await as(alice).delete(url).expect(404);

      const stored = await prisma.task.findUniqueOrThrow({
        where: { id: task.id },
      });
      expect(stored).toMatchObject({ title: 'Secret', status: TaskStatus.TODO });
    });

    it('Alice cannot create or list tasks in Bob’s project', async () => {
      await as(alice)
        .post(`/api/projects/${projectB}/tasks`, { title: 'Intruder' })
        .expect(404);
      await as(alice).get(`/api/projects/${projectB}/tasks`).expect(404);
    });
  });

  describe('assignee', () => {
    it('can be a member of the workspace, and null unassigns', async () => {
      const task = await createTask(alice, projectA, {
        title: 'Review',
        assigneeId: carol.id,
      });
      expect(task.assignee).toMatchObject({ email: carol.email });
      expect(task.assignee).not.toHaveProperty('passwordHash');

      const res = await as(alice)
        .patch(`/api/tasks/${task.id}`, { assigneeId: null })
        .expect(200);
      expect((res.body as TaskBody).assigneeId).toBeNull();
    });

    it('cannot be someone outside the workspace', async () => {
      await as(alice)
        .post(`/api/projects/${projectA}/tasks`, {
          title: 'Review',
          assigneeId: bob.id,
        })
        .expect(400);

      const task = await createTask(alice, projectA, { title: 'Review' });
      await as(alice)
        .patch(`/api/tasks/${task.id}`, { assigneeId: bob.id })
        .expect(400);
    });
  });

  describe('subtasks', () => {
    it('are listed under their parent, not on the board', async () => {
      const parent = await createTask(alice, projectA, { title: 'Release' });
      await createTask(alice, projectA, {
        title: 'Changelog',
        parentId: parent.id,
      });

      expect(await boardTitles(projectA)).toEqual({ TODO: ['Release'] });

      const board = (await as(alice).get(`/api/projects/${projectA}/tasks`))
        .body as TaskBody[];
      expect(board[0]._count).toEqual({ subtasks: 1 });

      const detail = (await as(alice).get(`/api/tasks/${parent.id}`).expect(200))
        .body as TaskBody;
      expect(detail.subtasks?.map((s) => s.title)).toEqual(['Changelog']);
    });

    it('must have a parent in the same project', async () => {
      const foreign = await createTask(bob, projectB, { title: 'Bob task' });

      await as(alice)
        .post(`/api/projects/${projectA}/tasks`, {
          title: 'Sneaky',
          parentId: foreign.id,
        })
        .expect(400);
    });

    it('cannot be nested more than one level', async () => {
      const parent = await createTask(alice, projectA, { title: 'Parent' });
      const child = await createTask(alice, projectA, {
        title: 'Child',
        parentId: parent.id,
      });

      await as(alice)
        .post(`/api/projects/${projectA}/tasks`, {
          title: 'Grandchild',
          parentId: child.id,
        })
        .expect(400);
    });

    it('are deleted with their parent', async () => {
      const parent = await createTask(alice, projectA, { title: 'Parent' });
      const child = await createTask(alice, projectA, {
        title: 'Child',
        parentId: parent.id,
      });

      await as(alice).delete(`/api/tasks/${parent.id}`).expect(204);
      expect(await prisma.task.count({ where: { id: child.id } })).toBe(0);
    });
  });

  describe('POST /tasks/:taskId/move (drag & drop)', () => {
    let a: TaskBody;
    let b: TaskBody;
    let c: TaskBody;

    beforeEach(async () => {
      a = await createTask(alice, projectA, { title: 'A' });
      b = await createTask(alice, projectA, { title: 'B' });
      c = await createTask(alice, projectA, { title: 'C' });
    });

    it('moves a card to the top of its column', async () => {
      await move(carol, c.id, TaskStatus.TODO, null).expect(200);
      expect(await boardTitles(projectA)).toEqual({ TODO: ['C', 'A', 'B'] });
    });

    it('moves a card between two others', async () => {
      await move(carol, c.id, TaskStatus.TODO, a.id).expect(200);
      expect(await boardTitles(projectA)).toEqual({ TODO: ['A', 'C', 'B'] });
    });

    it('moves a card to another column, after a given card', async () => {
      await move(carol, a.id, TaskStatus.DONE).expect(200);
      await move(carol, b.id, TaskStatus.DONE, a.id).expect(200);

      expect(await boardTitles(projectA)).toEqual({
        TODO: ['C'],
        DONE: ['A', 'B'],
      });
    });

    it('only updates the moved card', async () => {
      const before = await prisma.task.findMany({ orderBy: { title: 'asc' } });
      await move(carol, c.id, TaskStatus.TODO, a.id).expect(200);
      const after = await prisma.task.findMany({ orderBy: { title: 'asc' } });

      const changed = after.filter(
        (t, i) => t.position !== before[i].position,
      );
      expect(changed.map((t) => t.title)).toEqual(['C']);
    });

    it('renumbers the column when the gap between neighbours gets too small', async () => {
      // Squeeze A and B almost together.
      await prisma.task.update({ where: { id: a.id }, data: { position: 1 } });
      await prisma.task.update({
        where: { id: b.id },
        data: { position: 1 + 1e-9 },
      });

      await move(carol, c.id, TaskStatus.TODO, a.id).expect(200);

      expect(await boardTitles(projectA)).toEqual({ TODO: ['A', 'C', 'B'] });
      const positions = (
        await prisma.task.findMany({ orderBy: { position: 'asc' } })
      ).map((t) => t.position);
      expect(new Set(positions).size).toBe(3);
      expect(positions[1] - positions[0]).toBeGreaterThan(1);
    });

    it('rejects a neighbour that is not in the target column', async () => {
      // a is in TODO, not DONE.
      await move(carol, b.id, TaskStatus.DONE, a.id).expect(400);
    });

    it('rejects a neighbour from another project', async () => {
      const foreign = await createTask(bob, projectB, { title: 'Bob task' });
      await move(alice, a.id, TaskStatus.TODO, foreign.id).expect(400);
    });

    it('rejects placing a card after itself', async () => {
      await move(carol, a.id, TaskStatus.TODO, a.id).expect(400);
    });

    it('cannot change status through PATCH', async () => {
      await as(carol)
        .patch(`/api/tasks/${a.id}`, { status: TaskStatus.DONE })
        .expect(400);
    });
  });

  describe('DELETE /tasks/:taskId', () => {
    it('a MEMBER can delete a task they created', async () => {
      const task = await createTask(carol, projectA, { title: 'Mine' });
      await as(carol).delete(`/api/tasks/${task.id}`).expect(204);
    });

    it('a MEMBER cannot delete someone else’s task', async () => {
      const task = await createTask(dave, projectA, { title: 'Dave’s' });
      await as(carol).delete(`/api/tasks/${task.id}`).expect(403);
      expect(await prisma.task.count({ where: { id: task.id } })).toBe(1);
    });

    it('an ADMIN or OWNER can delete any task', async () => {
      const task = await createTask(dave, projectA, { title: 'Dave’s' });
      await as(alice).delete(`/api/tasks/${task.id}`).expect(204);
    });
  });
});
