/**
 * 铃声工具。
 *
 * 用 Web Audio API 合成，不依赖任何音频文件。
 * 课前提醒 / 上课铃 / 下课铃各有不同的节奏。
 */

let audioContext: AudioContext | null = null;
let unlocked = false;

/** 用户第一次交互时解锁音频 */
export function unlockAudio() {
  if (unlocked) return;
  try {
    const Ctor =
      window.AudioContext ?? (window as any).webkitAudioContext;
    if (!Ctor) return;
    audioContext = new Ctor();
    if (audioContext.state === 'suspended') {
      audioContext.resume();
    }
    unlocked = true;
  } catch {
    // 某些浏览器会拒绝，静默失败即可
  }
}

function getCtx(): AudioContext | null {
  if (!audioContext) {
    try {
      const Ctor =
        window.AudioContext ?? (window as any).webkitAudioContext;
      if (!Ctor) return null;
      audioContext = new Ctor();
    } catch {
      return null;
    }
  }
  if (audioContext.state === 'suspended') audioContext.resume();
  return audioContext;
}

/**
 * 播放一个音符。
 * @param freq 频率 Hz
 * @param at 相对当前时间的偏移（秒）
 * @param duration 持续时长（秒）
 * @param gain 音量 0-1
 */
function note(
  ctx: AudioContext,
  freq: number,
  at: number,
  duration: number,
  gain = 0.25,
) {
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  const start = ctx.currentTime + at;

  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, start);

  // 柔和的起音和衰减，避免爆音
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(gain, start + 0.015);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  osc.connect(amp);
  amp.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.05);
}

/** 课前提醒：两声轻柔的提示音 */
export function playPreClassBell() {
  const ctx = getCtx();
  if (!ctx) return;
  note(ctx, 880, 0, 0.28, 0.16);
  note(ctx, 1046.5, 0.35, 0.28, 0.16);
}

/** 上课铃：三声上行 */
export function playStartBell() {
  const ctx = getCtx();
  if (!ctx) return;
  note(ctx, 659.25, 0, 0.4, 0.22);
  note(ctx, 783.99, 0.28, 0.4, 0.22);
  note(ctx, 1046.5, 0.56, 0.7, 0.24);
}

/**
 * 下课铃：连续八组急促的铃声（类似现实里的下课铃）。
 * 持续约 4 秒。
 */
export function playEndBell() {
  const ctx = getCtx();
  if (!ctx) return;
  for (let i = 0; i < 8; i++) {
    note(ctx, 1318.5, i * 0.5, 0.12, 0.3);
    note(ctx, 1046.5, i * 0.5 + 0.16, 0.12, 0.3);
  }
}

/** 提示音（评语保存成功等） */
export function playChime() {
  const ctx = getCtx();
  if (!ctx) return;
  note(ctx, 1318.5, 0, 0.2, 0.12);
  note(ctx, 1760, 0.12, 0.3, 0.1);
}

/** 错误提示 */
export function playError() {
  const ctx = getCtx();
  if (!ctx) return;
  note(ctx, 220, 0, 0.2, 0.16);
  note(ctx, 174.6, 0.15, 0.25, 0.16);
}

/** 成就解锁 */
export function playAchievement() {
  const ctx = getCtx();
  if (!ctx) return;
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((f, i) => note(ctx, f, i * 0.11, 0.45, 0.2));
}
