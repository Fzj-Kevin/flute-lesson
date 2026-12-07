import { Controller, Get } from '@nestjs/common';

/**
 * 公开健康检查接口（无需鉴权）
 * 供 Docker HEALTHCHECK / Zeabur 探活使用
 */
@Controller('health')
export class HealthController {
  @Get()
  check() {
    return {
      status: 'ok',
      app: 'flute-lesson',
      time: new Date().toISOString(),
    };
  }
}
