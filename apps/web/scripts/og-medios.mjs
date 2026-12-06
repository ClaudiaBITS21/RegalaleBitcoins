// Arma public/og-medios.jpg, la imagen al compartir /medios (6/12/2026), desde og-medios.html.
// Uso: node scripts/og-medios.mjs (necesita Playwright; no es parte del build).
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');

const here = dirname(fileURLToPath(import.meta.url));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.goto(`file://${join(here, 'og-medios.html')}`);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: join(here, '..', 'public', 'og-medios.jpg'), type: 'jpeg', quality: 88 });
await browser.close();
