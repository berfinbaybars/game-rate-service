import { IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateUserDto {
	@IsOptional()
	@IsString()
	@MaxLength(50)
	username?: string;

	@IsOptional()
	@IsString()
	bio?: string;

	@IsOptional()
	@IsString()
	@MaxLength(500)
	avatar_url?: string;
}
