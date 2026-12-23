import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';

/**
 * The single Prisma client of the app, injectable anywhere through Nest's DI.
 * Prisma 7 connects through a driver adapter; here the `pg` driver.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(config: ConfigService) {
    super({
      adapter: new PrismaPg({
        connectionString: config.getOrThrow<string>('DATABASE_URL'),
      }),
    });
  }

  // Close the connection pool when the app shuts down (also keeps e2e tests from hanging).
  async onModuleDestroy() {
    await this.$disconnect();
  }
}
