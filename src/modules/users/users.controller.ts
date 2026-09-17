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
import { UpdateUserDto } from '../../dto/users/update-user.dto';
import { ParseIdPipe } from '../../common/pipes/parse-id.pipe';
import { UsersService } from './users.service';
import { UpdatePasswordDto } from 'src/dto/users/update-password.dto';

@Controller('users')
export class UsersController {
	constructor(private readonly usersService: UsersService) {}

	@Get()
	list(@Query() query: PaginationQueryDto) {
		return this.usersService.list(query);
	}

	@Get(':id')
	findOne(@Param('id', ParseIdPipe) id: number) {
		return this.usersService.findOne(id);
	}

	@Post()
	create(@Body() dto: CreateUserDto) {
		return this.usersService.create(dto);
	}

	@Post(':id')
	update(@Param('id', ParseIdPipe) id: number, @Body() dto: UpdateUserDto) {
		return this.usersService.update(id, dto);
	}

	@Delete(':id')
	remove(@Param('id', ParseIdPipe) id: number) {
		return this.usersService.remove(id);
	}

	@Post(':id/password')
	updatePassword(
		@Param('id', ParseIdPipe) id: number,
		@Body() dto: UpdatePasswordDto,
	) {
		return this.usersService.updatePassword(id, dto);
	}
}
