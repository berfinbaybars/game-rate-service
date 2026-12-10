import { Body, Controller, Delete, Get, Param, Post, Query } from '@nestjs/common';
import { GameListQueryDto } from '../../dto/games/game-list-query.dto';
import { LimitQueryDto } from '../../dto/limit-query.dto';
import { CreateGameDto } from '../../dto/games/create-game.dto';
import { UpdateGameDto } from '../../dto/games/update-game.dto';
import { ParseIdPipe } from '../../common/pipes/parse-id.pipe';
import { Roles, UserRole } from '../../security/viewer';
import { GamesService } from './games.service';

@Controller('games')
export class GamesController {
  constructor(private readonly gamesService: GamesService) {}

  @Get()
  list(@Query() query: GameListQueryDto) {
    return this.gamesService.list(query);
  }

  @Get(':id')
  findOne(@Param('id', ParseIdPipe) id: number) {
    return this.gamesService.get(id);
  }

  /** Up to `limit` (default 6, max 20) games sharing the primary genre. */
  @Get(':id/related')
  related(
    @Param('id', ParseIdPipe) id: number,
    @Query() query: LimitQueryDto,
  ) {
    return this.gamesService.related(id, query.limit);
  }

  /** Review count per score (1-10) for the rating histogram. */
  @Get(':id/rating-distribution')
  ratingDistribution(@Param('id', ParseIdPipe) id: number) {
    return this.gamesService.ratingDistribution(id);
  }

  @Roles(UserRole.ADMIN)
  @Post()
  create(@Body() dto: CreateGameDto) {
    return this.gamesService.create(dto);
  }

  @Roles(UserRole.ADMIN)
  @Post(':id')
  update(@Param('id', ParseIdPipe) id: number, @Body() dto: UpdateGameDto) {
    return this.gamesService.update(id, dto);
  }

  @Roles(UserRole.ADMIN)
  @Delete(':id')
  remove(@Param('id', ParseIdPipe) id: number) {
    return this.gamesService.remove(id);
  }
}
