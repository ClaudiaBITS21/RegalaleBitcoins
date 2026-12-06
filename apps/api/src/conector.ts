import { createHash } from 'node:crypto';
import type { Context, Hono } from 'hono';
import { currentAccount } from './accountRoutes.ts';
import { isAdmin } from './admins.ts';
import type { Account } from './accounts.ts';
import { COUPON_OCCASIONS, COUPON_PRODUCTS, normalizeCode } from './coupons.ts';
import type { Sql } from './db.ts';
import { ApiError } from './errors.ts';
import { RateLimiter } from './ratelimit.ts';
import { open } from './secreto.ts';
import { clientIp } from './validate.ts';

// Conector MCP de cupones para In House (handoff 2026-12-06, «conector de cupones para In House»).
//
// La API hace de servidor de autorización (OAuth 2.1: registro dinámico, código de autorización
// con PKCE S256 obligatorio, tokens de acceso cortos y de renovación que rotan) y de recurso
// protegido en /api/mcp. Solo autoriza un admin con sesión de passkey, en la pantalla de la web
// /admin/conector. Los tokens son opacos (32 bytes de crypto.getRandomValues) y se guardan solo
// como hash; sirven únicamente en /api/mcp: ninguna ruta de /api/admin ni de /api/cuenta los lee.
// Si la cuenta deja de ser admin, o un admin revoca la conexión, dejan de valer en la próxima
// llamada.
//
// El conector solo crea, consulta y pausa cupones creados por el conector (origen «conector»),
// dentro de los topes que fija un admin desde el panel (ajustes.conector_topes). Los cupones de
// esta vía tienen siempre descuento y no son para un mail: son códigos abiertos con tope de usos.

/** Redirecciones permitidas (lista fija): de entrada, solo la de Claude. */
export const ALLOWED_REDIRECTS = ['https://claude.ai/api/mcp/auth_callback'] as const;
/** El sitio de los links de los cupones: siempre regalalebitcoin.com (CLAUDE.md). */
const SITE = 'https://regalalebitcoin.com';
const SCOPE = 'cupones';
const ACCESS_SECONDS = 60 * 60;
const REFRESH_DAYS = 30;
const CODE_MINUTES = 10;
const REQUEST_MINUTES = 15;
/** Versiones del protocolo MCP que entiende el endpoint (sin estado de sesión). */
const MCP_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'] as const;

export const COUPON_VARIANTS = ['es-vos', 'es-tu', 'en', 'pt', 'it'] as const;
export type CouponVariant = (typeof COUPON_VARIANTS)[number];

/** El link corto de un cupón en la variante pedida (igual que linkCorto de la web). */
export const couponLink = (corto: string, variant: CouponVariant = 'es-vos'): string => `${SITE}/c/${corto}${variant === 'es-vos' ? '' : `?l=${variant}`}`;

/** Los topes del conector: viven de nuestro lado y los cambia un admin desde el panel. */
export interface ConnectorLimits {
  /** Descuento máximo (%). */
  readonly descuento: number;
  /** Productos en los que puede valer el descuento (Genesis queda afuera, Rodolfo 6/12/2026). */
  readonly productos: readonly string[];
  /** Regalos y listas extra por persona. */
  readonly regalos: number;
  readonly listas: number;
  /** Días de vigencia como mucho, desde «desde». */
  readonly dias: number;
  /** Cupones creados por el conector por día (día de Buenos Aires). */
  readonly porDia: number;
  /** Usos por cupón: con 100 % de descuento y con menos (Rodolfo 6/12/2026: 3 y 500). */
  readonly usos100: number;
  readonly usos: number;
}

export const DEFAULT_LIMITS: ConnectorLimits = { descuento: 100, productos: ['pack10', 'pack10_lista', 'anual'], regalos: 3, listas: 1, dias: 90, porDia: 21, usos100: 3, usos: 500 };

export async function connectorLimits(sql: Sql): Promise<ConnectorLimits> {
  const [r] = await sql<{ valor: string }[]>`select valor from ajustes where clave = 'conector_topes'`;
  if (r === undefined) return DEFAULT_LIMITS;
  try {
    return { ...DEFAULT_LIMITS, ...(JSON.parse(r.valor) as Partial<ConnectorLimits>) };
  } catch {
    return DEFAULT_LIMITS;
  }
}

/** Valida los topes que manda el admin (todos los campos). */
export function parseLimits(b: Record<string, unknown>): ConnectorLimits {
  const int = (v: unknown, min: number, max: number): number => {
    if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) throw new ApiError(400, 'pedido_invalido');
    return v;
  };
  const productos = b.productos;
  if (!Array.isArray(productos) || productos.length === 0 || !productos.every((p) => (COUPON_PRODUCTS as readonly unknown[]).includes(p))) throw new ApiError(400, 'pedido_invalido');
  return {
    descuento: int(b.descuento, 1, 100),
    productos: [...new Set(productos as string[])],
    regalos: int(b.regalos, 0, 100),
    listas: int(b.listas, 0, 100),
    dias: int(b.dias, 1, 366),
    porDia: int(b.porDia, 0, 1000),
    usos100: int(b.usos100, 1, 1_000_000),
    usos: int(b.usos, 1, 1_000_000),
  };
}

