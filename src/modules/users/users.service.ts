import {
	BadRequestException,
	ConflictException,
	ForbiddenException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { PaginationQueryDto } from '../../dto/pagination-query.dto';
import { CreateUserDto } from '../../dto/users/create-user.dto';
import { UpdatePasswordDto } from '../../dto/users/update-password.dto';
import { UpdateUserDto } from '../../dto/users/update-user.dto';
import { UsersRepository } from '../../repositories/users.repository';
import { PasswordHasher } from '../../security/password-hasher.service';
import { UserRole, type Viewer } from '../../security/viewer';
import { CacheService } from '../../cache/cache.service';

const TAKEN = 'Email or username is already taken';

@Injectable()
export class UsersService {
	constructor(
		private readonly usersRepository: UsersRepository,
		private readonly passwordHasher: PasswordHasher,
		private readonly cache: CacheService,
	) {}

	async list(query: PaginationQueryDto) {
		const [total, users] = await Promise.all([
			this.usersRepository.count(),
			this.usersRepository.findMany(query.getOffset(), query.limit),
		]);
		return { total, page: query.page, limit: query.limit, data: users };
	}

	async findOne(id: number) {
		const user = await this.usersRepository.findById(id);
		if (!user) throw new NotFoundException('User not found');
		return user;
	}

	async create({ password, ...dto }: CreateUserDto) {
		const existingUser = await this.usersRepository.findCredentials({
			email: dto.email,
			username: dto.username,
		});
		if (existingUser) throw new ConflictException(TAKEN);

		return this.write(async () =>
			this.usersRepository.create({
				...dto,
				password_hash: await this.passwordHasher.hash(password),
			}),
		);
	}

	async update(id: number, viewer: Viewer, dto: UpdateUserDto) {
		this.assertSelfOrAdmin(id, viewer);
		await this.findOne(id);
		return this.write(() => this.usersRepository.update(id, dto));
	}

	async updatePassword(id: number, viewer: Viewer, dto: UpdatePasswordDto) {
		// Self only: the current password is required, so admins can't use this for others.
		if (viewer.id !== id)
			throw new ForbiddenException('You can only change your own password');

		const user = await this.usersRepository.findByIdPrivate(id);
		if (!user) throw new NotFoundException('User not found');

		const isPasswordValid = await this.passwordHasher.verify(
			dto.currentPassword,
			user.password_hash,
		);
		if (!isPasswordValid)
			throw new BadRequestException('Current password is incorrect');

		return this.usersRepository.update(id, {
			password_hash: await this.passwordHasher.hash(dto.newPassword),
			// Invalidates every token the gateway issued before this change.
			token_version: { increment: 1 },
		});
	}

	async remove(id: number, viewer: Viewer) {
		this.assertSelfOrAdmin(id, viewer);
		await this.findOne(id);
		const user = await this.write(() => this.usersRepository.delete(id));
		// The user's reviews were cascaded away, which changes game ratings.
		await this.cache.invalidate('games');
		return user;
	}

	private assertSelfOrAdmin(id: number, viewer: Viewer): void {
		if (viewer.id !== id && viewer.role !== UserRole.ADMIN)
			throw new ForbiddenException('You can only change your own account');
	}

	private async write<T>(operation: () => Promise<T>): Promise<T> {
		try {
			return await operation();
		} catch (error) {
			if (error instanceof Prisma.PrismaClientKnownRequestError) {
				if (error.code === 'P2002') throw new ConflictException(TAKEN);
				if (error.code === 'P2025')
					throw new NotFoundException('User not found');
			}
			throw error;
		}
	}
}
