import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { join } from 'node:path';
import { mkdirSync } from 'node:fs';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { LessonsModule } from './lessons/lessons.module';
import { ReviewsModule } from './reviews/reviews.module';
import { MessagesModule } from './messages/messages.module';
import { PlansModule } from './plans/plans.module';
import { ResourcesModule } from './resources/resources.module';
import { GamificationModule } from './gamification/gamification.module';
import { AiModule } from './ai/ai.module';
import { RealtimeModule } from './realtime/realtime.module';
import { SeedModule } from './seed/seed.module';
import { AssignmentsModule } from './assignments/assignments.module';
import { entities } from './entities';
import { HealthController } from './health.controller';

/**
 * 解析 SQLite 数据库路径，并确保其父目录存在。
 * 容器部署时 DB_PATH 指向持久卷挂载点（如 /data）。
 */
function resolveDbPath(): string {
  const dbPath =
    process.env.DB_PATH ?? join(process.cwd(), 'data', 'flute-lesson.sqlite');
  const dir = join(dbPath, '..');
  try {
    mkdirSync(dir, { recursive: true });
  } catch {
    // 目录已存在或无权限，交由 TypeORM 报错
  }
  return dbPath;
}

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRoot({
      type: 'better-sqlite3',
      database: resolveDbPath(),
      entities,
      synchronize: true,
      logging: false,
    }),
    AuthModule,
    UsersModule,
    LessonsModule,
    ReviewsModule,
    MessagesModule,
    PlansModule,
    ResourcesModule,
    GamificationModule,
    AiModule,
    RealtimeModule,
    SeedModule,
    AssignmentsModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
