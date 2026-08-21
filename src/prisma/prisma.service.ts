import { INestApplication, Injectable, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '../generated/prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
	constructor() {
		super({
			adapter: new PrismaPg({
				connectionString: process.env.DATABASE_URL ?? '',
			}),
		});
	}

	async onModuleDestroy(): Promise<void> {
		await this.$disconnect();
	}

	async enableShutdownHooks(app: INestApplication): Promise<void> {
		process.once('beforeExit', async () => {
			await app.close();
		});
	}
}
