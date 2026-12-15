// Manda un mail de prueba en cada idioma por el mismo camino que la API (resendMailer y el
// remitente por idioma de marca.ts), para revisar los encabezados (dkim=pass, dmarc=pass) antes de
// publicar un cambio de remitente. El link es de mentira: no sirve para entrar.
//
//   RESEND_API_KEY=… MAIL_FROM='Regalale Bitcoin <hola@regalalebitcoin.com>' \
//     node apps/api/scripts/mail-prueba.ts destino@ejemplo.com [es,pt,en,it]
//
// La clave de producción está en Secret Manager (resend-api-key); no se guarda en ningún lado.
import type { Lang } from '@regalale/core';
import { loginMail, resendMailer } from '../src/mail.ts';
import { remitenteDe } from '../src/marca.ts';

const [destino, idiomas = 'es,pt,en,it'] = process.argv.slice(2);
const key = process.env.RESEND_API_KEY;
const from = process.env.MAIL_FROM ?? 'Regalale Bitcoin <hola@regalalebitcoin.com>';
if (destino === undefined || !destino.includes('@') || key === undefined || key === '') {
  console.error('Uso: RESEND_API_KEY=… node apps/api/scripts/mail-prueba.ts destino@ejemplo.com [es,pt,en,it]');
  process.exit(1);
}

const mailer = resendMailer(key, from);
for (const lang of idiomas.split(',') as Lang[]) {
  const m = loginMail(destino, lang, 'https://regalalebitcoin.com/panel#acceso=prueba-de-remitente');
  const r = remitenteDe(from, lang);
  await mailer.send({ ...m, subject: `[Prueba ${lang}] ${m.subject}` });
  console.log(`${lang}: enviado desde ${r.from}${r.replyTo === undefined ? '' : `, responder a ${r.replyTo}`}`);
}
