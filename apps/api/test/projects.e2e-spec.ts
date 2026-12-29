import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { Role } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { registerUser, TestUser } from './utils/auth';
import { createTestApp, resetDatabase } from './utils/test-app';

interface ProjectBody {
  id: string;
  name: string;
  description: string | null;
  workspaceId: string;
}

const MISSING_ID = '00000000-0000-4000-8000-000000000000';

describe('Projects (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  // Two separate tenants: Alice owns workspace A, Bob owns workspace B.
  let alice: TestUser;
  let bob: TestUser;
  let carol: TestUser; // added to workspace A by individual tests
  let workspaceA: string;
  let workspaceB: string;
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

  const createWorkspace = async (owner: TestUser, name: string) =>
    ((await as(owner).post('/api/workspaces', { name }).expect(201)).body as {
      id: string;
    }).id;

  const createProject = async (
    owner: TestUser,
    workspaceId: string,
    name: string,
  ) =>
    ((
      await as(owner)
        .post(`/api/workspaces/${workspaceId}/projects`, { name })
        .expect(201)
    ).body as ProjectBody).id;

  const addToWorkspaceA = (user: TestUser, role: Role) =>
    prisma.membership.create({
      data: { userId: user.id, workspaceId: workspaceA, role },
    });

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    alice = await registerUser(app, 'alice@example.com');
    bob = await registerUser(app, 'bob@example.com');
    carol = await registerUser(app, 'carol@example.com');

    workspaceA = await createWorkspace(alice, 'Workspace A');
    workspaceB = await createWorkspace(bob, 'Workspace B');
    projectA = await createProject(alice, workspaceA, 'Project A');
    projectB = await createProject(bob, workspaceB, 'Project B');
  });

  afterAll(async () => {
    await app.close();
  });

  describe('create and list', () => {
    it('creates a project in the workspace from the URL', async () => {
      const res = await as(alice)
        .post(`/api/workspaces/${workspaceA}/projects`, {
          name: '  Website  ',
          description: 'Marketing site',
        })
        .expect(201);

      expect(res.body).toMatchObject({
        name: 'Website',
        description: 'Marketing site',
        workspaceId: workspaceA,
      });
    });

    it('lists only the projects of that workspace', async () => {
      const res = await as(alice)
        .get(`/api/workspaces/${workspaceA}/projects`)
        .expect(200);

      expect((res.body as ProjectBody[]).map((p) => p.name)).toEqual([
        'Project A',
      ]);
    });

    it('rejects a workspaceId in the body (mass assignment)', async () => {
      await as(alice)
        .post(`/api/workspaces/${workspaceA}/projects`, {
          name: 'Sneaky',
          workspaceId: workspaceB,
        })
        .expect(400);
    });

    it('rejects an empty name', async () => {
      await as(alice)
        .post(`/api/workspaces/${workspaceA}/projects`, { name: '' })
        .expect(400);
    });
  });

  describe('IDOR: a project of another workspace is unreachable', () => {
    it('Alice gets 404 on every route of Bob’s project', async () => {
      const url = `/api/projects/${projectB}`;
      await as(alice).get(url).expect(404);
      await as(alice).patch(url, { name: 'Hacked' }).expect(404);
      await as(alice).delete(url).expect(404);

      const project = await prisma.project.findUniqueOrThrow({
        where: { id: projectB },
      });
      expect(project.name).toBe('Project B');
    });

    it('Alice cannot create or list projects in Bob’s workspace', async () => {
      await as(alice)
        .post(`/api/workspaces/${workspaceB}/projects`, { name: 'Intruder' })
        .expect(404);
      await as(alice).get(`/api/workspaces/${workspaceB}/projects`).expect(404);
    });

    it('a hidden project looks exactly like a missing one', async () => {
      const hidden = await as(alice).get(`/api/projects/${projectB}`);
      const missing = await as(alice).get(`/api/projects/${MISSING_ID}`);

      expect(hidden.status).toBe(404);
      expect(hidden.body).toEqual(missing.body);
    });

    it('answers 404, not 500, for an id that is not a UUID', async () => {
      await as(alice).get('/api/projects/not-a-uuid').expect(404);
    });
  });

  describe('role permissions', () => {
    it('MEMBER can read projects but not create, edit or delete them', async () => {
      await addToWorkspaceA(carol, Role.MEMBER);

      await as(carol).get(`/api/workspaces/${workspaceA}/projects`).expect(200);
      await as(carol).get(`/api/projects/${projectA}`).expect(200);

      await as(carol)
        .post(`/api/workspaces/${workspaceA}/projects`, { name: 'Nope' })
        .expect(403);
      await as(carol)
        .patch(`/api/projects/${projectA}`, { name: 'Nope' })
        .expect(403);
      await as(carol).delete(`/api/projects/${projectA}`).expect(403);
    });

    it('ADMIN can create, edit and delete projects', async () => {
      await addToWorkspaceA(carol, Role.ADMIN);

      const created = await createProject(carol, workspaceA, 'By Carol');
      await as(carol)
        .patch(`/api/projects/${created}`, { name: 'Renamed' })
        .expect(200);
      await as(carol).delete(`/api/projects/${created}`).expect(204);

      await as(carol).get(`/api/projects/${created}`).expect(404);
    });
  });

  describe('PATCH /projects/:projectId', () => {
    it('changes only the fields that are sent, and null clears the description', async () => {
      await as(alice)
        .patch(`/api/projects/${projectA}`, { description: 'First version' })
        .expect(200);

      const renamed = await as(alice)
        .patch(`/api/projects/${projectA}`, { name: 'Renamed' })
        .expect(200);
      expect(renamed.body).toMatchObject({
        name: 'Renamed',
        description: 'First version',
      });

      const cleared = await as(alice)
        .patch(`/api/projects/${projectA}`, { description: null })
        .expect(200);
      expect(cleared.body).toMatchObject({
        name: 'Renamed',
        description: null,
      });
    });

    it('rejects a null name', async () => {
      await as(alice)
        .patch(`/api/projects/${projectA}`, { name: null })
        .expect(400);
    });
  });

  it('deleting a workspace deletes its projects', async () => {
    await as(alice).delete(`/api/workspaces/${workspaceA}`).expect(204);

    expect(await prisma.project.count({ where: { id: projectA } })).toBe(0);
    expect(await prisma.project.count({ where: { id: projectB } })).toBe(1);
  });
});
