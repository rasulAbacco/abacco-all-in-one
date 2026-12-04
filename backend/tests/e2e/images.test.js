import { beforeAll, describe, expect, it } from 'vitest';
import { api, registerTenant } from '../helpers/api.js';

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082', 'hex');

describe('Item and category pictures', () => {
  let t; let product; let category;
  beforeAll(async () => {
    t = await registerTenant('SUPERMARKET');
    category = (await t.post('/api/v1/catalog/categories').send({ name: 'Bakery' })).body.data;
    product = (await t.post('/api/v1/catalog/products').send({ name: 'Bagel', priceCents: 199, categoryId: category.id })).body.data;
  });

  it('uploads a picture, saves it on the item and category, and serves it publicly from the media route', async () => {
    const up = await t.post(`/api/v1/files?entity=product-image&entityId=${product.id}&fileName=bagel.png`).set('Content-Type', 'image/png').send(PNG);
    expect(up.status, JSON.stringify(up.body)).toBe(201);
    expect(up.body.data.url).toBe(`/api/v1/media/${up.body.data.id}`);
    const p = await t.patch(`/api/v1/catalog/products/${product.id}`).send({ imageUrl: up.body.data.url });
    expect(p.status, JSON.stringify(p.body)).toBe(200);
    expect(p.body.data.imageUrl).toBe(up.body.data.url);
    const c = await t.patch(`/api/v1/catalog/categories/${category.id}`).send({ imageUrl: up.body.data.url });
    expect(c.status, JSON.stringify(c.body)).toBe(200);
    const img = await api().get(up.body.data.url); // no login: the till and receipts load it as a plain <img>
    expect(img.status).toBe(200);
    expect(img.headers['content-type']).toBe('image/png');
    expect(Buffer.compare(img.body, PNG)).toBe(0);
  });

  it('refuses non-images as pictures, bad addresses, and serves no private file on the media route', async () => {
    const pdf = await t.post('/api/v1/files?entity=product-image').set('Content-Type', 'application/pdf').send(Buffer.from('%PDF-1.4 x'));
    expect(pdf.status).toBe(422);
    const bad = await t.patch(`/api/v1/catalog/products/${product.id}`).send({ imageUrl: 'javascript:alert(1)' });
    expect(bad.status).toBe(422);
    const priv = await t.post('/api/v1/files?entity=expense-receipt').set('Content-Type', 'image/png').send(PNG);
    expect(priv.status).toBe(201);
    expect((await api().get(`/api/v1/media/${priv.body.data.id}`)).status).toBe(404);
    expect((await api().get('/api/v1/media/..%2F..%2Fetc%2Fpasswd')).status).toBe(404);
  });
});
