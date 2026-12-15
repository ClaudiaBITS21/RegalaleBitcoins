import zlib from 'node:zlib';
// Prueba de punta a punta del reclamo, en Chromium real, contra una cadena SIMULADA.
// Levanta la API sirviendo la web compilada (mismo origen, CSP estricta), crea un
// regalo efímero, lo reclama desde el navegador y verifica la transacción difundida.
//
//   pnpm --filter @regalale/e2e simulado
//
// Requiere Postgres local (DATABASE_URL) y la web compilada (pnpm --filter @regalale/web build).

import { type ChildProcess, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  accountKeyText,
  deriveBip84Key,
  deriveListAddress,
  parseAccountKey,
  deriveGift,
  deriveGiftSecrets,
  encodeGiftFragment,
  generateMasterMnemonic,
  getNetwork,
  inspectTransaction,
  masterRootFromMnemonic,
  openCard,
  openGiftWallet,
  sealCard,
  sealVault,
} from '@regalale/core';
import { chromium } from 'playwright-core';
import { connect, migrate } from '../api/src/db.ts';
import { insertGift } from '../api/src/gifts.ts';
import { startFakeEsplora } from './fake-esplora.ts';
import { parseLinkFragment, sealForLink, startLink } from '../web/src/vinculo.ts';
import { mailHash, open } from '../api/src/secreto.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const WEB_DIST = join(ROOT, 'apps', 'web', 'dist');
const SHOTS = join(ROOT, 'apps', 'e2e', 'capturas');
const DATABASE_URL = process.env.DATABASE_URL ?? 'postgres://regalale:regalale@127.0.0.1:5432/regalale';
const CHROMIUM = process.env.CHROMIUM_PATH ?? '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
const API_PORT = 8788;
// WebAuthn no acepta IPs como dominio: todo por localhost (contexto seguro).
const BASE = `http://localhost:${API_PORT}`;
const CHAIN_PORT = 3992;

function fail(message: string): never {
  throw new Error(`FALLÓ: ${message}`);
}

async function waitFor(url: string, timeoutMs = 15_000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      // todavía arrancando
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  fail(`no respondió ${url}`);
}

if (!existsSync(join(WEB_DIST, 'index.html'))) fail('falta la web compilada: pnpm --filter @regalale/web build');
mkdirSync(SHOTS, { recursive: true });

const signet = getNetwork('signet');
// Regalo efímero, independiente del regalo de prueba fondeado en signet.
const root = masterRootFromMnemonic(generateMasterMnemonic());
const secrets = deriveGiftSecrets(root, 0, 'es');
const giftWallet = openGiftWallet(secrets.entropy, secrets.passphraseWords, 'es', signet);
const destination = deriveBip84Key(masterRootFromMnemonic(generateMasterMnemonic()), signet, 0, 0).address;
const AMOUNT = 120_000n;

const chain = await startFakeEsplora(CHAIN_PORT, [{ address: giftWallet.address, amount: AMOUNT }]);
const sql = connect(DATABASE_URL);
await migrate(sql);
const gift = await insertGift(sql, {
  network: 'signet',
  address: giftWallet.address,
  lang: 'es',
  occasion: 'cumple',
  to: 'Tomi',
  from: 'Rodo',
  message: 'Los verdaderos amigos son escasos. Bitcoin también.',
  currency: 'USD',
  amount: 25,
  usdPerBtc: 80_000,
});

