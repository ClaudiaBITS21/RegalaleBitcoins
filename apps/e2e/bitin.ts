// Recorrido de quien recibe, con Bitín, en celular y compu (handoff GPT 15/12/2026): regalos de
// prueba armados como los arma la web (tarjeta cifrada con el link), contra la cadena SIMULADA,
// con la misma CSP que en producción. Saca una captura por etapa y verifica que Bitín acompañe
// sin cambiar los pasos. No es la prueba del reclamo (esa es simulado.ts).
//
//   node apps/e2e/bitin.ts        (requiere Postgres local y la web compilada)

import { type ChildProcess, spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deriveBip84Key, deriveGiftSecrets, encodeGiftFragment, generateMasterMnemonic, getNetwork, masterRootFromMnemonic, openGiftWallet, sealCard } from '@regalale/core';
import { type Browser, chromium, type Page } from 'playwright-core';
import { connect, migrate } from '../api/src/db.ts';
import { insertGift } from '../api/src/gifts.ts';
import { startFakeEsplora } from './fake-esplora.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = join(ROOT, 'apps', 'e2e', 'capturas', 'bitin');
const CHROMIUM = process.env.CHROMIUM_PATH ?? '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
const DATABASE_URL = process.env.DATABASE_URL ?? 'postgres://regalale:regalale@127.0.0.1:5432/regalale';
const PORT = 8790;
const BASE = `http://localhost:${PORT}`;
mkdirSync(OUT, { recursive: true });

function fail(message: string): never {
  throw new Error(`FALLÓ: ${message}`);
}

const signet = getNetwork('signet');
type Prueba = { id: string; link: string; words: string[]; address: string };
const plan: { address: string; amount: bigint }[] = [];
const pending: (() => Promise<Prueba>)[] = [];
const sql = connect(DATABASE_URL);
await migrate(sql);

/** Un regalo como los de la web: tarjeta cifrada con el link; el servidor no la puede leer. */
type Extra = { currency?: 'USD'; amount?: number; usdPerBtc?: number; showValue?: boolean; equivalePhoto?: { type: 'image/jpeg'; data: Uint8Array } };
function nuevoRegalo(occasion: string, card: { para: string; de: string | null; mensaje: string; equivale?: { articulo: 'ms' | 'fs' | 'mp' | 'fp'; texto: string } }, extra: Extra, sats = 150_000n): () => Promise<Prueba> {
  const root = masterRootFromMnemonic(generateMasterMnemonic());
  const s = deriveGiftSecrets(root, 0, 'es');
  const address = openGiftWallet(s.entropy, s.passphraseWords, 'es', signet).address;
  plan.push({ address, amount: sats });
  return async () => {
    const tarjeta = await sealCard(s.entropy, address, card);
    const g = await insertGift(sql, { network: 'signet', address, lang: 'es', occasion, to: null, card: tarjeta, ...extra });
    return { id: g.id, link: `${BASE}/r/${g.id}#${encodeGiftFragment(s.entropy)}`, words: [...s.passphraseWords], address };
  };
}

const destino = () => deriveBip84Key(masterRootFromMnemonic(generateMasterMnemonic()), signet, 0, 0).address;
const VISTAS = [
  ['celu', { width: 390, height: 844 }],
  ['compu', { width: 1280, height: 860 }],
] as const;
// Por vista: un cumpleaños con ayuda de Bitín, una Navidad directa chica (la comisión pasa del 5 %)
// y un regalo sin abrir para ver la bienvenida en cada idioma.
for (const _ of VISTAS) {
  pending.push(nuevoRegalo('cumple', { para: 'Tomi', de: 'Rodo', mensaje: 'Los verdaderos amigos son escasos. Bitcoin también.' }, { currency: 'USD', amount: 25, usdPerBtc: 80_000 }));
  pending.push(nuevoRegalo('navidad', { para: 'Ana', de: 'La tía Marta', mensaje: '¡Feliz Navidad! Que este sea el primero de muchos.' }, { showValue: false }, 6_000n));
}
pending.push(nuevoRegalo('cumple', { para: 'Tomi', de: 'Rodo', mensaje: 'Los verdaderos amigos son escasos. Bitcoin también.' }, { currency: 'USD', amount: 25, usdPerBtc: 80_000 }));
// «Equivale a…» con foto y sin mostrar el valor (lo que se elige por defecto al regalar).
const zapas = { type: 'image/jpeg' as const, data: new Uint8Array(readFileSync(join(ROOT, 'apps', 'e2e', 'zapatillas-prueba.jpg'))) };
pending.push(nuevoRegalo('cumple', { para: 'Tomi', de: 'Rodo', mensaje: '¡Feliz cumple!', equivale: { articulo: 'fp', texto: 'zapatillas' } }, { currency: 'USD', amount: 60, usdPerBtc: 80_000, showValue: false, equivalePhoto: zapas }));

