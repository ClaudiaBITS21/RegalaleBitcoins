import type { Context, Hono } from 'hono';
import { currentAccount } from './accountRoutes.ts';
import { adminEmails as allAdmins, isAdmin } from './admins.ts';
import type { Account } from './accounts.ts';
import { parseLogo } from './coupons.ts';
import type { Sql } from './db.ts';
import { ApiError } from './errors.ts';
import type { Mailer } from './mail.ts';
import { open } from './secreto.ts';
import { PAISES } from './paises.ts';

// Exchanges, link de invitación (versión gratis). Handoff 2026-11-29 y plan
// docs/analisis/2026-11-29-plan-exchanges.md, con E1 a E7 aprobados el 29/11.
//
// - El exchange crea su usuario como cualquiera y carga nombre, logo, link de compra y países.
// - Pide la activación; un admin la aprueba. Hasta ahí nada es público.
// - Lista cerrada: un slug desconocido o no activo da 404 y la web se ve normal.
// - E5: el mail de la cuenta tiene que ser del dominio del link de compra, salvo excepción del admin.
// - E6: si cambia algo público (nombre, link o logo) de un exchange activo, vuelve a pendiente.
// - Nunca hay datos de personas: lo que pasa con su link se cuenta en el embudo (origen ex:<slug>).

/** Países que se pueden elegir: todos los de ISO 3166 (la web reconoce todas las zonas horarias de IANA). */
export const EXCHANGE_COUNTRIES = PAISES;
/** Funciones de la vidriera «lo que viene» (sin precios ni fechas). */
export const SHOWCASE = ['vender', 'numeros', 'masivos', 'creditos', 'pagina', 'tarjetas'] as const;

export type ExchangeState = 'borrador' | 'pendiente' | 'activo' | 'pausado';

interface Row {
  id: string;
  usuario_id: string;
  nombre: string;
  slug: string | null;
  link_compra: string;
  paises: string[];
  estado: ExchangeState;
  plus: boolean;
  excepcion_dominio: boolean;
  analisis: 'sin_analizar' | 'ok' | 'atencion' | 'alerta';
  analisis_nota: string | null;
  analisis_fecha: Date | null;
  creado: Date;
  actualizado: Date;
  aprobado: Date | null;
  /** Convenio de referenciamiento para Argentina firmado (7/12/2026); null = falta. */
  convenio_ar: Date | null;
}

/** Los países donde se muestra: sin Argentina mientras falte el convenio (handoff 7/12/2026). */
export const shownCountries = (r: Pick<Row, 'paises' | 'convenio_ar'>): string[] => (r.convenio_ar === null ? r.paises.filter((p) => p !== 'AR') : r.paises);

export interface ExchangeDeps {
  readonly sql: Sql;
  readonly adminEmails: readonly string[];
  readonly mailer: Mailer;
  readonly publicUrl: string;
}

const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/;

/** El slug que sale del nombre: minúsculas, sin tildes, guiones. */
export function slugify(name: string): string {
  const s = name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32)
    .replace(/-+$/g, '');
  return SLUG.test(s) ? s : 'exchange';
}

/** El link de compra: https, sin usuario ni contraseña, hasta 300 caracteres. */
export function parseBuyLink(v: unknown): string {
  if (typeof v !== 'string' || v.length > 300) throw new ApiError(400, 'link_invalido');
  let url: URL;
  try {
    url = new URL(v.trim());
  } catch {
    throw new ApiError(400, 'link_invalido');
  }
  if (url.protocol !== 'https:' || url.username !== '' || url.password !== '' || !url.hostname.includes('.')) throw new ApiError(400, 'link_invalido');
  return url.toString();
}

/** E5: si el mail es del dominio del link de compra (o de un subdominio suyo, o al revés). */
export function sameDomain(email: string, buyLink: string): boolean {
  const mailHost = email.split('@')[1]?.toLowerCase() ?? '';
  const host = new URL(buyLink).hostname.toLowerCase().replace(/^www\./, '');
  if (mailHost === '' || host === '') return false;
  return mailHost === host || host.endsWith(`.${mailHost}`) || mailHost.endsWith(`.${host}`);
}

