import {
	Body,
	Controller,
	Delete,
	Get,
	Param,
	Post,
	Query,
} from '@nestjs/common';
import { CreatePublisherDto } from '../../dto/publishers/create-publisher.dto';
import { UpdatePublisherDto } from '../../dto/publishers/update-publisher.dto';
import { PaginationQueryDto } from '../../dto/pagination-query.dto';
import { GameListQueryDto } from '../../dto/games/game-list-query.dto';
import { ParseIdPipe } from '../../common/pipes/parse-id.pipe';
import { Roles, UserRole } from '../../security/viewer';
import { PublishersService } from './publishers.service';

@Controller('publishers')
export class PublishersController {
	constructor(private readonly publishersService: PublishersService) {}

	@Get()
	list(@Query() query: PaginationQueryDto) {
		return this.publishersService.list(query);
	}

	@Get(':id')
	findOne(@Param('id', ParseIdPipe) id: number) {
		return this.publishersService.get(id);
	}

	@Get(':id/stats')
	stats(@Param('id', ParseIdPipe) id: number) {
		return this.publishersService.stats(id);
	}

	@Get(':id/games')
	listGames(
		@Param('id', ParseIdPipe) id: number,
		@Query() query: GameListQueryDto,
	) {
		return this.publishersService.listGames(id, query);
	}

	@Roles(UserRole.ADMIN)
	@Post()
	create(@Body() dto: CreatePublisherDto) {
		return this.publishersService.create(dto);
	}

	@Roles(UserRole.ADMIN)
	@Post(':id')
	update(
		@Param('id', ParseIdPipe) id: number,
		@Body() dto: UpdatePublisherDto,
	) {
		return this.publishersService.update(id, dto);
	}

	@Roles(UserRole.ADMIN)
	@Delete(':id')
	remove(@Param('id', ParseIdPipe) id: number) {
		return this.publishersService.remove(id);
	}
}
