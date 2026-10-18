import { Module } from '@nestjs/common';
import { ParseIdPipe } from '../../common/pipes/parse-id.pipe';
import { GenresController } from './genres.controller';
import { GenresService } from './genres.service';

@Module({
	controllers: [GenresController],
	providers: [GenresService, ParseIdPipe],
})
export class GenresModule {}
