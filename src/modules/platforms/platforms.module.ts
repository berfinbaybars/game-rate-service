import { Module } from '@nestjs/common';
import { ParseIdPipe } from '../../common/pipes/parse-id.pipe';
import { PlatformsController } from './platforms.controller';
import { PlatformsService } from './platforms.service';

@Module({
	controllers: [PlatformsController],
	providers: [PlatformsService, ParseIdPipe],
})
export class PlatformsModule {}