let api: ChildProcess | null = null;
// Los mails de la API (sin Resend) salen por la consola: de ahí se toman los links de acceso.
let mailLog = '';
const lastLink = (email: string): string | null => {
  const parts = mailLog.split('[mail a ').filter((m) => m.toLowerCase().startsWith(`${email.toLowerCase()}]`));
  return /(\S+#acceso=[A-Za-z0-9_-]{43})/.exec(parts.at(-1) ?? '')?.[1] ?? null;
};
let newGiftId: string | null = null;
const browser = await chromium.launch({ executablePath: CHROMIUM });
const problems: string[] = [];
try {
  api = spawn(process.execPath, [join(ROOT, 'apps', 'api', 'src', 'main.ts')], {
    env: { ...process.env, PORT: String(API_PORT), ESPLORA_URL: chain.url, PRICE_URL: `${chain.url}/v1/prices`, ARS_PRICE_URL: `${chain.url}/ars/criptoya`, ARS_CHECK_URL: `${chain.url}/ars/bitso`, PUBLIC_URL: BASE, COOKIE_SECURE: 'no', DATABASE_URL, WEB_DIST },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  api.stdout?.on('data', (d: Buffer) => {
    mailLog += d.toString();
    process.stdout.write(d);
  });
  await waitFor(`${BASE}/api/salud`);

  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: 'es-AR' });
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') problems.push(`consola ${m.type()}: ${m.text()}`);
  });
  page.on('pageerror', (e) => problems.push(`error de página: ${e.message}`));
  const shot = (name: string) => page.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: true });
  const shot2 = (p: typeof page, name: string) => p.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: true });

  const link = `${BASE}/r/${gift.id}#${encodeGiftFragment(secrets.entropy)}`;
  const response = await page.goto(link);
  const csp = response?.headers()['content-security-policy'] ?? '';
  if (!csp.includes("script-src 'self'")) fail('la página no trae la CSP estricta');

  await page.getByRole('heading', { name: 'Rodo te hizo un regalo' }).waitFor();
  if (page.url().includes('#')) fail('la semilla quedó en la barra de direcciones');
  // Un regalo de antes (muestra el valor): en plata, sin sats (Claudia, 25/10).
  await page.getByText('Un regalo de US$ 25,00 en bitcoin').waitFor();
  await page.getByText('Valía US$ 25,00 cuando te lo regalaron. Hoy vale US$ 120.').waitFor();
  if ((await page.getByText(/\bsats\b/).count()) > 0) fail('quien recibe ve sats');
  await page.getByText('Red de prueba (signet)').waitFor();
  await page.getByText('¡Qué lindo regalo! Soy Bitín.', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Ya sé cómo hacerlo, ir directo' }).waitFor();
  // El modo directo conserva las validaciones y se puede volver a activar la guía.
  await page.getByRole('button', { name: 'Ya sé cómo hacerlo, ir directo' }).click();
  await page.getByRole('heading', { name: 'Escribí las 4 palabras' }).waitFor();
  await page.getByRole('button', { name: 'Mostrar guía de Bitín' }).click();
  await page.getByText('Primero, abrimos tu regalo.', { exact: true }).waitFor();
  await page.goBack();
  await page.getByRole('heading', { name: 'Rodo te hizo un regalo' }).waitFor();
  await shot('1-regalo');
  await page.getByRole('button', { name: 'Recibir mi regalo' }).click();

  await page.getByRole('heading', { name: 'Escribí las 4 palabras' }).waitFor();
  await page.getByText('Primero, abrimos tu regalo.', { exact: true }).waitFor();
  // aj-033: en el navegador (no instalado) los pasos no traen «← Atrás»: vuelve el del sistema.
  if ((await page.locator('.barra-volver').count()) > 0) fail('abrir un regalo muestra «← Atrás» en el navegador');
  // Primero palabras equivocadas: tiene que avisar sin romper nada.
  const wrong = [...secrets.passphraseWords].reverse();
  for (let i = 0; i < 4; i++) await page.getByLabel(`Palabra ${i + 1}`).fill(wrong[i] as string);
  if (wrong.join() !== secrets.passphraseWords.join()) {
    await page.getByRole('button', { name: 'Seguir' }).click();
    await page.getByText('No encontramos fondos con esas palabras, revisalas.').waitFor();
    await shot('2-palabras-equivocadas');
  }
  // Ahora las correctas, la primera en mayúsculas para probar la normalización.
  for (let i = 0; i < 4; i++) {
    const w = secrets.passphraseWords[i] as string;
    await page.getByLabel(`Palabra ${i + 1}`).fill(i === 0 ? w.toUpperCase() : w);
  }
  await shot('3-palabras');
  await page.getByRole('button', { name: 'Seguir' }).click();

  await page.getByRole('heading', { name: '¿Tenés una billetera de Bitcoin?' }).waitFor();
  await shot('4-billetera');
  await page.getByRole('button', { name: 'No, todavía no' }).click();
  await page.getByRole('heading', { name: 'Creá tu billetera' }).waitFor();
  // aj-033: el atrás del navegador vuelve un paso al abrir un regalo, y el «adelante» lo retoma.
  await page.goBack();
  await page.getByRole('heading', { name: '¿Tenés una billetera de Bitcoin?' }).waitFor();
  await page.goForward();
  await page.getByRole('heading', { name: 'Creá tu billetera' }).waitFor();
  await shot('5-guia');
  // Guía del 25/10: las dos tiendas, el aviso de que las 12 no son las 4 del regalo y el texto nuevo.
  if ((await page.getByRole('link', { name: 'App Store' }).getAttribute('href')) !== 'https://apps.apple.com/app/bluewallet-bitcoin-wallet/id1376878040') fail('la guía no lleva a BlueWallet en App Store');
  if ((await page.getByRole('link', { name: 'Google Play' }).getAttribute('href')) !== 'https://play.google.com/store/apps/details?id=io.bluewallet.bluewallet') fail('la guía no lleva a BlueWallet en Google Play');
  await page.getByText('Ojo: no son las 4 palabras del regalo.', { exact: false }).waitFor();
  // Capturas de BlueWallet: chicas al costado; tocar una la agranda y tocarla otra vez la achica.
  const thumb = page.getByRole('button', { name: 'BlueWallet al abrirla, con el botón «Añadir»' });
  await thumb.click();
  if ((await thumb.getAttribute('aria-expanded')) !== 'true') fail('tocar la captura no la agrandó');
  await shot2(page, '5-guia-captura');
  await thumb.click();
  await page.getByLabel('Anoté mis 12 palabras en papel').check();
  await page.getByRole('button', { name: 'Ya tengo mi dirección' }).click();

  await page.getByRole('heading', { name: 'Pegá tu dirección' }).waitFor();
  // Dos pasos después, atrás: vuelve a la guía con lo marcado.
  await page.goBack();
  await page.getByRole('heading', { name: 'Creá tu billetera' }).waitFor();
  if (!(await page.getByLabel('Anoté mis 12 palabras en papel').isChecked())) fail('el atrás del navegador perdió lo marcado en la guía');
  if ((await page.locator('.barra-volver').count()) > 0) fail('la guía muestra «← Atrás» en el navegador');
  await page.getByRole('button', { name: 'Ya tengo mi dirección' }).click();
  await page.getByRole('heading', { name: 'Pegá tu dirección' }).waitFor();
  await page.getByLabel('Dirección de tu billetera').fill('bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu');
  await page.getByText('Esa dirección es de otra red de Bitcoin').waitFor();
  await page.getByLabel('Dirección de tu billetera').fill(giftWallet.address);
  await page.getByText('Esa es la dirección del regalo').waitFor();
  await page.getByLabel('Dirección de tu billetera').fill(destination);
  await page.getByLabel('Coincide con mi billetera').check();
  await shot('6-direccion');
  await page.getByRole('button', { name: 'Seguir' }).click();

  await page.getByRole('heading', { name: 'Confirmá' }).waitFor();
  await page.getByText(/Vas a recibir ≈\sUS\$\s\d+/).waitFor();
  await shot('7-confirmar');
  await page.getByRole('button', { name: 'Recibir', exact: true }).click();

  await page.getByRole('heading', { name: '¡Listo!' }).waitFor();
  await shot('8-listo');
  const queHago = page.getByRole('link', { name: /Ver qué más podés hacer/ });
  const queHagoHref = (await queHago.getAttribute('href')) ?? '';
  if (!queHagoHref.startsWith(`/r/${gift.id}/que-hago`)) fail('«¡Listo!» no lleva a «¿Qué hago con mis bitcoins?»');
  // aj-033: después de «¡Listo!» el atrás no muestra de nuevo los pasos ni las palabras: sale de la
  // pantalla (acá, a la página en blanco del principio).
  await page.goBack();
  await page.waitForTimeout(800);
  for (const paso of ['Escribí las 4 palabras', 'Confirmá', 'Pegá tu dirección']) {
    if ((await page.getByRole('heading', { name: paso }).count()) > 0) fail(`después de «¡Listo!» el atrás volvió a «${paso}»`);
  }
  if (page.url().startsWith(`${BASE}/r/`) && (await page.getByRole('heading', { name: '¡Listo!' }).count()) === 0) fail('después de «¡Listo!» el atrás dejó la pantalla vacía');

  // Verificaciones del lado de la "red" y del servidor.
  if (chain.rejected.length > 0) fail('la cadena simulada rechazó una firma');
  if (chain.broadcasts.length !== 1) fail(`se esperaba 1 difusión y hubo ${chain.broadcasts.length}`);
  const tx = inspectTransaction(chain.broadcasts[0] as string);
  if (tx.outputs.length !== 1) fail('el barrido no tiene una sola salida');
  const fee = AMOUNT - (tx.outputs[0]?.amount ?? 0n);
  if (fee <= 0n || fee > 1_000n) fail(`comisión inesperada: ${fee}`);
  const state = (await (await fetch(`${BASE}/api/gifts/${gift.id}`)).json()) as { estado: string; reclamo: { txid: string } };
  if (state.estado !== 'reclamado' || state.reclamo.txid !== tx.txid) fail(`estado del regalo: ${state.estado}`);

  // «¿Qué hago con mis bitcoin?» (30/11/2026): desde «¡Listo!», atesorar primero y tres caminos abajo.
  await page.goto(`${BASE}${queHagoHref}`);
  await page.getByRole('heading', { name: '¿Qué hago con mis bitcoins?' }).waitFor();
  await page.getByRole('heading', { name: 'Atesoralos' }).waitFor();
  await page.getByRole('link', { name: 'Ver el mapa' }).waitFor();
  await page.getByRole('link', { name: 'Ir a Bitrefill' }).waitFor();
  await shot('9-que-hago');
  await page.getByRole('button', { name: /Pasalos a tu propia billetera/ }).click();
  await page.getByText('Listo: copiá esa dirección y, desde tu exchange, mandá tus bitcoins ahí.').waitFor();

  await page.goto(`${BASE}/r/${gift.id}`);
  await page.getByText('Este link no está completo').waitFor();

  // ── Regalar: los 5 pasos, el código de recuperación, el pago y el reclamo del regalo nuevo ──
  await page.goto(`${BASE}/`);
  // El botón grande de la home cambia con la temporada (Navidad, Reyes): se entra por el del encabezado.
  await page.getByRole('link', { name: 'Regalar', exact: true }).filter({ visible: true }).first().click();
  await page.waitForURL('**/regalar');
  await page.getByRole('heading', { name: '¿Qué ocasión es?' }).waitFor();
  await shot('r1-ocasion');
  // Navidad lleva la etiqueta «Se viene» cuando además es la ocasión de temporada: depende de la fecha.
  await page.getByRole('button', { name: /^Navidad( Se viene)?$/ }).click();
  await page.getByRole('button', { name: 'Seguir' }).click();

  await page.getByRole('heading', { name: '¿Para quién es?' }).waitFor();
  // El mensaje llega con un ejemplo real de la ocasión; el nombre se completa solo y "Otra idea" lo cambia.
  const msg = page.getByLabel('Tu mensaje');
  await page.waitForFunction(() => (document.querySelector('textarea') as HTMLTextAreaElement | null)?.value !== '');
  await page.getByLabel('Su nombre').fill('Ana');
  const firstExample = await msg.inputValue();
  if (firstExample.includes('{nombre}') || firstExample.includes('…')) fail(`el ejemplo no tomó el nombre: ${firstExample}`);
  await page.getByText('Es un ejemplo: ¿le agregás algo tuyo?').waitFor();
  await page.getByRole('button', { name: 'Otra idea' }).click();
  if ((await msg.inputValue()) === firstExample) fail('"Otra idea" no cambió el ejemplo');
  await msg.fill('Lo escribí yo');
  await page.getByRole('button', { name: 'Otra idea' }).click();
  await page.getByRole('button', { name: 'Deshacer' }).click();
  if ((await msg.inputValue()) !== 'Lo escribí yo') fail('"Deshacer" no recuperó lo escrito');
  await page.getByLabel('Tu nombre (opcional)').fill('Rodo');
  await page.getByLabel('Tu mensaje').fill('x'.repeat(281));
  await page.getByText('Te pasaste por 1 caracteres.').waitFor();
  await page.getByLabel('Tu mensaje').fill('Feliz Navidad, Ana. 🎄');
  // Una imagen por estilo, con el nombre puesto: tocarla pasa al estilo siguiente.
  await page.getByRole('button', { name: 'Estilo: Ilustración. Tocá para ver otro estilo' }).click();
  await page.getByRole('button', { name: 'Estilo: Dibujo a mano. Tocá para ver otro estilo' }).waitFor();
  if ((await page.getByRole('radio', { name: 'Dibujo a mano' }).getAttribute('aria-checked')) !== 'true') fail('tocar la imagen no cambió el estilo');
  if (!(await page.locator('.imagen-estilo text').innerHTML()).includes('Ana')) fail('la imagen no lleva el nombre de quien recibe');
  await page.getByLabel('Idioma de quien lo recibe').selectOption('pt');
  await shot('r2-para');
  await page.getByRole('button', { name: 'Seguir' }).click();

  await page.getByRole('heading', { name: '¿Cuánto querés regalar?' }).waitFor();
  // Las rayitas de los pasos hechos llevan de vuelta: al paso 2 y otra vez al 3, sin perder lo escrito.
  await page.locator('.progreso').screenshot({ path: join(SHOTS, 'r3-rayitas.png') });
  await page.getByRole('button', { name: 'Volver al paso 2' }).click();
  await page.getByLabel('Idioma de quien lo recibe').waitFor();
  if ((await page.getByLabel('Idioma de quien lo recibe').inputValue()) !== 'pt') fail('volver al paso 2 perdió lo elegido');
  await page.getByRole('button', { name: 'Seguir' }).click();
  await page.getByRole('heading', { name: '¿Cuánto querés regalar?' }).waitFor();
  // El «atrás» del celu (o del navegador) vuelve un paso, no sale de Regalar; «adelante» lo retoma.
  await page.goBack();
  await page.getByRole('heading', { name: '¿Para quién es?' }).waitFor();
  if ((await page.getByLabel('Tu mensaje').inputValue()) !== 'Feliz Navidad, Ana. 🎄') fail('el atrás del navegador perdió el mensaje');
  await page.goForward();
  await page.getByRole('heading', { name: '¿Cuánto querés regalar?' }).waitFor();
  // En la app instalada «Ver planes» va en la misma ventana: al volver con «Atrás» (o al recargar),
  // sigue en el mismo paso con lo escrito.
  await page.goto(`${BASE}/precios`);
  await page.goBack();
  await page.getByRole('heading', { name: '¿Cuánto querés regalar?' }).waitFor();
  await page.reload();
  await page.getByRole('heading', { name: '¿Cuánto querés regalar?' }).waitFor();
  await page.goBack();
  await page.getByRole('heading', { name: '¿Para quién es?' }).waitFor();
  if ((await page.getByLabel('Tu mensaje').inputValue()) !== 'Feliz Navidad, Ana. 🎄') fail('al volver de los planes se perdió el mensaje');
  if ((await page.getByLabel('Idioma de quien lo recibe').inputValue()) !== 'pt') fail('al volver de los planes se perdió el idioma');
  await page.getByRole('button', { name: 'Seguir' }).click();
  await page.getByRole('heading', { name: '¿Cuánto querés regalar?' }).waitFor();
  // Desde Argentina arranca en pesos, con sugeridos redondos y los sats en chico abajo.
  if ((await page.getByRole('button', { name: 'En pesos' }).getAttribute('aria-pressed')) !== 'true') fail('en es-AR el monto no arranca en pesos');
  const ars100k = page.locator('.opcion-monto', { hasText: /^\$\s100\.000/ });
  if ((await ars100k.locator('.opcion-monto-sats').innerText()) !== '62.500 sats') fail('el sugerido en pesos no muestra sus sats');
  await ars100k.click();
  await page.getByText('Vas a regalar 62.500 sats.').waitFor();
  await page.getByText('Hoy equivale a $ 100.000.').waitFor();
  await shot('r3-cuanto-sugeridos');
  // En sats, sugeridos redondos (25.000, 50.000, 100.000) con su equivalente en dólares en chico.
  await page.getByRole('button', { name: 'En sats' }).click();
  const sats25 = page.locator('.opcion-monto', { hasText: /^25\.000 sats/ });
  if ((await sats25.locator('.opcion-monto-sats').innerText()).replace(/\s/g, ' ') !== 'US$ 25,00') fail('el sugerido en sats no muestra su equivalente en dólares');
  await page.getByRole('button', { name: 'En pesos' }).click();
  // Otro monto en pesos: cotización directa BTC/ARS, con la fuente y la cuenta en letra chica.
  await page.getByRole('button', { name: 'Otro monto' }).click();
  await page.getByLabel('Monto', { exact: true }).fill('40.000');
  await page.getByText('Vas a regalar 25.000 sats.').waitFor();
  await page.getByText('Hoy equivale a $ 40.000.').waitFor();
  await page.getByText('Cotización: 1 BTC = $ 160.000.000 (mediana del precio de compra en exchanges argentinos, según CriptoYa). Cálculo: $ 40.000 ÷ $ 160.000.000 × 100.000.000 = 25.000 sats.').waitFor();
  await shot('r3-cuanto-pesos');
  // En dólares, el punto es de miles y la coma, de decimales.
  await page.getByRole('button', { name: 'En dólares' }).click();
  await page.getByLabel('Monto', { exact: true }).fill('1.5');
  await page.getByText('No entendimos el número. Escribilo así: US$ 1.234,50.').waitFor();
  await page.getByLabel('Monto', { exact: true }).fill('300');
  await page.getByText('Por ahora, el máximo por regalo es US$ 250.').waitFor();
  await page.getByLabel('Monto', { exact: true }).fill('30,5');
  await page.getByText('Vas a regalar 30.500 sats.').waitFor();
  await page.getByText('Hoy equivale a US$ 30,50.').waitFor();
  // «Equivale a…» (29/11): en «Otro monto», a la vista, con el ejemplo y después la vista previa real.
  await page.getByText('Rodo pensó en regalarte unas zapatillas Adidas… pero prefirió regalarte su valor en bitcoin.').waitFor();
  await page.getByRole('button', { name: 'unas', exact: true }).click();
  await page.getByLabel('Qué es').fill('zapatillas Adidas Samba');
  await page.getByText('Rodo pensó en regalarte unas zapatillas Adidas Samba… pero prefirió regalarte su valor en bitcoin.').waitFor();
  // Con foto (etapa 2), el artículo pasa a «estas».
  await page.locator('.equivale-foto-acciones input[type=file]').setInputFiles({ name: 'zapas.png', mimeType: 'image/png', buffer: testPng(1200, 900) });
  await page.getByText('Rodo pensó en regalarte estas zapatillas Adidas Samba… pero prefirió regalarte su valor en bitcoin.').waitFor({ timeout: 10_000 });
  await shot('r3-cuanto');
  await page.getByRole('button', { name: 'Seguir' }).click();

  // Paso 4: sin passkey en este navegador, se elige anotar el código.
  await page.getByRole('heading', { name: 'Guardá tu regalo' }).waitFor();
  await shot('r4-guardar');
  await page.getByRole('button', { name: 'Prefiero anotar un código' }).click();
  // Con el código, el mail es obligatorio: la cuenta se crea con solo el mail.
  await page.getByRole('heading', { name: 'Dejanos tu mail' }).waitFor();
  await shot('r4-mail');
  const codeMail = `codigo.${Date.now()}@example.com`;
  await page.getByLabel('Tu mail').fill(codeMail);
  await page.getByRole('button', { name: 'Seguir' }).click();
  // Sin passkey, el mail se confirma antes de seguir: llega un link y se abre en el mismo navegador.
  await page.getByText(/Te mandamos un link a codigo\.\d+@example\.com para confirmar tu mail/).waitFor();
  await page.getByRole('button', { name: 'Ya confirmé, seguir' }).click();
  await page.getByText(/Todavía no se confirmó tu mail/).waitFor();
  const confirmLink = lastLink(codeMail);
  if (confirmLink === null) fail('no llegó el mail de confirmación');
  // Abrir el link en otra pestaña del mismo navegador equivale a canjear su token con la misma cookie.
  const token = /#acceso=([A-Za-z0-9_-]{43})$/.exec(confirmLink as string)?.[1] as string;
  const redeemed = await page.evaluate(async (t) => (await fetch('/api/cuenta/link/canje', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: t }) })).status, token);
  if (redeemed !== 200) fail(`el link de confirmación no abrió la sesión (${redeemed})`);
  await page.getByRole('button', { name: 'Ya confirmé, seguir' }).click();
  await page.getByRole('heading', { name: 'Tu código de recuperación de regalos' }).waitFor();
  const code = (await page.locator('.codigo li').allInnerTexts()).map((t) => t.replace(/^\d+\s*/, '').trim());
  if (code.length !== 12) fail(`el código tiene ${code.length} palabras`);
  await shot('r4-codigo');
  await page.getByLabel('Lo anoté en papel').check();
  await page.getByRole('button', { name: 'Seguir' }).click();

  await page.getByRole('heading', { name: 'Revisemos que lo anotaste bien' }).waitFor();
  const asked = page.getByLabel(/^Palabra \d+$/);
  for (let i = 0; i < (await asked.count()); i++) {
    const field = asked.nth(i);
    const n = Number((await field.evaluate((el) => el.closest('label')?.querySelector('span')?.textContent ?? '')).replace(/\D/g, ''));
    await field.fill(i === 0 ? 'mal' : (code[n - 1] as string));
  }
  await page.getByRole('button', { name: 'Seguir' }).click();
  await page.getByText('Alguna no coincide.').waitFor();
  const first = asked.nth(0);
  const n0 = Number((await first.evaluate((el) => el.closest('label')?.querySelector('span')?.textContent ?? '')).replace(/\D/g, ''));
  await first.fill((code[n0 - 1] as string).toUpperCase());
  await page.getByRole('button', { name: 'Seguir' }).click();

  await page.getByRole('heading', { name: 'Pagá 30.500 sats' }).waitFor();
  await page.getByRole('img', { name: 'Código QR para pagar el regalo' }).waitFor();
  await page.getByText('Esperando tu pago.').waitFor();
  const payAddress = (await page.locator('.direccion-completa').innerText()).replace(/\s/g, '');
  await shot('r5-pagar');
  // La dirección de pago sale del código de recuperación: índice 0, palabras en portugués.
  const expected = deriveGift(masterRootFromMnemonic(code.join(' ')), 0, 'pt', signet);
  if (payAddress !== expected.address) fail('la dirección de pago no corresponde al código de recuperación');
  // «¿No tenés bitcoin?»: con plata en el banco, los pasos y la dirección en texto, sin espacios.
  await page.getByText('¿No tenés bitcoin? Seguí estos pasos').click();
  await page.getByRole('button', { name: 'Plata en el banco o en Mercado Pago' }).click();
  await page.getByText('Esta web no convierte dinero a bitcoin.', { exact: false }).waitFor();
  // Desde la Argentina (es-AR), el comparador de su país y la alternativa P2P.
  if ((await page.getByRole('link', { name: 'Ver precios en CriptoYa' }).getAttribute('href')) !== 'https://criptoya.com/') fail('«¿No tenés bitcoin?» no lleva a CriptoYa Argentina');
  await page.getByText('Otra opción es el P2P', { exact: false }).waitFor();
  await shot('r5-sin-bitcoin-banco');
  if ((await page.locator('.sin-bitcoin .direccion-completa').innerText()) !== payAddress) fail('«¿No tenés bitcoin?» no muestra la dirección del regalo');
  await page.getByText('elegí la red Bitcoin (BTC) y poné 0,000305 BTC', { exact: false }).waitFor();
  await page.getByRole('button', { name: 'Stablecoins (dólares digitales)' }).click();
  await page.getByText('Convertí tus dólares digitales a bitcoin').waitFor();
  await shot('r5-sin-bitcoin');
  await page.getByText('¿No tenés bitcoin? Seguí estos pasos').click();

  // Llega menos de lo pedido, en la mempool: avisa y deja seguir.
  chain.pay(payAddress, 20_000n, false);
  await page.getByText('Llegaron 20.000 sats de 30.500 sats.').waitFor({ timeout: 15_000 });
  chain.pay(payAddress, 10_500n, false);
  await page.getByRole('heading', { name: '¡Pago recibido! Mandá el regalo' }).waitFor({ timeout: 15_000 });
  await page.getByText('La red está confirmando el pago').waitFor();
  const giftLink = await page.locator('.enlace-regalo').innerText();
  const giftWords = await page.locator('.palabras-regalo li strong').allInnerTexts();
  if (giftWords.join(' ') !== expected.passphraseWords.join(' ')) fail('las palabras mostradas no son las del regalo');
  if (!giftLink.includes('#1')) fail('el link no lleva la semilla en el fragmento');
  await page.getByRole('link', { name: 'WhatsApp' }).first().evaluate((a) => a.removeAttribute('target'));
  const waHref = await page.getByRole('link', { name: 'WhatsApp' }).first().getAttribute('href');
  if (waHref === null || !decodeURIComponent(waHref).includes('Ana, eu te dei um presente')) fail('el mensaje del link no está en el idioma de quien recibe');
  if (decodeURIComponent(waHref).includes(giftWords[0] as string)) fail('el mensaje del link incluye las palabras');
  // El link y las palabras nunca por el mismo canal, en los dos sentidos.
  await page.evaluate(() =>
    document.addEventListener('click', (e) => {
      if ((e.target as Element).closest('a[href^="mailto:"], a[href*="wa.me"]')) e.preventDefault();
    }, true),
  );
  const [linkBox, wordsBox] = [page.locator('.envio').nth(0), page.locator('.envio').nth(1)];
  await wordsBox.getByRole('link', { name: 'Mail' }).click();
  if (!(await linkBox.getByRole('button', { name: 'Mail' }).isDisabled())) fail('mandar las palabras por mail no bloquea el mail para el link');
  await linkBox.getByRole('link', { name: 'WhatsApp' }).click();
  if (!(await wordsBox.getByRole('button', { name: 'WhatsApp' }).isDisabled())) fail('mandar el link por WhatsApp no bloquea WhatsApp para las palabras');
  chain.confirmAll();
  await page.getByText('El pago está confirmado: el regalo ya se puede abrir.').waitFor({ timeout: 15_000 });
  await shot('r6-mandar');
  // Tarjeta imprimible: se baja como PDF A4 (una página), con su vista preliminar debajo de la frase.
  const remate = page.getByLabel('Frase de la contratapa');
  await page.waitForFunction(() => [...document.querySelectorAll('input')].some((i) => i.closest('.imprimir') && i.value !== ''));
  await remate.fill('visitá regalo.xyz');
  await page.getByText('Sin links ni direcciones web en la contratapa.').waitFor();
  if (!(await page.getByRole('button', { name: 'Bajar la tarjeta en PDF' }).isDisabled())) fail('se puede bajar la tarjeta con un dominio en el remate');
  await remate.fill('La llave ahora la tenés vos.');
  await page.locator('.tarjeta-vista img').waitFor({ timeout: 15_000 });
  await page.locator('.tarjeta-vista').screenshot({ path: join(SHOTS, 't1-tarjeta-vista.png') });
  const [descarga] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Bajar la tarjeta en PDF' }).click()]);
  const pdfPath = join(SHOTS, 'tarjeta-a4.pdf');
  await descarga.saveAs(pdfPath);
  const pdf = readFileSync(pdfPath, 'latin1');
  if (!pdf.startsWith('%PDF-') || !pdf.includes('/MediaBox [0 0 595.28 841.89]') || !pdf.trimEnd().endsWith('%%EOF')) fail('la tarjeta no bajó como PDF A4');
  if (!descarga.suggestedFilename().endsWith('.pdf')) fail('la tarjeta no se baja con extensión .pdf');
  // Al final: «¡Realizado!», volver al inicio o ver los regalos.
  await page.getByRole('heading', { name: '¡Realizado!' }).waitFor();
  if ((await page.getByRole('link', { name: 'Volver al inicio' }).count()) !== 1 || (await page.getByRole('link', { name: 'Ver mis regalos' }).count()) !== 1) fail('falta el cierre con Volver al inicio y Ver mis regalos');
  // La tarjeta viaja cifrada con el link (08/11): el servidor no tiene el nombre ni el mensaje.
  const created = (await sql`select id, para, de, mensaje, tarjeta, idioma, ocasion, imagen, estilo, moneda, monto, sats_esperados from regalos where direccion = ${payAddress}`)[0];
  if (created === undefined || created.para !== null || created.mensaje !== '' || !String(created.tarjeta).startsWith('t1.') || String(created.tarjeta).includes('Ana') || created.idioma !== 'pt' || created.imagen !== 1 || created.estilo !== 'mano' || created.sats_esperados !== '30500') {
    fail(`el regalo quedó mal registrado: ${JSON.stringify(created)}`);
  }
  newGiftId = created.id as string;
  // Vista previa del link: /r/<id> trae la imagen de la tarjeta de este regalo (WhatsApp, redes),
  // con la frase como título y sin el nombre de quien recibe.
  const shareHtml = await (await fetch(`${BASE}/r/${newGiftId}`)).text();
  if (!shareHtml.includes(`/api/gifts/${newGiftId}/vista.jpg`) || !shareHtml.includes('Alguém que gosta de você') || shareHtml.includes('Ana')) fail('el link del regalo no trae su vista previa');
  const vista = await fetch(`${BASE}/api/gifts/${newGiftId}/vista.jpg`);
  if (vista.headers.get('content-type') !== 'image/jpeg') fail('la imagen para compartir no es un JPEG');
  writeFileSync(join(SHOTS, 'v1-vista-link.jpg'), Buffer.from(await vista.arrayBuffer()));

  // Quien recibe abre el link y reclama con las palabras en portugués.
  const receiver = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: 'pt-BR' });
  receiver.on('pageerror', (e) => problems.push(`error de página (recibe): ${e.message}`));
  await receiver.goto(giftLink);
  await receiver.getByRole('heading', { name: 'Rodo te deu um presente' }).waitFor();
  // El «equivale a…» viaja cifrado en la tarjeta y aparece solo al abrir (en el idioma de quien recibe).
  await receiver.getByText('Rodo pensou em te dar estas zapatillas Adidas Samba… mas preferiu te dar o valor em bitcoin.').waitFor();
  if (!(await receiver.locator('.equivale-foto').evaluate((img) => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0))) fail('la foto del «equivale a…» no se ve');
  await shot2(receiver, 'r7-equivale');
  // Sin el tilde de mostrar el valor: ni sats ni plata.
  if ((await receiver.getByText(/\bsats\b|US\$/).count()) > 0) fail('quien recibe ve un monto sin que quien regala lo eligiera');
  await receiver.getByRole('button', { name: 'Receber meu presente' }).click();
  for (let i = 0; i < 4; i++) await receiver.getByLabel(`Palavra ${i + 1}`).fill(giftWords[i] as string);
  await receiver.getByRole('button', { name: 'Continuar' }).click();
  await receiver.getByRole('button', { name: /Sim/ }).click();
  await receiver.getByLabel('Endereço da sua carteira').fill(destination);
  await receiver.getByRole('checkbox').check();
  await receiver.getByRole('button', { name: 'Continuar' }).click();
  await receiver.getByRole('button', { name: 'Receber', exact: true }).click();
  await receiver.getByRole('heading', { name: 'Pronto!' }).waitFor();
  // El agradecimiento para copiar, con la descripción (redacción B de la responsable).
  const gracias = await receiver.locator('.agradecer textarea').inputValue();
  if (gracias !== 'Obrigado, Rodo! Adorei a ideia das zapatillas Adidas Samba, e ainda mais que fosse em bitcoin! 🤣') fail(`agradecimiento inesperado: ${gracias}`);
  await shot2(receiver, 'r7-agradecer');
  if ((chain.broadcasts.length as number) !== 2) fail(`se esperaban 2 difusiones y hubo ${chain.broadcasts.length}`);
  const tx2 = inspectTransaction(chain.broadcasts[1] as string);
  if (tx2.inputs.length !== 2) fail('el barrido del regalo nuevo no gasta los dos pagos');

  // ── Paso 4 con passkey (autenticador virtual con PRF), panel y regreso con la passkey ──
  const giver = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: 'es-AR' });
  giver.on('pageerror', (e) => problems.push(`error de página (passkey): ${e.message}`));
  const cdp = await giver.context().newCDPSession(giver);
  await cdp.send('WebAuthn.enable', { enableUI: false });
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: { protocol: 'ctap2', ctap2Version: 'ctap2_1', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, hasPrf: true, automaticPresenceSimulation: true },
  });
  await giver.goto(`${BASE}/regalar?ocasion=cumple`);
  await giver.getByRole('heading', { name: '¿Para quién es?' }).waitFor();
  await giver.getByLabel('Su nombre').fill('Lupe');
  // Estilo "Con tu IA": el pedido nombra la ocasión y la imagen se sube procesada en el navegador.
  await giver.getByRole('radio', { name: 'Con tu IA' }).click();
  const pedido = await giver.locator('.ia-pedido').inputValue();
  if (!pedido.includes('Cumpleaños') || !pedido.includes('«Lupe»')) fail('el pedido para la IA no nombra la ocasión y a quien recibe');
  if (!(await giver.getByRole('button', { name: 'Seguir' }).isDisabled())) fail('con "Con tu IA" y sin imagen no debería poder seguir');
  await giver.locator('.ia-subir input[type=file]').setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: testPng(1600, 900) });
  await giver.locator('.ia-vista img').waitFor({ timeout: 10_000 });
  await shot2(giver, 'r2-ia');
  await giver.getByRole('button', { name: 'Seguir' }).click();
  await giver.getByRole('button', { name: 'En dólares' }).click();
  await giver.getByRole('button', { name: 'US$ 25' }).click();
  await giver.getByRole('button', { name: 'Seguir' }).click();
  await giver.getByRole('heading', { name: 'Guardá tu regalo' }).waitFor();
  await giver.getByLabel('Tu mail').fill('lupe.e2e@example.com');
  await giver.getByRole('button', { name: 'Crear mi acceso' }).click();
  await giver.getByRole('heading', { name: 'Pagá 25.000 sats' }).waitFor({ timeout: 20_000 });
  const lupeAddress = (await giver.locator('.direccion-completa').innerText()).replace(/\s/g, '');
  chain.pay(lupeAddress, 25_000n, true);
  await giver.getByRole('heading', { name: '¡Pago recibido! Mandá el regalo' }).waitFor({ timeout: 15_000 });
  const ownImg = await giver.locator('.vista-tarjeta .arte-propia img').evaluate(async (img: HTMLImageElement) => {
    await img.decode().catch(() => undefined);
    return { w: img.naturalWidth, h: img.naturalHeight, src: img.getAttribute('src') };
  });
  if (ownImg.w !== 1024 || ownImg.h !== 800 || !String(ownImg.src).endsWith('/imagen')) fail(`la imagen propia no se muestra bien: ${JSON.stringify(ownImg)}`);
  const stored = (await sql`select i.tipo, r.estilo from imagenes i join regalos r on r.id = i.regalo_id where r.direccion = ${lupeAddress}`)[0];
  if (stored?.tipo !== 'image/webp' || stored.estilo !== 'propia') fail(`imagen propia mal guardada: ${JSON.stringify(stored)}`);
  await shot2(giver, 'r6-mandar-propia');
  const lupeLink = await giver.locator('.enlace-regalo').innerText();
  const lupeWords = await giver.locator('.palabras-regalo li strong').allInnerTexts();
  const account = (await sql`select r.indice, u.email, c.boveda from regalos r join usuarios u on u.id = r.usuario_id join credenciales c on c.usuario_id = u.id where r.direccion = ${lupeAddress}`)[0];
  if (account === undefined || account.indice !== 0 || open(String(account.email)) !== 'lupe.e2e@example.com' || String(account.email).includes('@') || !String(account.boveda).startsWith('v1.')) {
    fail(`el regalo no quedó en la cuenta con su bóveda: ${JSON.stringify(account)}`);
  }
  if (lupeWords.some((w) => String(account.boveda).includes(w))) fail('la bóveda contiene las palabras en claro');

  // Link por WhatsApp y palabras en persona: el panel lo recuerda después.
  const [waPopup] = await Promise.all([giver.waitForEvent('popup'), giver.locator('.envio').first().getByRole('link', { name: 'WhatsApp' }).click()]);
  await waPopup.close();
  await giver.getByRole('button', { name: 'Se las doy en persona' }).click();
  // Una imagen de vista previa de antes del diseño del 04/11 se rehace sola al abrir «Mis regalos».
  await sql`update vistas set creada = '2026-11-01T00:00:00Z' where regalo_id = (select id from regalos where direccion = ${lupeAddress})`;
  await giver.goto(`${BASE}/panel`);
  for (let i = 0; ; i++) {
    const v = (await sql`select creada from vistas where regalo_id = (select id from regalos where direccion = ${lupeAddress})`)[0];
    if (v !== undefined && new Date(v.creada as Date).getTime() > Date.parse('2026-11-04T10:53:00Z')) break;
    if (i > 50) fail(`«Mis regalos» no rehízo la imagen vieja de la vista previa: ${JSON.stringify(v)}`);
    await giver.waitForTimeout(200);
  }
  await giver.getByRole('heading', { name: 'Regalos que hiciste' }).waitFor();
  // La tarjeta va cifrada con el link (08/11): el nombre aparece al abrir la clave con la passkey.
  if ((await giver.getByText('Para Lupe').count()) === 0) await giver.getByRole('button', { name: 'Ver para quién es cada regalo' }).click();
  await giver.getByText('Para Lupe').waitFor({ timeout: 15_000 });
  await giver.getByText('Listo para abrir').waitFor();
  await giver.getByRole('button', { name: 'Ver link y palabras' }).click();
  await giver.locator('.regalo-secretos').waitFor({ timeout: 15_000 });
  if ((await giver.locator('.regalo-secretos .enlace-regalo').innerText()) !== lupeLink) fail('el panel no reconstruyó el mismo link');
  if ((await giver.locator('.regalo-secretos .palabras-regalo li strong').allInnerTexts()).join(' ') !== lupeWords.join(' ')) fail('el panel no reconstruyó las mismas palabras');
  // Desde la ficha se vuelven a copiar las 4 palabras (y el link, por separado).
  await giver.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await giver.getByRole('button', { name: 'Copiar las 4 palabras' }).click();
  await giver.getByRole('button', { name: 'Palabras copiadas' }).waitFor();
  if ((await giver.evaluate(() => navigator.clipboard.readText())) !== lupeWords.map((w, i) => `${i + 1}. ${w}`).join('   ')) fail('«Copiar las 4 palabras» no copió las palabras numeradas');
  await giver.getByRole('button', { name: 'Copiar el link' }).click();
  if ((await giver.evaluate(() => navigator.clipboard.readText())) !== lupeLink) fail('«Copiar el link» no copió el link');
  // Franja para quien regaló (1/12/2026): con la sesión abierta, su propio link lo reconoce; «Volver
  // a mandarlo» pide la passkey y abre el paso de compartir con el mismo link y las mismas palabras.
  await giver.goto(lupeLink);
  await giver.getByText('Este regalo lo hiciste vos. Todavía no lo abrieron.').waitFor({ timeout: 15_000 });
  await shot2(giver, 'f1-franja-regalador');
  await giver.getByRole('button', { name: 'Volver a mandarlo' }).click();
  await giver.getByRole('heading', { name: '¡Pago recibido! Mandá el regalo' }).waitFor({ timeout: 15_000 });
  if ((await giver.locator('.enlace-regalo').innerText()) !== lupeLink) fail('«Volver a mandarlo» no armó el mismo link');
  if ((await giver.locator('.palabras-regalo li strong').allInnerTexts()).join(' ') !== lupeWords.join(' ')) fail('«Volver a mandarlo» no armó las mismas palabras');
  await giver.goto(`${BASE}/panel`);
  await giver.getByRole('heading', { name: 'Regalos que hiciste' }).waitFor();
  if ((await giver.getByText('Para Lupe').count()) === 0) await giver.getByRole('button', { name: 'Ver para quién es cada regalo' }).click();
  await giver.getByText('Para Lupe').waitFor({ timeout: 15_000 });
  await giver.getByRole('button', { name: 'Recordatorio para mandar' }).click();
  const reminder = await giver.locator('.recordatorio-texto').innerText();
  await giver.getByText('Envío original: link por WhatsApp + palabras en persona').waitFor();
  if ((await giver.locator('.regalo-item').first().getByRole('link', { name: 'WhatsApp' }).count()) > 0) fail('el recordatorio no debería abrir WhatsApp');
  if (!reminder.startsWith('Te recuerdo que el ') || !reminder.trim().endsWith(lupeLink)) fail(`recordatorio sin el formato esperado: ${reminder}`);
  await giver.locator('.regalo-item').first().screenshot({ path: join(SHOTS, 'p1-recordatorio.png') });
  // Después de enviado, la tarjeta se puede volver a ver y bajar en PDF desde «Mis regalos».
  if ((await giver.locator('.regalos-tarjetas .regalo-miniatura').count()) !== 1) fail('«Mis regalos» no muestra la miniatura de la tarjeta');
  await giver.getByRole('button', { name: 'Ver la tarjeta' }).click();
  await giver.locator('.regalo-item .tarjeta-vista img').waitFor({ timeout: 20_000 });
  const [cardPdf] = await Promise.all([giver.waitForEvent('download'), giver.locator('.regalo-item .imprimir .boton').click()]);
  if (!cardPdf.suggestedFilename().endsWith('.pdf')) fail('la tarjeta del panel no baja un PDF');
  await giver.locator('.regalo-item').first().screenshot({ path: join(SHOTS, 'p1-tarjeta.png') });
  await giver.getByRole('button', { name: 'Ocultar la tarjeta' }).click();
  await giver.getByRole('button', { name: 'Lista' }).click();
  await giver.getByLabel('Ordenar por').selectOption('nombre');
  await giver.getByPlaceholder('Buscar por nombre').fill('zzz');
  await giver.getByText('No hay regalos con ese nombre.').waitFor();
  await giver.getByPlaceholder('Buscar por nombre').fill('lupe');
  await giver.locator('.regalos-lista .regalo-item').waitFor();
  await giver.getByRole('button', { name: 'Tarjetas' }).click();
  // Etapa D (08/11): con el crédito resuelto, el panel guarda el regalo en la lista cifrada con la
  // clave maestra y lo desvincula de la cuenta; se sigue viendo, y con la llave se edita sin cookies.
  await sql`update regalos set credito = now() where direccion = ${lupeAddress}`;
  await giver.reload();
  await giver.getByRole('button', { name: 'Ver para quién es cada regalo' }).click();
  for (let i = 0; ; i++) {
    const r = (await sql`select r.usuario_id, r.llave_edicion, (select lista_regalos from usuarios where lista_regalos is not null limit 1) as lista_regalos from regalos r where r.direccion = ${lupeAddress}`)[0];
    if (r?.usuario_id === null && /^[0-9a-f]{64}$/.test(String(r.llave_edicion)) && String(r.lista_regalos).startsWith('l1.')) break;
    if (i > 75) fail(`el panel no desvinculó el regalo: ${JSON.stringify(r)}`);
    await giver.waitForTimeout(200);
  }
  await giver.reload();
  await giver.getByRole('button', { name: 'Ver todos tus regalos' }).click();
  await giver.getByText('Para Lupe').waitFor({ timeout: 15_000 });
  await giver.getByText('Listo para abrir').waitFor();
  // Ya desvinculado, el servidor no sabe de quién es: la franja sale de la lista que el panel anotó en este navegador.
  await giver.goto(lupeLink);
  await giver.getByText('Este regalo lo hiciste vos. Todavía no lo abrieron.').waitFor({ timeout: 15_000 });
  await giver.goto(`${BASE}/panel`);
  await giver.getByRole('button', { name: 'Ver todos tus regalos' }).click();
  await giver.getByText('Para Lupe').waitFor({ timeout: 15_000 });
  await giver.getByRole('button', { name: 'Ver mi código' }).click();
  await giver.locator('.codigo li').first().waitFor();
  const lupeWords12 = (await giver.locator('.codigo li').allInnerTexts()).map((x) => x.replace(/^\d+\s*/, '').trim()).join(' ');
  // Salir y esperar a que la sesión se cierre: si se recarga antes de que termine el pedido, la
  // página vuelve con la sesión abierta y no aparece «Entrar con mi cara o huella».
  const salir = async () => {
    await giver.getByRole('button', { name: 'Salir' }).click();
    await giver.getByRole('button', { name: 'Entrar con mi cara o huella' }).waitFor({ timeout: 15_000 });
  };
  await shot2(giver, 'p1-panel');
  // Ícono de cuenta (handoff 9/12/2026): con sesión abre un menú con «Mis regalos», «Cambiar de
  // cuenta» y «Salir», sin el mail; al salir queda en la página y el ícono vuelve a «Entrar».
  // La cabecera arranca «sin sesión» hasta que responde /api/cuenta/sesion: se espera al botón.
  const icono = giver.locator('.nav-movil button.icono-cuenta');
  await icono.waitFor({ timeout: 15_000 }).catch(() => null);
  if ((await icono.getAttribute('aria-label', { timeout: 1000 }).catch(() => null)) !== 'Tu cuenta') fail('el ícono de la cuenta no abre el menú con sesión');
  await icono.click();
  const menu = giver.locator('.nav-movil .panel-cuenta');
  for (const op of ['Mis regalos', 'Cambiar de cuenta', 'Salir']) if ((await menu.getByText(op, { exact: true }).count()) !== 1) fail(`falta «${op}» en el menú de la cuenta`);
  if ((await menu.getByText('@', { exact: false }).count()) > 0) fail('el menú de la cuenta muestra el mail');
  await giver.locator('.cabecera').screenshot({ path: join(SHOTS, 'p1-cabecera-cuenta.png') });
  await menu.getByRole('button', { name: 'Cambiar de cuenta' }).click();
  await giver.getByRole('button', { name: 'Entrar con mi cara o huella' }).waitFor({ timeout: 15_000 });
  await giver.locator('.nav-movil a.icono-cuenta').waitFor({ timeout: 15_000 }).catch(() => null);
  if ((await giver.locator('.nav-movil .icono-cuenta').getAttribute('href')) !== '/panel') fail('sin sesión, el ícono no lleva a entrar');
  if ((await giver.locator('.nav-movil .icono-cuenta').getAttribute('aria-label')) !== 'Entrar') fail('sin sesión, el ícono no dice «Entrar»');
  await giver.getByText('¿Todavía no tenés cuenta? Se crea cuando hacés tu primer regalo.').waitFor();
  // Sin sesión, su link se ve como lo ve cualquiera.
  await giver.goto(lupeLink);
  await giver.getByRole('button', { name: 'Recibir mi regalo' }).waitFor({ timeout: 15_000 });
  if ((await giver.getByText('Este regalo lo hiciste vos.', { exact: false }).count()) > 0) fail('la franja de quien regaló se ve sin sesión');
  await giver.goto(`${BASE}/panel`);
  await giver.getByRole('heading', { name: 'Tus regalos' }).waitFor();
  // Passkey usada por QR desde otro dispositivo: da otra salida PRF y la bóveda no abre. Se simula
  // cerrando la bóveda guardada con otra salida; con las 12 palabras se guarda una copia que sí abre.
  const lupeCode = (await sql<{ id: string; boveda: string }[]>`select c.id, c.boveda from credenciales c join usuarios u on u.id = c.usuario_id where u.email_huella = ${mailHash('lupe.e2e@example.com')}`)[0]!;
  const otherPrf = crypto.getRandomValues(new Uint8Array(32));
  await sql`update credenciales set boveda = ${await sealVault(otherPrf, lupeWords12, Buffer.from(lupeCode.id, 'base64url'))} where id = ${lupeCode.id}`;
  await giver.getByRole('button', { name: 'Entrar con mi cara o huella' }).click();
  await giver.getByText(/^Entraste, pero desde acá tu passkey no puede abrir tus regalos guardados/).waitFor({ timeout: 15_000 });
  await giver.getByText('¿No tenés el celu a mano? Usá tus 12 palabras').click();
  await giver.getByLabel('Tus 12 palabras').fill('abandon '.repeat(11) + 'about');
  await giver.getByRole('button', { name: 'Abrir mis regalos' }).click();
  await giver.getByText('Esas palabras no son las de esta cuenta.').waitFor();
  await giver.getByLabel('Tus 12 palabras').fill(lupeWords12.toUpperCase());
  await giver.getByRole('button', { name: 'Abrir mis regalos' }).click();
  await giver.getByText('Listo: desde ahora tu passkey abre tus regalos también desde acá.').waitFor({ timeout: 15_000 });
  await shot2(giver, 'p2-boveda-reparada');
  await salir();
  // Página nueva: nada de lo abierto antes queda en memoria.
  await giver.reload();
  await giver.getByRole('button', { name: 'Entrar con mi cara o huella' }).click();
  await giver.getByText('Para Lupe').waitFor({ timeout: 15_000 });
  await giver.getByRole('button', { name: 'Ver link y palabras' }).click();
  await giver.locator('.regalo-secretos .enlace-regalo').waitFor({ timeout: 15_000 });
  if ((await giver.locator('.regalo-secretos .enlace-regalo').innerText()) !== lupeLink) fail('con la copia de la bóveda no se reconstruyó el mismo link');
  // Lo mismo sin escribir las palabras: la compu muestra un QR, el celu (donde la bóveda abre) le
  // pasa la clave cifrada y la compu guarda su copia.
  await sql`delete from bovedas_extra where credencial_id = ${lupeCode.id}`;
  const brokenVault = await sealVault(otherPrf, lupeWords12, Buffer.from(lupeCode.id, 'base64url'));
  await sql`update credenciales set boveda = ${brokenVault} where id = ${lupeCode.id}`;
  await salir();
  await giver.reload();
  await giver.getByRole('button', { name: 'Entrar con mi cara o huella' }).click();
  await giver.locator('.vincular-qr svg').waitFor({ timeout: 15_000 });
  await shot2(giver, 'p3-vincular-qr');
  const linkUrl = (await giver.locator('.vincular-qr').getAttribute('data-link')) ?? '';
  if (!/\/vincular#[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{87}$/.test(linkUrl)) fail(`link de vínculo inesperado: ${linkUrl}`);
  // El celu (acá, Node con el mismo vinculo.ts) abre la bóveda y sube la clave cifrada para la compu.
  const cookiesNow = async () => (await giver.context().cookies()).map((c) => `${c.name}=${c.value}`).join('; ');
  const apiPost = async (path: string, body: unknown) =>
    fetch(`${BASE}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE, cookie: await cookiesNow() }, body: JSON.stringify(body) });
  const qrTarget = parseLinkFragment(linkUrl.slice(linkUrl.indexOf('#')))!;
  const paquete = await sealForLink(qrTarget.id, qrTarget.pub, lupeWords12);
  if (paquete.includes(lupeWords12.split(' ')[0]!)) fail('el paquete del vínculo lleva la clave a la vista');
  if ((await apiPost(`/api/cuenta/vinculos/${qrTarget.id}`, { paquete })).status !== 200) fail('el celu no pudo subir el paquete del vínculo');
  await giver.getByText('Listo: desde ahora tu passkey abre tus regalos también desde acá.').waitFor({ timeout: 20_000 });
  // La copia que guardó la compu abre aunque la bóveda original no abra.
  await sql`update credenciales set boveda = ${brokenVault} where id = ${lupeCode.id}`;
  await salir();
  await giver.reload();
  await giver.getByRole('button', { name: 'Entrar con mi cara o huella' }).click();
  await giver.getByText('Para Lupe').waitFor({ timeout: 15_000 });
  if ((await giver.getByText(/^Entraste, pero desde acá/).count()) > 0) fail('la copia del vínculo no abrió la bóveda');
  await sql`update credenciales set boveda = ${lupeCode.boveda} where id = ${lupeCode.id}`;
  // La página del celu (/vincular): abre la bóveda con la passkey y le pasa la clave a la «compu» (Node).
  const linkRes = await apiPost('/api/cuenta/vinculos', {});
  const linkBody = (await linkRes.json()) as { id: string };
  if (linkRes.status !== 201) fail(`no se pudo pedir el vínculo: ${linkRes.status} ${JSON.stringify(linkBody)}`);
  const phoneLinkId = linkBody.id;
  const nodeComputer = await startLink(phoneLinkId);
  await giver.goto(`${BASE}/vincular#${nodeComputer.fragment}`);
  await giver.getByRole('button', { name: 'Pasar mi llave con mi cara o huella' }).waitFor();
  if (giver.url().includes('#')) fail('/vincular deja la clave pública en la barra de direcciones');
  await giver.getByRole('button', { name: 'Pasar mi llave con mi cara o huella' }).click();
  await giver.getByText('Listo: seguí en la compu.').waitFor({ timeout: 15_000 });
  await shot2(giver, 'p3-vincular-celu');
  const got = (await (await fetch(`${BASE}/api/cuenta/vinculos/${phoneLinkId}`, { headers: { origin: BASE, cookie: await cookiesNow() } })).json()) as { paquete: string };
  if ((await nodeComputer.open(got.paquete)) !== lupeWords12) fail('la compu no recibió la clave correcta del celu');
  await giver.goto(`${BASE}/panel`);
  await giver.goto(`${BASE}/vincular#nada`);
  await giver.getByText('Este código venció o ya se usó. Pedí otro en la compu.').waitFor();
  await giver.goto(`${BASE}/panel`);
  // Con la sesión abierta, el paso 4 no vuelve a pedir el mail: abre la llave con la passkey de la cuenta.
  await giver.goto(`${BASE}/regalar?ocasion=cumple`);
  await giver.getByLabel('Su nombre').fill('Tomi');
  await giver.getByRole('button', { name: 'Seguir' }).click();
  await giver.getByRole('button', { name: 'En dólares' }).click();
  await giver.getByRole('button', { name: 'US$ 25' }).click();
  await giver.getByRole('button', { name: 'Seguir' }).click();
  await giver.getByRole('heading', { name: 'Seguí con tu cuenta' }).waitFor();
  await giver.getByText('Ya entraste como lupe.e2e@example.com.').waitFor();
  if ((await giver.getByLabel('Tu mail').count()) > 0) fail('con la sesión abierta no debería pedir el mail');
  await shot2(giver, 'r4-guardar-con-sesion');
  await giver.getByRole('button', { name: 'Seguir con mi cara o huella' }).click();
  await giver.getByRole('heading', { name: /^Pagá .+ sats$/ }).waitFor({ timeout: 20_000 });
  // El regalo a medio pagar avisa al salir de la página: se acepta para seguir con la prueba.
  giver.once('dialog', (d) => void d.accept());
  // aj-011 (handoff 3/12/2026): se cierra sin pagar y se retoma el pago desde el panel, con la
  // misma dirección del regalo ya creado (calculada con la passkey y comprobada contra el servidor).
  const tomiHeading = await giver.getByRole('heading', { name: /^Pagá .+ sats$/ }).innerText();
  const tomiAddress = (await giver.locator('.direccion-completa').innerText()).replace(/\s/g, '');
  await giver.goto(`${BASE}/panel`);
  await giver.getByRole('heading', { name: 'Regalos que hiciste' }).waitFor();
  await giver.getByText('Todavía no se pagó: nadie puede abrirlo.').waitFor();
  await giver.getByRole('button', { name: 'Terminar de pagar' }).click();
  await giver.locator('.regalo-pago').getByRole('heading', { name: tomiHeading }).waitFor({ timeout: 15_000 });
  if ((await giver.locator('.regalo-pago .direccion-completa').innerText()).replace(/\s/g, '') !== tomiAddress) fail('«Terminar de pagar» no muestra la dirección del regalo');
  if ((await sql`select count(*)::int as n from regalos where direccion = ${tomiAddress}`)[0]?.n !== 1) fail('«Terminar de pagar» creó otro regalo');
  await shot2(giver, 'aj011-terminar-de-pagar');
  const tomiSats = (await sql<{ sats_esperados: string }[]>`select sats_esperados from regalos where direccion = ${tomiAddress}`)[0]?.sats_esperados;
  chain.pay(tomiAddress, BigInt(tomiSats ?? '0'), true);
  await giver.locator('.regalo-pago').waitFor({ state: 'detached', timeout: 20_000 });
  // El panel recarga la lista después de cerrar el pago: se espera a que el botón se vaya.
  await giver
    .getByRole('button', { name: 'Terminar de pagar' })
    .waitFor({ state: 'detached', timeout: 15_000 })
    .catch(() => fail('el regalo pagado sigue ofreciendo «Terminar de pagar»'));

  // Passkey huérfana (bug del 17/10): "crear cuenta" con un mail que ya tiene cuenta no llega a
  // crear la passkey en el teléfono y lleva directo a entrar.
  const other = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: 'es-AR' });
  other.on('pageerror', (e) => problems.push(`error de página (otra passkey): ${e.message}`));
  const cdp2 = await other.context().newCDPSession(other);
  await cdp2.send('WebAuthn.enable', { enableUI: false });
  const { authenticatorId } = (await cdp2.send('WebAuthn.addVirtualAuthenticator', {
    options: { protocol: 'ctap2', ctap2Version: 'ctap2_1', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, hasPrf: true, automaticPresenceSimulation: true },
  })) as { authenticatorId: string };
  await other.goto(`${BASE}/regalar?ocasion=cumple`);
  await other.getByLabel('Su nombre').fill('Nico');
  await other.getByRole('button', { name: 'Seguir' }).click();
  await other.getByRole('button', { name: 'En dólares' }).click();
  await other.getByRole('button', { name: 'US$ 5' }).click();
  await other.getByRole('button', { name: 'Seguir' }).click();
  await other.getByLabel('Tu mail').fill('LUPE.e2e@example.com');
  await other.getByRole('button', { name: 'Crear mi acceso' }).click();
  await other.getByRole('heading', { name: 'Entrá a tu cuenta' }).waitFor();
  await other.getByText('Ya hay una cuenta con ese mail').waitFor();
  const orphans = (await cdp2.send('WebAuthn.getCredentials', { authenticatorId })) as { credentials: unknown[] };
  if (orphans.credentials.length !== 0) fail('con un mail existente se creó igual una passkey (quedaría huérfana)');
  await other.getByRole('button', { name: 'Entrar con mi cara o huella' }).click();
  await other.getByText(/no encontró tu passkey/).waitFor();
  await other.getByRole('button', { name: 'Crear una cuenta nueva' }).click();
  await other.getByText(/una cuenta nueva no puede recuperar los regalos/).waitFor();
  await shot2(other, 'r4-passkey-salida');
  // Con las 12 palabras y un mail que ya tiene cuenta: también se entra con el link del mail.
  await other.getByRole('button', { name: 'Entrar con mis 12 palabras' }).click();
  await other.getByText(/Te mandamos un link a lupe\.e2e@example\.com para confirmar tu mail/i).waitFor();
  await other.getByRole('button', { name: 'Ya confirmé, seguir' }).click();
  await other.getByText(/Todavía no se confirmó tu mail/).waitFor();
  await shot2(other, 'r4-mail-link');
  await other.close();

  // Lista de regalos: Lupe la arma con la vpub de su billetera; un invitado regala desde otro navegador.
  const vpub = accountKeyText(masterRootFromMnemonic(generateMasterMnemonic()), signet);
  const listAddr = (i: number) => deriveListAddress(parseAccountKey(vpub, signet), i).address;
  await giver.goto(`${BASE}/listas/nueva`);
  await giver.getByRole('heading', { name: 'Armá tu lista de regalos' }).waitFor();
  await giver.getByLabel('Nombre de la lista').fill('Casamiento de Lupe');
  await giver.getByLabel('¿Para quién es la lista?').fill('Lupe y Tomi');
  await giver.getByRole('radio', { name: 'Dos o más' }).click();
  await giver.locator('.selector-ocasiones button, .ocasiones button').filter({ hasText: 'Casamiento' }).first().click();
  await giver.getByText('También acepto transferencias a mi cuenta').click();
  // Argentina por defecto: alias o CBU/CVU (con dígitos verificadores).
  await giver.getByRole('radio', { name: 'CBU o CVU' }).click();
  await giver.getByLabel('CBU o CVU').fill('2850590940090418135202');
  await giver.getByText('Los dígitos verificadores no coinciden').waitFor();
  await giver.getByRole('radio', { name: 'Alias' }).click();
  await giver.getByLabel('Alias', { exact: true }).fill('Lupe.E2E.mp');
  await giver.getByLabel('Titular de la cuenta').fill('Lupe Pérez');
  if (!(await giver.getByRole('button', { name: 'Seguir' }).isDisabled())) fail('con pesos se puede seguir sin el compromiso de convertir');
  await giver.getByText('Me comprometo a comprar bitcoin, por mi cuenta').click();
  await giver.getByRole('button', { name: 'Seguir' }).click();
  await giver.getByRole('button', { name: /^Mi cold wallet/ }).click();
  await giver.getByRole('heading', { name: '¿Dónde te llegan los regalos?' }).waitFor();
  await giver.getByLabel('Llave pública de prueba (vpub o tpub)').fill(vpub);
  const shownFirst = (await giver.locator('.lista-primera .direccion-completa').innerText()).replace(/\s/g, '');
  if (shownFirst !== listAddr(0)) fail(`la primera dirección mostrada no es la de la llave: ${shownFirst}`);
  if (!(await giver.getByRole('button', { name: 'Publicar mi lista' }).isDisabled())) fail('se puede publicar sin confirmar la primera dirección');
  await giver.getByText('Sí, mi billetera muestra esta misma dirección.').click();
  await shot2(giver, 'l1-llave');
  await giver.getByRole('button', { name: 'Publicar mi lista' }).click();
  await giver.getByRole('heading', { name: '¡Tu lista está lista!' }).waitFor();
  const listLink = await giver.locator('.enlace-regalo').innerText();
  // El dato de cobro viaja cifrado; la clave, solo en el link (después del #).
  if (!/\/l\/[A-Za-z0-9_-]{22}#[A-Za-z0-9_-]{43}$/.test(listLink)) fail(`el link de la lista no trae la clave: ${listLink}`);
  const savedList = (await sql<{ cobro: string | null; clave_cifrada: string | null; alias: string | null; moneda: string }[]>`select cobro, clave_cifrada, alias, moneda from listas where titulo = 'Casamiento de Lupe'`)[0];
  if (savedList?.cobro === null || savedList?.alias !== null || savedList?.moneda !== 'ARS') fail('la lista no quedó con el dato cifrado y en pesos');
  if (JSON.stringify(savedList).toLowerCase().includes('lupe.e2e') || JSON.stringify(savedList).includes('Pérez')) fail('el servidor guardó el dato de cobro en claro');
  if (savedList?.clave_cifrada === null) fail('con bóveda, la clave de la lista no quedó guardada (envuelta) en la cuenta');

  const guest = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: 'es-AR' });
  guest.on('pageerror', (e) => problems.push(`invitado: ${e.message}`));
  await guest.goto(listLink);
  await guest.getByRole('heading', { name: 'Casamiento de Lupe' }).waitFor();
  await shot2(guest, 'l2-invitado');
  await guest.getByRole('button', { name: 'Regalar bitcoin' }).click();
  // Lista con billetera propia: sin tope, con sugeridos de 50, 100 y 150 dólares.
  await guest.getByRole('button', { name: 'En dólares' }).click();
  for (const usd of ['US$ 50', 'US$ 100']) await guest.getByRole('button', { name: usd }).waitFor();
  await guest.getByRole('button', { name: 'US$ 150' }).click();
  await guest.getByRole('button', { name: 'Seguir' }).click();
  await guest.getByLabel('Tu nombre (opcional)').fill('Tía Marta');
  const guestExample = await guest.getByLabel('Tu mensaje (opcional)').inputValue();
  if (!guestExample.includes('Lupe y Tomi')) fail(`el invitado no recibió un ejemplo del mazo con los nombres: ${guestExample}`);
  await guest.getByLabel('Tu mensaje (opcional)').fill('¡Que sean muy felices!');
  // aj-033: sin «← Atrás» en el navegador; el atrás del sistema vuelve un paso y el adelante lo retoma.
  if ((await guest.locator('.barra-volver').count()) > 0) fail('la lista muestra «← Atrás» en el navegador');
  await guest.goBack();
  await guest.getByRole('button', { name: 'Seguir' }).waitFor();
  if ((await guest.getByLabel('Tu nombre (opcional)').count()) > 0) fail('el atrás de la lista no volvió al monto');
  await guest.goBack();
  await guest.getByRole('button', { name: 'Regalar bitcoin' }).waitFor();
  await guest.goForward();
  await guest.getByRole('button', { name: 'Seguir' }).waitFor();
  await guest.goForward();
  if ((await guest.getByLabel('Tu nombre (opcional)').inputValue()) !== 'Tía Marta') fail('el atrás de la lista perdió el nombre');
  if ((await guest.getByLabel('Tu mensaje (opcional)').inputValue()) !== '¡Que sean muy felices!') fail('el atrás de la lista perdió el mensaje');
  await guest.getByRole('button', { name: /^Confirmar y pagar/ }).click();
  await guest.getByRole('heading', { name: 'Pagá 150.000 sats' }).waitFor({ timeout: 15_000 });
  // Tocar el QR copia el link de pago (dirección y monto), que las billeteras completan solas.
  await guest.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await guest.locator('.qr-copiar').click();
  const copiedUri = await guest.evaluate(() => navigator.clipboard.readText());
  if (!/^bitcoin:tb1[a-z0-9]+\?amount=0\.0015$/.test(copiedUri)) fail(`el QR no copió el link de pago: ${copiedUri}`);
  await guest.getByRole('button', { name: 'Copiar dirección', exact: true }).click();
  if (!(await guest.evaluate(() => navigator.clipboard.readText())).startsWith('tb1')) fail('"Copiar dirección" no copió solo la dirección');
  const guestAddr = (await guest.locator('.direccion-completa').innerText()).replace(/\s/g, '');
  if (guestAddr !== listAddr(0)) fail(`la dirección del invitado no sale de la llave de la lista: ${guestAddr}`);
  await shot2(guest, 'l3-pagar');
  chain.pay(guestAddr, 150_000n, true);
  await guest.getByRole('heading', { name: '¡Gracias por tu regalo!' }).waitFor({ timeout: 15_000 });
  const mineLink = await guest.locator('.caja .enlace-regalo').innerText();

  // aj-033: en la app instalada sí está el «← Atrás» de los pasos, y vuelve un paso.
  const instalada = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: 'es-AR' });
  instalada.on('pageerror', (e) => problems.push(`app instalada: ${e.message}`));
  await instalada.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
  await instalada.goto(listLink);
  await instalada.getByRole('button', { name: 'Regalar bitcoin' }).click();
  await instalada.getByRole('button', { name: 'Seguir' }).waitFor();
  await instalada.locator('.barra-volver:not(.barra-app) button').click();
  await instalada.getByRole('button', { name: 'Regalar bitcoin' }).waitFor();
  await instalada.goto(`${BASE}/regalar`);
  await instalada.getByRole('heading', { name: '¿Qué ocasión es?' }).waitFor();
  await instalada.getByRole('button', { name: /^Navidad( Se viene)?$/ }).click();
  await instalada.getByRole('button', { name: 'Seguir' }).click();
  await instalada.getByRole('heading', { name: '¿Para quién es?' }).waitFor();
  if ((await instalada.locator('.barra-volver').count()) !== 1) fail('en la app instalada el «← Atrás» no aparece una sola vez');
  await instalada.locator('.barra-volver button').click();
  await instalada.getByRole('heading', { name: '¿Qué ocasión es?' }).waitFor();
  await instalada.close();

  // aj-033: en la compu tampoco hay «← Atrás»; la flecha del navegador vuelve un paso.
  const compu = await browser.newPage({ viewport: { width: 1280, height: 800 }, locale: 'es-AR' });
  compu.on('pageerror', (e) => problems.push(`compu: ${e.message}`));
  await compu.goto(`${BASE}/regalar`);
  await compu.getByRole('button', { name: /^Navidad( Se viene)?$/ }).click();
  await compu.getByRole('button', { name: 'Seguir' }).click();
  await compu.getByLabel('Su nombre').fill('Bruno');
  await compu.getByRole('button', { name: 'Seguir' }).click();
  await compu.getByRole('heading', { name: '¿Cuánto querés regalar?' }).waitFor();
  if ((await compu.locator('.barra-volver').count()) > 0) fail('en la compu (navegador) se muestra «← Atrás»');
  await compu.goBack();
  await compu.getByRole('heading', { name: '¿Para quién es?' }).waitFor();
  if ((await compu.getByLabel('Su nombre').inputValue()) !== 'Bruno') fail('en la compu el atrás perdió el nombre');
  await compu.goBack();
  await compu.getByRole('heading', { name: '¿Qué ocasión es?' }).waitFor();
  await compu.close();
  await guest.goto(mineLink);
  await guest.getByRole('heading', { name: 'Tu regalo' }).waitFor();
  await guest.getByText(/Llegó y está confirmado/).waitFor();
  if (await guest.getByText('Casamiento de Lupe').count() === 0) fail('"mi aporte" no muestra la lista');

  await giver.goto(`${BASE}/panel`);
  await giver.getByRole('heading', { name: 'Mis listas' }).waitFor({ timeout: 15_000 });
  await giver.locator('.lista-aportes').getByText('Tía Marta').waitFor();
  await giver.locator('.lista-aportes').getByText('Recibido').waitFor();
  if ((await giver.getByText('alguna dirección no sale de tu llave').count()) > 0) fail('el panel marca como ajena una dirección propia');
  await giver.locator('.mis-listas').screenshot({ path: join(SHOTS, 'l4-panel.png') });

  // Lista con "Semilla nueva": las 12 palabras se generan en el navegador, se verifican y nunca
  // salen de la página; al servidor llega solo la llave pública que sale de ellas.
  const bodies: string[] = [];
  const spy = (r: { postData: () => string | null }) => bodies.push(r.postData() ?? '');
  giver.on('request', spy);
  await giver.goto(`${BASE}/listas/nueva`);
  await giver.getByLabel('Nombre de la lista').fill('Cumple de Lupe');
  await giver.getByLabel('¿Para quién es la lista?').fill('Lupe');
  await giver.locator('.selector-ocasiones button, .ocasiones button').filter({ hasText: 'Cumpleaños' }).first().click();
  await giver.getByRole('button', { name: 'Seguir' }).click();
  await giver.getByRole('button', { name: /^Semilla nueva/ }).click();
  await giver.getByRole('heading', { name: 'Las 12 palabras de tu billetera' }).waitFor();
  const seedWords = (await giver.locator('.codigo li').allInnerTexts()).map((x) => x.replace(/^\d+\s*/, '').trim());
  if (seedWords.length !== 12) fail(`la semilla nueva no tiene 12 palabras: ${seedWords.length}`);
  await shot2(giver, 'l7-semilla');
  await giver.getByText('Las anoté en papel').click();
  await giver.getByRole('button', { name: 'Seguir' }).click();
  for (const label of await giver.locator('form .campo span').allInnerTexts()) {
    const n = Number(label.replace(/\D/g, ''));
    await giver.getByLabel(label, { exact: true }).fill(seedWords[n - 1] as string);
  }
  await giver.getByRole('button', { name: 'Seguir' }).click();
  await giver.getByRole('heading', { name: 'Tu billetera está lista' }).waitFor();
  const seedFirst = deriveListAddress(parseAccountKey(accountKeyText(masterRootFromMnemonic(seedWords.join(' ')), signet), signet), 0).address;
  if ((await giver.locator('.direccion-completa').innerText()).replace(/\s/g, '') !== seedFirst) fail('la primera dirección no sale de la semilla nueva');
  await giver.getByRole('button', { name: 'Publicar mi lista' }).click();
  await giver.getByRole('heading', { name: '¡Tu lista está lista!' }).waitFor();
  giver.off('request', spy);
  if (bodies.some((b) => seedWords.filter((w) => b.includes(w)).length >= 6)) fail('las palabras de la semilla nueva salieron del navegador');
  const seedList = (await sql`select xpub from listas where titulo = 'Cumple de Lupe'`)[0];
  if (seedList?.xpub !== accountKeyText(masterRootFromMnemonic(seedWords.join(' ')), signet)) fail('la lista no quedó con la llave pública de la semilla nueva');

  // Transferencia en pesos: otro invitado anuncia, abre el dato con la clave del link y recibe un código; Lupe la marca.
  const cousin = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: 'es-AR' });
  cousin.on('pageerror', (e) => problems.push(`invitado pesos: ${e.message}`));
  // Sin la clave (link cortado antes del #) no hay datos de transferencia.
  await cousin.goto(listLink.split('#')[0] as string);
  await cousin.getByRole('button', { name: 'Transferir a su cuenta' }).click();
  await cousin.getByLabel('Monto (ARS)').fill('1');
  await cousin.getByRole('button', { name: /^Voy a transferir/ }).click();
  await cousin.getByText(/hace falta el link completo de la lista/).waitFor({ timeout: 15_000 });
  await sql`delete from transferencias where monto = 100`;
  await cousin.goto('about:blank');
  await cousin.goto(listLink);
  await cousin.getByRole('button', { name: 'Transferir a su cuenta' }).click();
  await cousin.getByLabel('Monto (ARS)').fill('40.000,5');
  await cousin.getByLabel('Tu nombre (opcional)').fill('Primo Juan');
  await cousin.getByRole('button', { name: /^Voy a transferir .*40\.000,50/ }).click();
  await cousin.getByRole('heading', { name: 'Transferí con estos datos' }).waitFor({ timeout: 15_000 });
  const refCode = (await cousin.locator('.dato-transferencia dd').nth(3).innerText()).trim();
  if (!/^RB-[A-Z2-9]{4}$/.test(refCode)) fail(`código de referencia inválido: ${refCode}`);
  if ((await cousin.locator('.dato-transferencia dd').first().innerText()).trim() !== 'lupe.e2e.mp') fail('el alias (descifrado en el navegador) no se muestra en minúsculas');
  await cousin.getByText(/^Esta transferencia va directo de tu banco a la cuenta de Lupe y Tomi/).waitFor();
  await shot2(cousin, 'l5-pesos');
  const cousinMine = await cousin.locator('.caja .enlace-regalo').innerText();
  if (!/\/aporte#[A-Za-z0-9_-]{43}\.[A-Za-z0-9_-]{43}$/.test(cousinMine)) fail(`el link privado del aporte no trae la clave de la lista: ${cousinMine}`);
  await giver.goto(`${BASE}/panel`);
  const row = giver.locator('.lista-transferencias li').filter({ hasText: refCode });
  await row.getByText('Anunciada').waitFor({ timeout: 15_000 });
  await row.getByRole('button', { name: 'Ya me llegó' }).click();
  await row.getByText('Recibida').waitFor();
  // Compra en tanda: elige las recibidas que usó, carga los sats comprados y se reparten.
  await giver.getByRole('checkbox', { name: `Usar ${refCode} en esta compra` }).check();
  await giver.getByLabel('Sats que compraste').fill('35.000');
  await giver.locator('.tanda-reparto').getByText('35.000 sats').waitFor();
  await giver.locator('.lista-transferencias').screenshot({ path: join(SHOTS, 'l6-tanda.png') });
  await giver.getByRole('button', { name: 'Repartir 35.000 sats entre 1' }).click();
  await row.getByText('Usada en una compra').waitFor();
  await giver.locator('.mis-listas').screenshot({ path: join(SHOTS, 'l6-panel-pesos.png') });
  // En el panel, con la clave en este navegador: el link completo y el dato descifrado.
  await giver.locator('.lista-cobro').getByText('lupe.e2e.mp', { exact: false }).waitFor();
  await cousin.goto(cousinMine);
  await cousin.getByText('¡Listo! Quien armó la lista ya compró bitcoin con los aportes. Según lo que declaró, a tu parte le corresponden 35.000 sats.').waitFor({ timeout: 15_000 });
  await cousin.getByText(/^lupe\.e2e\.mp \(Lupe Pérez\) · código RB-/).waitFor();

  // Denuncia: la primera pausa la lista en el acto y oculta los datos para aportar; Lupe ve el
  // motivo en su panel y la reactiva (una sola vez).
  const [bday] = await sql<{ id: string }[]>`select id from listas where titulo = 'Cumple de Lupe'`;
  const reporter = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: 'es-AR' });
  reporter.on('pageerror', (e) => problems.push(`denuncia: ${e.message}`));
  await reporter.goto(`${BASE}/l/${bday?.id}`);
  await reporter.getByText('Reportar esta lista').click();
  await reporter.getByLabel('Contanos por qué').fill('No creo que sea de Lupe');
  await reporter.getByLabel('Tu mail (no se muestra)').fill('vecino.e2e@example.com');
  await reporter.getByRole('button', { name: 'Pausar esta lista' }).click();
  await reporter.getByText('Esta lista está en revisión. Mientras tanto no muestra datos para aportar.').waitFor({ timeout: 15_000 });
  if ((await reporter.getByRole('button', { name: 'Regalar bitcoin' }).count()) > 0) fail('una lista pausada sigue mostrando cómo aportar');
  await shot2(reporter, 'l7-denunciada');
  await reporter.close();
  await giver.goto(`${BASE}/panel`);
  const paused = giver.locator('.lista-panel').filter({ hasText: 'Cumple de Lupe' });
  await paused.getByText('Motivo: «No creo que sea de Lupe»').waitFor({ timeout: 15_000 });
  await paused.screenshot({ path: join(SHOTS, 'l7-panel-pausada.png') });
  await paused.getByRole('button', { name: 'Reactivar mi lista' }).click();
  await paused.getByText('Pausamos esta lista por un reporte').waitFor({ state: 'detached', timeout: 15_000 });
  if ((await sql<{ estado: string }[]>`select estado from listas where id = ${bday?.id ?? ''}`)[0]?.estado !== 'activa') fail('la lista no quedó activa al reactivarla');

  // Compra de créditos: con la llave de cobro cargada (aunque el cobro esté apagado) se puede
  // comprar desde la página de precios; el pago va a una dirección de esa llave y acredita.
  const cobroVpub = accountKeyText(masterRootFromMnemonic(generateMasterMnemonic()), signet);
  await sql`insert into ajustes (clave, valor) values ('llave_cobro', ${cobroVpub}) on conflict (clave) do update set valor = excluded.valor`;
  await giver.goto(`${BASE}/precios`);
  // En el celular, tarjetas por plan (la tabla ancha queda para la compu).
  if (await giver.locator('.precios-caja').isVisible()) fail('en el celular se ve la tabla ancha de precios');
  await giver.locator('.precio-tarjeta').first().getByText('Recuperar un regalo que no se abrió').waitFor();
  await giver.locator('.precios-tarjetas').screenshot({ path: join(SHOTS, 'c0-precios-celu.png') });
  await sql`insert into cupones (codigo, descuento, max_usos, creado_por) values ('E2EVEINTE', 20, 5, 'e2e') on conflict do nothing`;
  await giver.locator('.precios-tarjetas a[href="/comprar?producto=pack10"]').click();
  // Antes del pago: código de descuento (cupón del 20 %), precio original tachado.
  await giver.getByLabel('¿Tenés un código?').fill('e2eveinte');
  await giver.getByRole('button', { name: 'Aplicar' }).click();
  await giver.getByText('Código E2EVEINTE: 20 % de descuento.').waitFor({ timeout: 15_000 });
  // aj-014: la condición de arrepentimiento, junto al botón de comprar.
  await giver.getByText(/tenés 10 días para arrepentirte de esta compra/).waitFor();
  await shot2(giver, 'c1-codigo');
  await giver.getByRole('button', { name: 'Seguir al pago' }).click();
  await giver.getByRole('heading', { name: /^Pagá .+ sats$/ }).waitFor({ timeout: 15_000 });
  const buyAddr = (await giver.locator('.direccion-completa').innerText()).replace(/\s/g, '');
  if (buyAddr !== deriveListAddress(parseAccountKey(cobroVpub, signet), 0).address) fail('la compra no usa la primera dirección de la llave de cobro');
  await shot2(giver, 'c1-comprar');
  const [compra] = await sql<{ sats: string; cupon: string | null; precio_original_sats: string }[]>`select sats, cupon, precio_original_sats from pagos where direccion = ${buyAddr}`;
  if (compra?.cupon !== 'E2EVEINTE' || BigInt(compra.sats) >= BigInt(compra.precio_original_sats)) fail('el pago no tiene el descuento del cupón');
  chain.pay(buyAddr, BigInt(compra?.sats ?? '0'), true);
  await giver.getByRole('heading', { name: '¡Listo! Ya tenés tus créditos.' }).waitFor({ timeout: 25_000 });
  await giver.getByRole('button', { name: 'Ver mi plan' }).click();
  await giver.getByText('Regalos comprados: 10.').waitFor({ timeout: 15_000 });
  await giver.locator('.mi-plan').screenshot({ path: join(SHOTS, 'c2-mi-plan.png') });
  // Botón de arrepentimiento (al final de Precios y en el pie legal): dirección de devolución y código de trámite.
  // aj-014 (3/12): en el pie va junto a los legales, del mismo tamaño.
  if ((await giver.locator('.pie-links a[href="/arrepentimiento"]').count()) !== 1) fail('el pie no tiene el botón de arrepentimiento');
  await giver.goto(`${BASE}/precios`);
  await giver.locator('.precios-arrepentimiento a[href="/arrepentimiento"]').click();
  // aj-014: la página aclara antes de todo que es de una compra, no de un regalo.
  await giver.getByText('Esto es para arrepentirte de una compra de packs, planes o listas.').waitFor();
  await giver.getByLabel('Dirección bitcoin para la devolución').fill('tb1qnoesvalida');
  await giver.getByRole('button', { name: 'Arrepentirme de esta compra' }).click();
  await giver.getByText('Esa dirección no es válida.').waitFor();
  await giver.getByLabel('Dirección bitcoin para la devolución').fill(destination);
  await giver.getByRole('button', { name: 'Arrepentirme de esta compra' }).click();
  await giver.getByText(/^Pedido ARR-[A-Z0-9]{6}: la devolución está en trámite\.$/).waitFor({ timeout: 15_000 });
  await shot2(giver, 'c3-arrepentimiento');

  // Invitación de un cupón para su mail: muestra qué da y, con la cuenta abierta, se suma.
  await sql`insert into cupones (codigo, da_regalos, max_usos, creado_por, email) values ('E2EINVITA', 2, 1, 'e2e', 'lupe.e2e@example.com') on conflict do nothing`;
  await giver.goto(`${BASE}/invitacion/e2einvita`);
  await giver.getByText('Tu código E2EINVITA te da 2 regalos gratis.').waitFor({ timeout: 15_000 });
  await shot2(giver, 'i1-invitacion');
  await giver.getByRole('button', { name: 'Sumarlo a mi cuenta' }).click();
  await giver.getByText('¡Listo! Ya está en tu cuenta.').waitFor({ timeout: 15_000 });
  await giver.goto(`${BASE}/invitacion/NOEXISTE`);
  await giver.getByText('Esta invitación ya no está vigente.').waitFor({ timeout: 15_000 });

  // Exchange que invita (plan del 29/11): aprobado, solo en sus países, franja y primero en comprar.
  const lupeId = (await sql<{ id: string }[]>`select id from usuarios where email_huella = ${mailHash('lupe.e2e@example.com')}`)[0]!.id;
  const [exRow] = await sql<{ id: string }[]>`
    insert into exchanges (usuario_id, nombre, slug, link_compra, paises, estado, aprobado) values (${lupeId}, 'Exchange E2E', 'exchange-e2e', 'https://exchange.example/comprar', ${['GT']}, 'activo', now())
    on conflict (usuario_id) do update set estado = 'activo' returning id`;
  await sql`insert into exchanges_logos (exchange_id, datos) values (${exRow!.id}, ${testPng(200, 80)}) on conflict do nothing`;
  const guate = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: 'es-GT', timezoneId: 'America/Guatemala' });
  guate.on('pageerror', (e) => problems.push(`error de página (exchange): ${e.message}`));
  await guate.goto(`${BASE}/de/exchange-e2e`);
  await guate.getByText('Te invita Exchange E2E, una plataforma para comprar y vender bitcoin.').waitFor({ timeout: 15_000 });
  if (new URL(guate.url()).pathname !== '/') fail('el link del exchange no deja la home de siempre');
  await shot2(guate, 'x1-franja');
  // La semana siguiente (otra pestaña, otra página) sigue la invitación.
  await guate.goto(`${BASE}/por-que`);
  await guate.locator('.franja-exchange').waitFor({ timeout: 15_000 });
  // En un país donde no opera, nada.
  const argentina = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' });
  await argentina.goto(`${BASE}/de/exchange-e2e`);
  await argentina.getByRole('heading').first().waitFor();
  await argentina.waitForTimeout(1500);
  if ((await argentina.locator('.franja-exchange').count()) > 0) fail('el exchange se muestra en un país donde no opera');
  // Un slug que no existe (en otra visita): la web de siempre.
  const otraVisita = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: 'es-GT', timezoneId: 'America/Guatemala' });
  await otraVisita.goto(`${BASE}/de/no-existe`);
  await otraVisita.getByRole('heading').first().waitFor();
  await otraVisita.waitForTimeout(1500);
  if ((await otraVisita.locator('.franja-exchange').count()) > 0) fail('un exchange no aprobado se muestra');
  // Buscadores (2/12/2026): cada página con su título y descripción; en la red de prueba, noindex;
  // una dirección que no existe ya no es la home.
  await otraVisita.goto(`${BASE}/por-que`);
  await otraVisita.waitForFunction(() => document.title.startsWith('¿Por qué regalar bitcoin?'));
  if ((await otraVisita.locator('meta[name="robots"]').getAttribute('content')) !== 'noindex') fail('la red de prueba no lleva noindex');
  await otraVisita.goto(`${BASE}/no-existe`);
  await otraVisita.getByRole('heading', { name: 'No encontramos esta página' }).waitFor({ timeout: 15_000 });
  // Propuesta para medios (6/12/2026): con el cupón del medio, sus datos reales; noindex.
  await sql`insert into cupones (codigo, da_listas, max_usos, creado_por, hasta) values ('PODCASTE2E', 1, 50, 'e2e', '2099-01-07T03:00:00Z') on conflict do nothing`.catch(async () =>
    sql`insert into cupones (codigo, da_unidad, da_cantidad, max_usos, creado_por, hasta) values ('PODCASTE2E', 'lista_otras', 1, 50, 'e2e', '2099-01-07T03:00:00Z') on conflict do nothing`);
  await otraVisita.goto(`${BASE}/medios/podcaste2e`);
  await otraVisita.getByRole('heading', { name: /^Ayud[aá] a tu audiencia a regalar bitcoin$/ }).waitFor({ timeout: 15_000 });
  await otraVisita.locator('.medios-link code').filter({ hasText: /regalalebitcoin\.com\/c\/[A-HJKMNP-Z2-9]{5}$/ }).waitFor({ timeout: 15_000 });
  if ((await otraVisita.locator('meta[name="robots"]').getAttribute('content')) !== 'noindex') fail('la propuesta para medios se indexa');
  await shot2(otraVisita, 'm1-medios');
  // Franja «Te invita…» (6/12/2026): con nombre y logo, quien entra por el link del cupón la ve arriba.
  await sql`update cupones set socio = 'Podcast E2E', socio_link = 'https://podcast.example/' where codigo = 'PODCASTE2E'`;
  await sql`insert into cupones_logos (codigo, datos) values ('PODCASTE2E', ${testPng(200, 80)}) on conflict do nothing`;
  const corto = (await sql<{ corto: string }[]>`select corto from cupones where codigo = 'PODCASTE2E'`)[0]!.corto;
  const oyente = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' });
  await oyente.goto(`${BASE}/c/${corto}`);
  await oyente.locator('.cupon-ticket').waitFor({ timeout: 15_000 });
  await oyente.goto(`${BASE}/`);
  await oyente.getByText('Te invita Podcast E2E: tenés 1 lista gratis con el código PODCASTE2E.').waitFor({ timeout: 15_000 });
  if ((await oyente.locator('.franja-medio a').first().getAttribute('href')) !== 'https://podcast.example/') fail('la franja del medio no lleva a su sitio');
  await shot2(oyente, 'm2-franja-medio');
  // La cuenta del exchange: sin sesión pide solo el mail (sin passkey); con sesión, sus datos y la vista previa.
  await otraVisita.goto(`${BASE}/exchange`);
  await otraVisita.getByLabel('El mail de tu empresa').waitFor({ timeout: 15_000 });
  await shot2(otraVisita, 'x2-alta');
  await giver.goto(`${BASE}/exchange`);
  await giver.getByText('Arriba de todas las páginas:').waitFor({ timeout: 15_000 });
  await shot2(giver, 'x3-cuenta');
  // Países por región (29/11): Centroamérica suma los siete de una.
  await giver.getByRole('button', { name: 'Centroamérica' }).click();
  await giver.locator('.paises-elegidos').getByText('Costa Rica').waitFor();
  await shot2(giver, 'x4-regiones');
  // Argentina (7/12/2026): el texto del convenio aparece solo si está entre los países elegidos.
  if ((await giver.getByText('Si operás en Argentina').count()) > 0) fail('el texto del convenio aparece sin Argentina');
  await giver.getByRole('button', { name: 'Sudamérica' }).click();
  await giver.getByText('Si operás en Argentina').waitFor();
  await giver.getByText('En Argentina todavía no se muestra: falta el convenio.').waitFor();

  // «Vendelos» (1/12/2026): la tercera vista previa, con el componente real y las dos variantes.
  await giver.reload();
  await giver.getByText('Cuando quien recibe un regalo armado por tu link mira qué hacer con sus bitcoins:').waitFor({ timeout: 15_000 });
  await giver.getByText('Necesitás el plus para aparecer acá.').waitFor();
  await giver.getByText('Ana te recomienda Exchange E2E,').waitFor();
  await giver.getByText('Este regalo se armó desde un link de Exchange E2E,').waitFor();
  await giver.locator('.exchange-vista').last().screenshot({ path: join(SHOTS, 'x5-vista-vender.png') });
  await sql`update exchanges set plus = true where id = ${exRow!.id}`;

  // Pregunta a quien regala desde el link del exchange: antes de pagar, obligatoria, sin opción
  // elegida; la respuesta viaja cifrada en la tarjeta junto al exchange.
  // Una visita nueva por el link del exchange (el origen se anota al empezar cada visita).
  await giver.evaluate(() => sessionStorage.clear());
  await giver.goto(`${BASE}/de/exchange-e2e`);
  await giver.goto(`${BASE}/regalar?ocasion=cumple`);
  await giver.getByRole('heading', { name: '¿Para quién es?' }).waitFor();
  await giver.getByLabel('Su nombre').fill('Juli');
  await giver.getByRole('button', { name: 'Seguir' }).click();
  await giver.getByRole('button', { name: 'En dólares' }).click();
  await giver.getByRole('button', { name: 'US$ 25' }).click();
  await giver.getByRole('button', { name: 'Seguir' }).click();
  await giver.getByRole('button', { name: 'Seguir con mi cara o huella' }).click();
  await giver.getByText('¿Querés recomendarle Exchange E2E a quien recibe?').waitFor({ timeout: 20_000 }).catch(async (e) => { await shot2(giver, 'x-error-pregunta'); throw e; });
  if (!(await giver.getByRole('button', { name: 'Seguir' }).isDisabled())) fail('la pregunta del exchange deja seguir sin elegir');
  if ((await giver.getByRole('radio', { checked: true }).count()) > 0) fail('la pregunta del exchange trae una opción elegida');
  await giver.getByRole('radio', { name: /vos recomendás Exchange E2E/ }).check();
  await shot2(giver, 'x6-pregunta');
  await giver.getByRole('button', { name: 'Seguir' }).click();
  await giver.getByRole('heading', { name: /^Pagá / }).waitFor({ timeout: 20_000 });
  const juliAddress = (await giver.locator('.direccion-completa').innerText()).replace(/\s/g, '');
  const juli = (await sql<{ indice: number; tarjeta: string }[]>`select indice, tarjeta from regalos where direccion = ${juliAddress}`)[0]!;
  const juliCard = await openCard(deriveGiftSecrets(masterRootFromMnemonic(lupeWords12), juli.indice, 'es').entropy, juliAddress, juli.tarjeta);
  if (juliCard.ex !== 'exchange-e2e' || juliCard.recomienda !== true) fail(`la tarjeta no lleva el exchange y la respuesta: ${JSON.stringify(juliCard)}`);

  // aj-015 (4/12/2026): quien regaló recupera un regalo común que nadie abrió, desde «Mis regalos»,
  // a una dirección nueva. Firma el navegador, una sola salida, y el regalo queda «recuperado».
  chain.pay(juliAddress, 25_000n, true);
  const juliId = (await sql<{ id: string }[]>`select id from regalos where direccion = ${juliAddress}`)[0]!.id;
  await giver.goto(`${BASE}/panel`);
  await giver.getByRole('heading', { name: 'Regalos que hiciste' }).waitFor({ timeout: 15_000 });
  await giver.getByRole('button', { name: 'Recuperar', exact: true }).first().click();
  const rec = giver.locator('.recuperar-comun');
  await rec.getByText(/^Los bitcoins vuelven a tu billetera\. A (Juli|quien iba a recibirlo) no le avisamos nada;/).waitFor({ timeout: 20_000 });
  await rec.getByLabel('Una dirección de tu billetera').fill(destination);
  await rec.getByText('Revisá estos tres tramos contra tu billetera.').waitFor();
  if ((await rec.locator('.tramo').allInnerTexts()).join('') !== destination.slice(0, 6) + destination.slice(Math.floor((destination.length - 6) / 2), Math.floor((destination.length - 6) / 2) + 6) + destination.slice(-6)) fail('los tres tramos no son inicio, medio y final');
  await shot2(giver, 'aj015-direccion');
  await rec.getByLabel('Coincide con mi billetera').check();
  await rec.getByRole('button', { name: 'Seguir' }).click();
  await rec.getByText(/^Vuelven .+\. Comisión de la red: .+\.$/).waitFor({ timeout: 15_000 });
  const antes = chain.broadcasts.length;
  await rec.getByRole('button', { name: 'Recuperar', exact: true }).click();
  await giver.getByText('Listo: el regalo vuelve a tu billetera.').waitFor({ timeout: 15_000 });
  if (chain.broadcasts.length !== antes + 1) fail('el recupero no se difundió');
  const recTx = inspectTransaction(chain.broadcasts.at(-1) as string);
  if (recTx.outputs.length !== 1) fail('el recupero no tiene una sola salida');
  const juliState = (await (await fetch(`${BASE}/api/gifts/${juliId}`)).json()) as { estado: string };
  if (juliState.estado !== 'recuperado') fail(`el regalo recuperado quedó «${juliState.estado}»`);

  // Quien recibe, en un país donde opera y con el plus: el bloque según lo que eligió quien regaló.
  const exRoot = masterRootFromMnemonic(generateMasterMnemonic());
  const opened = async (i: number, card: { de: string | null; ex?: string; recomienda?: boolean }) => {
    const s = deriveGiftSecrets(exRoot, i, 'es');
    const address = openGiftWallet(s.entropy, s.passphraseWords, 'es', signet).address;
    const tarjeta = await sealCard(s.entropy, address, { para: 'Juli', mensaje: 'Feliz cumple', ...card });
    const g = await insertGift(sql, { network: 'signet', address, lang: 'es', occasion: 'cumple', to: null, card: tarjeta });
    await sql`update regalos set reclamo_txid = ${Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('hex')}, reclamo_tipo = 'reclamo', reclamado = now() where id = ${g.id}`;
    return `${BASE}/r/${g.id}/que-hago#${encodeGiftFragment(s.entropy)}`;
  };
  const recibe = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: 'es-GT', timezoneId: 'America/Guatemala' });
  recibe.on('pageerror', (e) => problems.push(`error de página (vendelos): ${e.message}`));
  await recibe.goto(await opened(0, { de: 'Rodo', ex: 'exchange-e2e', recomienda: true }));
  await recibe.getByText('Rodo te recomienda Exchange E2E,').waitFor({ timeout: 15_000 });
  await recibe.getByText('La recomendación es real y de Rodo.').waitFor();
  if ((await recibe.getByRole('link', { name: 'Ir a Exchange E2E' }).getAttribute('href')) !== 'https://exchange.example/comprar') fail('el botón del exchange no lleva a su link');
  await shot2(recibe, 'x7-vendelos-si');
  await recibe.goto(await opened(1, { de: null, ex: 'exchange-e2e', recomienda: true }));
  await recibe.getByText('Quien te regaló te recomienda Exchange E2E,').waitFor({ timeout: 15_000 });
  await recibe.goto(await opened(2, { de: 'Rodo', ex: 'exchange-e2e', recomienda: false }));
  await recibe.getByText('Este regalo se armó desde un link de Exchange E2E,').waitFor({ timeout: 15_000 });
  if ((await recibe.getByText('La recomendación es real').count()) > 0) fail('con «No» no va la aclaración');
  // Espacio pago (7/12/2026): también con «No», «{Exchange} apoya a Regalale Bitcoin.» debajo del botón.
  await recibe.locator('.exchange-vender').getByText(/Exchange E2E apoya a Reg[aá]lale Bitcoin\./).waitFor();
  // Sin respuesta, nada; desde un país donde no opera, nada.
  await recibe.goto(await opened(3, { de: 'Rodo', ex: 'exchange-e2e' }));
  await recibe.getByRole('heading', { name: /^V[eé]ndelos$/ }).waitFor({ timeout: 15_000 });
  await recibe.waitForTimeout(1000);
  if ((await recibe.locator('.exchange-vender').count()) > 0) fail('sin respuesta de quien regaló no va el bloque del exchange');
  await argentina.goto(await opened(4, { de: 'Rodo', ex: 'exchange-e2e', recomienda: true }));
  await argentina.getByRole('heading', { name: /^V[eé]ndelos$/ }).waitFor({ timeout: 15_000 });
  await argentina.waitForTimeout(1000);
  if ((await argentina.locator('.exchange-vender').count()) > 0) fail('el exchange aparece en «Vendelos» en un país donde no opera');
  // Regalo sin exchange para quien entró por el link del exchange: «Te invita…».
  // (Otra visita: la de antes guardó en caché el exchange sin el plus.)
  const invitada = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: 'es-GT', timezoneId: 'America/Guatemala' });
  await invitada.goto(`${BASE}/de/exchange-e2e`);
  await invitada.locator('.franja-exchange').waitFor({ timeout: 15_000 });
  await invitada.goto(await opened(5, { de: 'Rodo' }));
  await invitada.locator('.exchange-vender').getByText('Te invita Exchange E2E, una plataforma para comprar y vender bitcoin.').waitFor({ timeout: 15_000 });
  // Sin el plus, «Vendelos» queda sin el bloque.
  await sql`update exchanges set plus = false where id = ${exRow!.id}`;

  if (problems.length > 0) fail(`problemas en el navegador:\n${problems.join('\n')}`);
  console.log(`OK: reclamo simulado de punta a punta. txid ${tx.txid}, comisión ${fee} sats, ${tx.vsize} vB.`);
  console.log(`OK: regalar en 5 pasos, pago en dos partes, «equivale a…» cifrado en la tarjeta, link y palabras en portugués, reclamo y agradecimiento. txid ${tx2.txid}.`);
  console.log('OK: paso 4 con passkey (PRF), bóveda cifrada, panel reconstruye link y palabras, tarjeta en PDF desde «Mis regalos», reingreso con passkey; passkey que no abre la bóveda (QR) se repara vinculando el celu o con las 12 palabras.');
  console.log('OK: lista de regalos con vpub, invitado paga a una dirección de la llave, ve solo su aporte, el panel lo muestra.');
  console.log('OK: lista con semilla nueva: 12 palabras verificadas en el navegador, al servidor solo la llave pública.');
  console.log('OK: denuncia: la lista se pausa y no muestra cómo aportar; el dueño ve el motivo y la reactiva.');
  console.log('OK: transferencia en pesos: dato de cobro cifrado en el navegador (clave en el link), código único, anunciada → recibida → usada en una compra de quien armó la lista.');
  console.log('OK: "crear cuenta" con mail existente no crea passkey; salida con 12 palabras y aviso de cuenta nueva.');
  console.log('OK: compra de un pack desde precios con cupón del 20 %: dirección de la llave de cobro, pago confirmado, créditos en «Mi plan».');
  console.log('OK: botón de arrepentimiento: valida la dirección y da el código de trámite.');
  console.log('OK: invitación con cupón para un mail: muestra qué da y se suma a la cuenta.');
  console.log('OK: exchange que invita: franja solo en sus países y con su link aprobado; un slug desconocido no muestra nada.');
  console.log('OK: buscadores: título y descripción por página, noindex en la red de prueba, página de 404.');
  console.log('OK: propuesta para medios: datos del cupón real, link corto, noindex; franja «Te invita…» para quien entra por el link del cupón.');
  console.log('OK: aj-015: recupero de un regalo común desde «Mis regalos»: dirección con tres tramos, una sola salida, queda «recuperado».');
  console.log('OK: «Vendelos»: pregunta obligatoria antes de pagar, respuesta cifrada en la tarjeta, bloque Sí/No/«Te invita» solo con plus y en sus países; vista previa en el panel.');
  console.log(`Capturas en ${SHOTS}`);
} finally {
  await browser.close();
  api?.kill();
  await chain.close();
  await sql`delete from regalos where id = ${gift.id}`;
  if (newGiftId !== null) await sql`delete from regalos where id = ${newGiftId}`;
  await sql`delete from regalos where usuario_id in (select id from usuarios where email_huella = ${mailHash('lupe.e2e@example.com')})`;
  await sql`delete from listas where usuario_id in (select id from usuarios where email_huella = ${mailHash('lupe.e2e@example.com')})`;
  await sql`delete from arrepentimientos where usuario_id in (select id from usuarios where email_huella = ${mailHash('lupe.e2e@example.com')})`;
  await sql`delete from cupon_usos where cupon in ('E2EVEINTE', 'E2EINVITA')`;
  await sql`delete from pagos where usuario_id in (select id from usuarios where email_huella = ${mailHash('lupe.e2e@example.com')})`;
  await sql`delete from cupones where codigo in ('E2EVEINTE', 'E2EINVITA')`;
  await sql`delete from ajustes where clave in ('llave_cobro', 'llave_cobro_nueva')`;
  await sql`delete from exchanges where slug = 'exchange-e2e'`;
  await sql`delete from usuarios where email_huella = ${mailHash('lupe.e2e@example.com')}`;
  await sql.end();
}

/** PNG de prueba (degradé) armado a mano, con la firma y los CRC reales. */
function testPng(width: number, height: number): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(zlib.crc32(body) >>> 0, 8 + data.length);
    return out;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr.set([8, 2, 0, 0, 0], 8); // 8 bits, RGB
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    const row = y * (width * 3 + 1);
    for (let x = 0; x < width; x++) raw.set([255, Math.round((x / width) * 200), Math.round((y / height) * 200)], row + 1 + x * 3);
  }
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
