import { Injectable, UnauthorizedException } from '@nestjs/common';
import { LoginDto } from '../../dto/auth/login.dto';
import { UsersRepository } from '../../repositories/users.repository';
import { PasswordHasher } from '../../security/password-hasher.service';

@Injectable()
export class AuthService {
	constructor(
		private readonly usersRepository: UsersRepository,
		private readonly passwordHasher: PasswordHasher,
	) {}

	async verifyCredentials({ email, password }: LoginDto) {
		const user = await this.usersRepository.findByEmailPrivate(email);
		if (
			!user?.password_hash ||
			!(await this.passwordHasher.verify(password, user.password_hash))
		) {
			throw new UnauthorizedException('Invalid credentials');
		}

		const { password_hash: _passwordHash, ...userDetails } = user;
		return { user: userDetails };
	}
}
