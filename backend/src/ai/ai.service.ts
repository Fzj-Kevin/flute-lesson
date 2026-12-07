import { Injectable, Logger } from '@nestjs/common';

export interface AiRequest {
  /** 评语草稿上下文 */
  scores?: Record<string, number>;
  tags?: string[];
  /** 老师已写的内容 */
  draft?: string;
  /** 课程信息 */
  lessonType?: string;
  /** 学生最近的练习情况 */
  recentPlans?: Array<{ title: string; status: string; category: string }>;
  /** 上次评语 */
  previousComment?: string;
  /** 老师额外指令 */
  instruction?: string;
}

export interface AiSuggestion {
  text: string;
  source: 'ai' | 'template';
}

/**
 * AI 评语辅助。
 *
 * 两种模式：
 *   1. 有 API Key（OPENAI_API_KEY 等）→ 调用大模型，可流式返回
 *   2. 没有 → 用本地模板引擎生成（离线可用）
 *
 * 这样功能不会因为缺 Key 就完全不可用。
 */
@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  /** 当前配置的模型提供方 */
  get provider(): 'openai' | 'anthropic' | 'local' {
    if (process.env.OPENAI_API_KEY) return 'openai';
    if (process.env.ANTHROPIC_API_KEY) return 'anthropic';
    return 'local';
  }

  get hasRemoteAI(): boolean {
    return this.provider !== 'local';
  }

  /**
   * 生成评语建议。
   * @param onChunk 逐段回调，用于流式输出
   */
  async suggest(
    req: AiRequest,
    onChunk?: (chunk: string) => void,
  ): Promise<AiSuggestion> {
    if (this.hasRemoteAI) {
      try {
        const text = await this.callRemote(req, onChunk);
        if (text) return { text, source: 'ai' };
      } catch (err) {
        this.logger.warn(`远程 AI 调用失败，改用本地模板: ${err}`);
      }
    }
    const text = this.buildLocalSuggestion(req);
    if (onChunk) {
      // 本地也分段推，模拟流式体验
      for (const part of text.match(/.{1,12}/gs) ?? []) {
        onChunk(part);
        await new Promise((r) => setTimeout(r, 12));
      }
    }
    return { text, source: 'template' };
  }

  /** 调用远程大模型（原生 fetch，不引入 SDK） */
  private async callRemote(
    req: AiRequest,
    onChunk?: (chunk: string) => void,
  ): Promise<string> {
    const prompt = this.buildPrompt(req);

    if (this.provider === 'openai') {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
          model: process.env.OPENAI_MODEL ?? 'gpt-4o-mini',
          messages: [
            {
              role: 'system',
              content:
                '你是一位耐心专业的长笛老师，正在为学生写课后评语。语气亲切、具体、可执行。' +
                '评语控制在 150 字以内，不要空话套话。',
            },
            { role: 'user', content: prompt },
          ],
          stream: !!onChunk,
          temperature: 0.7,
        }),
      });

      if (!res.ok) {
        throw new Error(`OpenAI ${res.status}: ${await res.text()}`);
      }

      if (!onChunk) {
        const json = await res.json();
        return json?.choices?.[0]?.message?.content ?? '';
      }

      // 流式解析 SSE
      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let full = '';
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const data = trimmed.slice(5).trim();
          if (data === '[DONE]') continue;
          try {
            const parsed = JSON.parse(data);
            const delta = parsed?.choices?.[0]?.delta?.content;
            if (delta) {
              full += delta;
              onChunk(delta);
            }
          } catch {
            // 忽略解析失败的片段
          }
        }
      }
      return full;
    }

    // Anthropic
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY!,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: process.env.ANTHROPIC_MODEL ?? 'claude-sonnet-4-20250514',
        max_tokens: 500,
        messages: [{ role: 'user', content: prompt }],
      }),
    });

    if (!res.ok) {
      throw new Error(`Anthropic ${res.status}: ${await res.text()}`);
    }
    const json = await res.json();
    return (json?.content ?? []).map((c: any) => c.text ?? '').join('');
  }

  /** 组装 prompt */
  private buildPrompt(req: AiRequest): string {
    const parts: string[] = [];

    const scoreText = Object.entries(req.scores ?? {})
      .filter(([, v]) => typeof v === 'number')
      .map(([k, v]) => `${k}: ${v}/5`)
      .join(', ');
    if (scoreText) parts.push(`各维度评分 —— ${scoreText}`);

    if (req.tags?.length) {
      parts.push(`已勾选标签 —— ${req.tags.join('、')}`);
    }
    if (req.lessonType) {
      parts.push(
        `课程类型 —— ${req.lessonType === 'theory' ? '乐理课' : '长笛课'}`,
      );
    }
    if (req.recentPlans?.length) {
      parts.push(
        `近期练习计划 —— ${req.recentPlans
          .map((p) => `${p.title}(${p.status})`)
          .join('、')}`,
      );
    }
    if (req.previousComment) {
      parts.push(`上次评语 —— ${req.previousComment}`);
    }
    if (req.draft) {
      parts.push(`老师已写 —— ${req.draft}`);
    }
    if (req.instruction) {
      parts.push(`老师要求 —— ${req.instruction}`);
    }

    return parts.join('\n');
  }

  /**
   * 本地模板引擎 —— 没有 API Key 时的兜底。
   * 基于老师勾选的标签拼句子。
   */
  private buildLocalSuggestion(req: AiRequest): string {
    const {
      SCORE_DIMENSIONS,
      buildComment,
    } = require('../reviews/review-presets');

    const base = buildComment(
      req.scores ?? {},
      req.tags ?? [],
      req.lessonType,
    );

    const extras: string[] = [];

    // 挑出评分最低的维度，针对性建议
    const scored = SCORE_DIMENSIONS.filter(
      (d) => typeof req.scores?.[d.key] === 'number',
    ).sort(
      (a, b) => (req.scores?.[a.key] ?? 0) - (req.scores?.[b.key] ?? 0),
    );

    const lowest = scored[0];
    if (lowest && (req.scores?.[lowest.key] ?? 5) <= 3) {
      const advice: Record<string, string> = {
        tone: '建议用长笛哨片练习气息稳定度，找回干净的共鸣。',
        intonation: '建议每天用调音器做 5 分钟音阶慢练，先解决升降号。',
        rhythm: '建议用节拍器慢速练习，重点是切分和附点的时值。',
        breath: '建议做腹式呼吸练习，吸 4 拍、呼 8 拍，控制气流。',
        articulation: '建议用 "tu" 或 "tu-ku" 练习吐音的双吐与断连。',
        technique: '建议把难点单独抽出来，用节拍器分节慢练。',
        musicality: '建议多听原版录音，模仿乐句的呼吸与力度走向。',
        practice: '建议固定一个时间段练琴，比如每天晚饭后 30 分钟。',
      };
      if (advice[lowest.key]) {
        extras.push(advice[lowest.key]);
      }
    }

    // 已有的计划没完成，提醒一下
    const pending = (req.recentPlans ?? []).filter(
      (p) => p.status === 'pending' || p.status === 'in_progress',
    );
    if (pending.length) {
      extras.push(
        `另外，「${pending[0].title}」这个练习计划还没完成，这周记得安排时间。`,
      );
    }

    return [base, ...extras].filter(Boolean).join('\n');
  }
}
