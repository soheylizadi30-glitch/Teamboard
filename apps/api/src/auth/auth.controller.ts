import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CookieOptions, Request, Response } from 'express';
import { PublicUser, UsersService } from '../users/users.service';
import { AuthResponse, AuthService, AuthSession } from './auth.service';
import { CurrentUser } from './decorators/current-user.decorator';
import { Public } from './decorators/public.decorator';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import type { AuthUser } from './guards/jwt-auth.guard';

const REFRESH_COOKIE = 'refresh_token';

@Controller('auth')
export class AuthController {
  private readonly cookieOptions: CookieOptions;

  constructor(
    private readonly auth: AuthService,
    private readonly users: UsersService,
    config: ConfigService,
  ) {
    this.cookieOptions = {
      httpOnly: true, // not readable from JavaScript (protects against XSS theft)
      secure: config.get('NODE_ENV') === 'production', // HTTPS only in production
      sameSite: 'lax', // not sent on cross-site POSTs (protects /refresh from CSRF)
      path: '/api/auth', // only sent to the auth routes, not to every API call
    };
  }

  // 201 Created (Nest's default for POST): a new user is created.
  @Public()
  @Post('register')
  async register(
    @Body() dto: RegisterDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    return this.sendSession(res, await this.auth.register(dto));
  }

  // 200 OK: logging in creates no resource.
  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    return this.sendSession(res, await this.auth.login(dto));
  }

  // Public: the access token may already be expired; the refresh cookie is the credential.
  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    const token = this.readRefreshCookie(req);
    if (!token) {
      throw new UnauthorizedException('Missing refresh token');
    }
    try {
      return this.sendSession(res, await this.auth.refresh(token));
    } catch (error) {
      // The cookie is useless now (invalid, expired or reused): remove it.
      res.clearCookie(REFRESH_COOKIE, this.cookieOptions);
      throw error;
    }
  }

  // 204 No Content. Works even without a valid session, so logging out never fails.
  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    const token = this.readRefreshCookie(req);
    if (token) {
      await this.auth.logout(token);
    }
    res.clearCookie(REFRESH_COOKIE, this.cookieOptions);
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

  /** Puts the refresh token in the cookie and returns the JSON body. */
  private sendSession(res: Response, session: AuthSession): AuthResponse {
    res.cookie(REFRESH_COOKIE, session.refreshToken.token, {
      ...this.cookieOptions,
      expires: session.refreshToken.expiresAt,
    });
    return { user: session.user, accessToken: session.accessToken };
  }

  private readRefreshCookie(req: Request): string | undefined {
    const value: unknown = req.cookies?.[REFRESH_COOKIE];
    return typeof value === 'string' && value.length > 0 ? value : undefined;
  }
}
