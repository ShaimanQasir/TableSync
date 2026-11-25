import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PrincipalLoader } from './principal-loader.service';
import { ScopeResolver } from './scope-resolver.service';
import { TokenService } from './token.service';

@Global()
@Module({
  imports: [JwtModule.register({})],
  providers: [TokenService, PrincipalLoader, ScopeResolver],
  exports: [TokenService, PrincipalLoader, ScopeResolver],
})
export class AuthCoreModule {}
