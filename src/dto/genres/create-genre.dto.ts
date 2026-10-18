import { IsString, IsOptional, MaxLength, Matches } from 'class-validator';

export class CreateGenreDto {
	@IsString()
	@Matches(/\S/, { message: 'name must contain a non-whitespace character' })
	@MaxLength(100)
	name!: string;

	@IsOptional()
	@IsString()
	description?: string | null;
}
