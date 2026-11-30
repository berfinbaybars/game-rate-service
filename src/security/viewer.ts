import {
	createParamDecorator,
	ExecutionContext,
	SetMetadata,
	UnauthorizedException,
} from '@nestjs/common';
import { UserRole } from '../generated/prisma/enums';

export { UserRole };

/** Identity forwarded by the gateway. Only trusted after InternalSecretGuard has passed. */
export interface Viewer {
	id: number;
	role: UserRole;
}

export const IS_PUBLIC_KEY = 'isPublic';
/** Skips the gateway-secret check (e.g. container health probes). */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const ROLES_KEY = 'roles';
/** Restricts a route to viewers whose forwarded role is in the list. */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);

const MAX_INT4 = 2_147_483_647;

export function parseViewer(headers: Record<string, unknown>): Viewer | null {
	const rawId = headers['user-id'];
	if (typeof rawId !== 'string' || !/^[1-9]\d*$/.test(rawId)) return null;
	const id = Number(rawId);
	if (!Number.isSafeInteger(id) || id > MAX_INT4) return null;

	const rawRole = headers['role'];
	const role =
		typeof rawRole === 'string' &&
		(Object.values(UserRole) as string[]).includes(rawRole)
			? (rawRole as UserRole)
			: UserRole.USER;
	return { id, role };
}

/** Injects the authenticated viewer, or responds 401 when the gateway sent none. */
export const CurrentViewer = createParamDecorator(
	(_data: unknown, context: ExecutionContext): Viewer => {
		const viewer = parseViewer(context.switchToHttp().getRequest().headers);
		if (!viewer) throw new UnauthorizedException('Authenticated user required');
		return viewer;
	},
);

/**
 * Injects the viewer when the gateway forwarded one, or null for anonymous requests.
 * Used on public reads that add viewer-specific fields (e.g. the viewer's vote).
 */
export const OptionalViewer = createParamDecorator(
	(_data: unknown, context: ExecutionContext): Viewer | null =>
		parseViewer(context.switchToHttp().getRequest().headers),
);
