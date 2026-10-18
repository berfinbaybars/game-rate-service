import {
	IsBoolean,
	IsDateString,
	IsInt,
	IsOptional,
	Min,
} from 'class-validator';
export class GameGenreAssignmentDto {
	@IsInt()
	@Min(1)
	genre_id!: number;
	@IsOptional()
	@IsBoolean()
	is_primary?: boolean;
}
export class GamePlatformAssignmentDto {
	@IsInt()
	@Min(1)
	platform_id!: number;
	@IsOptional()
	@IsDateString({ strict: true })
	release_date?: string | null;
}