const chain = await startFakeEsplora(3994, plan);
const regalos: Prueba[] = [];
for (const p of pending) regalos.push(await p());

const api: ChildProcess = spawn(process.execPath, [join(ROOT, 'apps', 'api', 'src', 'main.ts')], {
  env: { ...process.env, PORT: String(PORT), ESPLORA_URL: chain.url, PRICE_URL: `${chain.url}/v1/prices`, ARS_PRICE_URL: `${chain.url}/ars/criptoya`, ARS_CHECK_URL: `${chain.url}/ars/bitso`, PUBLIC_URL: BASE, COOKIE_SECURE: 'no', DATABASE_URL, WEB_DIST: join(ROOT, 'apps', 'web', 'dist') },
  stdio: 'ignore',
});
const browser: Browser = await chromium.launch({ executablePath: CHROMIUM });
const problems: string[] = [];

async function nueva(viewport: { width: number; height: number }, locale = 'es-AR', timezoneId = 'America/Argentina/Buenos_Aires'): Promise<Page> {
  const page = await browser.newPage({ viewport, locale, timezoneId, deviceScaleFactor: 2, reducedMotion: 'reduce' });
  page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && problems.push(`${locale}: ${m.text()}`));
  page.on('pageerror', (e) => problems.push(`${locale}: ${e.message}`));
  return page;
}
const globo = (page: Page) => page.locator('.bitin-globo strong');
async function bitinDice(page: Page, titulo: string): Promise<void> {
  await page.locator('.bitin-globo strong', { hasText: titulo }).first().waitFor();
}
async function palabras(page: Page, words: string[]): Promise<void> {
  for (let i = 0; i < 4; i++) await page.getByLabel(`Palabra ${i + 1}`).fill(words[i] as string);
  await page.getByRole('button', { name: 'Seguir' }).click();
}

