import { Body, Controller, Post } from '@nestjs/common';
import { LoginDto } from '../../dto/auth/login.dto';
import { AuthService } from './auth.service';
import { CheckAuthKeyDto } from 'src/dto/auth/check.dto';

@Controller('auth')
export class AuthController {
	constructor(private readonly authService: AuthService) {}

	@Post('login')
	login(@Body() dto: LoginDto) {
		return this.authService.login(dto);
	}

	@Post('check')
	checkAuthKey(@Body() dto: CheckAuthKeyDto) {
		return this.authService.checkAuthKey(dto);
	}
}
