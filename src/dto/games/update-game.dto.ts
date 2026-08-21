import {
	IsDateString,
	IsNumber,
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
	@IsNumber()
	publisher_id?: string;
}
