import { afterEach, describe, expect, test, vi } from 'vitest';
import type { Request, Response } from 'express';
import { WebUiDataRuntime } from '@/napcat-webui-backend/src/helper/Data';
import { QQSwitchAccountHandler } from '@/napcat-webui-backend/src/api/QQLogin';

vi.mock('@/napcat-webui-backend/index', () => ({
  WebUiConfig: {
    getAutoLoginAccount: vi.fn(),
    UpdateAutoLoginAccount: vi.fn(),
  },
}));

const originalSwitchFlag = process.env['NAPCAT_EXPERIMENTAL_HOT_ACCOUNT_SWITCH'];

function createResponse () {
  const body: { value?: unknown; } = {};
  const response = {
    status: vi.fn(() => response),
    json: vi.fn((value: unknown) => {
      body.value = value;
      return response;
    }),
  } as unknown as Response;
  return { body, response };
}

afterEach(() => {
  if (originalSwitchFlag === undefined) {
    delete process.env['NAPCAT_EXPERIMENTAL_HOT_ACCOUNT_SWITCH'];
  } else {
    process.env['NAPCAT_EXPERIMENTAL_HOT_ACCOUNT_SWITCH'] = originalSwitchFlag;
  }
  WebUiDataRuntime.setQQLoginStatus(false);
  WebUiDataRuntime.setSwitchAccountCall(async () => ({
    result: false,
    message: '同进程切换账号功能未初始化',
  }));
});

describe('同进程切换账号接口', () => {
  test('默认关闭实验能力', async () => {
    delete process.env['NAPCAT_EXPERIMENTAL_HOT_ACCOUNT_SWITCH'];
    const { body, response } = createResponse();
    await QQSwitchAccountHandler(
      { body: { uin: '12345678' } } as Request,
      response,
      vi.fn()
    );
    expect(body.value).toMatchObject({
      code: -1,
      message: 'Hot account switch is disabled',
    });
  });

  test('只接受已登录状态和合法 QQ 号', async () => {
    process.env['NAPCAT_EXPERIMENTAL_HOT_ACCOUNT_SWITCH'] = '1';
    WebUiDataRuntime.setQQLoginStatus(true);
    const { body, response } = createResponse();
    await QQSwitchAccountHandler(
      { body: { uin: 'invalid' } } as Request,
      response,
      vi.fn()
    );
    expect(body.value).toMatchObject({
      code: -1,
      message: 'invalid uin',
    });
  });

  test('将切号结果和当前账号返回给调用方', async () => {
    process.env['NAPCAT_EXPERIMENTAL_HOT_ACCOUNT_SWITCH'] = '1';
    WebUiDataRuntime.setQQLoginStatus(true);
    WebUiDataRuntime.setSwitchAccountCall(async (uin) => ({
      result: true,
      message: '',
      currentUin: uin,
    }));
    const { body, response } = createResponse();
    await QQSwitchAccountHandler(
      { body: { uin: '12345678' } } as Request,
      response,
      vi.fn()
    );
    expect(body.value).toMatchObject({
      code: 0,
      data: {
        currentUin: '12345678',
      },
    });
  });
});
