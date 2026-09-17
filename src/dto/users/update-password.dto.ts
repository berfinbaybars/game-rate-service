import { IsEmail, IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class UpdatePasswordDto {
	@IsString()
	@IsNotEmpty()
	@MinLength(8)
	@MaxLength(255)
	currentPassword!: string;

	@IsString()
	@IsNotEmpty()
	@MinLength(8)
	@MaxLength(255)
	newPassword!: string;
}
