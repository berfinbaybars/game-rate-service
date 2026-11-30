import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { USERNAME_MESSAGE, USERNAME_PATTERN } from './username';
import { NormalizeEmail } from '../../common/transforms';

export class CreateUserDto {
  @IsString()
  @IsNotEmpty()
  @Matches(USERNAME_PATTERN, { message: USERNAME_MESSAGE })
  @MaxLength(50)
  username!: string;

  @NormalizeEmail()
  @IsEmail()
  @MaxLength(255)
  email!: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(8)
  @MaxLength(255)
  password!: string;

  @IsOptional()
  @IsString()
  bio?: string;

  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(500)
  avatar_url?: string;
}
