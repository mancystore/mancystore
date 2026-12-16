export const MAX_CALLBACK_BODY_BYTES = 16 * 1024;
export const MAX_CALLBACK_PARAMETERS = 32;

export async function readLimitedBody(
  stream: ReadableStream<Uint8Array> | null,
  maxBytes = MAX_CALLBACK_BODY_BYTES,
): Promise<string> {
  if (!stream) return '';

  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new RangeError('Callback body exceeds the configured limit');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const body = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return new TextDecoder('utf-8', { fatal: true }).decode(body);
}

export function parseSignedCallbackParams(
  params: URLSearchParams,
): { fields: Array<[string, string]>; signature: string } | null {
  const fields: Array<[string, string]> = [];
  const seen = new Set<string>();
  let signature = '';

  for (const [key, value] of params.entries()) {
    const normalizedKey = key.toLowerCase();
    if (seen.has(normalizedKey)) return null;
    seen.add(normalizedKey);

    if (normalizedKey === 'x_signature') {
      signature = value;
    } else {
      fields.push([key, value]);
    }
  }

  return { fields, signature };
}

export async function createSignature(
  fields: Array<[string, string]>,
  secret: string,
): Promise<string> {
  const sorted = [...fields].sort(([a], [b]) => {
    const left = a.toLowerCase();
    const right = b.toLowerCase();
    return left < right ? -1 : left > right ? 1 : 0;
  });

  const source = sorted.map(([key, value]) => `${key}${value}`).join('|');
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const digest = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(source),
  );

  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (!/^[0-9a-f]{64}$/i.test(a) || !/^[0-9a-f]{64}$/i.test(b)) {
    return false;
  }

  const normalizedA = a.toLowerCase();
  const normalizedB = b.toLowerCase();
  let difference = 0;
  for (let i = 0; i < normalizedA.length; i++) {
    difference |= normalizedA.charCodeAt(i) ^ normalizedB.charCodeAt(i);
  }
  return difference === 0;
}
