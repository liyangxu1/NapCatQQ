import { describe, expect, test, vi } from 'vitest';
import jce from 'jce';
import SendStrangerLikePacket, {
  decodeJceWrapper,
  encodeJceWrapper,
  STRANGER_LIKE_COMMAND,
  STRANGER_LIKE_SOURCE,
} from '@/napcat-core/packet/transformer/action/SendStrangerLike';
import {
  executeStrangerLike,
  normalizeStrangerLikePayload,
  splitStrangerLikeCounts,
} from '@/napcat-onebot/action/extends/strangerLike';

type JceRecord = Record<number | string, unknown>;

function decodeRequest (data: Buffer) {
  const request = decodeJceWrapper(data) as JceRecord;
  const head = request[0] as JceRecord;
  return { request, head };
}

function buildResponse (code: number, message: string): Buffer {
  const response = jce.encode([
    jce.encodeNested([0, 0, 0, code, message]),
  ]);
  return encodeJceWrapper({ RspFavorite: response }, 'VisitorSvc', 'ReqFavorite', 123);
}

function buildNestedResponse (code: number, message: string): Buffer {
  const response = jce.encode([
    [jce.encodeNested([0, 0, 0, code, message])],
  ]);
  return encodeJceWrapper({ RspFavorite: response }, 'VisitorSvc', 'ReqFavorite', 123);
}

describe('陌生人点赞数据包', () => {
  test('使用 UIN、source=66 和指定请求次数构包', () => {
    const packet = SendStrangerLikePacket.build(123456789, 987654321, 20, 123);
    const { request, head } = decodeRequest(packet.data);

    expect(packet.cmd).toBe(STRANGER_LIKE_COMMAND);
    expect(head[0]).toBe(123456789);
    expect(head[2]).toBe(123);
    expect(head[5]).toBeUndefined();
    expect(request[1]).toBe(987654321);
    expect(request[2]).toBe(0);
    expect(request[3]).toBe(STRANGER_LIKE_SOURCE);
    expect(request[4]).toBe(20);
  });

  test('解析服务端结果码和消息', () => {
    expect(SendStrangerLikePacket.parse(buildResponse(0, '成功'))).toEqual({
      code: 0,
      message: '成功',
    });
    expect(SendStrangerLikePacket.parse(buildNestedResponse(5, '失败'))).toEqual({
      code: 5,
      message: '失败',
    });
  });
});

describe('陌生人点赞动作', () => {
  test.each([
    [1, [1]],
    [20, [20]],
    [21, [20, 1]],
    [50, [20, 20, 10]],
  ])('将 %i 次正确拆包', (times, expected) => {
    expect(splitStrangerLikeCounts(times)).toEqual(expected);
  });

  test.each([
    [{ user_id: '1234', times: 1 }, 'user_id'],
    [{ user_id: '1234567890123', times: 1 }, 'user_id'],
    [{ user_id: '12345a', times: 1 }, 'user_id'],
    [{ user_id: '123456', times: 0 }, 'times'],
    [{ user_id: '123456', times: 51 }, 'times'],
    [{ user_id: '123456', times: 1.5 }, 'times'],
    [{ user_id: '123456', times: 'abc' }, 'times'],
  ])('拒绝非法参数 %#', (payload, message) => {
    expect(() => normalizeStrangerLikePayload(payload)).toThrow(message);
  });

  test('三包全部成功时返回完整结果', async () => {
    const send = vi.fn().mockResolvedValue({ code: 0, message: '' });
    const result = await executeStrangerLike('987654321', 50, send, 0);

    expect(send.mock.calls.map(call => call[0])).toEqual([20, 20, 10]);
    expect(result).toMatchObject({
      requested_count: 50,
      accepted_count: 50,
      status: 'success',
      complete: true,
    });
  });

  test('首包失败后立即停止', async () => {
    const send = vi.fn().mockResolvedValue({ code: 5, message: '失败' });
    const result = await executeStrangerLike('987654321', 50, send, 0);

    expect(send).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ accepted_count: 0, status: 'failed', complete: false });
  });

  test('第二包失败后返回部分成功且不发送第三包', async () => {
    const send = vi.fn()
      .mockResolvedValueOnce({ code: 0, message: '' })
      .mockResolvedValueOnce({ code: 5, message: '失败' });
    const result = await executeStrangerLike('987654321', 50, send, 0);

    expect(send).toHaveBeenCalledTimes(2);
    expect(result).toMatchObject({ accepted_count: 20, status: 'partial', complete: false });
  });

  test('超时或异常后停止并保留错误', async () => {
    const send = vi.fn().mockRejectedValue(new Error('请求超时'));
    const result = await executeStrangerLike('987654321', 50, send, 0);

    expect(send).toHaveBeenCalledTimes(1);
    expect(result.attempts[0]).toEqual({ count: 20, code: -1, message: '请求超时' });
  });
});
