import type { Hono } from 'hono';
import { currentAccount } from './accountRoutes.ts';
import { isAdmin } from './admins.ts';
import type { Sql } from './db.ts';
import { ApiError } from './errors.ts';

const ESCENAS = ["home","homeLista","entrada","bienvenida","palabras","billetera","guia","direccion","exchange","confirmar","cara","enviado","programado","opciones","regalar","personalizar","montoRegalo","listaCrear","listaInvitado","listaMonto","listaPesos"] as const;
type Escena = typeof ESCENAS[number];
type Fila = { escena: Escena; visible: boolean; titulo: string | null; texto: string | null; texto_de: string | null };

function texto(value: unknown, max: number, nombre = false): string | null {
  if (value === null) return null;
  if (typeof value !== 'string' || value.trim() === '' || value.length > max ||
      /[{}]/.test(nombre ? value.replaceAll('{de}', '') : value)) throw new ApiError(400, 'pedido_invalido');
  return value.trim();
}

/** Solo lee contenido público; edición exclusiva de admin con passkey y registro de auditoría. */
export function registerBitinRoutes(app: Hono, sql: Sql, adminEmails: readonly string[]): void {
  const leer = async () => ({
    escenas: await sql<Fila[]>`select escena, visible, titulo, texto, texto_de from bitin_escenas order by escena`,
  });
  app.get('/api/bitin', async (c) => c.json(await leer()));
  app.get('/api/admin/bitin', async (c) => {
    const cuenta = await currentAccount(sql, c);
    if (cuenta === null) throw new ApiError(401, 'sesion_requerida');
    if (!(await isAdmin(sql, adminEmails, cuenta.email))) throw new ApiError(404, 'no_encontrado');
    return c.json(await leer());
  });
  app.post('/api/admin/bitin', async (c) => {
    const cuenta = await currentAccount(sql, c);
    if (cuenta === null) throw new ApiError(401, 'sesion_requerida');
    if (!(await isAdmin(sql, adminEmails, cuenta.email))) throw new ApiError(404, 'no_encontrado');
    if (cuenta.viaPasskey !== true) throw new ApiError(403, 'passkey_requerida');
    const b = await c.req.json().catch(() => null) as Record<string, unknown> | null;
    if (b === null || typeof b !== 'object' || !ESCENAS.includes(b.escena as Escena) || typeof b.visible !== 'boolean') throw new ApiError(400, 'pedido_invalido');
    const escena = b.escena as Escena;
    const visible = b.visible;
    const titulo = texto(b.titulo, 100);
    const contenido = texto(b.texto, 650);
    const de = texto(b.texto_de, 650, true);
    if ((escena === 'home' && titulo !== null) || (escena === 'homeLista' && (titulo !== null || contenido !== null)) ||
        (escena !== 'bienvenida' && escena !== 'palabras' && de !== null)) throw new ApiError(400, 'pedido_invalido');
    await sql.begin(async (tx) => {
      await tx`insert into bitin_escenas (escena, visible, titulo, texto, texto_de) values (${escena}, ${visible}, ${titulo}, ${contenido}, ${de})
        on conflict (escena) do update set visible = excluded.visible, titulo = excluded.titulo, texto = excluded.texto, texto_de = excluded.texto_de, actualizado = now()`;
      await tx`insert into registro_admin (email, accion, detalle) values (${cuenta.email}, 'bitin_editar', ${escena + (visible ? ' visible' : ' oculto')})`;
    });
    return c.json(await leer());
  });
}
