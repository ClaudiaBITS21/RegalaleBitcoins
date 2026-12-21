// Arma la configuración de Firebase Hosting del canal de vista previa «bitin».
//
// El canal vive en el sitio de producción (`regalalebitcoins`), pero un canal de vista previa NO
// aísla el backend: si se publicara con la configuración de mainnet, su `/api/**` iría a la API y a
// la base reales. Por eso este canal se publica con la configuración del destino `signet` de
// firebase.json: la web compilada sin mainnet (`pnpm build` → apps/web/dist) y `/api/**` hacia el
// servicio de pruebas `regalalebitcoins-api` (signet, base `regalale`).
//
// Uso: node scripts/config-canal-bitin.mjs <archivo de salida>
import { readFileSync, writeFileSync } from 'node:fs';

const SITIO = 'regalalebitcoins';
const API_PRUEBAS = 'regalalebitcoins-api';
const salida = process.argv[2];
if (salida === undefined) throw new Error('Falta el archivo de salida');

const base = JSON.parse(readFileSync(new URL('../firebase.json', import.meta.url), 'utf8'));
const signet = base.hosting.find((h) => h.target === 'signet');
if (signet === undefined) throw new Error('firebase.json no tiene el destino signet');

const { target: _target, ...resto } = signet;
const canal = {
  ...resto,
  site: SITIO,
  headers: [
    ...resto.headers,
    // Es una versión de prueba: que no la indexe ningún buscador.
    { source: '**', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
  ],
};

// Barreras: nada de este canal puede apuntar a mainnet.
if (canal.public !== 'apps/web/dist') throw new Error(`El canal tiene que publicar apps/web/dist, no ${canal.public}`);
const servicios = canal.rewrites.filter((r) => r.run !== undefined).map((r) => r.run.serviceId);
if (servicios.length === 0) throw new Error('El canal quedó sin API de pruebas');
for (const servicio of servicios) {
  if (servicio !== API_PRUEBAS) throw new Error(`El canal apunta a ${servicio}: solo puede usar ${API_PRUEBAS}`);
}
const texto = JSON.stringify({ hosting: [canal] }, null, 2);
if (/mainnet/i.test(texto)) throw new Error('La configuración del canal menciona mainnet');

writeFileSync(salida, texto + '\n');
console.log(`Canal bitin: sitio ${SITIO}, web ${canal.public}, API ${API_PRUEBAS} (signet)`);
