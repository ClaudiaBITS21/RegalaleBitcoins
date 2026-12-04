import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { indexHtmlLoader } from './share.ts';
import { fillCanonicalHashes } from './accounts.ts';
import { createApp } from './app.ts';
import { startBroadcaster } from './broadcaster.ts';
import { arsPriceClient, cachedFees, esploraClient, fallbackChain, priceClient } from './chain.ts';
import { loadConfig } from './config.ts';
import { connect, migrate } from './db.ts';
import { consoleMailer, resendMailer } from './mail.ts';
import { securityHeaders } from './security.ts';
import { loadKeys, sealExisting, useDevKeys } from './secreto.ts';

const config = loadConfig();
const sql = connect(config.databaseUrl, config.databaseSocket);
const applied = await migrate(sql);
if (applied.length > 0) console.log(`Migraciones aplicadas: ${applied.join(', ')}`);
// Mails cifrados (secreto.ts): con KMS, las claves de verdad; sin KMS (fuera de mainnet), las de prueba.
if (config.mailKmsKey !== null) await loadKeys(sql, config.mailKmsKey);
else useDevKeys();
const sealed = await sealExisting(sql);
// aj-016: la huella canónica de las cuentas de antes (una vez; no une ninguna).
await fillCanonicalHashes(sql);
if (sealed > 0) console.log(`Mails sellados: ${sealed}`);

const primary = esploraClient(config.esploraUrl);
const chain = cachedFees(
  config.esploraFallbackUrl === null
    ? primary
    : fallbackChain(primary, esploraClient(config.esploraFallbackUrl, fetch, 10_000, 'blockstream'), (method, error) =>
        console.warn(`Cadena: ${method} con respaldo (${(error as Error).message.slice(0, 120)})`),
      ),
);
const app = createApp({ sql, chain, price: priceClient(config.priceUrl), arsPrice: arsPriceClient(config.arsPriceUrls), accounts: { origins: config.allowedOrigins, publicUrl: config.publicUrl, mailer: config.resendApiKey === null ? consoleMailer : resendMailer(config.resendApiKey, config.mailFrom), cookieSecure: config.cookieSecure, signupsPerHour: config.signupsPerHour }, network: config.network, tasksToken: config.tasksToken, adminEmails: config.adminEmails, advancedRecovery: config.advancedRecovery, indexHtml: indexHtmlLoader({ webDist: config.webDist, publicUrl: config.publicUrl }), ...(config.ceilingUsd === undefined ? {} : { ceilingUsd: config.ceilingUsd }), ...(config.listCeilingUsd === undefined ? {} : { listCeilingUsd: config.listCeilingUsd }), ...(config.dailyAccountUsd === undefined ? {} : { dailyAccountUsd: config.dailyAccountUsd }) });

if (config.webDist !== null) {
  // La web compilada se sirve desde el mismo origen que la API, con cabeceras estrictas.
  app.use('*', securityHeaders());
  app.use('/assets/*', serveStatic({ root: config.webDist }));
  // La web vacía para cualquier ruta (app.html desde el prerender; si no está, index.html).
  const shell = existsSync(join(config.webDist, 'app.html')) ? 'app.html' : 'index.html';
  app.get('*', serveStatic({ root: config.webDist, path: shell }));
}

if (config.broadcasterLoop) startBroadcaster({ sql, chain, network: config.network });

serve({ fetch: app.fetch, port: config.port }, (info) => {
  console.log(`API de Regalale Bitcoin en http://localhost:${info.port} (red: ${config.network.name}, cadena: ${config.esploraUrl}${config.esploraFallbackUrl === null ? '' : `, respaldo: ${config.esploraFallbackUrl}`})`);
});
