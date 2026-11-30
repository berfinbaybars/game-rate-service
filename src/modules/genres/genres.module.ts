import { Module } from '@nestjs/common';
import { GamesModule } from '../games/games.module';
import { ParseIdPipe } from '../../common/pipes/parse-id.pipe';
import { GenresController } from './genres.controller';
import { GenresService } from './genres.service';

@Module({
	imports: [GamesModule],
	controllers: [GenresController],
	providers: [GenresService, ParseIdPipe],
})
export class GenresModule {}
