import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { Prisma } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { PasswordHasher } from '../src/security/password-hasher.service';

// Real module graph, guards and validation with mocked DB access.
describe('Roles, ownership and account rules', () => {
	let app: INestApplication;
	let baseUrl: string;
	let passwordHash: string;
	const user = {
		id: 2,
		username: 'player',
		email: 'player@example.com',
		bio: null,
		avatar_url: null,
		role: 'USER',
		token_version: 0,
	};
	const game = { id: 10, title: 'Game', review_count: 0, average_rating: null };
	const prisma = {
		review: { groupBy: jest.fn() },
		developer: { findUnique: jest.fn() },
		publisher: { findUnique: jest.fn() },
		game: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn(), delete: jest.fn() },
		genre: { create: jest.fn() },
		user: {
			findUnique: jest.fn(),
			findFirst: jest.fn(),
			findMany: jest.fn(),
			count: jest.fn(),
			create: jest.fn(),
			update: jest.fn(),
			delete: jest.fn(),
		},
	};

	beforeAll(async () => {
		passwordHash = await new PasswordHasher().hash('correct-horse');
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
			new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }),
		);
		await app.listen(0, '127.0.0.1');
		baseUrl = `${await app.getUrl()}/api/v1`;
	});

	afterAll(async () => {
		await app?.close();
	});

	beforeEach(() => {
		jest.resetAllMocks();
		prisma.review.groupBy.mockResolvedValue([]);
		prisma.developer.findUnique.mockResolvedValue({ id: 3, name: 'Dev' });
		prisma.publisher.findUnique.mockResolvedValue({ id: 4, name: 'Pub' });
		prisma.game.findUnique.mockResolvedValue(game);
		prisma.game.create.mockResolvedValue(game);
		prisma.game.update.mockResolvedValue(game);
		prisma.game.delete.mockResolvedValue(game);
		prisma.genre.create.mockResolvedValue({ id: 1, name: 'RPG' });
		prisma.user.findUnique.mockResolvedValue({ ...user, password_hash: passwordHash });
		prisma.user.findFirst.mockResolvedValue(null);
		prisma.user.findMany.mockResolvedValue([user]);
		prisma.user.count.mockResolvedValue(1);
		prisma.user.create.mockResolvedValue(user);
		prisma.user.update.mockResolvedValue(user);
		prisma.user.delete.mockResolvedValue(user);
	});

	type Identity = { id: string; role?: string } | null;
	const asUser: Identity = { id: '2', role: 'USER' };
	const asOther: Identity = { id: '9', role: 'USER' };
	const asAdmin: Identity = { id: '1', role: 'ADMIN' };

	const request = (path: string, method = 'GET', body?: unknown, identity: Identity = null) =>
		fetch(`${baseUrl}${path}`, {
			method,
			headers: {
				'content-type': 'application/json',
				'x-secret-gr8': 'test-internal-secret',
				...(identity ? { 'user-id': identity.id } : {}),
				...(identity?.role ? { role: identity.role } : {}),
			},
			body: body === undefined ? undefined : JSON.stringify(body),
		});

	it('serves /health without the gateway secret', async () => {
		expect((await fetch(`${baseUrl}/health`)).status).toBe(200);
		expect((await fetch(`${baseUrl}/games/10`)).status).toBe(401);
	});

	describe('catalog writes', () => {
		it.each([
			['POST', '/games', { title: 'Game' }],
			['POST', '/games/10', { title: 'Game' }],
			['DELETE', '/games/10', undefined],
			['POST', '/genres', { name: 'RPG' }],
		])('%s %s requires an admin', async (method, path, body) => {
			expect((await request(path, method, body)).status).toBe(401);
			expect((await request(path, method, body, asUser)).status).toBe(403);
			// An unknown role header is treated as a plain user, never as admin.
			expect((await request(path, method, body, { id: '2', role: 'ROOT' })).status).toBe(403);
			expect((await request(path, method, body, asAdmin)).status).toBeLessThan(300);
		});

		it('keeps catalog reads public', async () => {
			expect((await request('/games/10')).status).toBe(200);
		});
	});

	describe('games', () => {
		it('connects and validates developers', async () => {
			expect((await request('/games', 'POST', { title: 'G', developer_id: 3 }, asAdmin)).status).toBe(201);
			expect(prisma.game.create).toHaveBeenCalledWith(
				expect.objectContaining({
					data: expect.objectContaining({ developer: { connect: { id: 3 } } }),
				}),
			);
			expect((await request('/games', 'POST', { title: 'G', developer_id: '3' }, asAdmin)).status).toBe(400);
			prisma.developer.findUnique.mockResolvedValue(null);
			expect((await request('/games', 'POST', { title: 'G', developer_id: 3 }, asAdmin)).status).toBe(404);
			expect(prisma.game.create).toHaveBeenCalledTimes(1);
		});

		it('clears developer, release date and description with null', async () => {
			const response = await request(
				'/games/10',
				'POST',
				{ developer_id: null, release_date: null, description: null },
				asAdmin,
			);
			expect(response.status).toBe(201);
			expect(prisma.game.update).toHaveBeenLastCalledWith(
				expect.objectContaining({
					data: expect.objectContaining({
						developer: { disconnect: true },
						release_date: null,
						description: null,
					}),
				}),
			);
			await request('/games/10', 'POST', { title: 'Only title' }, asAdmin);
			expect(prisma.game.update).toHaveBeenLastCalledWith(
				expect.objectContaining({
					data: expect.objectContaining({ developer: undefined, release_date: undefined }),
				}),
			);
		});
	});

	describe('users', () => {
		it('lists users for admins only', async () => {
			expect((await request('/users', 'GET', undefined, asUser)).status).toBe(403);
			expect((await request('/users', 'GET', undefined, asAdmin)).status).toBe(200);
		});

		it('lets users change only their own profile, admins anyone', async () => {
			expect((await request('/users/2', 'POST', { bio: 'hi' })).status).toBe(401);
			expect((await request('/users/2', 'POST', { bio: 'hi' }, asOther)).status).toBe(403);
			expect((await request('/users/2', 'DELETE', undefined, asOther)).status).toBe(403);
			expect(prisma.user.update).not.toHaveBeenCalled();
			expect(prisma.user.delete).not.toHaveBeenCalled();

			expect((await request('/users/2', 'POST', { bio: 'hi' }, asUser)).status).toBe(201);
			expect((await request('/users/2', 'POST', { bio: 'hi' }, asAdmin)).status).toBe(201);
			expect((await request('/users/2', 'DELETE', undefined, asAdmin)).status).toBe(200);
		});

		it('validates profile fields', async () => {
			expect((await request('/users/2', 'POST', { username: '' }, asUser)).status).toBe(400);
			expect((await request('/users/2', 'POST', { username: null }, asUser)).status).toBe(400);
			expect((await request('/users/2', 'POST', { avatar_url: 'not a url' }, asUser)).status).toBe(400);
			expect((await request('/users/2', 'POST', { role: 'ADMIN' }, asUser)).status).toBe(400);
			expect(
				(await request('/users/2', 'POST', { avatar_url: 'https://cdn.example.com/a.png' }, asUser)).status,
			).toBe(201);
		});

		it('changes only your own password and revokes old tokens', async () => {
			const body = { currentPassword: 'correct-horse', newPassword: 'new-password' };
			expect((await request('/users/2/password', 'POST', body, asAdmin)).status).toBe(403);
			expect(
				(await request('/users/2/password', 'POST', { ...body, currentPassword: 'wrong-pass' }, asUser)).status,
			).toBe(400);
			expect((await request('/users/2/password', 'POST', body, asUser)).status).toBe(201);
			expect(prisma.user.update).toHaveBeenCalledWith(
				expect.objectContaining({
					where: { id: 2 },
					data: expect.objectContaining({ token_version: { increment: 1 } }),
				}),
			);
		});

		it('registers with snake_case avatar_url and normalized email', async () => {
			const response = await request('/users', 'POST', {
				username: 'player',
				email: '  Player@Example.COM ',
				password: 'correct-horse',
				avatar_url: 'https://cdn.example.com/a.png',
			});
			expect(response.status).toBe(201);
			expect(prisma.user.create).toHaveBeenCalledWith(
				expect.objectContaining({
					data: expect.objectContaining({
						email: 'player@example.com',
						avatar_url: 'https://cdn.example.com/a.png',
					}),
				}),
			);
			expect(prisma.user.create.mock.calls[0][0].data).not.toHaveProperty('password');
		});

		it('returns 409 for taken accounts, including races on the unique index', async () => {
			const body = { username: 'player', email: 'player@example.com', password: 'correct-horse' };
			prisma.user.findFirst.mockResolvedValueOnce(user);
			expect((await request('/users', 'POST', body)).status).toBe(409);

			prisma.user.create.mockRejectedValueOnce(
				new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: '7' }),
			);
			expect((await request('/users', 'POST', body)).status).toBe(409);

			prisma.user.update.mockRejectedValueOnce(
				new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: '7' }),
			);
			expect((await request('/users/2', 'POST', { username: 'taken' }, asUser)).status).toBe(409);

			expect((await request('/users', 'POST', { ...body, email: 'nope' })).status).toBe(400);
		});
	});

	describe('auth/verify', () => {
		it('verifies normalized credentials without creating sessions', async () => {
			const response = await request('/auth/verify', 'POST', {
				email: ' PLAYER@example.com',
				password: 'correct-horse',
			});
			expect(response.status).toBe(200);
			const payload = await response.json();
			expect(payload.user).toMatchObject({ id: 2, role: 'USER', token_version: 0 });
			expect(payload.user).not.toHaveProperty('password_hash');
			expect(prisma.user.findUnique).toHaveBeenCalledWith({
				where: { email: 'player@example.com' },
			});
		});

		it('rejects bad credentials with 401', async () => {
			expect(
				(await request('/auth/verify', 'POST', { email: 'player@example.com', password: 'wrong-pass' })).status,
			).toBe(401);
			prisma.user.findUnique.mockResolvedValue(null);
			expect(
				(await request('/auth/verify', 'POST', { email: 'x@example.com', password: 'correct-horse' })).status,
			).toBe(401);
		});
	});
});
