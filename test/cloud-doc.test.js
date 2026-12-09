import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BridgeError } from '../src/common.js';
import { createCloudDocReader, MAX_CLOUD_DOC_TEXT } from '../src/cloud-doc.js';

const now = 12345;
const url = 'https://example.feishu.cn/docx/DOC_TOKEN-123?from=share#paragraph';
const message = { chat_type: 'p2p', expires: now + 1000, text: `请阅读：${url}，谢谢`, source_event_id: 'feishu-event' };
const authorized = () => message;
const response = content => ({status: 200, body: Buffer.from(JSON.stringify({code: 0, data: {content}}))});

function setup(res = response('Example content')) {
  const calls = [];
  let tokens = 0, invalidation = 0;
  const reader = createCloudDocReader(async (target, options) => {
    calls.push({target, options});
    options.beforeConnect();
    return typeof res === 'function' ? res() : res;
  }, {
    async token(check) { tokens++; check(); return 'test-tenant-token'; },
    invalidate() { invalidation++; }
  }, {clock: () => now});
  return {reader, calls, tokens: () => tokens, invalidation: () => invalidation};
}

test('reads that source document from the fixed official API, excluding link query and hash', async () => {
  const s = setup();
  assert.deepEqual(await s.reader.read({url, authorize: authorized}), {content: 'Example content', truncated: false});
  assert.equal(s.calls.length, 1);
  const [{target, options}] = s.calls;
  assert.equal(target, 'https://open.feishu.cn/open-apis/docx/v1/documents/DOC_TOKEN-123/raw_content');
  assert.equal(options.method, 'GET');
  assert.equal(options.body.length, 0);
  assert.equal(options.headers.Authorization, 'Bearer test-tenant-token');
  assert.deepEqual(options.hosts, ['open.feishu.cn']);
  assert.equal(options.purpose, 'provider');
});

test('rejects unverified, expired, group, synthetic and truncated sources before credentials or network', async () => {
  const s = setup();
  for (const source of [
    null, {...message, chat_type: 'group'}, {...message, expires: now},
    {...message, notice: 'too_long'}, {...message, source_event_id: 'choice:synthetic'},
    {...message, text: 'no link'}, {...message, text: url + 'Extra'},
    {...message, text: 'https://outside.invalid/?target=' + url},
    {...message, text: url.replace('DOC_TOKEN-123', 'DIFFERENT')}
  ]) {
    await assert.rejects(s.reader.read({url, authorize: () => source}), error => error instanceof BridgeError && error.code === -32012);
  }
  assert.equal(s.tokens(), 0);
  assert.equal(s.calls.length, 0);
});

test('rejects invalid document links, generic hosts, encoded IDs and non-Docx objects', async () => {
  const s = setup();
  for (const invalid of [
    'http://example.feishu.cn/docx/DOC', 'https://example.feishu.cn.evil.invalid/docx/DOC',
    'https://example.feishu.cn:443/docx/DOC', 'https://user@example.feishu.cn/docx/DOC',
    'https://example.feishu.cn/wiki/DOC', 'https://example.feishu.cn/docx/%41',
    'https://example.feishu.cn/docx/Teſt', 'https://example.feishu.cn/docx/DOC/extra',
    'https://example.feishu.cn/docx/DOC\n'
  ]) {
    await assert.rejects(s.reader.read({url: invalid, authorize: () => ({...message, text: invalid})}), /Only direct HTTPS Feishu docx links/);
  }
  assert.equal(s.tokens(), 0);
  assert.equal(s.calls.length, 0);
});

test('revalidates before reading a token, before provider connect, and after the response', async () => {
  let count = 0;
  const s = setup();
  await assert.rejects(s.reader.read({url, authorize: () => ++count < 4 ? message : null}), /current owner private message/);
  assert.equal(s.calls.length, 1);
  assert.equal(count, 4);
  count = 0;
  await assert.rejects(s.reader.read({url, authorize: () => ++count < 5 ? message : null}), /current owner private message/);
  assert.equal(count, 5);
});

test('reports truncation and does not split a Unicode pair at the limit', async () => {
  const prefix = '中'.repeat(MAX_CLOUD_DOC_TEXT - 1);
  const s = setup(response(prefix + '🙂' + 'x'));
  assert.deepEqual(await s.reader.read({url, authorize: authorized}), {content: prefix, truncated: true});
  assert.deepEqual(await setup(response('')).reader.read({url, authorize: authorized}), {content: '', truncated: false});
});

test('reports denied documents safely and never retries or follows a redirect', async () => {
  const bad = setup({status: 200, body: Buffer.from('{"code":99991679,"msg":"redacted input"}')});
  await assert.rejects(bad.reader.read({url, authorize: authorized}), error => /denied/.test(error.message) && !error.message.includes('redacted input'));
  const denied = setup({status: 302, headers: {location: 'https://outside.invalid/'}});
  await assert.rejects(denied.reader.read({url, authorize: authorized}), /redirect refused/);
  assert.equal(denied.calls.length, 1);
  const unauthorized = setup({status: 401});
  await assert.rejects(unauthorized.reader.read({url, authorize: authorized}), error => error.retryable === true && error.status === 401);
  assert.equal(unauthorized.invalidation(), 1);
  const limited = setup({status: 429});
  await assert.rejects(limited.reader.read({url, authorize: authorized}), error => error.retryable === true && error.status === 429);
});

test('rejects malformed, compressed and oversize document responses', async () => {
  for (const res of [
    {status: 200, body: Buffer.from('not JSON')},
    {status: 200, headers: {'content-encoding': 'gzip'}, body: response('x').body},
    {status: 200, body: Buffer.alloc(262145)},
    {status: 200, body: Buffer.from('{"code":0,"data":{"content":123}}')}
  ]) await assert.rejects(setup(res).reader.read({url, authorize: authorized}), /invalid|too large/i);
});
