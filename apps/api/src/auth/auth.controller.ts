import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { PublicUser, UsersService } from '../users/users.service';
import { AuthResult, AuthService } from './auth.service';
import { CurrentUser } from './decorators/current-user.decorator';
import { Public } from './decorators/public.decorator';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import type { AuthUser } from './guards/jwt-auth.guard';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly users: UsersService,
  ) {}

  // 201 Created (Nest's default for POST): a new user is created.
  @Public()
  @Post('register')
  register(@Body() dto: RegisterDto): Promise<AuthResult> {
    return this.auth.register(dto);
  }

  // 200 OK: logging in creates no resource.
  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() dto: LoginDto): Promise<AuthResult> {
    return this.auth.login(dto);
  }

  // Protected by the global guard: no @Public().
  @Get('me')
  async me(@CurrentUser() authUser: AuthUser): Promise<PublicUser> {
    // Read from the DB, not just the token: the account may have been deleted
    // or changed since the token was issued.
    const user = await this.users.findById(authUser.id);
    if (!user) {
      throw new UnauthorizedException('User no longer exists');
    }
    return user;
  }
}
