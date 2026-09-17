import {
	BadRequestException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import { PaginationQueryDto } from '../../dto/pagination-query.dto';
import { CreateUserDto } from '../../dto/users/create-user.dto';
import { UpdateUserDto } from '../../dto/users/update-user.dto';
import { UsersRepository } from '../../repositories/users.repository';
import { PasswordHasher } from '../../security/password-hasher.service';
import { UpdatePasswordDto } from 'src/dto/users/update-password.dto';

@Injectable()
export class UsersService {
	constructor(
		private readonly usersRepository: UsersRepository,
		private readonly passwordHasher: PasswordHasher,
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

		if (existingUser) throw new BadRequestException('Invalid credentials');

		return this.usersRepository.create({
			...dto,
			password_hash: await this.passwordHasher.hash(password),
		});
	}

	async update(id: number, dto: UpdateUserDto) {
		await this.findOne(id);
		return this.usersRepository.update(id, {
			...dto,
		});
	}

	async updatePassword(id: number, dto: UpdatePasswordDto) {
		await this.findOne(id);

		const user = await this.usersRepository.findByIdPrivate(id);

		if (!user) throw new NotFoundException('User not found');

		const isPasswordValid = await this.passwordHasher.verify(
			dto.currentPassword,
			user.password_hash,
		);

		if (!isPasswordValid)
			throw new BadRequestException('Current password is incorrect');

		const password = dto.newPassword;

		return this.usersRepository.update(id, {
			password_hash: await this.passwordHasher.hash(password),
		});
	}

	async remove(id: number) {
		await this.findOne(id);
		return this.usersRepository.delete(id);
	}
}
