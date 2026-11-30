import { Module } from '@nestjs/common';
import { GamesModule } from '../games/games.module';
import { ParseIdPipe } from '../../common/pipes/parse-id.pipe';
import { PlatformsController } from './platforms.controller';
import { PlatformsService } from './platforms.service';

@Module({
	imports: [GamesModule],
	controllers: [PlatformsController],
	providers: [PlatformsService, ParseIdPipe],
})
export class PlatformsModule {}
