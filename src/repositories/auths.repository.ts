import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { AuthModel } from '../generated/prisma/models/Auth';
import { PrismaService } from '../prisma/prisma.service';
import { UserModelPublic, userPublicOmit } from './users.repository';

type AuthWithUserPublic = AuthModel & { user: UserModelPublic };

@Injectable()
export class AuthsRepository {
	constructor(private readonly prisma: PrismaService) {}

	async create(data: Prisma.AuthCreateInput): Promise<AuthModel> {
		return await this.prisma.auth.create({ data });
	}

	async findActiveByAuthKeyHash(
		authKeyHash: string,
	): Promise<AuthWithUserPublic | null> {
		const auth = await this.prisma.auth.findFirst({
			where: {
				auth_key_hash: authKeyHash,
				expires_at: { gt: new Date() },
			},
			include: {
				user: {
					omit: userPublicOmit,
				},
			},
		});

		return (auth as AuthWithUserPublic) ?? null;
	}
}
