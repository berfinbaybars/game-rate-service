import {
  createParamDecorator,
  ExecutionContext,
  Injectable,
  PipeTransform,
  UnauthorizedException,
} from "@nestjs/common";

// The global internal-secret guard authenticates the gateway before this header is trusted.
@Injectable()
export class ViewerIdPipe implements PipeTransform {
  transform(value: unknown): number {
    if (typeof value !== "string" || !/^[1-9]\d*$/.test(value))
      throw new UnauthorizedException("Authenticated user required");
    const id = Number(value);
    if (!Number.isSafeInteger(id) || id > 2147483647)
      throw new UnauthorizedException("Invalid user identity");
    return id;
  }
}

export const ViewerId = createParamDecorator(
  (_data: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest().headers["user-id"],
);