const b64url = (bytes: Uint8Array): string => Buffer.from(bytes).toString('base64url');
const randomToken = (n = 32): string => b64url(crypto.getRandomValues(new Uint8Array(n)));
const hashOf = (token: string): Buffer => createHash('sha256').update(token).digest();
/** PKCE S256: base64url(SHA-256(verificador)). */
export const pkceChallenge = (verifier: string): string => createHash('sha256').update(verifier).digest('base64url');

/** Un error de una herramienta: se devuelve como resultado con isError, no como error del protocolo. */
class ToolError extends Error {
  readonly data: Record<string, unknown>;
  constructor(data: Record<string, unknown>, message: string) {
    super(message);
    this.data = data;
  }
}

interface Grant {
  readonly connection: string;
  readonly adminEmail: string;
}

export function registerConnectorRoutes(app: Hono, deps: { sql: Sql; adminEmails: readonly string[]; publicUrl: string; origins: readonly string[]; redirects?: readonly string[] }): void {
  const { sql, adminEmails, publicUrl } = deps;
  const redirects = deps.redirects ?? ALLOWED_REDIRECTS;
  const issuer = `${publicUrl}/api/oauth`;
  const resource = `${publicUrl}/api/mcp`;
  const resourceMetadataUrl = `${publicUrl}/.well-known/oauth-protected-resource/api/mcp`;
  const registerLimiter = new RateLimiter(30, 60 * 60 * 1000);
  const tokenLimiter = new RateLimiter(120, 60 * 60 * 1000);
  // Al abrir el panel, In House consulta los usos de a un cupón: unas 100 seguidas tienen que pasar.
  const mcpLimiter = new RateLimiter(300, 10 * 60 * 1000);

  const json = (c: Context, data: unknown, status: 200 | 201 | 400 | 401 | 403 | 404 | 429 = 200) => {
    c.header('cache-control', 'no-store');
    return c.json(data, status);
  };

  // ── Metadatos (RFC 9728 y RFC 8414) ──

  const resourceMetadata = () => ({
    resource,
    authorization_servers: [issuer],
    scopes_supported: [SCOPE],
    bearer_methods_supported: ['header'],
    resource_name: 'Regalale Bitcoin: cupones',
  });
  const serverMetadata = () => ({
    issuer,
    authorization_endpoint: `${issuer}/autorizar`,
    token_endpoint: `${issuer}/token`,
    registration_endpoint: `${issuer}/registro`,
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none'],
    scopes_supported: [SCOPE],
    service_documentation: `${SITE}/empresas`,
  });
  for (const path of ['/.well-known/oauth-protected-resource/api/mcp', '/.well-known/oauth-protected-resource', '/api/oauth/recurso']) {
    app.get(path, (c) => json(c, resourceMetadata()));
  }
  for (const path of ['/.well-known/oauth-authorization-server/api/oauth', '/.well-known/openid-configuration/api/oauth', '/api/oauth/.well-known/openid-configuration', '/api/oauth/.well-known/oauth-authorization-server']) {
    app.get(path, (c) => json(c, serverMetadata()));
  }

  // ── Registro dinámico (RFC 7591): solo con redirecciones de la lista fija ──

  app.post('/api/oauth/registro', async (c) => {
    const ip = clientIp(c.req.header('x-forwarded-for'));
    if (!registerLimiter.allowed(ip)) return json(c, { error: 'invalid_client_metadata', error_description: 'Demasiados registros.' }, 429);
    registerLimiter.record(ip);
    const b = ((await c.req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
    const uris = b.redirect_uris;
    if (!Array.isArray(uris) || uris.length === 0 || uris.length > 5 || !uris.every((u) => typeof u === 'string' && redirects.includes(u))) {
      return json(c, { error: 'invalid_redirect_uri', error_description: 'Redirección no permitida.' }, 400);
    }
    const name = typeof b.client_name === 'string' ? b.client_name.trim().slice(0, 100) : '';
    const id = `c_${randomToken(16)}`;
    await sql`insert into oauth_clientes (id, nombre, redirecciones) values (${id}, ${name}, ${[...new Set(uris as string[])]})`;
    return json(
      c,
      {
        client_id: id,
        client_id_issued_at: Math.floor(Date.now() / 1000),
        client_name: name,
        redirect_uris: [...new Set(uris as string[])],
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        token_endpoint_auth_method: 'none',
        scope: SCOPE,
      },
      201,
    );
  });

  // ── Autorización: valida el pedido y manda a la pantalla de consentimiento de la web ──

  app.get('/api/oauth/autorizar', async (c) => {
    const q = c.req.query();
    const [client] = typeof q.client_id === 'string' ? await sql<{ id: string; redirecciones: string[] }[]>`select id, redirecciones from oauth_clientes where id = ${q.client_id}` : [];
    // Sin cliente o redirección válidos no se redirige a ningún lado (RFC 6749 4.1.2.1).
    if (client === undefined || typeof q.redirect_uri !== 'string' || !client.redirecciones.includes(q.redirect_uri) || !redirects.includes(q.redirect_uri)) {
      c.header('cache-control', 'no-store');
      return c.text('Pedido de autorización inválido: cliente o redirección desconocidos.', 400);
    }
    const back = (error: string) => {
      const u = new URL(q.redirect_uri as string);
      u.searchParams.set('error', error);
      if (q.state !== undefined) u.searchParams.set('state', q.state);
      u.searchParams.set('iss', issuer);
      return c.redirect(u.toString(), 302);
    };
    if (q.response_type !== 'code') return back('unsupported_response_type');
    if (q.code_challenge_method !== 'S256' || typeof q.code_challenge !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(q.code_challenge)) return back('invalid_request');
    const asked = typeof q.resource === 'string' ? q.resource.replace(/\/$/, '') : resource;
    if (asked !== resource) return back('invalid_target');
    const scopes = (q.scope ?? SCOPE).split(' ').filter((s) => s !== '');
    if (!scopes.every((s) => s === SCOPE || s === 'offline_access')) return back('invalid_scope');
    if (q.state !== undefined && q.state.length > 500) return back('invalid_request');
    const id = randomToken(16);
    await sql`delete from oauth_pedidos where vence < now()`;
    await sql`
      insert into oauth_pedidos (id, cliente, redireccion, desafio, estado_cli, recurso, vence)
      values (${id}, ${client.id}, ${q.redirect_uri}, ${q.code_challenge}, ${q.state ?? null}, ${resource}, now() + make_interval(mins => ${REQUEST_MINUTES}))`;
    return c.redirect(`${publicUrl}/admin/conector?pedido=${id}`, 302);
  });

  const signedAdmin = async (c: Context): Promise<Account> => {
    const account = await currentAccount(sql, c);
    if (account === null) throw new ApiError(401, 'sesion_requerida');
    if (!(await isAdmin(sql, adminEmails, account.email))) throw new ApiError(403, 'solo_admin');
    c.header('cache-control', 'no-store');
    return account;
  };
  const pending = async (id: string) => {
    if (!/^[A-Za-z0-9_-]{22}$/.test(id)) throw new ApiError(404, 'pedido_vencido');
    const [p] = await sql<{ id: string; cliente: string; nombre: string; redireccion: string; desafio: string; estado_cli: string | null; recurso: string }[]>`
      select p.id, p.cliente, k.nombre, p.redireccion, p.desafio, p.estado_cli, p.recurso
      from oauth_pedidos p join oauth_clientes k on k.id = p.cliente where p.id = ${id} and p.vence > now()`;
    if (p === undefined) throw new ApiError(404, 'pedido_vencido');
    return p;
  };

  /** La pantalla de consentimiento: qué cliente pide y a dónde vuelve (con la sesión de la web). */
  app.get('/api/cuenta/conector/pedido/:id', async (c) => {
    const account = await signedAdmin(c);
    const p = await pending(c.req.param('id'));
    return c.json({ cliente: p.nombre, destino: new URL(p.redireccion).hostname, conPasskey: account.viaPasskey === true });
  });

  /** Aprobar o rechazar: devuelve a dónde mandar el navegador. Aprobar pide sesión de passkey. */
  app.post('/api/cuenta/conector/pedido/:id', async (c) => {
    const account = await signedAdmin(c);
    const b = ((await c.req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
    if (typeof b.aprobar !== 'boolean') throw new ApiError(400, 'pedido_invalido');
    if (b.aprobar && account.viaPasskey !== true) throw new ApiError(403, 'passkey_requerida');
    const p = await pending(c.req.param('id'));
    const u = new URL(p.redireccion);
    if (p.estado_cli !== null) u.searchParams.set('state', p.estado_cli);
    u.searchParams.set('iss', issuer);
    const redirect = await sql.begin(async (tx) => {
      const gone = await tx`delete from oauth_pedidos where id = ${p.id} returning id`;
      if (gone.length === 0) throw new ApiError(404, 'pedido_vencido');
      if (b.aprobar !== true) {
        u.searchParams.set('error', 'access_denied');
        return u.toString();
      }
      const [conn] = await tx<{ id: string }[]>`insert into oauth_conexiones (cliente, usuario_id) values (${p.cliente}, ${account.id}) returning id`;
      const code = randomToken();
      await tx`
        insert into oauth_codigos (hash, conexion, redireccion, desafio, recurso, vence)
        values (${hashOf(code)}, ${conn!.id}, ${p.redireccion}, ${p.desafio}, ${p.recurso}, now() + make_interval(mins => ${CODE_MINUTES}))`;
      await tx`insert into registro_admin (email, accion, detalle) values (${account.email}, 'conector_autorizado', ${`conexión ${conn!.id}${p.nombre === '' ? '' : ` (${p.nombre.slice(0, 100)})`}`})`;
      u.searchParams.set('code', code);
      return u.toString();
    });
    return c.json({ redirect });
  });

  // ── Token: canje del código (con PKCE) y renovación (rota) ──

  /** La conexión sigue viva y su admin sigue siendo admin. */
  const liveConnection = async (connection: string): Promise<Grant | null> => {
    const [r] = await sql<{ email: string; revocada: Date | null }[]>`
      select u.email, k.revocada from oauth_conexiones k join usuarios u on u.id = k.usuario_id where k.id = ${connection}`;
    if (r === undefined || r.revocada !== null) return null;
    const email = open(r.email);
    if (!(await isAdmin(sql, adminEmails, email))) return null;
    return { connection, adminEmail: email };
  };

  const issueTokens = async (connection: string) => {
    const access = randomToken();
    const refresh = randomToken();
    await sql`
      insert into oauth_tokens (hash, conexion, tipo, vence) values
        (${hashOf(access)}, ${connection}, 'acceso', now() + make_interval(secs => ${ACCESS_SECONDS})),
        (${hashOf(refresh)}, ${connection}, 'renovacion', now() + make_interval(days => ${REFRESH_DAYS}))`;
    await sql`delete from oauth_tokens where vence < now() - interval '1 day'`;
    return { access_token: access, token_type: 'Bearer', expires_in: ACCESS_SECONDS, refresh_token: refresh, scope: SCOPE };
  };

  app.post('/api/oauth/token', async (c) => {
    const ip = clientIp(c.req.header('x-forwarded-for'));
    if (!tokenLimiter.allowed(ip)) return json(c, { error: 'invalid_request', error_description: 'Demasiados pedidos.' }, 429);
    tokenLimiter.record(ip);
    const type = c.req.header('content-type') ?? '';
    const raw = type.includes('application/json') ? ((await c.req.json().catch(() => ({}))) as Record<string, unknown>) : ((await c.req.parseBody().catch(() => ({}))) as Record<string, unknown>);
    const f = (k: string): string | undefined => (typeof raw[k] === 'string' ? (raw[k] as string) : undefined);
    const bad = (error: string, description: string) => json(c, { error, error_description: description }, 400);
    const clientId = f('client_id');
    if (f('grant_type') === 'authorization_code') {
      const code = f('code');
      const verifier = f('code_verifier');
      if (code === undefined || verifier === undefined || clientId === undefined || !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) return bad('invalid_request', 'Falta el código, el verificador o el cliente.');
      const [row] = await sql<{ conexion: string; redireccion: string; desafio: string; recurso: string; cliente: string }[]>`
        update oauth_codigos k set usado = now()
        from oauth_conexiones x
        where k.hash = ${hashOf(code)} and k.usado is null and k.vence > now() and x.id = k.conexion
        returning k.conexion, k.redireccion, k.desafio, k.recurso, x.cliente`;
      if (row === undefined) return bad('invalid_grant', 'Código inválido, vencido o ya usado.');
      if (row.cliente !== clientId || (f('redirect_uri') !== undefined && f('redirect_uri') !== row.redireccion)) return bad('invalid_grant', 'El código es de otro cliente.');
      if (pkceChallenge(verifier) !== row.desafio) return bad('invalid_grant', 'El verificador PKCE no coincide.');
      const asked = f('resource');
      if (asked !== undefined && asked.replace(/\/$/, '') !== row.recurso) return bad('invalid_target', 'Recurso desconocido.');
      if ((await liveConnection(row.conexion)) === null) return bad('invalid_grant', 'La conexión no está vigente.');
      return json(c, await issueTokens(row.conexion));
    }
    if (f('grant_type') === 'refresh_token') {
      const refresh = f('refresh_token');
      if (refresh === undefined || clientId === undefined) return bad('invalid_request', 'Falta el token de renovación o el cliente.');
      const [row] = await sql<{ conexion: string; cliente: string }[]>`
        update oauth_tokens t set usado = now()
        from oauth_conexiones x
        where t.hash = ${hashOf(refresh)} and t.tipo = 'renovacion' and t.usado is null and t.vence > now() and x.id = t.conexion
        returning t.conexion, x.cliente`;
      if (row === undefined || row.cliente !== clientId) return bad('invalid_grant', 'Token de renovación inválido.');
      if ((await liveConnection(row.conexion)) === null) return bad('invalid_grant', 'La conexión no está vigente.');
      return json(c, await issueTokens(row.conexion));
    }
    return bad('unsupported_grant_type', 'Solo authorization_code y refresh_token.');
  });

  // ── Endpoint MCP (Streamable HTTP, sin estado de sesión) ──

  const challenge = (error?: string) =>
    `Bearer resource_metadata="${resourceMetadataUrl}", scope="${SCOPE}"${error === undefined ? '' : `, error="${error}"`}`;

  const bearer = async (c: Context): Promise<Grant | null> => {
    const h = c.req.header('authorization');
    const m = h === undefined ? null : /^Bearer ([A-Za-z0-9_-]{20,100})$/.exec(h);
    if (m === null) return null;
    const [t] = await sql<{ conexion: string }[]>`
      select conexion from oauth_tokens where hash = ${hashOf(m[1] as string)} and tipo = 'acceso' and vence > now()`;
    if (t === undefined) return null;
    return liveConnection(t.conexion);
  };

  app.on(['GET', 'DELETE'], '/api/mcp', (c) => {
    c.header('allow', 'POST');
    return c.text('Solo POST.', 405);
  });

  app.post('/api/mcp', async (c) => {
    c.header('cache-control', 'no-store');
    // Contra el «DNS rebinding»: un pedido desde un navegador tiene que venir de un origen nuestro.
    const origin = c.req.header('origin');
    if (origin !== undefined && !deps.origins.includes(origin)) return c.json({ error: 'origen_no_permitido' }, 403);
    const hadToken = c.req.header('authorization') !== undefined;
    const grant = await bearer(c);
    if (grant === null) {
      c.header('www-authenticate', challenge(hadToken ? 'invalid_token' : undefined));
      return c.json({ error: 'invalid_token' }, 401);
    }
    if (!mcpLimiter.allowed(grant.connection)) return c.json({ jsonrpc: '2.0', id: null, error: { code: -32000, message: 'Demasiados pedidos: probá en unos minutos.' } }, 429);
    mcpLimiter.record(grant.connection);
    await sql`update oauth_conexiones set ultimo_uso = now() where id = ${grant.connection} and (ultimo_uso is null or ultimo_uso < now() - interval '1 minute')`;
    const msg = (await c.req.json().catch(() => null)) as { jsonrpc?: unknown; id?: unknown; method?: unknown; params?: Record<string, unknown> } | null;
    if (msg === null || typeof msg !== 'object' || Array.isArray(msg) || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
      return c.json({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Pedido JSON-RPC inválido.' } }, 400);
    }
    // Notificaciones (sin id): se aceptan y no tienen respuesta.
    if (msg.id === undefined || msg.method.startsWith('notifications/')) return c.body(null, 202);
    const id = msg.id;
    const ok = (result: unknown) => c.json({ jsonrpc: '2.0', id, result });
    switch (msg.method) {
      case 'initialize': {
        const asked = msg.params?.protocolVersion;
        const version = typeof asked === 'string' && (MCP_VERSIONS as readonly string[]).includes(asked) ? asked : MCP_VERSIONS[0];
        return ok({
          protocolVersion: version,
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: 'regalale-cupones', title: 'Regalale Bitcoin: cupones', version: '1.0.0' },
          instructions:
            'Crea, consulta y pausa cupones de Regalale Bitcoin (regalalebitcoin.com) dentro de los topes que fija Regalale Bitcoin. Consultá cupones_topes antes de crear. Solo se ven los cupones creados por este conector, con totales de uso.',
        });
      }
      case 'ping':
        return ok({});
      case 'tools/list':
        return ok({ tools: tools() });
      case 'tools/call': {
        const name = msg.params?.name;
        const args = (msg.params?.arguments ?? {}) as Record<string, unknown>;
        const tool = typeof name === 'string' ? handlers[name] : undefined;
        if (tool === undefined) return c.json({ jsonrpc: '2.0', id, error: { code: -32602, message: `Herramienta desconocida: ${String(name)}` } });
        try {
          const result = await tool(args, grant);
          return ok({ content: [{ type: 'text', text: JSON.stringify(result, null, 2) }], structuredContent: result });
        } catch (e) {
          if (e instanceof ToolError) return ok({ content: [{ type: 'text', text: `${e.message}\n${JSON.stringify(e.data)}` }], structuredContent: e.data, isError: true });
          throw e;
        }
      }
      default:
        return c.json({ jsonrpc: '2.0', id, error: { code: -32601, message: `Método desconocido: ${msg.method}` } });
    }
  });

  // ── Herramientas ──

  type Row = {
    codigo: string;
    corto: string;
    descuento: number | null;
    productos: string[];
    da_regalos: number | null;
    da_listas: number | null;
    ocasiones: string[];
    desde: Date;
    hasta: Date | null;
    max_usos: number;
    activo: boolean;
    nota: string;
    creado: Date;
    usos: string;
    reservas: string;
    con_logo: boolean;
  };
  const SELECT = sql`
    select k.codigo, k.corto, k.descuento, k.productos, k.da_regalos, k.da_listas, k.ocasiones, k.desde, k.hasta, k.max_usos, k.activo, k.nota, k.creado,
      (select count(distinct u.usuario_id) from cupon_usos u where u.cupon = k.codigo and u.estado = 'usado') as usos,
      (select count(distinct u.usuario_id) from cupon_usos u where u.cupon = k.codigo and (u.estado = 'usado' or (u.estado = 'reservado' and u.creado > now() - interval '1 day'))) as reservas,
      exists (select 1 from cupones_logos l where l.codigo = k.codigo) as con_logo
    from cupones k`;

  const variantOf = (v: unknown): CouponVariant => {
    if (v === undefined || v === null) return 'es-vos';
    if (!(COUPON_VARIANTS as readonly unknown[]).includes(v)) throw new ToolError({ error: 'variante_invalida', permitidas: COUPON_VARIANTS }, 'Variante de idioma desconocida.');
    return v as CouponVariant;
  };
  const stateOf = (r: Row): string => {
    const now = Date.now();
    if (!r.activo) return 'pausado';
    if (r.hasta !== null && r.hasta.getTime() <= now) return 'vencido';
    if (Number(r.reservas) >= r.max_usos) return 'agotado';
    if (r.desde.getTime() > now) return 'no_empezo';
    return 'activo';
  };
  /** Lo que se devuelve de un cupón: solo totales, nunca quién lo usó. */
  const view = (r: Row, variant: CouponVariant) => ({
    codigo: r.codigo,
    link: couponLink(r.corto, variant),
    variante: variant,
    estado: stateOf(r),
    descuento: r.descuento,
    productos: r.productos,
    regalos: r.da_regalos,
    listas: r.da_listas,
    ocasiones: r.ocasiones,
    usos: Number(r.usos),
    maxUsos: r.max_usos,
    desde: r.desde.toISOString(),
    // «hasta» se guarda exclusivo: vence en ese instante.
    hasta: r.hasta?.toISOString() ?? null,
    conLogo: r.con_logo,
    nota: r.nota,
    creado: r.creado.toISOString(),
  });
  const findOwn = async (code: string): Promise<Row> => {
    const [r] = await sql<Row[]>`${SELECT} where k.codigo = ${code} and k.origen = 'conector'`;
    if (r === undefined) throw new ToolError({ error: 'cupon_invalido', codigo: code }, 'No hay un cupón creado por el conector con ese código.');
    return r;
  };
  const codeArg = (v: unknown): string => {
    const code = normalizeCode(v);
    if (code === null || code.length > 20) throw new ToolError({ error: 'pedido_invalido', campo: 'codigo', formato: '^[A-Z0-9]{4,20}$' }, 'El código tiene que tener de 4 a 20 letras o números.');
    return code;
  };
  const createdToday = async (): Promise<number> => {
    const [r] = await sql<{ n: string }[]>`
      select count(*) as n from cupones
      where origen = 'conector' and creado >= (date_trunc('day', now() at time zone 'America/Argentina/Buenos_Aires') at time zone 'America/Argentina/Buenos_Aires')`;
    return Number(r?.n ?? 0);
  };

  const over = (tope: string, permitido: unknown, pedido: unknown): never => {
    throw new ToolError({ error: 'tope_superado', tope, permitido, pedido }, `Se pasa del tope «${tope}»: el máximo permitido es ${JSON.stringify(permitido)}.`);
  };
  const invalid = (campo: string, detalle: string): never => {
    throw new ToolError({ error: 'pedido_invalido', campo, detalle }, `Dato inválido en «${campo}»: ${detalle}`);
  };

  const handlers: Record<string, (args: Record<string, unknown>, grant: Grant) => Promise<Record<string, unknown>>> = {
    cupones_topes: async () => {
      const limits = await connectorLimits(sql);
      const today = await createdToday();
      return { topes: limits, creadosHoy: today, quedanHoy: Math.max(0, limits.porDia - today), productos: COUPON_PRODUCTS, ocasiones: COUPON_OCCASIONS, variantes: COUPON_VARIANTS };
    },

    cupon_crear: async (a, grant) => {
      const limits = await connectorLimits(sql);
      const codigo = codeArg(a.codigo);
      const int = (v: unknown, campo: string): number | null => {
        if (v === undefined || v === null || v === 0) return null;
        if (typeof v !== 'number' || !Number.isInteger(v) || v < 0) return invalid(campo, 'tiene que ser un entero.');
        return v;
      };
      const descuento = int(a.descuento, 'descuento');
      // Decisión 4: los cupones de esta vía son de descuento.
      if (descuento === null) return invalid('descuento', 'los cupones del conector llevan descuento (1 a 100).');
      if (descuento > 100) return invalid('descuento', 'va de 1 a 100.');
      if (descuento > limits.descuento) over('descuento', limits.descuento, descuento);
      if (!Array.isArray(a.productos) || a.productos.length === 0) return invalid('productos', 'nombrá en qué productos vale el descuento.');
      const productos = [...new Set(a.productos as unknown[])];
      for (const p of productos) {
        if (!(COUPON_PRODUCTS as readonly unknown[]).includes(p)) invalid('productos', `producto desconocido: ${String(p)}.`);
        if (!limits.productos.includes(p as string)) over('productos', limits.productos, productos);
      }
      const regalos = int(a.regalos, 'regalos');
      const listas = int(a.listas, 'listas');
      if (regalos !== null && regalos > limits.regalos) over('regalos', limits.regalos, regalos);
      if (listas !== null && listas > limits.listas) over('listas', limits.listas, listas);
      const ocasionesRaw = a.ocasiones === undefined || a.ocasiones === null ? [] : a.ocasiones;
      if (!Array.isArray(ocasionesRaw) || !ocasionesRaw.every((o) => (COUPON_OCCASIONS as readonly unknown[]).includes(o))) return invalid('ocasiones', `valores permitidos: ${COUPON_OCCASIONS.join(', ')}.`);
      const ocasiones = [...new Set(ocasionesRaw as string[])].sort();
      if (ocasiones.length > 0 && regalos === null && listas === null) return invalid('ocasiones', 'solo con regalos o listas.');
      const date = (v: unknown, campo: string): Date | null => {
        if (v === undefined || v === null || v === '') return null;
        const d = typeof v === 'string' ? new Date(v) : null;
        if (d === null || Number.isNaN(d.getTime())) return invalid(campo, 'fecha ISO 8601.');
        return d;
      };
      const desde = date(a.desde, 'desde') ?? new Date();
      const hasta = date(a.hasta, 'hasta');
      if (hasta === null) return invalid('hasta', 'es obligatoria.');
      if (hasta.getTime() <= desde.getTime() || hasta.getTime() <= Date.now()) return invalid('hasta', 'tiene que ser posterior a «desde» y a hoy.');
      if (hasta.getTime() - desde.getTime() > limits.dias * 86_400_000) over('dias', limits.dias, Math.ceil((hasta.getTime() - desde.getTime()) / 86_400_000));
      const maxUsos = a.maxUsos;
      if (typeof maxUsos !== 'number' || !Number.isInteger(maxUsos) || maxUsos < 1) return invalid('maxUsos', 'entero desde 1.');
      const usosTope = descuento === 100 ? limits.usos100 : limits.usos;
      if (maxUsos > usosTope) over(descuento === 100 ? 'usos100' : 'usos', usosTope, maxUsos);
      if (a.nota !== undefined && typeof a.nota !== 'string') return invalid('nota', 'texto.');
      const nota = typeof a.nota === 'string' ? a.nota.trim().slice(0, 300) : '';
      const variant = variantOf(a.variante);
      const created = await sql.begin(async (tx) => {
        // Un alta a la vez: el tope diario no se pasa con pedidos en paralelo.
        await tx`select pg_advisory_xact_lock(hashtext('cupones:conector'))`;
        const [n] = await tx<{ n: string }[]>`
          select count(*) as n from cupones
          where origen = 'conector' and creado >= (date_trunc('day', now() at time zone 'America/Argentina/Buenos_Aires') at time zone 'America/Argentina/Buenos_Aires')`;
        if (Number(n?.n ?? 0) >= limits.porDia) over('porDia', limits.porDia, Number(n?.n ?? 0) + 1);
        const rows = await tx`
          insert into cupones (codigo, descuento, productos, da_regalos, da_listas, ocasiones, desde, hasta, max_usos, nota, creado_por, origen, conexion)
          values (${codigo}, ${descuento}, ${productos as string[]}, ${regalos}, ${listas}, ${ocasiones}, ${desde}, ${hasta}, ${maxUsos}, ${nota}, ${grant.adminEmail}, 'conector', ${grant.connection})
          on conflict (codigo) do nothing returning codigo`;
        if (rows.length === 0) throw new ToolError({ error: 'cupon_existente', codigo }, 'Ya existe un cupón con ese código.');
        await tx`insert into registro_admin (email, accion, detalle) values (${grant.adminEmail}, 'cupon_creado', ${`${codigo} (por el conector, conexión ${grant.connection})`})`;
        return true;
      });
      if (!created) throw new Error('no se creó el cupón');
      return view(await findOwn(codigo), variant);
    },

    cupon_ver: async (a) => view(await findOwn(codeArg(a.codigo)), variantOf(a.variante)),

    cupones_listar: async (a) => {
      const variant = variantOf(a.variante);
      const rows = await sql<Row[]>`${SELECT} where k.origen = 'conector' order by k.creado desc limit 1000`;
      return { cupones: rows.map((r) => view(r, variant)) };
    },

    cupon_pausar: async (a, grant) => {
      const code = codeArg(a.codigo);
      const active = a.activo === undefined ? false : a.activo;
      if (typeof active !== 'boolean') return invalid('activo', 'true para reactivar, false para pausar.');
      await findOwn(code);
      await sql`update cupones set activo = ${active} where codigo = ${code} and origen = 'conector'`;
      await sql`insert into registro_admin (email, accion, detalle) values (${grant.adminEmail}, ${active ? 'cupon_reactivado' : 'cupon_pausado'}, ${`${code} (por el conector, conexión ${grant.connection})`})`;
      return view(await findOwn(code), variantOf(a.variante));
    },
  };

  // ── Admin: topes y conexiones (no se tocan desde el conector) ──

  const admin = async (c: Context, passkey: boolean): Promise<Account> => {
    const account = await currentAccount(sql, c);
    if (account === null) throw new ApiError(401, 'sesion_requerida');
    if (!(await isAdmin(sql, adminEmails, account.email))) throw new ApiError(404, 'no_encontrado');
    if (passkey && account.viaPasskey !== true) throw new ApiError(403, 'passkey_requerida');
    c.header('cache-control', 'no-store');
    return account;
  };

  app.get('/api/admin/conector', async (c) => {
    await admin(c, false);
    const conns = await sql<{ id: string; email: string; nombre: string; creada: Date; ultimo_uso: Date | null; revocada: Date | null; cupones: string }[]>`
      select k.id, u.email, x.nombre, k.creada, k.ultimo_uso, k.revocada,
        (select count(*) from cupones p where p.conexion = k.id) as cupones
      from oauth_conexiones k join usuarios u on u.id = k.usuario_id join oauth_clientes x on x.id = k.cliente
      order by k.revocada is not null, k.creada desc limit 200`;
    return c.json({
      topes: await connectorLimits(sql),
      creadosHoy: await createdToday(),
      productos: COUPON_PRODUCTS,
      url: resource,
      conexiones: conns.map((k) => ({
        id: k.id,
        email: open(k.email),
        cliente: k.nombre,
        creada: k.creada.toISOString(),
        ultimoUso: k.ultimo_uso?.toISOString() ?? null,
        revocada: k.revocada?.toISOString() ?? null,
        cupones: Number(k.cupones),
      })),
    });
  });

  app.post('/api/admin/conector/topes', async (c) => {
    const account = await admin(c, true);
    const limits = parseLimits(((await c.req.json().catch(() => null)) ?? {}) as Record<string, unknown>);
    const before = await connectorLimits(sql);
    await sql`
      insert into ajustes (clave, valor) values ('conector_topes', ${JSON.stringify(limits)})
      on conflict (clave) do update set valor = excluded.valor, actualizado = now()`;
    const changed = (Object.keys(limits) as (keyof ConnectorLimits)[]).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(limits[k]));
    await sql`insert into registro_admin (email, accion, detalle) values (${account.email}, 'conector_topes', ${changed.map((k) => `${k}: ${JSON.stringify(before[k])} → ${JSON.stringify(limits[k])}`).join('; ').slice(0, 500)})`;
    return c.json({ topes: limits });
  });

  app.post('/api/admin/conector/conexiones/:id/revocar', async (c) => {
    const account = await admin(c, true);
    const id = c.req.param('id');
    if (!/^[0-9]{1,18}$/.test(id)) throw new ApiError(404, 'no_encontrado');
    const rows = await sql`update oauth_conexiones set revocada = now() where id = ${id} and revocada is null returning id`;
    if (rows.length === 0) throw new ApiError(404, 'no_encontrado');
    await sql`delete from oauth_tokens where conexion = ${id}`;
    await sql`insert into registro_admin (email, accion, detalle) values (${account.email}, 'conector_revocado', ${`conexión ${id}`})`;
    return c.json({ id, revocada: true });
  });
}

/** Las herramientas del conector, con sus esquemas (nombres y campos en castellano, como la API). */
const VARIANT_SCHEMA = { type: 'string', enum: COUPON_VARIANTS, description: 'Variante de idioma del link: es-vos (castellano con vos, por defecto), es-tu, en, pt, it.' };
const CODE_SCHEMA = { type: 'string', pattern: '^[A-Z0-9]{4,20}$', description: 'Código del cupón: de 4 a 20 letras mayúsculas o números.' };
// Se arma al pedirla: conector.ts y coupons.ts se importan en ciclo, y COUPON_PRODUCTS no
// existe todavía cuando se evalúa este módulo.
export const tools = () => [
  {
    name: 'cupones_topes',
    title: 'Topes vigentes',
    description: 'Los topes que fija Regalale Bitcoin para los cupones de este conector y cuántos se crearon hoy (día de Buenos Aires). Consultalo antes de crear.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'cupon_crear',
    title: 'Crear un cupón',
    description:
      'Crea un cupón de descuento (puede sumar regalos y listas gratis) para compartir con un medio. Sin mails ni datos de contacto: es un código abierto con tope de usos. Si se pasa de un tope, el error dice cuál y el valor permitido.',
    inputSchema: {
      type: 'object',
      properties: {
        codigo: CODE_SCHEMA,
        descuento: { type: 'integer', minimum: 1, maximum: 100, description: 'Porcentaje de descuento en los productos elegidos.' },
        productos: { type: 'array', items: { type: 'string', enum: COUPON_PRODUCTS }, minItems: 1, description: 'Productos en los que vale el descuento (dentro de los del tope).' },
        regalos: { type: 'integer', minimum: 0, description: 'Regalos gratis por persona (0 o nada = ninguno).' },
        listas: { type: 'integer', minimum: 0, description: 'Listas gratis por persona (0 o nada = ninguna).' },
        ocasiones: { type: 'array', items: { type: 'string', enum: COUPON_OCCASIONS }, description: 'Ocasiones para las que sirven los regalos y listas; vacío = cualquiera.' },
        desde: { type: 'string', format: 'date-time', description: 'Desde cuándo vale (ISO 8601); por defecto, ahora.' },
        hasta: { type: 'string', format: 'date-time', description: 'Hasta cuándo vale (ISO 8601, exclusivo). Obligatorio.' },
        maxUsos: { type: 'integer', minimum: 1, description: 'Cuántas personas lo pueden usar.' },
        nota: { type: 'string', maxLength: 300, description: 'Nombre del medio (queda como nota interna).' },
        variante: VARIANT_SCHEMA,
      },
      required: ['codigo', 'descuento', 'productos', 'hasta', 'maxUsos'],
      additionalProperties: false,
    },
  },
  {
    name: 'cupon_ver',
    title: 'Ver un cupón',
    description: 'Un cupón creado por este conector: link en la variante pedida, estado, qué da, usos confirmados y tope, vigencia y si tiene logo. Solo totales.',
    inputSchema: { type: 'object', properties: { codigo: CODE_SCHEMA, variante: VARIANT_SCHEMA }, required: ['codigo'], additionalProperties: false },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'cupones_listar',
    title: 'Listar cupones',
    description: 'Todos los cupones creados por este conector, con los mismos datos que cupon_ver.',
    inputSchema: { type: 'object', properties: { variante: VARIANT_SCHEMA }, additionalProperties: false },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'cupon_pausar',
    title: 'Pausar o reactivar un cupón',
    description: 'Pausa (activo: false, por defecto) o reactiva (activo: true) un cupón creado por este conector.',
    inputSchema: { type: 'object', properties: { codigo: CODE_SCHEMA, activo: { type: 'boolean' }, variante: VARIANT_SCHEMA }, required: ['codigo'], additionalProperties: false },
    annotations: { destructiveHint: false, idempotentHint: true },
  },
];
