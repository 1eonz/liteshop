/** 从公开入口导入运行时常量，与原始 YAML 对照，防止声明通过而实际请求发错接口。 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { API_BASE, routes } from '@liteshop/shared-types';
import { parse } from 'yaml';

const file = new URL('../../../../docs/api-contracts/v2/openapi.yaml', import.meta.url);
const contract = parse(await readFile(file, 'utf8'));

// 从原始路径反查每个操作，兼顾不同 HTTP 方法共用路径和导出多余旧路由两种回归。
test('运行时路由完整保留方法、路径、授权条件和相对前缀', () => {
  assert.equal(API_BASE, contract.servers[0].url);
  const names = [];
  for (const [path, methods] of Object.entries(contract.paths)) {
    for (const [method, operation] of Object.entries(methods)) {
      if (!operation.operationId) continue;
      names.push(operation.operationId);
      assert.deepEqual(routes[operation.operationId], {
        path,
        method: method.toUpperCase(),
        bearer: (operation.security ?? contract.security ?? []).some((item) => 'Bearer' in item),
      });
    }
  }
  assert.deepEqual(Object.keys(routes).sort(), names.sort());
});

// 检查业务请求和平台通知两套互斥的请求头规则，防止对回调附加登录态或业务幂等标识。
test('所有业务写入要求防重标识，平台通知保留独立协议', () => {
  for (const [id, route] of Object.entries(routes)) {
    const operation = contract.paths[route.path][route.method.toLowerCase()];
    // 引用和内联参数的必填性需要一起判断，避免漏查复用参数。
    const requiredHeaders = operation.parameters
      .map((parameter) => {
        if (!parameter.$ref) return parameter;
        const name = parameter.$ref.split('/').at(-1);
        return contract.components.parameters[name];
      })
      .filter((parameter) => parameter.in === 'header' && parameter.required)
      .map((parameter) => parameter.name);
    if (id === 'wechatCallback') {
      assert.deepEqual(requiredHeaders.sort(), [
        'Wechatpay-Nonce', 'Wechatpay-Serial', 'Wechatpay-Signature', 'Wechatpay-Timestamp',
      ]);
      assert.equal(operation.responses['200'].content, undefined);
      continue;
    }
    assert.deepEqual(requiredHeaders, route.method === 'GET' ? [] : ['X-Request-Id'], id);
  }
});

// 同时核对具名枚举和 DTO 内联枚举，避免生成器改前缀、改大小写导致调用方失配。
test('每个业务模型均可具名导入，枚举保持大写字面量约定', async () => {
  const types = await readFile(new URL('../generated/openapi.d.ts', import.meta.url), 'utf8');
  for (const [name, model] of Object.entries(contract.components.schemas)) {
    assert.ok(types.includes(`export type ${name} = components['schemas']['${name}'];`), name);
    for (const property of [model, ...Object.values(model.properties ?? {})]) {
      if (property.type !== 'string') continue;
      for (const option of property.enum ?? []) assert.match(option, /^[A-Z][A-Z0-9_]*$/);
    }
  }
});
