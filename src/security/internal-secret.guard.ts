import {
	CanActivate,
	ExecutionContext,
	Injectable,
	ServiceUnavailableException,
	UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'node:crypto';

@Injectable()
export class InternalSecretGuard implements CanActivate {
	constructor(
		private readonly config: ConfigService,
	) {}

	canActivate(context: ExecutionContext): boolean {
		const expected = this.config.get<string>('INTERNAL_API_SECRET');
		if (!expected) {
			throw new ServiceUnavailableException('Not allowed');
		}

		const supplied = context.switchToHttp().getRequest().headers[
			'x-secret-gr8'
		];

		if (typeof supplied !== 'string') throw new UnauthorizedException();

		const expectedBuffer = Buffer.from(expected);
		const suppliedBuffer = Buffer.from(supplied);
		if (
			expectedBuffer.length !== suppliedBuffer.length ||
			!timingSafeEqual(expectedBuffer, suppliedBuffer)
		) {
			throw new UnauthorizedException();
		}
		return true;
	}
}
