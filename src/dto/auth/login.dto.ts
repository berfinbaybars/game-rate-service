import {
	IsEmail,
	IsNotEmpty,
	IsString,
	MaxLength,
	MinLength,
} from 'class-validator';
import { NormalizeEmail } from '../../common/transforms';

export class LoginDto {
	@NormalizeEmail()
	@IsNotEmpty()
	@IsEmail()
	@MaxLength(255)
	email!: string;

	@IsString()
	@MinLength(8)
	@MaxLength(255)
	password!: string;
}
