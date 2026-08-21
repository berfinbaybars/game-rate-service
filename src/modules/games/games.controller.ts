import { Body, Controller, Delete, Get, Param, Post, Query } from '@nestjs/common';
import { PaginationQueryDto } from '../../dto/pagination-query.dto';
import { CreateGameDto } from '../../dto/games/create-game.dto';
import { UpdateGameDto } from '../../dto/games/update-game.dto';
import { ParseIdPipe } from '../../common/pipes/parse-id.pipe';
import { GamesService } from './games.service';

@Controller('games')
export class GamesController {
  constructor(private readonly gamesService: GamesService) {}

  @Get()
  list(@Query() query: PaginationQueryDto) {
    return this.gamesService.list(query);
  }

  @Get(':id')
  findOne(@Param('id', ParseIdPipe) id: number) {
    return this.gamesService.findOne(id);
  }

  @Post()
  create(@Body() dto: CreateGameDto) {
    return this.gamesService.create(dto);
  }

  @Post(':id')
  update(@Param('id', ParseIdPipe) id: number, @Body() dto: UpdateGameDto) {
    return this.gamesService.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id', ParseIdPipe) id: number) {
    return this.gamesService.remove(id);
  }
}
