import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { createShopHandler } from '../api/shop.js';

export async function createPreviewShop() {
  const db = new PGlite();
  await db.exec(await readFile(new URL('./shop.sql', import.meta.url), 'utf8'));
  return createShopHandler({ query: async (sql, params) => (await db.query(sql, params)).rows, preview: true });
}
