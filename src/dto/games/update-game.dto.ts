import {
	IsDateString,
	IsNumber,
	IsInt,
	Min,
	IsOptional,
	IsString,
	MaxLength,
} from 'class-validator';

export class UpdateGameDto {
	@IsOptional()
	@IsString()
	@MaxLength(255)
	title?: string;

	@IsOptional()
	@IsDateString()
	release_date?: string;

	@IsOptional()
	@IsString()
	description?: string;

	@IsOptional()
	@IsNumber()
	developer_id?: string;

	@IsOptional()
	@IsInt()
	@Min(1)
	publisher_id?: number | null;
}
