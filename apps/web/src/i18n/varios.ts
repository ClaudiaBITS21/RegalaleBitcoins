import type { UiLang } from './index.ts';
import type { Key } from './es.ts';

// Concordancia en plural cuando el nombre es de dos o más personas (Rodolfo, 26/12/2026):
// «Ofi y Milu te hicieron un regalo», no «te hizo». `translate` mira los nombres que recibe y, si
// son varios, usa la versión de acá; las frases que no están sirven igual para uno que para varios.

/**
 * ¿El nombre es de más de una persona? Lo es si hay algo a los dos lados de una coma, un «&», un
 * «+» o una conjunción suelta («y», «e», «and»). Se miran las de los 4 idiomas a la vez: quien
 * escribe el nombre no siempre usa el idioma del regalo. Una «E» mayúscula suelta es la inicial de
 * un segundo nombre («Juan E Pérez»), salvo que todo el nombre esté en mayúsculas.
 */
export function sonVarios(nombre: string | null | undefined): boolean {
  const n = (nombre ?? '').trim();
  const algo = (s: string) => /[\p{L}\p{N}]/u.test(s);
  const partes = n.split(/\s*[,&+]\s*|\s+(?:y|Y|and|And|AND)\s+/u).flatMap((p) => p.split(n === n.toUpperCase() ? /\s+E\s+/u : /\s+e\s+/u));
  return partes.filter(algo).length > 1;
}

/** `de`: quien regala son varios. `para`: quien recibe (o la dueña de la lista). `ambos`: los dos. */
interface Formas {
  readonly de?: string;
  readonly para?: string;
  readonly ambos?: string;
}
type Varios = Partial<Record<Key, Formas>>;

const es: Varios = {
  'reclamo.de': { de: '{de} te hicieron un regalo' },
  'recuperar.texto': { para: 'Los bitcoins vuelven a tu billetera. A {nombre} no les avisamos nada; si abren el link más adelante, van a ver que lo recuperaste.' },
  'listo.gracias.titulo': { de: '¿Les querés agradecer?' },
  'listo.gracias.texto': { de: 'Copiá este mensaje, cambialo si querés y mandáselos por donde quieras.' },
  'listo.gracias.mensajeDe': { de: '¡Mil gracias, {de}, por su regalo en bitcoin! Lo voy a guardar.' },
  'ex.vender.si': { de: '{de} te recomiendan {exchange},' },
  'equivale.frase': { de: '{de} pensaron en regalarte {objeto}… pero prefirieron regalarte su valor en bitcoin.' },
  'lista.cobro.invitadoAviso': {
    para: 'Esta transferencia va directo de tu banco a la cuenta de {nombre}. No pasa por RegalaleBitcoin: no vemos estos datos ni somos responsables por la transferencia. Revisá que el titular sea quien esperás y poné el código {codigo} en el concepto. {nombre} van a confirmar si les llegó y, cuando compren bitcoin con los aportes, te van a contar cuántos sats le corresponden al tuyo.',
  },
  'bitin.bienvenida.textoDe': { de: '¡Qué suerte! {de} te hicieron el mejor regalo para el futuro, ya te contaré por qué. Si es tu primera vez con bitcoin, te guiaré paso a paso, o podés avanzar por tu cuenta.' },
  'bitin.palabras.textoDe': { de: 'Poné las 4 palabras que te dieron {de} por otro lado. Si no las tenés, te las pueden reenviar entrando a su panel. Ojo: sirven solo para este regalo.' },
  'regalar.mandar.mensajeLink': {
    de: '{para}, te hicimos un regalo{motivo}.\n\n{link}\n\nPara abrirlo vas a necesitar además 4 palabras en orden que, por seguridad, te pasaremos por otro lado o en persona.',
    para: '{para}, les hice un regalo{motivo}.\n\n{link}\n\nPara abrirlo van a necesitar además 4 palabras en orden que, por seguridad, les pasaré por otro lado o en persona.',
    ambos: '{para}, les hicimos un regalo{motivo}.\n\n{link}\n\nPara abrirlo van a necesitar además 4 palabras en orden que, por seguridad, les pasaremos por otro lado o en persona.',
  },
};

