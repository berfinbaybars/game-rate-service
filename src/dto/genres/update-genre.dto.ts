import {
	IsString,
	IsOptional,
	MaxLength,
	Matches,
	ValidateIf,
} from 'class-validator';

export class UpdateGenreDto {
	@ValidateIf((_object, value) => value !== undefined)
	@IsString()
	@Matches(/\S/, { message: 'name must contain a non-whitespace character' })
	@MaxLength(100)
	name?: string;

	@IsOptional()
	@IsString()
	description?: string | null;
}
