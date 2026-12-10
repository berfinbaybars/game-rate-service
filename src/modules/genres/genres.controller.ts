import {
	Body,
	Controller,
	Delete,
	Get,
	Param,
	Post,
	Query,
} from '@nestjs/common';
import { CreateGenreDto } from '../../dto/genres/create-genre.dto';
import { UpdateGenreDto } from '../../dto/genres/update-genre.dto';
import { PaginationQueryDto } from '../../dto/pagination-query.dto';
import { GameListQueryDto } from '../../dto/games/game-list-query.dto';
import { ParseIdPipe } from '../../common/pipes/parse-id.pipe';
import { Roles, UserRole } from '../../security/viewer';
import { GenresService } from './genres.service';

@Controller('genres')
export class GenresController {
	constructor(private readonly genresService: GenresService) {}

	@Get()
	list(@Query() query: PaginationQueryDto) {
		return this.genresService.list(query);
	}

	@Get(':id')
	findOne(@Param('id', ParseIdPipe) id: number) {
		return this.genresService.get(id);
	}

	@Get(':id/stats')
	stats(@Param('id', ParseIdPipe) id: number) {
		return this.genresService.stats(id);
	}

	@Get(':id/games')
	listGames(
		@Param('id', ParseIdPipe) id: number,
		@Query() query: GameListQueryDto,
	) {
		return this.genresService.listGames(id, query);
	}

	@Roles(UserRole.ADMIN)
	@Post()
	create(@Body() dto: CreateGenreDto) {
		return this.genresService.create(dto);
	}

	@Roles(UserRole.ADMIN)
	@Post(':id')
	update(@Param('id', ParseIdPipe) id: number, @Body() dto: UpdateGenreDto) {
		return this.genresService.update(id, dto);
	}

	@Roles(UserRole.ADMIN)
	@Delete(':id')
	remove(@Param('id', ParseIdPipe) id: number) {
		return this.genresService.remove(id);
	}
}
