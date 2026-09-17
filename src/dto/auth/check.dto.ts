import {
	IsEmail,
	IsNotEmpty,
	IsString,
	MaxLength,
	MinLength,
} from 'class-validator';

export class CheckAuthKeyDto {
	@IsString()
	@MinLength(8)
	@MaxLength(255)
	auth_key!: string;
}
