import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { IdentityRepository } from './identity.repository';

@Module({ controllers: [AuthController], providers: [IdentityRepository, AuthService] })
export class IdentityModule {}
