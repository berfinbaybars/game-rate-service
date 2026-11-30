import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { Prisma } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { ConfigService } from '@nestjs/config';

// Use the real module graph, guard, repositories, routing, and validation with mocked DB access.
describe('Genre endpoints and game relations', () => {
	let app: INestApplication;
	let baseUrl: string;
	const genre = { id: 1, name: 'Genre', description: null };
	const game = { review_count: 0, average_rating: null, id: 10, title: 'Game', genre_id: 1 };
	const prisma = {
	review: { groupBy: jest.fn().mockResolvedValue([]) },
		genre: {
			count: jest.fn(),
			findMany: jest.fn(),
			findUnique: jest.fn(),
			create: jest.fn(),
			update: jest.fn(),
			delete: jest.fn(),
		},
		game: {
			count: jest.fn(),
			findMany: jest.fn(),
			findUnique: jest.fn(),
			create: jest.fn(),
			update: jest.fn(),
		},
	};

	beforeAll(async () => {
		const module = await Test.createTestingModule({ imports: [AppModule] })
			.overrideProvider(PrismaService)
			.useValue(prisma)
			.overrideProvider(ConfigService)
			.useValue({
				get: (key: string) =>
					key === 'INTERNAL_API_SECRET' ? 'test-internal-secret' : undefined,
			})
			.compile();
		app = module.createNestApplication();
		app.setGlobalPrefix('api/v1');
		app.useGlobalPipes(
			new ValidationPipe({
				transform: true,
				whitelist: true,
				forbidNonWhitelisted: true,
			}),
		);
		await app.listen(0, '127.0.0.1');
		baseUrl = `${await app.getUrl()}/api/v1`;
	});

	beforeEach(() => {
		jest.resetAllMocks();
	prisma.review.groupBy.mockResolvedValue([]);
		prisma.genre.count.mockResolvedValue(1);
		prisma.genre.findMany.mockResolvedValue([genre]);
		prisma.genre.findUnique.mockResolvedValue(genre);
		prisma.genre.create.mockResolvedValue(genre);
		prisma.genre.update.mockResolvedValue(genre);
		prisma.genre.delete.mockResolvedValue(genre);
		prisma.game.count.mockResolvedValue(1);
		prisma.game.findMany.mockResolvedValue([game]);
		prisma.game.findUnique.mockResolvedValue(game);
		prisma.game.create.mockResolvedValue(game);
		prisma.game.update.mockResolvedValue(game);
	});

	afterAll(async () => {
		await app?.close();
	});

	// Catalog writes are admin-only; reads ignore identity.
	const adminIdentity = { 'user-id': '1', role: 'ADMIN' };
	const request = (path: string, method = 'GET', body?: unknown) =>
		fetch(`${baseUrl}${path}`, {
			method,
			headers: {
				'content-type': 'application/json',
				'x-secret-gr8': 'test-internal-secret', ...adminIdentity,
			},
			body: body === undefined ? undefined : JSON.stringify(body),
		});

	it('requires the gateway secret', async () => {
		expect((await fetch(`${baseUrl}/genres`)).status).toBe(401);
	});

	it('registers all genre CRUD routes and paginates the collection', async () => {
		const list = await request('/genres?page=2&limit=5');
		expect(list.status).toBe(200);
		expect(await list.json()).toEqual({
			total: 1,
			page: 2,
			limit: 5,
			data: [genre],
		});
		expect(prisma.genre.findMany).toHaveBeenCalledWith({
			skip: 5,
			take: 5,
			orderBy: { name: 'asc' },
		});
		expect((await request('/genres/1')).status).toBe(200);
		expect((await request('/genres', 'POST', { name: 'Genre' })).status).toBe(
			201,
		);
		expect(
			(await request('/genres/1', 'POST', { description: null })).status,
		).toBe(201);
		expect((await request('/genres/1', 'DELETE')).status).toBe(200);
	});

	it.each([
		['POST', '/genres', {}],
		['POST', '/genres', { name: '   ' }],
		['POST', '/genres', { name: 'Genre', unexpected: true }],
		['POST', '/genres', { name: 'x'.repeat(101) }],
		['POST', '/genres', { name: 'Genre', games: { deleteMany: {} } }],
		['POST', '/genres/1', { name: null }],
		['GET', '/genres/invalid', undefined],
		['GET', '/genres?page=0', undefined],
		['GET', '/genres/1/games?limit=101', undefined],
	])('rejects invalid input: %s %s %j', async (method, path, body) => {
		expect((await request(path, method, body)).status).toBe(400);
		expect(prisma.genre.create).not.toHaveBeenCalled();
		expect(prisma.genre.update).not.toHaveBeenCalled();
	});

	it('returns 404 for absent genres, including the games route', async () => {
		prisma.genre.findUnique.mockResolvedValue(null);
		for (const [path, method] of [
			['/genres/99', 'GET'],
			['/genres/99/games', 'GET'],
			['/genres/99', 'POST'],
			['/genres/99', 'DELETE'],
		]) {
			expect(
				(await request(path, method, method === 'POST' ? {} : undefined))
					.status,
			).toBe(404);
		}
		expect(prisma.game.findMany).not.toHaveBeenCalled();
	});

	it('returns 409 for duplicate names on creation and update', async () => {
		const duplicate = new Prisma.PrismaClientKnownRequestError('Duplicate', {
			code: 'P2002',
			clientVersion: '7.8.0',
		});
		prisma.genre.create.mockRejectedValue(duplicate);
		prisma.genre.update.mockRejectedValue(duplicate);
		expect(
			(await request('/genres', 'POST', { name: genre.name })).status,
		).toBe(409);
		expect(
			(await request('/genres/1', 'POST', { name: genre.name })).status,
		).toBe(409);
	});

	it('filters both game data and pagination totals by genre', async () => {
		const response = await request('/genres/1/games?page=2&limit=3');
		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({
			total: 1,
			page: 2,
			limit: 3,
			data: [game],
		});
		expect(prisma.game.count).toHaveBeenCalledWith({
			where: { AND: [{ genres: { some: { genre_id: 1 } } }] },
		});
		expect(prisma.game.findMany).toHaveBeenCalledWith(
			expect.objectContaining({
				where: { AND: [{ genres: { some: { genre_id: 1 } } }] },
				skip: 3,
				take: 3,
				include: expect.objectContaining({ genres: expect.any(Object) }),
			}),
		);
	});
});