const parseName = (v: unknown): string => {
  const s = typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '';
  if ([...s].length < 2 || [...s].length > 40) throw new ApiError(400, 'nombre_invalido');
  return s;
};

const parseCountries = (v: unknown): string[] => {
  const list = Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string'))] : [];
  if (list.length === 0 || list.length > 250 || list.some((c) => !EXCHANGE_COUNTRIES.includes(c))) throw new ApiError(400, 'paises_invalidos');
  return list.sort();
};

async function uniqueSlug(sql: Sql, base: string, id: string): Promise<string> {
  for (let i = 0; i < 50; i++) {
    const candidate = i === 0 ? base : `${base.slice(0, 29)}-${i + 1}`;
    const [taken] = await sql`select 1 from exchanges where slug = ${candidate} and id <> ${id}`;
    if (taken === undefined) return candidate;
  }
  throw new ApiError(409, 'slug_ocupado');
}

const own = async (sql: Sql, accountId: string): Promise<Row | null> => {
  const [r] = await sql<Row[]>`select * from exchanges where usuario_id = ${accountId}`;
  return r ?? null;
};

const hasLogo = async (sql: Sql, id: string): Promise<boolean> => {
  const [r] = await sql`select 1 from exchanges_logos where exchange_id = ${id}`;
  return r !== undefined;
};

