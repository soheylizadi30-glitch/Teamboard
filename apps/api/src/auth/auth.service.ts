import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { Prisma } from '../generated/prisma/client';
import { PublicUser, UsersService } from '../users/users.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

/** Claims inside the access token. `sub` (subject) is the standard JWT claim for the user id. */
export interface JwtPayload {
  sub: string;
  email: string;
}

export interface AuthResult {
  user: PublicUser;
  accessToken: string;
}

@Injectable()
export class AuthService {
  /**
   * Hash of a throwaway password, used when the email does not exist so that
   * login takes the same time either way (see `login`).
   */
  private readonly dummyHash = argon2.hash('teamboard-timing-safe-dummy');

  constructor(
    private readonly users: UsersService,
    private readonly jwt: JwtService,
  ) {}

  async register(dto: RegisterDto): Promise<AuthResult> {
    const existing = await this.users.findByEmailWithPassword(dto.email);
    if (existing) {
      throw new ConflictException('Email is already registered');
    }

    // argon2id by default; the salt is generated and stored inside the hash string.
    const passwordHash = await argon2.hash(dto.password);

    try {
      const user = await this.users.create({
        email: dto.email,
        name: dto.name,
        passwordHash,
      });
      return { user, accessToken: await this.signAccessToken(user) };
    } catch (error) {
      // Two sign-ups with the same email at the same moment: the check above passed
      // for both, but the database's unique constraint rejects the second one.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Email is already registered');
      }
      throw error;
    }
  }

  async login(dto: LoginDto): Promise<AuthResult> {
    const user = await this.users.findByEmailWithPassword(dto.email);

    // Always run one argon2 verify, even for an unknown email, so response time
    // does not reveal whether an account exists.
    const passwordOk = await argon2.verify(
      user?.passwordHash ?? (await this.dummyHash),
      dto.password,
    );

    // Same message for "no such email" and "wrong password".
    if (!user || !passwordOk) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const { passwordHash: _passwordHash, ...publicUser } = user;
    return { user: publicUser, accessToken: await this.signAccessToken(user) };
  }

  private signAccessToken(user: { id: string; email: string }) {
    const payload: JwtPayload = { sub: user.id, email: user.email };
    // Secret and expiry come from JwtModule's config in AuthModule.
    return this.jwt.signAsync(payload);
  }
}
