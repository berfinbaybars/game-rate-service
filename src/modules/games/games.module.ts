import { Module } from '@nestjs/common';
import { GamesController } from './games.controller';
import { GamesService } from './games.service';
import { ParseIdPipe } from '../../common/pipes/parse-id.pipe';

@Module({
  controllers: [GamesController],
  providers: [GamesService, ParseIdPipe],
  exports: [GamesService],
})
export class GamesModule {}
