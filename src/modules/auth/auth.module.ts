import { Module } from '@nestjs/common';
import { PasswordHasher } from '../../security/password-hasher.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';

@Module({
  controllers: [AuthController],
  providers: [AuthService, PasswordHasher],
})
export class AuthModule {}
