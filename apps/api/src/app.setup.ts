import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';

/**
 * App-wide middleware and pipes. Shared by main.ts and the e2e tests,
 * so the tests run against exactly the same configuration as production.
 */
export function configureApp(app: INestApplication): void {
  // Every route lives under /api, so the frontend can proxy /api/* to this
  // server with the same paths (and the same cookie paths) on both sides.
  app.setGlobalPrefix('api');

  // Fills req.cookies (needed for the refresh token cookie).
  app.use(cookieParser());

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // strip properties that are not in the DTO
      forbidNonWhitelisted: true, // ...and reject the request if any were sent
      transform: true, // turn the JSON body into a DTO instance (runs @Transform)
    }),
  );
}
