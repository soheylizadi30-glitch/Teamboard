import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';

export interface IssuedRefreshToken {
  token: string; // raw value, only ever sent to the client in the cookie
  expiresAt: Date;
}

@Injectable()
export class RefreshTokenService {
  private readonly ttlMs: number;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService,
  ) {
    const days = Number(config.getOrThrow<string>('REFRESH_TOKEN_TTL_DAYS'));
    this.ttlMs = days * 24 * 60 * 60 * 1000;
  }

  /** Starts a new session (family) on login/register, or continues one on rotation. */
  async issue(
    userId: string,
    familyId: string = randomUUID(),
  ): Promise<IssuedRefreshToken> {
    // 32 random bytes: unguessable, so a fast hash (SHA-256) is enough to store it.
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + this.ttlMs);

    await this.prisma.refreshToken.create({
      data: { tokenHash: this.hash(token), familyId, userId, expiresAt },
    });
    return { token, expiresAt };
  }

  /**
   * Exchanges a valid refresh token for a new one (rotation).
   * Returns the user id so the caller can issue a new access token.
   */
  async rotate(
    rawToken: string,
  ): Promise<{ userId: string; refreshToken: IssuedRefreshToken }> {
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: this.hash(rawToken) },
    });

    if (!stored) {
      throw new UnauthorizedException('Invalid refresh token');
    }
    if (stored.revokedAt) {
      // Already used once: someone replayed it (a stolen copy). Kill the session.
      await this.revokeFamily(stored.familyId);
      throw new UnauthorizedException('Refresh token reuse detected');
    }
    if (stored.expiresAt <= new Date()) {
      throw new UnauthorizedException('Refresh token expired');
    }

    // Conditional update: only one of two concurrent requests can revoke it.
    const { count } = await this.prisma.refreshToken.updateMany({
      where: { id: stored.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (count === 0) {
      // Lost the race to another request with the same token: treat as reuse.
      await this.revokeFamily(stored.familyId);
      throw new UnauthorizedException('Refresh token reuse detected');
    }

    const refreshToken = await this.issue(stored.userId, stored.familyId);
    return { userId: stored.userId, refreshToken };
  }

  /** Logout: ends the session the token belongs to. Unknown tokens are ignored. */
  async revoke(rawToken: string): Promise<void> {
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: this.hash(rawToken) },
    });
    if (stored) {
      await this.revokeFamily(stored.familyId);
    }
  }

  private async revokeFamily(familyId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private hash(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
