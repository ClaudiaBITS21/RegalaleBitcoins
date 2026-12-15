import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { confirmMail, genericReminderMail, loginMail, readyMail, reminderMail, reportMail, resendMailer } from '../src/mail.ts';
import { MARCAS, remitenteDe } from '../src/marca.ts';
import { OCCASION_NAMES, occasionName } from '../src/ocasiones.ts';
import { OCCASION_LABELS } from '../../web/src/content/occasions.ts';
import { marcaDe } from '../../web/src/marca.ts';

const LINK = 'https://regalalebitcoin.com/panel#acceso=' + 'a'.repeat(43);

describe('Mails con el diseño de la marca', () => {
  it('felicitaciones (08/11): la ocasión, sin para quién ni cuánto; confirmar el mail o ver los regalos', () => {
    const first = readyMail('ana@example.com', 'es', { ocasion: occasionName('cumple', 'es'), first: true, verified: false, link: LINK });
    assert.equal(first.subject, '¡Felicitaciones, hiciste tu primer regalo de bitcoin!');
    assert.ok(first.text.startsWith('Tu regalo de Cumpleaños ya está acreditado en la red de bitcoin.'), first.text);
    assert.ok(first.text.includes('en 14 días te mandamos un primer recordatorio'));
    assert.ok(first.html?.includes('Confirmar mi mail'));
    const next = readyMail('ana@example.com', 'it', { ocasion: null, first: false, verified: true, link: LINK });
    assert.equal(next.subject, 'Congratulazioni, hai fatto un nuovo regalo in bitcoin!');
    assert.ok(next.text.startsWith('Il tuo regalo è già accreditato'), next.text);
    assert.ok(next.html?.includes('Vedi i miei regali') && !next.html.includes('Conferma la mia email'));
  });

  it('la ocasión libre que escribe la persona va escapada en el HTML', () => {
    const m = readyMail('ana@example.com', 'en', { ocasion: '<img src=x onerror=alert(1)>', first: true, verified: true, link: LINK });
    assert.ok(!m.html?.includes('<img src=x'));
  });

  it('el recordatorio dice la ocasión y el día en que se armó el regalo (05/11)', () => {
    const creado = new Date('2026-11-03T15:00:00Z');
    const es = reminderMail('a@b.co', 'es', 'Rodolfo', LINK, { ocasion: occasionName('cumple', 'es'), creado });
    assert.ok(es.text.startsWith('El regalo para Rodolfo (Cumpleaños, armado el 3 de noviembre de 2026) está pago'), es.text);
    assert.ok(es.html?.includes('El regalo para Rodolfo (Cumpleaños, armado el 3 de noviembre de 2026) está pago'));
    const en = reminderMail('a@b.co', 'en', 'Rodolfo', LINK, { ocasion: occasionName('otra', 'en', 'Mudanza'), creado });
    assert.ok(en.text.startsWith('The gift for Rodolfo (Mudanza, made on November 3, 2026) is paid'), en.text);
    // Sin ocasión, solo la fecha; sin nada, como antes.
    assert.ok(reminderMail('a@b.co', 'es', 'Tomi', LINK, { ocasion: occasionName('otra', 'es', null), creado }).text.startsWith('El regalo para Tomi (armado el 3 de noviembre de 2026) está'));
    assert.ok(reminderMail('a@b.co', 'es', 'Tomi', LINK).text.startsWith('El regalo para Tomi está pago'));
  });

  it('los nombres de las ocasiones son los mismos que los de la web', () => {
    assert.deepEqual(OCCASION_NAMES, OCCASION_LABELS);
  });

  it('todos los mails llevan HTML con el logotipo, el botón y el pie', () => {
    for (const m of [loginMail('a@b.co', 'it', LINK), confirmMail('a@b.co', 'es', LINK), reminderMail('a@b.co', 'es', 'Tomi', LINK)]) {
      assert.ok(m.html?.includes('https://regalalebitcoin.com/mail/logo-naranja.png'), m.subject);
      assert.ok(m.html?.includes(`href="${LINK}"`), m.subject);
      assert.ok(m.html?.includes('regalalebitcoin.com</a>'), m.subject);
      assert.ok(m.text.includes(LINK), m.subject);
    }
  });

  it('en inglés y portugués, la marca de ese idioma: asunto, logotipo, pie y remitente (10/12/2026)', () => {
    const en = loginMail('a@b.co', 'en', LINK);
    assert.equal(en.subject, 'Your Gift’em Bitcoin access');
    assert.ok(en.html?.includes('https://regalalebitcoin.com/mail/logo-naranja-en.png') && en.html.includes('alt="Gift’em Bitcoin"'));
    // El pie va al mismo sitio y dice el nombre, no otro dominio.
    assert.ok(en.html?.includes('href="https://regalalebitcoin.com" style="color:#B85300;font-weight:700;text-decoration:none">Gift’em Bitcoin</a>'));
    assert.ok(!en.html?.includes('Regalale') && !en.text.includes('Regalale') && !en.html?.includes('giftembitcoin.com'));
    assert.equal(en.lang, 'en');

    const pt = confirmMail('a@b.co', 'pt', LINK);
    assert.equal(pt.subject, 'Confirme seu e-mail no Gift em Bitcoin');
    assert.ok(pt.html?.includes('/mail/logo-naranja-pt.png') && pt.html.includes('alt="Gift em Bitcoin"') && pt.html.includes('>Gift em Bitcoin</a>'));
    assert.equal(pt.lang, 'pt');
    assert.ok(readyMail('a@b.co', 'en', { ocasion: null, first: true, verified: true, link: LINK }).text.includes('Thanks for using Gift’em Bitcoin!'));
    assert.ok(readyMail('a@b.co', 'pt', { ocasion: null, first: true, verified: true, link: LINK }).text.includes('Obrigado por usar o Gift em Bitcoin!'));
    for (const m of [readyMail('a@b.co', 'en', { ocasion: null, first: false, verified: true, link: LINK }), reminderMail('a@b.co', 'pt', null, LINK), genericReminderMail('a@b.co', 'en', LINK), reportMail('a@b.co', 'pt', { titulo: 'x', motivo: 'y', review: false, link: LINK })]) {
      assert.ok(m.lang !== undefined && m.html?.includes('/mail/logo-naranja-'), m.subject);
    }
    // En castellano e italiano, la marca Regalale Bitcoin.
    for (const m of [loginMail('a@b.co', 'es', LINK), confirmMail('a@b.co', 'it', LINK), reminderMail('a@b.co', 'es', 'Tomi', LINK)]) {
      assert.ok(m.html?.includes('alt="Regalale Bitcoin"'));
    }
  });

  it('remitente por idioma, con respuestas a hola@regalalebitcoin.com (15/12/2026)', async () => {
    const PROD = 'Regalale Bitcoin <hola@regalalebitcoin.com>';
    assert.deepEqual(remitenteDe(PROD, 'es'), { from: PROD });
    assert.deepEqual(remitenteDe(PROD, undefined), { from: PROD });
    assert.deepEqual(remitenteDe(PROD, 'en'), { from: "Gift'em Bitcoin <hello@giftembitcoin.com>", replyTo: 'hola@regalalebitcoin.com' });
    assert.deepEqual(remitenteDe(PROD, 'pt'), { from: 'Gift em Bitcoin <ola@giftembitcoin.com>', replyTo: 'hola@regalalebitcoin.com' });
    assert.deepEqual(remitenteDe(PROD, 'it'), { from: 'Regalale Bitcoin <ciao@regalalebitcoin.com>', replyTo: 'hola@regalalebitcoin.com' });
    assert.deepEqual(remitenteDe('hola@regalalebitcoin.com', 'pt'), { from: 'Gift em Bitcoin <ola@giftembitcoin.com>', replyTo: 'hola@regalalebitcoin.com' });
    // Con otro remitente (desarrollo) solo cambia el nombre: la dirección queda la configurada.
    const DEV = 'Regalale Bitcoin <onboarding@resend.dev>';
    assert.deepEqual(remitenteDe(DEV, 'en'), { from: "Gift'em Bitcoin <onboarding@resend.dev>" });
    assert.deepEqual(remitenteDe(DEV, 'it'), { from: 'Regalale Bitcoin <onboarding@resend.dev>' });
    // Solo ASCII en el nombre del remitente.
    for (const m of Object.values(MARCAS)) assert.match(m.remitente, /^[\x20-\x7e]+$/);
    const sent: Array<{ from: string; reply_to?: string }> = [];
    const fake = (async (_url: unknown, init?: { body?: unknown }) => {
      sent.push(JSON.parse(String(init?.body)) as { from: string; reply_to?: string });
      return new Response('{}', { status: 200 });
    }) as typeof fetch;
    const mailer = resendMailer('clave', PROD, fake);
    await mailer.send(loginMail('a@b.co', 'en', LINK));
    await mailer.send(loginMail('a@b.co', 'es', LINK));
    await mailer.send(reminderMail('a@b.co', 'it', 'Tomi', LINK));
    await mailer.send(confirmMail('a@b.co', 'pt', LINK));
    assert.deepEqual(sent.map((m) => [m.from, m.reply_to]), [
      ["Gift'em Bitcoin <hello@giftembitcoin.com>", 'hola@regalalebitcoin.com'],
      ['Regalale Bitcoin <hola@regalalebitcoin.com>', undefined],
      ['Regalale Bitcoin <ciao@regalalebitcoin.com>', 'hola@regalalebitcoin.com'],
      ['Gift em Bitcoin <ola@giftembitcoin.com>', 'hola@regalalebitcoin.com'],
    ]);
  });

  it('la marca de cada idioma es la misma que la de la web', () => {
    for (const lang of ['es', 'pt', 'en', 'it'] as const) {
      const web = marcaDe(lang);
      assert.deepEqual([MARCAS[lang].nombre, MARCAS[lang].dominio, MARCAS[lang].sufijo], [web.nombre, web.dominio, web.sufijo], lang);
    }
  });
});
