// La web de giftembitcoin.com (handoff 21/12/2026): la misma compilación de mainnet, con las páginas
// públicas sin prefijo de idioma en inglés. Así, quien pega giftembitcoin.com en WhatsApp, X o
// Telegram ve la vista previa de Gift’em Bitcoin (esos no corren JavaScript; el paso a
// regalalebitcoin.com/en/ o /pt/ lo sigue haciendo `entradaGiftem` en el navegador).
//
// No se compila dos veces: se copia `dist-mainnet` entero (mismos JS y CSS, mismas huellas en los
// nombres) y solo se reemplazan los HTML de las páginas públicas en castellano por los de inglés:
// en/index.html → index.html, en/precios.html → precios.html… Canónicas, og:url y hreflang quedan
// como están (apuntan a regalalebitcoin.com/en/…): un solo canónico para los buscadores.
//
//   node scripts/giftem.mjs dist-mainnet dist-ssr-mainnet dist-giftem
import { cpSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/** El archivo que escribe prerender.mjs para una dirección (`/` → index.html, `/en/precios` → en/precios.html). */
export const archivoDe = (path) => (path.endsWith('/') ? `${path.slice(1)}index.html` : `${path.slice(1)}.html`);

/**
 * Arma `salida` a partir de `dist`. `paginas` y `localizedPath` son los de src/rutas.ts (los mismos
 * que recorre prerender.mjs). Devuelve los reemplazos hechos: [castellano, inglés].
 */
export function armarGiftem(dist, salida, paginas, localizedPath) {
  if (resolve(dist) === resolve(salida)) throw new Error('giftem: la salida no puede ser la misma carpeta');
  const pares = paginas.map((p) => [archivoDe(localizedPath(p, 'es')), archivoDe(localizedPath(p, 'en'))]);
  for (const [es, en] of pares) {
    if (!existsSync(join(dist, es))) throw new Error(`giftem: falta ${es} en ${dist}`);
    if (!existsSync(join(dist, en))) throw new Error(`giftem: ${es} no tiene versión en inglés (${en})`);
  }
  rmSync(salida, { recursive: true, force: true });
  cpSync(dist, salida, { recursive: true });
  for (const [es, en] of pares) cpSync(join(dist, en), join(salida, es));
  // Barrera: la entrada de giftembitcoin.com tiene que salir con la marca y la imagen en inglés.
  const index = readFileSync(join(salida, 'index.html'), 'utf8');
  if (!index.includes('<meta property="og:site_name" content="Gift’em Bitcoin" />')) throw new Error('giftem: index.html no tiene og:site_name «Gift’em Bitcoin»');
  if (!/<meta property="og:image" content="[^"]*\/og[^"/]*-en\.jpg" \/>/.test(index)) throw new Error('giftem: index.html no tiene una imagen og…-en.jpg');
  if (!index.includes('<html lang="en">')) throw new Error('giftem: index.html no está en inglés');
  return pares;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [dist = 'dist-mainnet', ssr = 'dist-ssr-mainnet', salida = 'dist-giftem'] = process.argv.slice(2);
  const { PUBLIC_PAGES, localizedPath } = await import(pathToFileURL(resolve(ssr, 'prerender.js')).href);
  const pares = armarGiftem(dist, salida, PUBLIC_PAGES, localizedPath);
  for (const [es, en] of pares) console.log(`giftem: ${es} ← ${en}`);
  console.log(`giftem: ${salida} listo (copia de ${dist}, ${pares.length} páginas en inglés)`);
}
