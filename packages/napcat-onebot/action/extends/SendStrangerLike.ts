import { Static, Type } from '@sinclair/typebox';
import { GetPacketStatusDepends } from '@/napcat-onebot/action/packet/GetPacketStatus';
import { ActionName } from '@/napcat-onebot/action/router';
import { STRANGER_LIKE_SOURCE } from '@/napcat-core/packet/transformer/action/SendStrangerLike';
import {
  executeStrangerLike,
  normalizeStrangerLikePayload,
  SendStrangerLikeResult,
} from './strangerLike';

export const SendStrangerLikePayloadSchema = Type.Object({
  user_id: Type.Union([Type.String(), Type.Number()], { description: '对方 QQ 号' }),
  times: Type.Union([Type.Number(), Type.String()], { default: 1, description: '点赞次数，范围 1-50' }),
});

export type SendStrangerLikePayload = Static<typeof SendStrangerLikePayloadSchema>;

const AttemptSchema = Type.Object({
  count: Type.Number(),
  code: Type.Number(),
  message: Type.String(),
});

const ReturnSchema = Type.Object({
  user_id: Type.String(),
  requested_count: Type.Number(),
  accepted_count: Type.Number(),
  status: Type.Union([Type.Literal('success'), Type.Literal('partial'), Type.Literal('failed')]),
  complete: Type.Boolean(),
  source: Type.Number(),
  attempts: Type.Array(AttemptSchema),
});

export class SendStrangerLike extends GetPacketStatusDepends<SendStrangerLikePayload, SendStrangerLikeResult> {
  override actionName = ActionName.SendStrangerLike;
  override payloadSchema = SendStrangerLikePayloadSchema;
  override returnSchema = ReturnSchema;
  override actionSummary = '发送陌生人点赞';
  override actionDescription = '通过陌生人点赞列表入口给指定 QQ 点赞';
  override actionTags = ['用户扩展'];
  override payloadExample = {
    user_id: '123456789',
    times: 50,
  };

  override returnExample = {
    user_id: '123456789',
    requested_count: 50,
    accepted_count: 50,
    status: 'success',
    complete: true,
    source: STRANGER_LIKE_SOURCE,
    attempts: [
      { count: 20, code: 0, message: '' },
      { count: 20, code: 0, message: '' },
      { count: 10, code: 0, message: '' },
    ],
  };

  async _handle (payload: SendStrangerLikePayload): Promise<SendStrangerLikeResult> {
    const { userId, times } = normalizeStrangerLikePayload(payload);
    return executeStrangerLike(
      userId,
      times,
      count => this.core.apis.PacketApi.pkt.operation.SendStrangerLike(Number(userId), count)
    );
  }
}
