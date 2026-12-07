/**
 * 结构化评语预设。
 *
 * 老师用「点选」代替「打字」：
 *   1. 给各维度打分（1-5）
 *   2. 勾选标签（正面 / 待改进 / 建议）
 *   3. 系统自动拼成评语正文
 *   4. 老师只在最后补一两句（可选）
 */

export interface ScoreDimension {
  key: string;
  label: string;
  hint: string;
}

export interface TagOption {
  value: string;
  label: string;
  /** 自动拼进评语时的句子 */
  sentence: string;
  /** 语气分类 */
  tone: 'good' | 'needs-work' | 'neutral';
}

export const SCORE_DIMENSIONS: ScoreDimension[] = [
  { key: 'tone', label: '音色', hint: '声音的纯净度与共鸣' },
  { key: 'intonation', label: '音准', hint: '音高准确度' },
  { key: 'rhythm', label: '节奏', hint: '速度与时值稳定' },
  { key: 'breath', label: '气息', hint: '呼吸支撑与控制' },
  { key: 'articulation', label: '吐音', hint: '起音清晰度与连奏' },
  { key: 'technique', label: '技巧', hint: '指法、速度、灵活性' },
  { key: 'musicality', label: '音乐性', hint: '乐句与表现力' },
  { key: 'practice', label: '练琴习惯', hint: '练习的自觉与效率' },
];

export const TAG_OPTIONS: TagOption[] = [
  // 正面
  { value: 'good_tone', label: '音色干净', sentence: '音色干净、共鸣饱满。', tone: 'good' },
  { value: 'good_intonation', label: '音准很好', sentence: '音准稳定，几乎不需要修正。', tone: 'good' },
  { value: 'good_rhythm', label: '节奏稳', sentence: '节奏稳定，速度控制得当。', tone: 'good' },
  { value: 'good_breath', label: '气息足', sentence: '气息充足，长音支撑很好。', tone: 'good' },
  { value: 'good_progress', label: '进步明显', sentence: '相比上次有明显进步。', tone: 'good' },
  { value: 'good_musicality', label: '有音乐感', sentence: '乐句处理有音乐性，能抓住作品的情绪。', tone: 'good' },
  { value: 'good_homework', label: '作业完成得好', sentence: '布置的练习完成得很扎实。', tone: 'good' },
  { value: 'good_tempo', label: '速度提上来了', sentence: '演奏速度提升明显，技术已经比较稳定。', tone: 'good' },

  // 待改进
  { value: 'fix_tone', label: '音色要再干净', sentence: '音色还可以更干净，注意保持口腔的稳定。', tone: 'needs-work' },
  { value: 'fix_intonation', label: '音准要练', sentence: '音准还需要练习，建议用调音器慢练。', tone: 'needs-work' },
  { value: 'fix_rhythm', label: '节奏偏赶', sentence: '节奏略显急促，建议跟节拍器慢练。', tone: 'needs-work' },
  { value: 'fix_breath', label: '气息不够', sentence: '气息还可以更充足，注意横膈膜支撑，避免耸肩。', tone: 'needs-work' },
  { value: 'fix_articulation', label: '吐音要清楚', sentence: '吐音需要更清楚，起音和断连的区分要更明确。', tone: 'needs-work' },
  { value: 'fix_posture', label: '姿势要调整', sentence: '注意持笛姿势和手型，背要挺直。', tone: 'needs-work' },
  { value: 'fix_tempo', label: '速度别太快', sentence: '速度先压下来，把每个音吹准比吹快更重要。', tone: 'needs-work' },
  { value: 'fix_reading', label: '视奏要练', sentence: '视奏能力需要加强，建议每天做短时间的视奏练习。', tone: 'needs-work' },
  { value: 'fix_practice', label: '练琴要规律', sentence: '练习的规律性还可以加强，建议固定时间练习。', tone: 'needs-work' },
  { value: 'fix_tone_hole', label: '音孔没盖严', sentence: '有个别音孔没有完全盖严，注意手指抬起的幅度。', tone: 'needs-work' },

  // 中性 / 建议
  { value: 'suggest_scale', label: '建议加练音阶', sentence: '建议每天加练音阶和吐音练习。', tone: 'neutral' },
  { value: 'suggest_long_tone', label: '建议长音练习', sentence: '建议每天做 10 分钟长音练习，练习控制与稳定。', tone: 'neutral' },
  { value: 'suggest_etude', label: '建议加练练习曲', sentence: '建议配合练习曲巩固这个技术点。', tone: 'neutral' },
  { value: 'suggest_slow_practice', label: '建议慢练', sentence: '建议用慢速练习，把难点单独拎出来重复。', tone: 'neutral' },
  { value: 'suggest_record', label: '建议录音自查', sentence: '建议每次练习后录音自查，听问题比感觉更准。', tone: 'neutral' },
  { value: 'suggest_watch', label: '建议看演出视频', sentence: '建议多看一些优秀演奏视频，建立音响感觉。', tone: 'neutral' },
];

/** 评语模板：根据标签组合自动生成正文 */
export function buildComment(
  scores: Record<string, number>,
  tags: string[],
  lessonType?: string,
): string {
  const parts: string[] = [];

  const scored = SCORE_DIMENSIONS.filter((d) => typeof scores?.[d.key] === 'number');
  if (scored.length) {
    const avg = scored.reduce((s, d) => s + scores[d.key], 0) / scored.length;
    const level =
      avg >= 4.5
        ? '非常出色'
        : avg >= 3.8
          ? '相当不错'
          : avg >= 3
            ? '基本到位'
            : '还需要加强';
    parts.push(`本次课整体表现${level}。`);
  }

  const picked = TAG_OPTIONS.filter((t) => tags?.includes(t.value));

  const good = picked.filter((t) => t.tone === 'good');
  const bad = picked.filter((t) => t.tone === 'needs-work');
  const sug = picked.filter((t) => t.tone === 'neutral');

  if (good.length) {
    parts.push(`做得好的地方：${good.map((t) => t.label).join('、')}。`);
  }
  if (bad.length) {
    parts.push(`需要改进的地方：${bad.map((t) => t.label).join('、')}。`);
  }
  if (sug.length) {
    parts.push(`下次的练习建议：${sug.map((t) => t.label).join('、')}。`);
  }

  const detail = picked.map((t) => t.sentence).join('');
  if (detail) parts.push(detail);

  if (lessonType === 'theory') {
    parts.push('乐理方面建议把抽象的调式分析落到具体曲目上，多听多对比。');
  } else if (lessonType === 'flute') {
    parts.push('长笛课建议把本周的技术点带到日常练习里反复巩固。');
  }

  return parts.join('');
}

/** 评语导入导出格式 */
export interface ReviewExportFile {
  __app: string;
  __version: number;
  exportedAt: string;
  reviews: Array<{
    date: string;
    type: string;
    scores: Record<string, number>;
    tags: string[];
    comment: string;
    teacherNote: string;
    rating: number;
  }>;
}

/** 把评语导出成可分享的 JSON */
export function toExportFile(reviews: any[]): ReviewExportFile {
  return {
    __app: 'flute-lesson-reviews',
    __version: 1,
    exportedAt: new Date().toISOString(),
    reviews: reviews.map((r) => ({
      date: r.date,
      type: r.type,
      scores: r.scores ?? {},
      tags: r.tags ?? [],
      comment: r.comment ?? '',
      teacherNote: r.teacherNote ?? '',
      rating: r.rating ?? 3,
    })),
  };
}
