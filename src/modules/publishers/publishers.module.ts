import { Module } from '@nestjs/common';
import { GamesModule } from '../games/games.module';
import { ParseIdPipe } from '../../common/pipes/parse-id.pipe';
import { PublishersController } from './publishers.controller';
import { PublishersService } from './publishers.service';

@Module({
	imports: [GamesModule],
  controllers: [PublishersController],
  providers: [PublishersService, ParseIdPipe],
})
export class PublishersModule {}
