import {
	IsString,
	IsOptional,
	MaxLength,
	Matches,
	ValidateIf,
	IsInt,
	Min,
	Max,
} from 'class-validator';

export class UpdatePlatformDto {
	@ValidateIf((_object, value) => value !== undefined)
	@IsString()
	@Matches(/\S/, { message: 'name must contain a non-whitespace character' })
	@MaxLength(100)
	name?: string;

	@IsOptional()
	@IsString()
	@MaxLength(100)
	manufacturer?: string | null;

	@IsOptional()
	@IsInt()
	@Min(1800)
	@Max(9999)
	release_year?: number | null;

	@IsOptional()
	@IsString()
	@MaxLength(50)
	platform_type?: string | null;
}
