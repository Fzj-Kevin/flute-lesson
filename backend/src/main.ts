import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
import type { NextFunction, Request, Response } from 'express';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  app.enableCors({ origin: true, credentials: true });
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: false }),
  );

  // ---------------------------------------------------------------
  // 托管前端静态资源（单容器单域名部署形态）
  // 前端构建产物位于 frontend/dist，通过 STATIC_DIR 环境变量指定。
  // /api 与 /realtime 交给 Nest 处理，其余路径回退到 index.html（SPA 路由）
  //
  // 注意：必须在 app.listen() 之前注册，否则会晚于 Nest 的 404 兜底处理
  // ---------------------------------------------------------------
  const staticDir = process.env.STATIC_DIR ?? join(process.cwd(), 'public');
  const hasStatic = existsSync(join(staticDir, 'index.html'));

  if (hasStatic) {
    app.useStaticAssets(staticDir, { prefix: '/' });

    // SPA 回退：静态文件未命中时（serve-static 会 next()）返回 index.html
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') return next();
      if (req.path.startsWith('/api') || req.path.startsWith('/realtime')) {
        return next();
      }
      res.sendFile(join(staticDir, 'index.html'));
    });

    console.log(`  静态资源目录: ${staticDir}`);
  } else {
    console.log(`  未找到静态资源目录 (${staticDir})，仅提供 API`);
  }

  const port = Number(process.env.PORT ?? 3001);
  await app.listen(port, '0.0.0.0');

  console.log(`\n  长笛上课 App 后端已启动`);
  console.log(`  http://localhost:${port}\n`);
}

bootstrap();