export function registerExchangeRoutes(app: Hono, deps: ExchangeDeps): void {
  const { sql, adminEmails, mailer, publicUrl } = deps;

  const notify = async (subject: string, text: string) => {
    for (const to of await allAdmins(sql, adminEmails)) {
      await mailer.send({ to, subject, text }).catch((e: Error) => console.error(`Aviso al admin sin mandar: ${e.message}`));
    }
  };
  const session = async (c: Context): Promise<Account> => {
    const account = await currentAccount(sql, c);
    if (account === null) throw new ApiError(401, 'sesion_requerida');
    c.header('cache-control', 'no-store');
    return account;
  };
  const admin = async (c: Context, passkey = false): Promise<Account> => {
    const account = await session(c);
    if (!(await isAdmin(sql, adminEmails, account.email))) throw new ApiError(404, 'no_encontrado');
    if (passkey && account.viaPasskey !== true) throw new ApiError(403, 'passkey_requerida');
    return account;
  };
  const body = async (c: Context) => ((await c.req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const ownView = async (r: Row, email: string) => ({
    nombre: r.nombre,
    slug: r.slug,
    linkCompra: r.link_compra,
    paises: r.paises,
    estado: r.estado,
    conLogo: await hasLogo(sql, r.id),
    link: r.estado === 'activo' && r.slug !== null ? `${publicUrl}/de/${r.slug}` : null,
    mailDelDominio: sameDomain(email, r.link_compra) || r.excepcion_dominio,
    plus: r.plus,
    convenioAr: r.convenio_ar?.toISOString() ?? null,
  });
  const logoResponse = (c: Context, data: Buffer) =>
    c.body(new Uint8Array(data) as Uint8Array<ArrayBuffer>, 200, {
      'content-type': 'image/png',
      'cache-control': 'public, max-age=300',
      'content-security-policy': "default-src 'none'; sandbox",
      'content-disposition': 'inline',
    });

  // ── La cuenta del exchange ──

  app.get('/api/cuenta/exchange', async (c) => {
    const account = await session(c);
    const r = await own(sql, account.id);
    return c.json({ exchange: r === null ? null : await ownView(r, account.email), paises: EXCHANGE_COUNTRIES });
  });

  /**
   * Crear o actualizar el exchange de la cuenta. Si estaba activo (o pausado) y cambia algo que ve
   * el público (nombre, link de compra o logo), vuelve a pendiente hasta que un admin lo apruebe (E6).
   */
  app.post('/api/cuenta/exchange', async (c) => {
    const account = await session(c);
    const b = await body(c);
    const name = parseName(b.nombre);
    const link = parseBuyLink(b.linkCompra);
    const countries = parseCountries(b.paises);
    const logo = b.logo === undefined ? undefined : b.logo === null ? null : parseLogo(b.logo);
    const before = await own(sql, account.id);
    const changedPublic = before !== null && (before.nombre !== name || before.link_compra !== link || logo !== undefined);
    const state: ExchangeState = before === null ? 'borrador' : changedPublic && (before.estado === 'activo' || before.estado === 'pausado') ? 'pendiente' : before.estado;
    const row = await sql.begin(async (tx) => {
      const [r] = before === null
        ? await tx<Row[]>`
            insert into exchanges (usuario_id, nombre, link_compra, paises) values (${account.id}, ${name}, ${link}, ${countries})
            returning *`
        : await tx<Row[]>`
            update exchanges set nombre = ${name}, link_compra = ${link}, paises = ${countries}, estado = ${state}, actualizado = now()
            where id = ${before.id} returning *`;
      const id = (r as Row).id;
      if (logo === null) await tx`delete from exchanges_logos where exchange_id = ${id}`;
      else if (logo !== undefined) await tx`insert into exchanges_logos (exchange_id, datos) values (${id}, ${Buffer.from(logo)}) on conflict (exchange_id) do update set datos = excluded.datos, creado = now()`;
      return r as Row;
    });
    if (before !== null && before.estado === 'activo' && state === 'pendiente') {
      await notify(`Exchange para volver a aprobar: ${name}`, `«${name}» cambió su nombre, su link de compra o su logo y volvió a pendiente. Revisalo en el admin: ${publicUrl}/admin`);
    }
    return c.json({ exchange: await ownView(row, account.email) });
  });

  /** El logo propio, en cualquier estado (para la vista previa). */
  app.get('/api/cuenta/exchange/logo.png', async (c) => {
    const account = await session(c);
    const [r] = await sql<{ datos: Buffer }[]>`select l.datos from exchanges_logos l join exchanges e on e.id = l.exchange_id where e.usuario_id = ${account.id}`;
    if (r === undefined) throw new ApiError(404, 'no_encontrado');
    return logoResponse(c, r.datos);
  });

  /** Pedir la activación: pasa a pendiente y avisa a los admins. */
  app.post('/api/cuenta/exchange/activacion', async (c) => {
    const account = await session(c);
    const r = await own(sql, account.id);
    if (r === null) throw new ApiError(404, 'no_encontrado');
    if (r.estado !== 'borrador') throw new ApiError(409, 'ya_pedida');
    if (!(await hasLogo(sql, r.id))) throw new ApiError(409, 'falta_logo');
    await sql`update exchanges set estado = 'pendiente', actualizado = now() where id = ${r.id}`;
    await notify(`Pedido de activación de exchange: ${r.nombre}`, `«${r.nombre}» pidió la activación (web: ${r.link_compra}; países: ${r.paises.join(', ')}). ${sameDomain(account.email, r.link_compra) ? 'El mail de la cuenta es de su dominio.' : 'Ojo: el mail de la cuenta NO es del dominio del link de compra.'}${r.paises.includes('AR') ? (r.convenio_ar === null ? ' Incluye Argentina: falta el convenio firmado (no se muestra ahí hasta marcarlo en el admin).' : ' Incluye Argentina, con convenio.') : ''} Revisalo en el admin: ${publicUrl}/admin`);
    return c.json({ estado: 'pendiente' });
  });

  /** «Me interesa» de la vidriera: un mail a los admins, una vez por función y por día. */
  app.post('/api/cuenta/exchange/interes', async (c) => {
    const account = await session(c);
    const b = await body(c);
    if (typeof b.funcion !== 'string' || !(SHOWCASE as readonly string[]).includes(b.funcion)) throw new ApiError(400, 'pedido_invalido');
    const r = await own(sql, account.id);
    if (r === null) throw new ApiError(404, 'no_encontrado');
    const inserted = await sql`insert into exchanges_interes (exchange_id, funcion) values (${r.id}, ${b.funcion}) on conflict do nothing returning 1`;
    if (inserted.length === 1) await notify(`«Me interesa» de ${r.nombre}: ${b.funcion}`, `El exchange «${r.nombre}» tocó «Me interesa» en la función «${b.funcion}» de la versión paga.`);
    return c.json({ ok: true });
  });

  // ── Público: solo los activos ──

  app.get('/api/exchanges/:slug', async (c) => {
    const [r] = await sql<Row[]>`select * from exchanges where slug = ${c.req.param('slug')} and estado = 'activo'`;
    if (r === undefined || !(await hasLogo(sql, r.id))) throw new ApiError(404, 'no_encontrado');
    c.header('cache-control', 'public, max-age=300');
    // `plus`: si aparece en «Vendelos» para quien recibe un regalo armado por su link (1/12/2026).
    return c.json({ nombre: r.nombre, slug: r.slug, linkCompra: r.link_compra, paises: shownCountries(r), plus: r.plus, logo: `/api/exchanges/${r.slug}/logo.png?v=${r.actualizado.getTime()}` });
  });

  app.get('/api/exchanges/:slug/logo.png', async (c) => {
    const [r] = await sql<{ datos: Buffer }[]>`
      select l.datos from exchanges_logos l join exchanges e on e.id = l.exchange_id where e.slug = ${c.req.param('slug')} and e.estado = 'activo'`;
    if (r === undefined) throw new ApiError(404, 'no_encontrado');
    return logoResponse(c, r.datos);
  });

  // ── Admin ──

  app.get('/api/admin/exchanges', async (c) => {
    await admin(c);
    const rows = await sql<(Row & { email: string; con_logo: boolean })[]>`
      select e.*, u.email, exists (select 1 from exchanges_logos l where l.exchange_id = e.id) as con_logo
      from exchanges e join usuarios u on u.id = e.usuario_id order by (e.estado = 'pendiente') desc, e.actualizado desc`;
    // Totales del embudo por exchange (12 semanas): visitas, regalos armados, con fondos y clics a comprar.
    const funnel = await sql<{ origen: string; evento: string; n: string }[]>`
      select origen, evento, sum(cantidad) as n from embudo_semana
      where origen like 'ex:%' and semana >= (now() - interval '12 weeks')::date group by 1, 2`;
    return c.json({
      exchanges: rows.map((r) => {
        const email = open(r.email);
        const counts: Record<string, number> = {};
        for (const f of funnel) if (r.slug !== null && f.origen === `ex:${r.slug}`) counts[f.evento] = Number(f.n);
        return {
          id: r.id,
          nombre: r.nombre,
          slug: r.slug ?? slugify(r.nombre),
          linkCompra: r.link_compra,
          paises: r.paises,
          estado: r.estado,
          plus: r.plus,
          convenioAr: r.convenio_ar?.toISOString() ?? null,
          conLogo: r.con_logo,
          logo: r.con_logo ? `/api/admin/exchanges/${r.id}/logo.png` : null,
          mailDelDominio: sameDomain(email, r.link_compra),
          excepcionDominio: r.excepcion_dominio,
          analisis: r.analisis,
          analisisNota: r.analisis_nota,
          analisisFecha: r.analisis_fecha?.toISOString() ?? null,
          numeros: counts,
        };
      }),
    });
  });

  app.get('/api/admin/exchanges/:id/logo.png', async (c) => {
    await admin(c);
    const id = c.req.param('id');
    if (!/^\d{1,18}$/.test(id)) throw new ApiError(404, 'no_encontrado');
    const [r] = await sql<{ datos: Buffer }[]>`select datos from exchanges_logos where exchange_id = ${id}`;
    if (r === undefined) throw new ApiError(404, 'no_encontrado');
    return logoResponse(c, r.datos);
  });

  /**
   * Aprobar (con su slug), pausar, reactivar o marcar el plus. Cambia lo que ve el público: pide
   * passkey y queda en registro_admin. Aprobar con un mail de otro dominio exige la excepción (E5).
   */
  app.post('/api/admin/exchanges/:id', async (c) => {
    const b = await body(c);
    // Lo que cambia la web (aprobar, pausar, el plus) pide passkey; anotar el análisis interno, no.
    const account = await admin(c, b.accion !== 'analisis');
    const id = c.req.param('id');
    if (!/^\d{1,18}$/.test(id)) throw new ApiError(404, 'no_encontrado');
    const [r] = await sql<(Row & { email: string })[]>`select e.*, u.email from exchanges e join usuarios u on u.id = e.usuario_id where e.id = ${id}`;
    if (r === undefined) throw new ApiError(404, 'no_encontrado');
    const accion = b.accion;
    if (accion === 'aprobar') {
      if (r.estado !== 'pendiente') throw new ApiError(409, 'no_pendiente');
      if (!(await hasLogo(sql, r.id))) throw new ApiError(409, 'falta_logo');
      const exception = b.excepcionDominio === true;
      if (!sameDomain(open(r.email), r.link_compra) && !exception && !r.excepcion_dominio) throw new ApiError(409, 'mail_de_otro_dominio');
      const wanted = typeof b.slug === 'string' && b.slug !== '' ? b.slug : (r.slug ?? slugify(r.nombre));
      if (!SLUG.test(wanted)) throw new ApiError(400, 'slug_invalido');
      const slug = r.slug === wanted ? wanted : await uniqueSlug(sql, wanted, r.id);
      await sql`update exchanges set estado = 'activo', slug = ${slug}, aprobado = now(), actualizado = now(), excepcion_dominio = ${r.excepcion_dominio || exception} where id = ${r.id}`;
      await sql`insert into registro_admin (email, accion, detalle) values (${account.email}, 'exchange_aprobado', ${`${r.nombre} (${slug})${exception ? ' con excepción de dominio' : ''}`})`;
      return c.json({ estado: 'activo', slug, link: `${publicUrl}/de/${slug}` });
    }
    if (accion === 'pausar' || accion === 'reactivar') {
      const from = accion === 'pausar' ? 'activo' : 'pausado';
      if (r.estado !== from) throw new ApiError(409, 'estado_invalido');
      const to = accion === 'pausar' ? 'pausado' : 'activo';
      await sql`update exchanges set estado = ${to}, actualizado = now() where id = ${r.id}`;
      await sql`insert into registro_admin (email, accion, detalle) values (${account.email}, ${`exchange_${to}`}, ${r.nombre})`;
      return c.json({ estado: to });
    }
    if (accion === 'analisis') {
      // Resultado del análisis interno (nivel y nota): no cambia nada público ni pide passkey.
      const nivel = b.nivel;
      if (nivel !== 'sin_analizar' && nivel !== 'ok' && nivel !== 'atencion' && nivel !== 'alerta') throw new ApiError(400, 'pedido_invalido');
      const nota = typeof b.nota === 'string' && b.nota.trim() !== '' ? b.nota.trim().slice(0, 1000) : null;
      await sql`update exchanges set analisis = ${nivel}, analisis_nota = ${nota}, analisis_fecha = ${nivel === 'sin_analizar' ? null : sql`now()`} where id = ${r.id}`;
      await sql`insert into registro_admin (email, accion, detalle) values (${account.email}, 'exchange_analisis', ${`${r.nombre}: ${nivel}`})`;
      return c.json({ analisis: nivel });
    }
    if (accion === 'convenio') {
      // Convenio de Argentina firmado (o se saca): con él, el exchange se muestra también en Argentina.
      if (typeof b.firmado !== 'boolean') throw new ApiError(400, 'pedido_invalido');
      const [u] = await sql<{ convenio_ar: Date | null }[]>`update exchanges set convenio_ar = ${b.firmado ? sql`now()` : null} where id = ${r.id} returning convenio_ar`;
      await sql`insert into registro_admin (email, accion, detalle) values (${account.email}, ${b.firmado ? 'exchange_convenio_ar' : 'exchange_sin_convenio_ar'}, ${r.nombre})`;
      return c.json({ convenioAr: u?.convenio_ar?.toISOString() ?? null });
    }
    if (accion === 'plus') {
      if (typeof b.plus !== 'boolean') throw new ApiError(400, 'pedido_invalido');
      await sql`update exchanges set plus = ${b.plus} where id = ${r.id}`;
      await sql`insert into registro_admin (email, accion, detalle) values (${account.email}, ${b.plus ? 'exchange_plus' : 'exchange_sin_plus'}, ${r.nombre})`;
      return c.json({ plus: b.plus });
    }
    throw new ApiError(400, 'pedido_invalido');
  });
}
