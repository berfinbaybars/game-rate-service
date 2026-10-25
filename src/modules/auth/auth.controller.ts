import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { LoginDto } from '../../dto/auth/login.dto';
import { AuthService } from './auth.service';

@Controller('auth')
export class AuthController {
	constructor(private readonly authService: AuthService) {}

	/** Checks credentials for the gateway, which issues and owns the session token. */
	@Post('verify')
	@HttpCode(200)
	verify(@Body() dto: LoginDto) {
		return this.authService.verifyCredentials(dto);
	}
}
