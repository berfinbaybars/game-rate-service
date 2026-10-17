import {
	IsInt,
	IsNotEmpty,
	IsOptional,
	IsString,
	ValidateIf,
	Max,
	MaxLength,
	Min,
} from 'class-validator';

export class UpdatePublisherDto {
	@ValidateIf((_object, value) => value !== undefined)
	@IsString()
	@IsNotEmpty()
	@MaxLength(255)
	name?: string;

	@IsOptional()
	@IsInt()
	@Min(1800)
	@Max(new Date().getFullYear())
	founded_year?: number | null;

	@IsOptional()
	@IsString()
	@MaxLength(500)
	bio?: string | null;
}
