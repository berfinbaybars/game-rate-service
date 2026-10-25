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
import { CreateDeveloperDto } from '../../dto/developers/create-developer.dto';
import { UpdateDeveloperDto } from '../../dto/developers/update-developer.dto';
import { ParseIdPipe } from '../../common/pipes/parse-id.pipe';
import { Roles, UserRole } from '../../security/viewer';
import { DevelopersService } from './developers.service';

@Controller('developers')
export class DevelopersController {
	constructor(private readonly developersService: DevelopersService) {}

	@Get()
	list(@Query() query: PaginationQueryDto) {
		return this.developersService.list(query);
	}

	@Get(':id')
	findOne(@Param('id', ParseIdPipe) id: number) {
		return this.developersService.findOne(id);
	}

	@Roles(UserRole.ADMIN)
	@Post()
	create(@Body() dto: CreateDeveloperDto) {
		return this.developersService.create(dto);
	}

	@Roles(UserRole.ADMIN)
	@Post(':id')
	update(
		@Param('id', ParseIdPipe) id: number,
		@Body() dto: UpdateDeveloperDto,
	) {
		return this.developersService.update(id, dto);
	}

	@Roles(UserRole.ADMIN)
	@Delete(':id')
	remove(@Param('id', ParseIdPipe) id: number) {
		return this.developersService.remove(id);
	}
}