try {
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(`${BASE}/api/salud`)).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }

  for (const [v, [nombre, viewport]] of VISTAS.entries()) {
    const shot = (page: Page, n: string) => page.screenshot({ path: join(OUT, `${nombre}-${n}.png`), fullPage: true });
    const [guiado, directo] = [regalos[2 * v] as Prueba, regalos[2 * v + 1] as Prueba];

    // ── Con Bitín: cumpleaños, sin billetera, envío ya ──
    const page = await nueva(viewport);
    await page.goto(`${BASE}/abrir`);
    await bitinDice(page, '¡Hola! Soy Bitín.');
    await shot(page, '00-abrir');
    await page.goto(guiado.link);
    await page.getByRole('heading', { name: 'Rodo te hizo un regalo' }).waitFor();
    await bitinDice(page, '¡Hola! Soy Bitín.');
    await page.getByRole('button', { name: 'Ya tengo billetera: ir directo' }).waitFor();
    await page.waitForTimeout(300);
    await shot(page, '01-bienvenida');
    await page.getByRole('button', { name: 'Recibir mi regalo' }).click();
    await page.getByRole('heading', { name: 'Escribí las 4 palabras' }).waitFor();
    await bitinDice(page, 'Primero, necesitamos abrir tu regalo.');
    await shot(page, '02-palabras');
    await palabras(page, guiado.words);
    await page.getByRole('heading', { name: '¿Tenés una billetera de Bitcoin?' }).waitFor();
    await bitinDice(page, '¡Abierto! Ahora, ¿dónde lo guardás?');
    await shot(page, '03-billetera');
    await page.getByRole('button', { name: 'No, ayudame a crearla' }).click();
    await page.getByRole('heading', { name: 'Creá tu billetera' }).waitFor();
    await bitinDice(page, 'Lo más importante: tus 12 palabras.');
    await shot(page, '04-crear-y-respaldo');
    await page.getByLabel('Anoté mis 12 palabras en papel').check();
    await page.getByRole('button', { name: 'Ya tengo mi dirección' }).click();
    await page.getByRole('heading', { name: 'Pegá tu dirección' }).waitFor();
    await bitinDice(page, 'Ya casi.');
    // Ayuda para sacar la dirección de un exchange, plegada.
    await page.getByText('¿Tenés tus bitcoins en un exchange o en una app de compra?').click();
    await page.getByText('Si te pregunta por la red, elegí Bitcoin.', { exact: false }).waitFor();
    await shot(page, '05b-direccion-exchange');
    // La validación de siempre sigue igual: la dirección del propio regalo no se acepta.
    await page.getByLabel('Dirección de tu billetera').fill(guiado.address);
    await page.getByText('Esa es la dirección del regalo').waitFor();
    await page.getByLabel('Dirección de tu billetera').fill(destino());
    await page.getByLabel('Coincide con mi billetera').check();
    await shot(page, '05-direccion');
    await page.getByRole('button', { name: 'Seguir' }).click();
    await page.getByRole('heading', { name: 'Confirmá' }).waitFor();
    await page.getByText(/Vas a recibir/).waitFor();
    await bitinDice(page, 'Última revisión.');
    // A quien recibe ya no se le ofrece esperar (15/12): no podemos avisarle cuando sale.
    if ((await page.getByRole('radio', { name: 'Esperar a que baje la comisión' }).count()) > 0) fail('a quien recibe se le ofrece esperar');
    await shot(page, '06-confirmar');
    await page.getByRole('main').getByRole('button', { name: 'Recibir', exact: true }).click();
    await page.getByRole('heading', { name: '¡Listo!' }).waitFor();
    await bitinDice(page, '¡Ya es tuyo!');
    await shot(page, '07-listo-enviado');
    await page.goto(`${BASE}/r/${guiado.id}/que-hago`);
    await page.getByRole('heading', { name: '¿Qué hago con mis bitcoins?' }).waitFor();
    // Sin el link completo no se sabe si es quien recibe: se entra con el link (como desde «¡Listo!»).
    await page.close();

    const qh = await nueva(viewport);
    await qh.goto(`${guiado.link.replace(`/r/${guiado.id}`, `/r/${guiado.id}/que-hago`)}`);
    await qh.getByRole('heading', { name: '¿Qué hago con mis bitcoins?' }).waitFor();
    await bitinDice(qh, 'No hace falta decidir hoy.');
    await shot(qh, '08-que-hago');
    await qh.close();

    // ── Directo: Navidad sin monto a la vista, ya tiene billetera, comisión alta ──
    const p2 = await nueva(viewport);
    await p2.goto(directo.link);
    await p2.getByRole('heading', { name: 'La tía Marta te hizo un regalo' }).waitFor();
    await bitinDice(p2, '¡Hola! Soy Bitín.');
    // Bitín nombra a quien regaló (15/12).
    await p2.locator('.bitin-globo p', { hasText: 'La tía Marta te hizo el mejor regalo' }).waitFor();
    if ((await p2.getByText(/\bsats\b/).count()) > 0) fail('quien recibe ve sats');
    await p2.waitForTimeout(300);
    await shot(p2, '11-navidad-bienvenida');
    await p2.getByRole('button', { name: 'Ya tengo billetera: ir directo' }).click();
    await p2.getByRole('heading', { name: 'Escribí las 4 palabras' }).waitFor();
    // Bitín acompaña siempre hasta las palabras; con «ir directo» después salta a la dirección.
    await bitinDice(p2, 'Primero, necesitamos abrir tu regalo.');
    await p2.locator('.bitin-globo p', { hasText: 'te dio La tía Marta por otro lado' }).waitFor();
    await shot(p2, '12-directo-palabras');
    await palabras(p2, directo.words);
    await p2.getByRole('heading', { name: 'Pegá tu dirección' }).waitFor();
    if ((await globo(p2).count()) > 0) fail('en modo directo Bitín sigue hablando después de las palabras');
    // Se puede volver a ver a Bitín en cualquier paso, y ocultarlo de nuevo.
    await p2.getByRole('button', { name: 'Ver a Bitín' }).click();
    await bitinDice(p2, 'Ya casi.');
    await p2.getByRole('button', { name: 'Ocultar a Bitín' }).click();
    await p2.getByLabel('Dirección de tu billetera').fill(destino());
    await p2.getByLabel('Coincide con mi billetera').check();
    await p2.getByRole('button', { name: 'Seguir' }).click();
    await p2.getByRole('heading', { name: 'Confirmá' }).waitFor();
    // Regalo chico: la comisión pasa del 5 % y Bitín sugiere volver otro día (sin opción de esperar).
    await p2.getByRole('button', { name: 'Ver a Bitín' }).click();
    await bitinDice(p2, 'Hmm, hoy la red está cara.');
    if ((await p2.getByRole('radio').count()) > 0) fail('a quien recibe se le ofrece esperar');
    await shot(p2, '13-directo-confirmar-cara');
    await p2.getByRole('main').getByRole('button', { name: 'Recibir', exact: true }).click();
    await p2.getByRole('heading', { name: '¡Listo!' }).waitFor();
    await bitinDice(p2, '¡Ya es tuyo!');
    await shot(p2, '14-listo');
    await p2.close();

    // Al volver al link (ya enviado), la tarjeta muestra su estado y Bitín no da la bienvenida.
    const p3 = await nueva(viewport);
    await p3.goto(directo.link);
    await p3.getByRole('heading', { name: 'La tía Marta te hizo un regalo' }).waitFor();
    await p3.waitForTimeout(800);
    console.log(`${nombre}, al volver: ${(await p3.locator('.aviso').allInnerTexts()).join(' | ')}`);
    if ((await p3.getByRole('button', { name: 'Recibir mi regalo' }).count()) > 0) fail('al volver se puede recibir de nuevo');
    if ((await globo(p3).count()) > 0) fail('Bitín da la bienvenida a un regalo que ya no está activo');
    await shot(p3, '15-al-volver');
    await p3.close();
  }

  // ── La bienvenida y el primer paso en cada idioma y trato (celu) ──
  const sinAbrir = regalos[4] as Prueba;
  const idiomas = [
    ['es-tu', 'es-MX', 'America/Mexico_City', 'Recibir mi regalo', '¡Hola! Soy Bitín.'],
    ['en', 'en-US', 'America/New_York', 'Receive my gift', 'Hi! I’m Bitín.'],
    ['pt', 'pt-BR', 'America/Sao_Paulo', 'Receber meu presente', 'Oi! Eu sou o Bitín.'],
    ['it', 'it-IT', 'Europe/Rome', 'Ricevi il mio regalo', 'Ciao! Sono Bitín.'],
  ] as const;
  for (const [n, locale, tz, cta, saludo] of idiomas) {
    const page = await nueva({ width: 390, height: 844 }, locale, tz);
    await page.goto(sinAbrir.link);
    await bitinDice(page, saludo);
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(OUT, `idioma-${n}-1-bienvenida.png`), fullPage: true });
    await page.getByRole('button', { name: cta, exact: true }).click();
    await page.locator('.bitin-globo').waitFor();
    await page.screenshot({ path: join(OUT, `idioma-${n}-2-palabras.png`), fullPage: true });
    await page.close();
  }

  // ── Recibir en un exchange: tercera opción, con la ayuda ya abierta ──
  for (const [nombre, viewport] of VISTAS) {
    const page = await nueva(viewport);
    await page.goto(sinAbrir.link);
    await page.getByRole('button', { name: 'Recibir mi regalo' }).click();
    await palabras(page, sinAbrir.words);
    await page.getByRole('button', { name: 'Ya uso un exchange o una app de compra' }).click();
    await page.getByRole('heading', { name: 'Pegá tu dirección' }).waitFor();
    await bitinDice(page, 'Al exchange, entonces.');
    if (!(await page.locator('details.ayuda-exchange').evaluate((d) => (d as HTMLDetailsElement).open))) fail('la ayuda del exchange no viene abierta');
    await page.screenshot({ path: join(OUT, `${nombre}-05c-direccion-desde-exchange.png`), fullPage: true });
    await page.close();
  }

  // ── «Equivale a unas zapatillas», con foto y sin valor a la vista ──
  for (const [nombre, viewport] of VISTAS) {
    const page = await nueva(viewport);
    await page.goto((regalos[5] as Prueba).link);
    await page.getByText('Rodo pensó en regalarte estas zapatillas', { exact: false }).waitFor();
    await page.locator('.equivale-foto').evaluate((img) => (img as HTMLImageElement).decode());
    if ((await page.getByText(/\bsats\b|US\$/).count()) > 0) fail('sin «mostrar el valor», quien recibe ve un monto');
    await bitinDice(page, '¡Hola! Soy Bitín.');
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(OUT, `${nombre}-21-equivale-sin-valor.png`), fullPage: true });
    await page.close();
  }

  if (chain.rejected.length > 0) fail('la cadena simulada rechazó una firma');
  if (problems.length > 0) fail(`problemas en la consola:\n${problems.join('\n')}`);
  console.log(`OK: capturas en ${OUT}`);
} finally {
  await browser.close();
  api.kill();
  await chain.close();
  await sql.end();
}
