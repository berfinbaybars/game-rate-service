import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { Prisma } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { ConfigService } from '@nestjs/config';

// Use the real module graph, guard, repositories, routing, and validation with mocked DB access.
describe('Platform endpoints and game relations', () => {
	let app: INestApplication;
	let baseUrl: string;
	const platform = {
		id: 1,
		name: 'Platform',
		manufacturer: null,
		release_year: null,
		platform_type: null,
	};
	const game = { review_count: 0, average_rating: null, id: 10, title: 'Game', platform_id: 1 };
	const prisma = {
	review: { groupBy: jest.fn().mockResolvedValue([]) },
		platform: {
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
		prisma.platform.count.mockResolvedValue(1);
		prisma.platform.findMany.mockResolvedValue([platform]);
		prisma.platform.findUnique.mockResolvedValue(platform);
		prisma.platform.create.mockResolvedValue(platform);
		prisma.platform.update.mockResolvedValue(platform);
		prisma.platform.delete.mockResolvedValue(platform);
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
		expect((await fetch(`${baseUrl}/platforms`)).status).toBe(401);
	});

	it('registers all platform CRUD routes and paginates the collection', async () => {
		const list = await request('/platforms?page=2&limit=5');
		expect(list.status).toBe(200);
		expect(await list.json()).toEqual({
			total: 1,
			page: 2,
			limit: 5,
			data: [platform],
		});
		expect(prisma.platform.findMany).toHaveBeenCalledWith({
			skip: 5,
			take: 5,
			orderBy: { name: 'asc' },
		});
		expect((await request('/platforms/1')).status).toBe(200);
		expect(
			(await request('/platforms', 'POST', { name: 'Platform' })).status,
		).toBe(201);
		expect(
			(await request('/platforms/1', 'POST', { manufacturer: null })).status,
		).toBe(201);
		expect((await request('/platforms/1', 'DELETE')).status).toBe(200);
	});

	it.each([
		['POST', '/platforms', {}],
		['POST', '/platforms', { name: 'PC', manufacturer: 'x'.repeat(101) }],
		['POST', '/platforms', { name: 'PC', release_year: 1799 }],
		['POST', '/platforms', { name: 'PC', release_year: 10000 }],
		['POST', '/platforms', { name: 'PC', release_year: 2000.5 }],
		['POST', '/platforms', { name: 'PC', platform_type: 'x'.repeat(51) }],
		['POST', '/platforms', { name: '   ' }],
		['POST', '/platforms', { name: 'Platform', unexpected: true }],
		['POST', '/platforms', { name: 'x'.repeat(101) }],
		['POST', '/platforms', { name: 'Platform', games: { deleteMany: {} } }],
		['POST', '/platforms/1', { name: null }],
		['GET', '/platforms/invalid', undefined],
		['GET', '/platforms?page=0', undefined],
		['GET', '/platforms/1/games?limit=101', undefined],
	])('rejects invalid input: %s %s %j', async (method, path, body) => {
		expect((await request(path, method, body)).status).toBe(400);
		expect(prisma.platform.create).not.toHaveBeenCalled();
		expect(prisma.platform.update).not.toHaveBeenCalled();
	});

	it('returns 404 for absent platforms, including the games route', async () => {
		prisma.platform.findUnique.mockResolvedValue(null);
		for (const [path, method] of [
			['/platforms/99', 'GET'],
			['/platforms/99/games', 'GET'],
			['/platforms/99', 'POST'],
			['/platforms/99', 'DELETE'],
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
		prisma.platform.create.mockRejectedValue(duplicate);
		prisma.platform.update.mockRejectedValue(duplicate);
		expect(
			(await request('/platforms', 'POST', { name: platform.name })).status,
		).toBe(409);
		expect(
			(await request('/platforms/1', 'POST', { name: platform.name })).status,
		).toBe(409);
	});

	it('filters both game data and pagination totals by platform', async () => {
		const response = await request('/platforms/1/games?page=2&limit=3');
		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({
			total: 1,
			page: 2,
			limit: 3,
			data: [game],
		});
		expect(prisma.game.count).toHaveBeenCalledWith({
			where: { AND: [{ platforms: { some: { platform_id: 1 } } }] },
		});
		expect(prisma.game.findMany).toHaveBeenCalledWith(
			expect.objectContaining({
				where: { AND: [{ platforms: { some: { platform_id: 1 } } }] },
				skip: 3,
				take: 3,
				include: expect.objectContaining({ platforms: expect.any(Object) }),
			}),
		);
	});
});
