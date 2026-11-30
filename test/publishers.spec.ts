import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { Prisma } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { ConfigService } from '@nestjs/config';

// Use the real module graph, guard, repositories, routing, and validation with mocked DB access.
describe('Publisher endpoints and game relations', () => {
  let app: INestApplication;
  let baseUrl: string;
  const publisher = { id: 1, name: 'Publisher', founded_year: 2000, bio: null };
  const game = { review_count: 0, average_rating: null, id: 10, title: 'Game', publisher_id: 1 };
  const prisma = {
  review: { groupBy: jest.fn().mockResolvedValue([]) },
    publisher: {
      count: jest.fn(), findMany: jest.fn(), findUnique: jest.fn(),
      create: jest.fn(), update: jest.fn(), delete: jest.fn(),
    },
    game: {
      count: jest.fn(), findMany: jest.fn(), findUnique: jest.fn(),
      create: jest.fn(), update: jest.fn(),
    },
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService).useValue(prisma)
      .overrideProvider(ConfigService).useValue({
        get: (key: string) => key === 'INTERNAL_API_SECRET' ? 'test-internal-secret' : undefined,
      })
      .compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({
      transform: true, whitelist: true, forbidNonWhitelisted: true,
    }));
    await app.listen(0, '127.0.0.1');
    baseUrl = `${await app.getUrl()}/api/v1`;
  });

  beforeEach(() => {
    jest.resetAllMocks();
  prisma.review.groupBy.mockResolvedValue([]);
    prisma.publisher.count.mockResolvedValue(1);
    prisma.publisher.findMany.mockResolvedValue([publisher]);
    prisma.publisher.findUnique.mockResolvedValue(publisher);
    prisma.publisher.create.mockResolvedValue(publisher);
    prisma.publisher.update.mockResolvedValue(publisher);
    prisma.publisher.delete.mockResolvedValue(publisher);
    prisma.game.count.mockResolvedValue(1);
    prisma.game.findMany.mockResolvedValue([game]);
    prisma.game.findUnique.mockResolvedValue(game);
    prisma.game.create.mockResolvedValue(game);
    prisma.game.update.mockResolvedValue(game);
  });

  afterAll(async () => { await app?.close(); });

  // Catalog writes are admin-only; reads ignore identity.
  const adminIdentity = { 'user-id': '1', role: 'ADMIN' };
  const request = (path: string, method = 'GET', body?: unknown) => fetch(`${baseUrl}${path}`, {
    method, headers: { 'content-type': 'application/json', 'x-secret-gr8': 'test-internal-secret', ...adminIdentity },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  it('requires the gateway secret', async () => {
    expect((await fetch(`${baseUrl}/publishers`)).status).toBe(401);
  });

  it('registers all publisher CRUD routes and paginates the collection', async () => {
    const list = await request('/publishers?page=2&limit=5');
    expect(list.status).toBe(200);
    expect(await list.json()).toEqual({ total: 1, page: 2, limit: 5, data: [publisher] });
    expect(prisma.publisher.findMany).toHaveBeenCalledWith({ skip: 5, take: 5, orderBy: { name: 'asc' } });
    expect((await request('/publishers/1')).status).toBe(200);
    expect((await request('/publishers', 'POST', { name: 'Publisher' })).status).toBe(201);
    expect((await request('/publishers/1', 'POST', { bio: null })).status).toBe(201);
    expect((await request('/publishers/1', 'DELETE')).status).toBe(200);
  });

  it.each([
    ['POST', '/publishers', {}],
    ['POST', '/publishers', { name: '' }],
    ['POST', '/publishers', { name: 'Publisher', founded_year: 1 }],
    ['POST', '/publishers', { name: 'Publisher', bio: 'x'.repeat(501) }],
    ['POST', '/publishers', { name: 'Publisher', games: { deleteMany: {} } }],
    ['POST', '/publishers/1', { name: null }],
    ['GET', '/publishers/invalid', undefined],
    ['GET', '/publishers?page=0', undefined],
    ['GET', '/publishers/1/games?limit=101', undefined],
  ])('rejects invalid input: %s %s %j', async (method, path, body) => {
    expect((await request(path, method, body)).status).toBe(400);
    expect(prisma.publisher.create).not.toHaveBeenCalled();
    expect(prisma.publisher.update).not.toHaveBeenCalled();
  });

  it('returns 404 for absent publishers, including the games route', async () => {
    prisma.publisher.findUnique.mockResolvedValue(null);
    for (const [path, method] of [
      ['/publishers/99', 'GET'], ['/publishers/99/games', 'GET'],
      ['/publishers/99', 'POST'], ['/publishers/99', 'DELETE'],
    ]) {
      expect((await request(path, method, method === 'POST' ? {} : undefined)).status).toBe(404);
    }
    expect(prisma.game.findMany).not.toHaveBeenCalled();
  });

  it('returns 409 for duplicate names on creation and update', async () => {
    const duplicate = new Prisma.PrismaClientKnownRequestError('Duplicate', {
      code: 'P2002', clientVersion: '7.8.0',
    });
    prisma.publisher.create.mockRejectedValue(duplicate);
    prisma.publisher.update.mockRejectedValue(duplicate);
    expect((await request('/publishers', 'POST', { name: publisher.name })).status).toBe(409);
    expect((await request('/publishers/1', 'POST', { name: publisher.name })).status).toBe(409);
  });

  it('filters both game data and pagination totals by publisher', async () => {
    const response = await request('/publishers/1/games?page=2&limit=3');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ total: 1, page: 2, limit: 3, data: [game] });
    expect(prisma.game.count).toHaveBeenCalledWith({ where: { AND: [{ publisher_id: 1 }] } });
    expect(prisma.game.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { AND: [{ publisher_id: 1 }] }, skip: 3, take: 3,
      include: expect.objectContaining({ publisher: { select: { id: true, name: true } } }),
    }));
  });

  it('connects a publisher on game creation and reassignment', async () => {
    expect((await request('/games', 'POST', { title: 'Game', publisher_id: 1 })).status).toBe(201);
    expect(prisma.game.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ publisher: { connect: { id: 1 } } }),
    }));
    expect((await request('/games/10', 'POST', { publisher_id: 1 })).status).toBe(201);
    expect(prisma.game.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ publisher: { connect: { id: 1 } } }),
    }));
  });

  it('disconnects on null and preserves the relation when omitted', async () => {
    expect((await request('/games/10', 'POST', { publisher_id: null })).status).toBe(201);
    expect(prisma.game.update).toHaveBeenLastCalledWith(expect.objectContaining({
      data: expect.objectContaining({ publisher: { disconnect: true } }),
    }));
    expect((await request('/games/10', 'POST', { title: 'New title' })).status).toBe(201);
    expect(prisma.game.update).toHaveBeenLastCalledWith(expect.objectContaining({
      data: expect.objectContaining({ publisher: undefined }),
    }));
  });

  it.each([0, -1, 1.5, '1'])('rejects invalid publisher_id %j', async (publisher_id) => {
    expect((await request('/games', 'POST', { title: 'Game', publisher_id })).status).toBe(400);
    expect((await request('/games/10', 'POST', { publisher_id })).status).toBe(400);
    expect(prisma.game.create).not.toHaveBeenCalled();
    expect(prisma.game.update).not.toHaveBeenCalled();
  });

  it('returns 404 when linking a nonexistent publisher', async () => {
    prisma.publisher.findUnique.mockResolvedValue(null);
    expect((await request('/games', 'POST', { title: 'Game', publisher_id: 99 })).status).toBe(404);
    expect((await request('/games/10', 'POST', { publisher_id: 99 })).status).toBe(404);
    expect(prisma.game.create).not.toHaveBeenCalled();
    expect(prisma.game.update).not.toHaveBeenCalled();
  });
});
