import type { StrangerLikePacketResult } from '@/napcat-core/packet/transformer/action/SendStrangerLike';
import { STRANGER_LIKE_SOURCE } from '@/napcat-core/packet/transformer/action/SendStrangerLike';

export const STRANGER_LIKE_MAX_PER_REQUEST = 20;
export const STRANGER_LIKE_MAX_TOTAL = 50;
export const STRANGER_LIKE_BATCH_INTERVAL_MS = 300;

export interface StrangerLikeAttempt {
  count: number;
  code: number;
  message: string;
}

export interface SendStrangerLikeResult {
  user_id: string;
  requested_count: number;
  accepted_count: number;
  status: 'success' | 'partial' | 'failed';
  complete: boolean;
  source: number;
  attempts: StrangerLikeAttempt[];
}

export interface StrangerLikePayloadValue {
  user_id: string | number;
  times: string | number;
}

export function normalizeStrangerLikePayload (payload: StrangerLikePayloadValue): { userId: string, times: number; } {
  const userId = String(payload.user_id).trim();
  if (!/^\d{5,12}$/.test(userId)) {
    throw new Error('user_id 必须是 5-12 位 QQ 号');
  }
  const times = Number(payload.times);
  if (!Number.isInteger(times) || times < 1 || times > STRANGER_LIKE_MAX_TOTAL) {
    throw new Error(`times 必须是 1-${STRANGER_LIKE_MAX_TOTAL} 的整数`);
  }
  return { userId, times };
}

export function splitStrangerLikeCounts (times: number): number[] {
  const counts: number[] = [];
  let remaining = times;
  while (remaining > 0) {
    const count = Math.min(remaining, STRANGER_LIKE_MAX_PER_REQUEST);
    counts.push(count);
    remaining -= count;
  }
  return counts;
}

const wait = (milliseconds: number) => new Promise<void>(resolve => setTimeout(resolve, milliseconds));

export async function executeStrangerLike (
  userId: string,
  times: number,
  send: (count: number) => Promise<StrangerLikePacketResult>,
  batchIntervalMs: number = STRANGER_LIKE_BATCH_INTERVAL_MS
): Promise<SendStrangerLikeResult> {
  const attempts: StrangerLikeAttempt[] = [];
  let acceptedCount = 0;
  const counts = splitStrangerLikeCounts(times);

  for (let index = 0; index < counts.length; index++) {
    const count = counts[index];
    if (count === undefined) break;
    let result: StrangerLikePacketResult;
    try {
      result = await send(count);
    } catch (error) {
      attempts.push({
        count,
        code: -1,
        message: error instanceof Error ? error.message : String(error),
      });
      break;
    }
    attempts.push({ count, code: result.code, message: result.message });
    if (result.code !== 0) break;
    acceptedCount += count;
    if (index < counts.length - 1 && batchIntervalMs > 0) {
      await wait(batchIntervalMs);
    }
  }

  const complete = acceptedCount === times;
  return {
    user_id: userId,
    requested_count: times,
    accepted_count: acceptedCount,
    status: complete ? 'success' : acceptedCount > 0 ? 'partial' : 'failed',
    complete,
    source: STRANGER_LIKE_SOURCE,
    attempts,
  };
}
