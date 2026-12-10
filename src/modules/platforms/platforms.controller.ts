import {
	Body,
	Controller,
	Delete,
	Get,
	Param,
	Post,
	Query,
} from '@nestjs/common';
import { CreatePlatformDto } from '../../dto/platforms/create-platform.dto';
import { UpdatePlatformDto } from '../../dto/platforms/update-platform.dto';
import { PaginationQueryDto } from '../../dto/pagination-query.dto';
import { GameListQueryDto } from '../../dto/games/game-list-query.dto';
import { ParseIdPipe } from '../../common/pipes/parse-id.pipe';
import { Roles, UserRole } from '../../security/viewer';
import { PlatformsService } from './platforms.service';

@Controller('platforms')
export class PlatformsController {
	constructor(private readonly platformsService: PlatformsService) {}

	@Get()
	list(@Query() query: PaginationQueryDto) {
		return this.platformsService.list(query);
	}

	@Get(':id')
	findOne(@Param('id', ParseIdPipe) id: number) {
		return this.platformsService.get(id);
	}

	@Get(':id/stats')
	stats(@Param('id', ParseIdPipe) id: number) {
		return this.platformsService.stats(id);
	}

	@Get(':id/games')
	listGames(
		@Param('id', ParseIdPipe) id: number,
		@Query() query: GameListQueryDto,
	) {
		return this.platformsService.listGames(id, query);
	}

	@Roles(UserRole.ADMIN)
	@Post()
	create(@Body() dto: CreatePlatformDto) {
		return this.platformsService.create(dto);
	}

	@Roles(UserRole.ADMIN)
	@Post(':id')
	update(@Param('id', ParseIdPipe) id: number, @Body() dto: UpdatePlatformDto) {
		return this.platformsService.update(id, dto);
	}

	@Roles(UserRole.ADMIN)
	@Delete(':id')
	remove(@Param('id', ParseIdPipe) id: number) {
		return this.platformsService.remove(id);
	}
}