/** Con tú, solo las que cambian respecto del voseo. */
const tu: Varios = {
  'listo.gracias.titulo': { de: '¿Les quieres agradecer?' },
  'listo.gracias.texto': { de: 'Copia este mensaje, cámbialo si quieres y mándaselos por donde quieras.' },
  'lista.cobro.invitadoAviso': {
    para: 'Esta transferencia va directo de tu banco a la cuenta de {nombre}. No pasa por RegalaleBitcoin: no vemos estos datos ni somos responsables por la transferencia. Revisa que el titular sea quien esperas y pon el código {codigo} en el concepto. {nombre} van a confirmar si les llegó y, cuando compren bitcoin con los aportes, te van a contar cuántos sats le corresponden al tuyo.',
  },
  'bitin.bienvenida.textoDe': { de: '¡Qué suerte! {de} te hicieron el mejor regalo para el futuro, ya te contaré por qué. Si es tu primera vez con bitcoin, te guiaré paso a paso, o puedes avanzar por tu cuenta.' },
  'bitin.palabras.textoDe': { de: 'Pon las 4 palabras que te dieron {de} por otro lado. Si no las tienes, te las pueden reenviar entrando a su panel. Ojo: sirven solo para este regalo.' },
};

// En inglés el pasado y el futuro no cambian: solo el presente y el «yo» del mensaje.
const en: Varios = {
  'ex.vender.si': { de: '{de} recommend {exchange},' },
  'regalar.mandar.mensajeLink': {
    de: '{para}, we got you a gift{motivo}.\n\n{link}\n\nTo open it you’ll also need 4 words, in order, which for safety we’ll send you another way or give you in person.',
    ambos: '{para}, we got you a gift{motivo}.\n\n{link}\n\nTo open it you’ll also need 4 words, in order, which for safety we’ll send you another way or give you in person.',
  },
};

const pt: Varios = {
  'reclamo.de': { de: '{de} te deram um presente' },
  'recuperar.texto': { para: 'Os bitcoins voltam para a sua carteira. Não avisamos {nombre}; se abrirem o link mais tarde, vão ver que você recuperou.' },
  'listo.gracias.mensajeDe': { de: 'Muito obrigado, {de}, pelo presente de vocês em bitcoin! Vou guardar.' },
  'ex.vender.si': { de: '{de} recomendam a {exchange},' },
  'equivale.frase': { de: '{de} pensaram em te dar {objeto}… mas preferiram te dar o valor em bitcoin.' },
  'lista.cobro.invitadoAviso': {
    para: 'Esta transferência vai direto do seu banco para a conta de {nombre}. Não passa pelo Gift em Bitcoin: não vemos esses dados nem somos responsáveis pela transferência. Confira se o titular é quem você espera e coloque o código {codigo} na descrição. {nombre} vão confirmar se chegou e, quando comprarem bitcoin com os presentes, vão contar quantos sats correspondem ao seu.',
  },
  'bitin.bienvenida.textoDe': { de: 'Que sorte! {de} te deram o melhor presente para o futuro; depois eu conto por quê. Se é sua primeira vez com bitcoin, eu te guio passo a passo, ou você pode seguir por conta própria.' },
  'bitin.palabras.textoDe': { de: 'Digite as 4 palavras que {de} te passaram por outro caminho. Se não estiver com elas, essas pessoas podem reenviá-las pelo painel. Atenção: elas servem só para este presente.' },
  'regalar.mandar.mensajeLink': {
    de: '{para}, nós te demos um presente{motivo}.\n\n{link}\n\nPara abrir, você também vai precisar de 4 palavras em ordem que, por segurança, vamos te passar por outro meio ou pessoalmente.',
    para: '{para}, eu dei um presente para vocês{motivo}.\n\n{link}\n\nPara abrir, vocês também vão precisar de 4 palavras em ordem que, por segurança, vou passar para vocês por outro meio ou pessoalmente.',
    ambos: '{para}, nós demos um presente para vocês{motivo}.\n\n{link}\n\nPara abrir, vocês também vão precisar de 4 palavras em ordem que, por segurança, vamos passar para vocês por outro meio ou pessoalmente.',
  },
};

