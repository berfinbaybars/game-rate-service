import {
	IsNotEmpty,
	IsOptional,
	IsString,
	IsUrl,
	Matches,
	MaxLength,
	ValidateIf,
} from 'class-validator';
import { USERNAME_MESSAGE, USERNAME_PATTERN } from './username';

export class UpdateUserDto {
	// Username is required on the row, so it may be omitted but never null or empty.
	@ValidateIf((_object, value) => value !== undefined)
	@IsString()
	@IsNotEmpty()
	@Matches(USERNAME_PATTERN, { message: USERNAME_MESSAGE })
	@MaxLength(50)
	username?: string;

	@IsOptional()
	@IsString()
	bio?: string | null;

	@IsOptional()
	@IsUrl({ protocols: ['http', 'https'], require_protocol: true })
	@MaxLength(500)
	avatar_url?: string | null;
}
