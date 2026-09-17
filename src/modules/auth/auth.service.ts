import { Injectable, UnauthorizedException } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { LoginDto } from '../../dto/auth/login.dto';
import { AuthsRepository } from '../../repositories/auths.repository';
import { UsersRepository } from '../../repositories/users.repository';
import { PasswordHasher } from '../../security/password-hasher.service';
import { CheckAuthKeyDto } from 'src/dto/auth/check.dto';

@Injectable()
export class AuthService {
	constructor(
		private readonly usersRepository: UsersRepository,
		private readonly authsRepository: AuthsRepository,
		private readonly passwordHasher: PasswordHasher,
	) {}

	async login({ email, password }: LoginDto) {
		const user = await this.usersRepository.findByEmailPrivate(email);
		if (
			!user?.password_hash ||
			!(await this.passwordHasher.verify(password, user.password_hash))
		) {
			throw new UnauthorizedException('Invalid credentials');
		}

		const authKey = randomUUID();
		const expiresAt = new Date(Date.now() + this.getTtlMilliseconds());
		await this.authsRepository.create({
			auth_key_hash: this.hashAuthKey(authKey),
			expires_at: expiresAt,
			user: { connect: { id: user.id } },
		});

		const { password_hash: _passwordHash, ...userDetails } = user;
		return {
			auth_key: authKey,
			expires_at: expiresAt.toISOString(),
			user: userDetails,
		};
	}

	async checkAuthKey({ auth_key }: CheckAuthKeyDto) {
		if (!auth_key) {
			throw new UnauthorizedException('Invalid auth key');
		}

		const auth = await this.authsRepository.findActiveByAuthKeyHash(
			this.hashAuthKey(auth_key),
		);
		if (!auth) {
			throw new UnauthorizedException('Invalid auth key');
		}

		return {
			auth_key,
			expires_at: auth.expires_at.toISOString(),
			user: auth.user,
		};
	}

	private getTtlMilliseconds(): number {
		const ttlSeconds = Number(process.env.AUTH_KEY_TTL_SECONDS ?? 86_400);
		return Number.isFinite(ttlSeconds) && ttlSeconds > 0
			? ttlSeconds * 1_000
			: 86_400_000;
	}

	private hashAuthKey(authKey: string): string {
		return createHash('sha256').update(authKey).digest('hex');
	}
}
