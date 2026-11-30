import { Module } from '@nestjs/common';
import { GamesModule } from '../games/games.module';
import { ParseIdPipe } from '../../common/pipes/parse-id.pipe';
import { DevelopersController } from './developers.controller';
import { DevelopersService } from './developers.service';

@Module({
  imports: [GamesModule],
  controllers: [DevelopersController],
  providers: [DevelopersService, ParseIdPipe],
})
export class DevelopersModule {}
