import {
	CanActivate,
	ExecutionContext,
	ForbiddenException,
	Injectable,
	UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { parseViewer, ROLES_KEY, UserRole } from './viewer';

@Injectable()
export class RolesGuard implements CanActivate {
	constructor(private readonly reflector: Reflector) {}

	canActivate(context: ExecutionContext): boolean {
		const roles = this.reflector.getAllAndOverride<UserRole[] | undefined>(
			ROLES_KEY,
			[context.getHandler(), context.getClass()],
		);
		if (!roles?.length) return true;

		const viewer = parseViewer(context.switchToHttp().getRequest().headers);
		if (!viewer) throw new UnauthorizedException('Authenticated user required');
		if (!roles.includes(viewer.role))
			throw new ForbiddenException('Insufficient role');
		return true;
	}
}
