import { describe, expect, it } from 'vitest';
import { signS3 } from '../../src/integrations/storage/s3.signer.js';
import { createR2Driver } from '../../src/integrations/storage/index.js';

describe('S3 / R2 request signing (SigV4)', () => {
  it('matches the AWS documented example (GET object with Range)', () => {
    const h = signS3({
      method: 'GET', url: 'https://examplebucket.s3.amazonaws.com/test.txt', headers: { Range: 'bytes=0-9' },
      accessKeyId: 'AKIAIOSFODNN7EXAMPLE', secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY', region: 'us-east-1', now: new Date('2013-05-24T00:00:00Z'),
    });
    expect(h.authorization).toBe('AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request, SignedHeaders=host;range;x-amz-content-sha256;x-amz-date, Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41');
  });
});

describe('R2 driver', () => {
  const cfg = { accessKeyId: 'AK', secretAccessKey: 'SK', bucket: 'media', endpoint: 'https://acct.r2.cloudflarestorage.com', publicUrl: 'https://pub-x.r2.dev' };
  it('PUTs to the bucket with a signed request and the content type, and builds the public URL', async () => {
    const calls = [];
    const d = createR2Driver(cfg, async (url, init) => { calls.push({ url, init }); return new globalThis.Response(null, { status: 200 }); });
    await d.put('abacco/b1/x y.png', Buffer.from([1, 2, 3]), 'image/png');
    expect(calls[0].url).toBe('https://acct.r2.cloudflarestorage.com/media/abacco/b1/x%20y.png');
    expect(calls[0].init.method).toBe('PUT');
    expect(calls[0].init.headers['content-type']).toBe('image/png');
    expect(calls[0].init.headers.authorization).toMatch(/^AWS4-HMAC-SHA256 Credential=AK\/\d{8}\/auto\/s3\/aws4_request, SignedHeaders=cache-control;content-type;host;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/);
    expect(JSON.stringify(calls[0].init.headers)).not.toContain('SK');
    expect(d.publicUrl('abacco/b1/x y.png')).toBe('https://pub-x.r2.dev/abacco/b1/x%20y.png');
  });
  it('reports a failed upload and refuses to start without settings', async () => {
    const d = createR2Driver(cfg, async () => new globalThis.Response('denied', { status: 403 }));
    await expect(d.put('k.png', Buffer.from([1]), 'image/png')).rejects.toThrow('R2 PUT failed (403)');
    expect(() => createR2Driver({ ...cfg, secretAccessKey: '' })).toThrow(/secretAccessKey/);
  });
});
