import {
  createParamDecorator,
  ExecutionContext,
  Injectable,
  PipeTransform,
  UnauthorizedException,
} from "@nestjs/common";
import { parseViewer } from "./viewer";

// The global internal-secret guard authenticates the gateway before this header is trusted.
@Injectable()
export class ViewerIdPipe implements PipeTransform {
  transform(value: unknown): number {
    const viewer = parseViewer({ "user-id": value });
    if (!viewer) throw new UnauthorizedException("Authenticated user required");
    return viewer.id;
  }
}

export const ViewerId = createParamDecorator(
  (_data: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest().headers["user-id"],
);
