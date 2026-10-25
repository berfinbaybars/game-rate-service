import {
	CanActivate,
	ExecutionContext,
	Injectable,
	ServiceUnavailableException,
	UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { timingSafeEqual } from 'node:crypto';
import { IS_PUBLIC_KEY } from './viewer';

export const INTERNAL_SECRET_HEADER = 'x-secret-gr8';

@Injectable()
export class InternalSecretGuard implements CanActivate {
	constructor(
		private readonly config: ConfigService,
		private readonly reflector: Reflector,
	) {}

	canActivate(context: ExecutionContext): boolean {
		const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
			context.getHandler(),
			context.getClass(),
		]);
		if (isPublic) return true;

		// main.ts refuses to boot without a secret; this is a last line of defence.
		const expected = this.config.get<string>('INTERNAL_API_SECRET');
		if (!expected) throw new ServiceUnavailableException();

		const supplied =
			context.switchToHttp().getRequest().headers[INTERNAL_SECRET_HEADER];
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
