import { BridgeError } from './common.js';

export const MAX_CLOUD_DOC_TEXT = 20000;
const MAX_RESPONSE_BYTES = 262144;
const DOCX_URL = /^https:\/\/(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)?feishu\.cn\/docx\/([A-Za-z0-9_-]{1,128})(?:[?#][^\p{White_Space}\p{Cc}\p{Cf}<>"'\\]*)?$/u;
const SOURCE_BOUNDARY = /[\p{White_Space}\p{Script=Han}()[\]{}<>"'`，。！？：；、“”‘’]/u;
const scopeError = () => new BridgeError('Cloud document must be linked in a current owner private message', { code: -32012 });

function containsLiteralLink(text, url) {
  for (let i = text.indexOf(url); i !== -1; i = text.indexOf(url, i + url.length)) {
    const end = i + url.length;
    if ((i === 0 || SOURCE_BOUNDARY.test(text[i - 1])) && (end === text.length || SOURCE_BOUNDARY.test(text[end]))) return true;
  }
  return false;
}

export function createCloudDocReader(send, sender, { clock = Date.now } = {}) {
  return {
    async read({ url, authorize }) {
      const match = typeof url === 'string' && url.length <= 2048 && DOCX_URL.exec(url);
      if (!match || match[0] !== url) throw new BridgeError('Only direct HTTPS Feishu docx links are supported');
      const checkSource = () => {
        const source = authorize();
        if (!source || source.chat_type !== 'p2p' || !(source.expires > clock()) || source.notice ||
            typeof source.source_event_id !== 'string' || source.source_event_id.startsWith('choice:') ||
            typeof source.text !== 'string' || !containsLiteralLink(source.text, url)) throw scopeError();
      };
      checkSource();
      const token = await sender.token(checkSource);
      checkSource();
      // Treat the pasted URL only as an identifier, never as a network destination.
      const endpoint = `https://open.feishu.cn/open-apis/docx/v1/documents/${encodeURIComponent(match[1])}/raw_content`;
      const response = await send(endpoint, {
        purpose: 'provider', hosts: ['open.feishu.cn'], method: 'GET',
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', 'Accept-Encoding': 'identity' },
        body: Buffer.alloc(0), beforeConnect: checkSource
      });
      checkSource();
      if (response.status === 401) {
        sender.invalidate();
        throw new BridgeError('Feishu authentication rejected', { status: 401, retryable: true });
      }
      if (response.status === 429 || response.status >= 500) throw new BridgeError('Feishu document service unavailable', { status: response.status, retryable: true });
      if (response.status >= 300 && response.status < 400) throw new BridgeError('Feishu document redirect refused', { status: 502 });
      if (response.status !== 200) throw new BridgeError('Feishu document read denied or unavailable', { status: response.status });
      const encoding = response.headers?.['content-encoding'];
      if (!Buffer.isBuffer(response.body) || response.body.length > MAX_RESPONSE_BYTES || (encoding && encoding !== 'identity')) {
        throw new BridgeError('Feishu document response invalid or too large');
      }
      let value;
      try { value = JSON.parse(response.body.toString('utf8')); }
      catch { throw new BridgeError('Invalid Feishu document response'); }
      if (value?.code !== 0) throw new BridgeError('Feishu document read denied or unavailable');
      const content = value.data?.content;
      if (typeof content !== 'string') throw new BridgeError('Invalid Feishu document content');
      return { content: content.slice(0, MAX_CLOUD_DOC_TEXT).replace(/[\uD800-\uDBFF]$/u, ''), truncated: content.length > MAX_CLOUD_DOC_TEXT };
    }
  };
}
