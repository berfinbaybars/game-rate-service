import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { Prisma } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { ConfigService } from '@nestjs/config';

// Use the real module graph, guard, repositories, routing, and validation with mocked DB access.
describe('Game genre and platform assignments', () => {
	let app: INestApplication;
	let baseUrl: string;
	const publisher = { id: 1, name: 'Publisher', founded_year: 2000, bio: null };
	const game = { review_count: 0, average_rating: null, id: 10, title: 'Game', publisher_id: 1 };
	const tx: any = {};
	const prisma = {
	review: { groupBy: jest.fn().mockResolvedValue([]) },
		$transaction: jest.fn(),
		genre: { findUnique: jest.fn() },
		platform: { findUnique: jest.fn() },
		gameGenre: { deleteMany: jest.fn() },
		gamePlatform: { deleteMany: jest.fn() },
		publisher: {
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
		Object.assign(tx, prisma);
		prisma.$transaction.mockImplementation(async (work) => work(tx));
		prisma.genre.findUnique.mockResolvedValue({ id: 1, name: 'RPG' });
		prisma.platform.findUnique.mockResolvedValue({ id: 2, name: 'PC' });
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

	it('creates assignments with metadata in the game write', async () => {
		const response = await request('/games', 'POST', {
			title: 'Game',
			genres: [{ genre_id: 1, is_primary: true }],
			platforms: [{ platform_id: 2, release_date: '2026-10-01' }],
		});
		expect(response.status).toBe(201);
		expect(prisma.game.create).toHaveBeenCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({
					genres: {
						create: [{ genre: { connect: { id: 1 } }, is_primary: true }],
					},
					platforms: {
						create: [
							{
								platform: { connect: { id: 2 } },
								release_date: new Date('2026-10-01'),
							},
						],
					},
				}),
			}),
		);
	});

	it('replaces assignments in a transaction and clears on empty arrays', async () => {
		expect(
			(await request('/games/10', 'POST', { genres: [{ genre_id: 1 }] }))
				.status,
		).toBe(201);
		expect(prisma.$transaction).toHaveBeenCalledTimes(1);
		expect(prisma.gameGenre.deleteMany).toHaveBeenCalledWith({
			where: { game_id: 10 },
		});
		expect(prisma.gamePlatform.deleteMany).not.toHaveBeenCalled();
		expect(prisma.game.update).toHaveBeenLastCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({
					genres: {
						create: [{ genre: { connect: { id: 1 } }, is_primary: false }],
					},
					platforms: undefined,
				}),
			}),
		);
		expect(
			(await request('/games/10', 'POST', { genres: [], platforms: [] }))
				.status,
		).toBe(201);
		expect(prisma.gamePlatform.deleteMany).toHaveBeenCalledWith({
			where: { game_id: 10 },
		});
		expect(prisma.game.update).toHaveBeenLastCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({
					genres: { create: [] },
					platforms: { create: [] },
				}),
			}),
		);
	});

	it('preserves omitted assignments without starting a replacement transaction', async () => {
		expect(
			(await request('/games/10', 'POST', { title: 'Renamed' })).status,
		).toBe(201);
		expect(prisma.$transaction).not.toHaveBeenCalled();
		expect(prisma.gameGenre.deleteMany).not.toHaveBeenCalled();
		expect(prisma.gamePlatform.deleteMany).not.toHaveBeenCalled();
	});

	it.each([
		{ genres: null },
		{ platforms: null },
		{ genres: [null] },
		{ genres: [{ genre_id: '1' }] },
		{ platforms: [{ platform_id: -1 }] },
		{ genres: [{ genre_id: 1 }, { genre_id: 1 }] },
		{ platforms: [{ platform_id: 2 }, { platform_id: 2 }] },
		{
			genres: [
				{ genre_id: 1, is_primary: true },
				{ genre_id: 2, is_primary: true },
			],
		},
		{ platforms: [{ platform_id: 2, release_date: '2026-02-30' }] },
		{ genres: [{ genre_id: 1, injected: true }] },
	])('rejects invalid assignments %j before writes', async (body) => {
		expect((await request('/games/10', 'POST', body)).status).toBe(400);
		expect(prisma.game.update).not.toHaveBeenCalled();
		expect(prisma.$transaction).not.toHaveBeenCalled();
	});

	it.each(['genre', 'platform'] as const)(
		'returns 404 for missing %s references',
		async (kind) => {
			prisma[kind].findUnique.mockResolvedValue(null);
			const body =
				kind === 'genre'
					? { genres: [{ genre_id: 99 }] }
					: { platforms: [{ platform_id: 99 }] };
			expect((await request('/games/10', 'POST', body)).status).toBe(404);
			expect(prisma.game.update).not.toHaveBeenCalled();
		},
	);

	it('returns a conflict for a concurrent database assignment violation', async () => {
		prisma.$transaction.mockRejectedValue(
			new Prisma.PrismaClientKnownRequestError('Duplicate primary', {
				code: 'P2002',
				clientVersion: '7.8.0',
			}),
		);
		expect(
			(await request('/games/10', 'POST', { genres: [{ genre_id: 1 }] }))
				.status,
		).toBe(409);
	});
});
