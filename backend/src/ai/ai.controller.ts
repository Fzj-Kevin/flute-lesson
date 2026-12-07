import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  Sse,
  UseGuards,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AiService } from './ai.service';

@Controller('ai')
@UseGuards(JwtAuthGuard)
export class AiController {
  constructor(private readonly ai: AiService) {}

  /** 当前 AI 状态（有没有配 Key） */
  @Get('status')
  status() {
    return {
      provider: this.ai.provider,
      hasRemoteAI: this.ai.hasRemoteAI,
      hint: this.ai.hasRemoteAI
        ? '已接入大模型'
        : '未配置 API Key，使用本地模板引擎（离线可用）',
    };
  }

  /**
   * 生成评语建议（非流式，一次性返回）
   */
  @Post('suggest')
  async suggest(@Body() body: any) {
    return this.ai.suggest(body);
  }

  /**
   * 流式生成评语建议。
   * 用 SSE，前端逐字显示。
   */
  @Post('suggest/stream')
  @Sse()
  suggestStream(@Body() body: any): Observable<MessageEvent> {
    return new Observable((observer) => {
      let cancelled = false;

      this.ai
        .suggest(body, (chunk) => {
          if (cancelled) return;
          observer.next({ data: JSON.stringify({ chunk }) } as MessageEvent);
        })
        .then((result) => {
          if (cancelled) return;
          observer.next({
            data: JSON.stringify({
              done: true,
              source: result.source,
              text: result.text,
            }),
          } as MessageEvent);
          observer.complete();
        })
        .catch((err) => {
          observer.next({
            data: JSON.stringify({ error: String(err) }),
          } as MessageEvent);
          observer.complete();
        });

      return () => {
        cancelled = true;
      };
    });
  }
}
