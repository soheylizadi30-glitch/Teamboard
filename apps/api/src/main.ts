import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  configureApp(app);
  // 4000 by default: the Next.js frontend uses 3000 and proxies /api/* here.
  await app.listen(process.env.PORT ?? 4000);
}
void bootstrap();