const it: Varios = {
  'reclamo.de': { de: '{de} ti hanno fatto un regalo' },
  'recuperar.texto': { para: 'I bitcoin tornano nel tuo portafoglio. Non avvisiamo {nombre}; se aprono il link più avanti, vedranno che l’hai recuperato.' },
  'listo.gracias.mensajeDe': { de: 'Grazie mille, {de}, per il vostro regalo in bitcoin! Lo terrò da parte.' },
  'ex.vender.si': { de: '{de} ti consigliano {exchange},' },
  'equivale.frase': { de: '{de} hanno pensato di regalarti {objeto}… ma hanno preferito regalarti il suo valore in bitcoin.' },
  'lista.cobro.invitadoAviso': {
    para: 'Questo bonifico va direttamente dalla tua banca al conto di {nombre}. Non passa da RegalaleBitcoin: non vediamo questi dati e non siamo responsabili del bonifico. Controlla che l’intestatario sia chi ti aspetti e metti il codice {codigo} nella causale. {nombre} confermeranno se è arrivato e, quando compreranno bitcoin con i regali, ti diranno quanti sats corrispondono al tuo.',
  },
  'bitin.bienvenida.textoDe': { de: 'Che fortuna! {de} ti hanno fatto il regalo migliore per il futuro; poi ti spiego perché. Se è la prima volta con bitcoin, ti guiderò passo passo, oppure puoi andare avanti per conto tuo.' },
  'bitin.palabras.textoDe': { de: 'Scrivi le 4 parole che {de} ti hanno dato a parte. Se non le hai, possono rimandartele dal loro pannello. Attenzione: valgono solo per questo regalo.' },
  'regalar.mandar.mensajeLink': {
    de: '{para}, ti abbiamo fatto un regalo{motivo}.\n\n{link}\n\nPer aprirlo ti serviranno anche 4 parole in ordine che, per sicurezza, ti passeremo per un’altra via o di persona.',
    para: '{para}, vi ho fatto un regalo{motivo}.\n\n{link}\n\nPer aprirlo vi serviranno anche 4 parole in ordine che, per sicurezza, vi passerò per un’altra via o di persona.',
    ambos: '{para}, vi abbiamo fatto un regalo{motivo}.\n\n{link}\n\nPer aprirlo vi serviranno anche 4 parole in ordine che, per sicurezza, vi passeremo per un’altra via o di persona.',
  },
};

export const VARIOS: Readonly<Record<UiLang | 'tu', Varios>> = { es, tu, en, pt, it };

/** La versión en plural de la clave para estos nombres, o null si va la de siempre. */
export function formaVarios(lang: UiLang, key: Key, vars: Readonly<Record<string, string | number>>, conTu: boolean): string | null {
  const formas = (conTu ? VARIOS.tu[key] : undefined) ?? VARIOS[lang][key];
  if (formas === undefined) return null;
  const varios = (v: string | number | undefined) => typeof v === 'string' && sonVarios(v);
  const de = varios(vars['de']);
  const para = varios(vars['para'] ?? vars['nombre']);
  return (de && para ? (formas.ambos ?? formas.de ?? formas.para) : de ? formas.de : para ? formas.para : undefined) ?? null;
}

/**
 * Los textos de Bitín que se editan en el admin (castellano con vos) tienen una sola versión, en
 * singular: acá se pasan a plural los verbos más comunes pegados al nombre.
 */
export function pluralizarEditado(texto: string): string {
  const verbos: Readonly<Record<string, string>> = { hizo: 'hicieron', dio: 'dieron', regaló: 'regalaron', mandó: 'mandaron', pasó: 'pasaron', envió: 'enviaron', eligió: 'eligieron', preparó: 'prepararon', dejó: 'dejaron' };
  const v = Object.keys(verbos).join('|');
  return texto
    .replace(new RegExp(`(\\{de\\} (?:te )?)(${v})(?!\\p{L})`, 'gu'), (_, a: string, b: string) => a + verbos[b])
    .replace(new RegExp(`(?<!\\p{L})(${v})( \\{de\\})`, 'gu'), (_, a: string, b: string) => verbos[a] + b)
    .replace(/(?<!\p{L})te l([ao]s?) puede(?!\p{L})/gu, 'te l$1 pueden');
}
