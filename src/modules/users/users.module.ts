import { Module } from '@nestjs/common';
import { ParseIdPipe } from '../../common/pipes/parse-id.pipe';
import { PasswordHasher } from '../../security/password-hasher.service';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  controllers: [UsersController],
  providers: [UsersService, ParseIdPipe, PasswordHasher],
})
export class UsersModule {}
