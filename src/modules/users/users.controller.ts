import {
	Body,
	Controller,
	Delete,
	Get,
	Param,
	Post,
	Query,
} from '@nestjs/common';
import { PaginationQueryDto } from '../../dto/pagination-query.dto';
import { CreateUserDto } from '../../dto/users/create-user.dto';
import { UpdatePasswordDto } from '../../dto/users/update-password.dto';
import { UpdateUserDto } from '../../dto/users/update-user.dto';
import { ParseIdPipe } from '../../common/pipes/parse-id.pipe';
import {
	CurrentViewer,
	Roles,
	UserRole,
	type Viewer,
} from '../../security/viewer';
import { UsersService } from './users.service';

@Controller('users')
export class UsersController {
	constructor(private readonly usersService: UsersService) {}

	@Roles(UserRole.ADMIN)
	@Get()
	list(@Query() query: PaginationQueryDto) {
		return this.usersService.list(query);
	}

	// Returns the full record (incl. email); the gateway decides what to expose publicly.
	@Get(':id')
	findOne(@Param('id', ParseIdPipe) id: number) {
		return this.usersService.findOne(id);
	}

	// Registration. Only reachable through the gateway's signup flow.
	@Post()
	create(@Body() dto: CreateUserDto) {
		return this.usersService.create(dto);
	}

	@Post(':id')
	update(
		@Param('id', ParseIdPipe) id: number,
		@CurrentViewer() viewer: Viewer,
		@Body() dto: UpdateUserDto,
	) {
		return this.usersService.update(id, viewer, dto);
	}

	@Delete(':id')
	remove(
		@Param('id', ParseIdPipe) id: number,
		@CurrentViewer() viewer: Viewer,
	) {
		return this.usersService.remove(id, viewer);
	}

	@Post(':id/password')
	updatePassword(
		@Param('id', ParseIdPipe) id: number,
		@CurrentViewer() viewer: Viewer,
		@Body() dto: UpdatePasswordDto,
	) {
		return this.usersService.updatePassword(id, viewer, dto);
	}
}
