import jce from 'jce';
import type { OidbPacket } from '@/napcat-core/packet/transformer/base';

export const STRANGER_LIKE_SOURCE = 66;
export const STRANGER_LIKE_COMMAND = 'VisitorSvc.ReqFavorite';

export interface StrangerLikePacketResult {
  code: number;
  message: string;
}

type JceRecord = Record<number | string, unknown>;

function asJceRecord (value: unknown, field: string): JceRecord {
  if (!value || typeof value !== 'object') {
    throw new Error(`陌生人点赞响应缺少${field}`);
  }
  return value as JceRecord;
}

export function encodeJceWrapper (map: Record<string, Buffer>, servant: string, func: string, requestId: number): Buffer {
  return jce.encode([
    null,
    3,
    0,
    0,
    requestId,
    servant,
    func,
    jce.encode([map]),
    0,
    {},
    {},
  ]);
}

export function decodeJceWrapper (data: Buffer): unknown {
  const wrapper = asJceRecord(jce.decode(data), '外层结构');
  const encodedMap = wrapper[7];
  if (!Buffer.isBuffer(encodedMap)) {
    throw new Error('陌生人点赞响应缺少数据区');
  }

  const mapContainer = asJceRecord(jce.decode(encodedMap)[0], '数据映射');
  const firstKey = Object.keys(mapContainer)[0];
  if (!firstKey) {
    throw new Error('陌生人点赞响应数据映射为空');
  }

  const nestedValue = mapContainer[firstKey];
  let nestedBuffer: Buffer;
  if (Buffer.isBuffer(nestedValue)) {
    nestedBuffer = nestedValue;
  } else {
    const nestedMap = asJceRecord(nestedValue, '嵌套数据映射');
    const nestedKey = Object.keys(nestedMap)[0];
    if (!nestedKey || !Buffer.isBuffer(nestedMap[nestedKey])) {
      throw new Error('陌生人点赞响应嵌套数据无效');
    }
    nestedBuffer = nestedMap[nestedKey];
  }

  return jce.decode(nestedBuffer)[0];
}

class SendStrangerLike {
  build (selfUin: number, targetUin: number, count: number, requestId: number): OidbPacket {
    const requestHead = jce.encodeNested([
      selfUin,
      1,
      requestId,
      1,
      0,
      null,
    ]);
    const request = jce.encode([
      jce.encodeNested([
        requestHead,
        targetUin,
        0,
        STRANGER_LIKE_SOURCE,
        count,
      ]),
    ]);
    const body = encodeJceWrapper(
      { ReqFavorite: request },
      'VisitorSvc',
      'ReqFavorite',
      requestId
    );

    return {
      cmd: STRANGER_LIKE_COMMAND,
      data: Buffer.from(body) as OidbPacket['data'],
    };
  }

  parse (data: Buffer): StrangerLikePacketResult {
    const decoded = decodeJceWrapper(data);
    const container = asJceRecord(decoded, '响应内容');
    const result = container[0] && typeof container[0] === 'object'
      ? asJceRecord(container[0], '结果结构')
      : container;
    const code = Number(result[3]);
    if (!Number.isFinite(code)) {
      throw new Error('陌生人点赞响应结果码无效');
    }
    return {
      code,
      message: String(result[4] ?? ''),
    };
  }
}

export default new SendStrangerLike();
