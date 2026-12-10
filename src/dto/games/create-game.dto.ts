import { Type } from 'class-transformer';
import {
	IsArray,
	ArrayUnique,
	ValidateNested,
	ValidateIf,
} from 'class-validator';
import {
	GameGenreAssignmentDto,
	GamePlatformAssignmentDto,
} from './game-assignment.dto';
import {
	IsDateString,
	IsNotEmpty,
	IsInt,
	Min,
	IsOptional,
	IsString,
	MaxLength,
	IsUrl,
} from 'class-validator';

export class CreateGameDto {
	@IsString()
	@IsNotEmpty()
	@MaxLength(255)
	title!: string;

	@IsOptional()
	@IsDateString()
	release_date?: string;

	@IsOptional()
	@IsString()
	description?: string;

	// Absolute http(s) image URL.
	@IsOptional()
	@IsUrl({ protocols: ['http', 'https'], require_protocol: true })
	@MaxLength(500)
	cover_url?: string;

	// null clears the developer on update.
	@IsOptional()
	@IsInt()
	@Min(1)
	developer_id?: number | null;

	@IsOptional()
	@IsInt()
	@Min(1)
	publisher_id?: number | null;
	@ValidateIf((_object, value) => value !== undefined)
	@IsArray()
	@ArrayUnique((item: GameGenreAssignmentDto) => item?.genre_id)
	@ValidateNested({ each: true })
	@Type(() => GameGenreAssignmentDto)
	genres?: GameGenreAssignmentDto[];
	@ValidateIf((_object, value) => value !== undefined)
	@IsArray()
	@ArrayUnique((item: GamePlatformAssignmentDto) => item?.platform_id)
	@ValidateNested({ each: true })
	@Type(() => GamePlatformAssignmentDto)
	platforms?: GamePlatformAssignmentDto[];
}
