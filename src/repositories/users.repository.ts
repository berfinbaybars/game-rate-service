import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { UserModel } from '../generated/prisma/models/User';
import { PrismaService } from '../prisma/prisma.service';

export type UserModelPublic = Omit<UserModel, 'password_hash'>;

@Injectable()
export class UsersRepository {
	constructor(private readonly prisma: PrismaService) {}

	count(): Promise<number> {
		return this.prisma.user.count();
	}

	async findMany(offset: number, limit: number): Promise<UserModelPublic[]> {
		const users = await this.prisma.user.findMany({
			skip: offset,
			take: limit,
			orderBy: { created_at: 'desc' },
			omit: userPublicOmit,
		});
		return users as UserModelPublic[];
	}

	async findById(id: number): Promise<UserModelPublic | null> {
		const user = await this.prisma.user.findUnique({
			where: { id },
			omit: userPublicOmit,
		});
		return (user as UserModelPublic) ?? null;
	}

	async findByIdPrivate(id: number): Promise<UserModel | null> {
		const user = await this.prisma.user.findUnique({
			where: { id },
		});
		return (user as UserModel) ?? null;
	}

	async findByEmailPrivate(email: string): Promise<UserModel | null> {
		const user = await this.prisma.user.findUnique({
			where: { email: email.trim().toLowerCase() },
		});
		return (user as UserModel) ?? null;
	}

	async findCredentials({
		email,
		username,
	}: {
		email: string;
		username: string;
	}): Promise<UserModel | null> {
		const user = await this.prisma.user.findFirst({
			where: { OR: [{ email }, { username }] },
		});

		return user ?? null;
	}

	async create(data: Prisma.UserCreateInput): Promise<UserModelPublic> {
		return (await this.prisma.user.create({
			data,
			omit: userPublicOmit,
		})) as UserModelPublic;
	}

	async update(
		id: number,
		data: Prisma.UserUpdateInput,
	): Promise<UserModelPublic> {
		return (await this.prisma.user.update({
			where: { id },
			data,
			omit: userPublicOmit,
		})) as UserModelPublic;
	}

	async delete(id: number): Promise<UserModelPublic> {
		return (await this.prisma.user.delete({
			where: { id },
			omit: userPublicOmit,
		})) as UserModelPublic;
	}
}

export const userPublicOmit = {
	password_hash: true,
} satisfies Prisma.UserOmit;
