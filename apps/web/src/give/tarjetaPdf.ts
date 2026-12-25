import encodeQR from 'qr';
import { B_PATH } from '../content/marca-trazos.ts';

// Tarjeta imprimible en PDF (Rodolfo, 21/10): en el celular, «Imprimir» sacaba la hoja desarmada
// (página en blanco y tres hojas), así que se arma un PDF A4 de una página, igual en cualquier
// dispositivo. Todo pasa en el navegador: la hoja se dibuja en un canvas con las tipografías de
// la página (el QR, en módulos nítidos) y el PDF se escribe a mano con esa imagen en JPEG. Sin
// dependencias nuevas y sin que el link salga del teléfono.
//
// Distribución (la de la hoja impresa): A4 de un solo lado, doblada en cuatro, queda en A6.
// Arriba, giradas 180°, la tapa y la contratapa; abajo, el mensaje y cómo abrirlo.

export interface CardTexts {
  readonly ocasion: string;
  readonly para: string;
  readonly nombre: string;
  readonly adentro: string;
  readonly remate: string;
  readonly hecho: string;
  /** La dirección al pie de la contratapa: la de la marca en el idioma de quien recibe (marca.ts). */
  readonly dominio: string;
  readonly mensaje: string;
  readonly de: string;
  readonly abrir: string;
  readonly todo: string;
  readonly pasos: readonly string[];
  readonly palabras: string;
  readonly aviso: string;
}

const W = 1654; // A4 a 200 ppp
const H = 2339;
const MM = W / 210;
const PT = 200 / 72;

const TINTA = '#1a1530';
const SUAVE = '#4b4660';
const NARANJA = '#ff8a1f';
const AMARILLO = '#ffd23f';
const ROSA = '#ff5d8f';
const CELESTE = '#4cc9f0';
const CREMA = '#fff4d6';
const TITULOS = '"Bricolage Grotesque", system-ui, sans-serif';
const TEXTO = '"DM Sans", system-ui, sans-serif';

type Ctx = CanvasRenderingContext2D;

const font = (ctx: Ctx, weight: number, pt: number, family: string) => {
  ctx.font = `${weight} ${pt * PT}px ${family}`;
};

/** Parte el texto en renglones que entran en el ancho (respeta los saltos de línea). */
function wrap(ctx: Ctx, text: string, width: number): string[] {
  const lines: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/).filter((w) => w !== '')) {
      const next = line === '' ? word : `${line} ${word}`;
      if (ctx.measureText(next).width <= width || line === '') line = next;
      else {
        lines.push(line);
        line = word;
      }
    }
    lines.push(line);
  }
  return lines;
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** La moneda ₿ de la marca, de diámetro d, centrada en (cx, cy). */
function coin(ctx: Ctx, cx: number, cy: number, d: number) {
  const s = d / 72;
  ctx.save();
  ctx.translate(cx - d / 2, cy - d / 2);
  ctx.scale(s, s);
  ctx.beginPath();
  ctx.arc(36, 36, 32, 0, Math.PI * 2);
  ctx.fillStyle = NARANJA;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = TINTA;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(36, 36, 23, 0, Math.PI * 2);
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke(new Path2D(B_PATH));
  ctx.restore();
}

/** Texto centrado en renglones; devuelve la altura usada. */
function centered(ctx: Ctx, lines: readonly string[], cx: number, top: number, lh: number): number {
  ctx.textAlign = 'center';
  lines.forEach((l, i) => ctx.fillText(l, cx, top + lh * (i + 0.8)));
  ctx.textAlign = 'left';
  return lines.length * lh;
}

/** La ilustración de la tapa como imagen: un <svg> de la página o la <img> de la imagen propia. */
export async function artImage(el: Element | null, paraPapel = false): Promise<HTMLImageElement | null> {
  if (el === null) return null;
  const img = new Image();
  const own = el.querySelector('img');
  if (own !== null) img.src = own.currentSrc || own.src;
  else {
    const svg = el.querySelector('svg');
    if (svg === null) return null;
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    // El SVG serializado no carga referencias externas. Incluimos solo nuestros recursos de Bitín
    // del mismo origen para que la misma tarjeta salga en PDF y en la vista previa de WhatsApp.
    for (const asset of clone.querySelectorAll('image[data-bitin-asset]')) {
      const href = asset.getAttribute('href');
      if (href === null) continue;
      try {
        const url = new URL(href, window.location.href);
        if (url.origin !== window.location.origin) return null;
        const response = await fetch(url, { credentials: 'same-origin' });
        if (!response.ok) return null;
        const blob = await response.blob();
        if (!blob.type.startsWith('image/')) return null;
        const data = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(blob);
        });
        asset.setAttribute('href', data);
      } catch { return null; }
    }
    // El dibujo plano trae un fondo naranja entero: en papel va en crema, que gasta menos tinta y
    // en blanco y negro no sale como un bloque gris.
    if (paraPapel) clone.querySelector('[data-fondo]')?.setAttribute('fill', CREMA);
    const [, , vw, vh] = (clone.getAttribute('viewBox') ?? '0 0 320 250').split(/\s+/).map(Number);
    clone.setAttribute('width', String((vw ?? 320) * 4));
    clone.setAttribute('height', String((vh ?? 250) * 4));
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(clone))}`;
  }
  try {
    await img.decode();
    return img;
  } catch {
    return null;
  }
}

/** Lo más cerca del borde (y de los dobleces) que se imprime algo en la tapa. */
const AIRE = 11 * MM;

/** Rellena y contornea con tinta: así la forma se distingue también en blanco y negro. */
function entintar(ctx: Ctx, path: Path2D, fill: string, line = 0.7 * MM) {
  ctx.fillStyle = fill;
  ctx.fill(path);
  ctx.lineWidth = line;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = TINTA;
  ctx.stroke(path);
}

/** Papelitos: [x, y, forma, color, giro], en mm desde el centro de la tapa y desde arriba. */
type Papelito = readonly [number, number, 'tira' | 'punto' | 'estrella', string, number];
const PAPELITOS: readonly Papelito[] = [
  [-37, 14.5, 'estrella', AMARILLO, 0.2],
  [-29.5, 20, 'tira', ROSA, 0.6],
  [-25, 13, 'punto', CELESTE, 0],
  [-18, 18.5, 'tira', NARANJA, -0.4],
  [-10.5, 13.5, 'estrella', ROSA, -0.15],
  [-4, 20, 'punto', AMARILLO, 0],
  [2, 13.5, 'tira', CELESTE, 0.5],
  [9.5, 19, 'estrella', NARANJA, 0.25],
  [16.5, 13, 'punto', ROSA, 0],
  [22.5, 18.5, 'tira', AMARILLO, -0.6],
  [29, 13.5, 'tira', CELESTE, 0.4],
  [37, 18, 'estrella', ROSA, -0.2],
];

function papelito(ctx: Ctx, x: number, y: number, [, , forma, color, giro]: Papelito) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(MM, MM);
  ctx.rotate(giro);
  const p = new Path2D();
  if (forma === 'punto') p.arc(0, 0, 1.3, 0, Math.PI * 2);
  else if (forma === 'tira') p.roundRect(-2.2, -0.9, 4.4, 1.8, 0.5);
  else {
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 2.9 : 1.3;
      const ang = (Math.PI / 5) * i - Math.PI / 2;
      p.lineTo(r * Math.cos(ang), r * Math.sin(ang));
    }
    p.closePath();
  }
  entintar(ctx, p, color, 0.5);
  ctx.restore();
}

/** La ocasión en una cinta con las puntas cortadas, centrada en (cx, cy). */
function cinta(ctx: Ctx, texto: string, cx: number, cy: number, maxW: number) {
  const alto = 10 * MM;
  const punta = 6 * MM;
  let size = 15;
  font(ctx, 800, size, TITULOS);
  while (size > 9 && ctx.measureText(texto).width > maxW - 2 * punta - 10 * MM) font(ctx, 800, --size, TITULOS);
  const w = Math.min(ctx.measureText(texto).width + 10 * MM, maxW - 2 * punta);
  for (const s of [1, -1]) {
    const x0 = cx + s * (w / 2 - 3 * MM);
    const x1 = cx + s * (w / 2 + punta);
    const cola = new Path2D();
    cola.moveTo(x0, cy - alto / 2 + 2 * MM);
    cola.lineTo(x1, cy - alto / 2 + 2 * MM);
    cola.lineTo(x1 - s * 2.6 * MM, cy + 2 * MM);
    cola.lineTo(x1, cy + alto / 2 + 2 * MM);
    cola.lineTo(x0, cy + alto / 2 + 2 * MM);
    cola.closePath();
    entintar(ctx, cola, NARANJA);
  }
  const frente = new Path2D();
  frente.roundRect(cx - w / 2, cy - alto / 2, w, alto, 1.2 * MM);
  entintar(ctx, frente, AMARILLO);
  ctx.fillStyle = TINTA;
  ctx.textAlign = 'center';
  ctx.fillText(texto, cx, cy + size * PT * 0.34, w - 6 * MM);
  ctx.textAlign = 'left';
}

/** El nombre lo más grande que entre: en un renglón o, si es largo, en dos. */
function nombreEnRenglones(ctx: Ctx, nombre: string, width: number): { size: number; lines: string[] } {
  const entra = (lines: string[], size: number) => {
    font(ctx, 800, size, TITULOS);
    return lines.every((l) => ctx.measureText(l).width <= width);
  };
  for (let size = 44; size >= 26; size--) if (entra([nombre], size)) return { size, lines: [nombre] };
  for (let size = 26; size >= 14; size--) {
    font(ctx, 800, size, TITULOS);
    const lines = wrap(ctx, nombre, width);
    if (lines.length <= 2 && entra(lines, size)) return { size, lines };
  }
  let size = 14;
  while (size > 8 && !entra([nombre], size)) size--;
  return { size, lines: [nombre] };
}

/**
 * La tapa (25/12/2026): sobre el blanco del papel y sin nada cerca de los bordes, porque las
 * impresoras no llegan al borde de la hoja y, al doblarla, un fondo o un marco dejaba una raya
 * blanca en dos de los cuatro costados. Arriba de la ilustración, papelitos; abajo, la ocasión en una cinta. Todo
 * lleva contorno de tinta y ningún texto depende del color: se lee igual en blanco y negro.
 */
function tapa(ctx: Ctx, t: CardTexts, art: HTMLImageElement | null, x: number, y: number, w: number, h: number) {
  const cx = x + w / 2;
  const width = w - 2 * AIRE;
  const bottom = y + h - AIRE;
  // De abajo hacia arriba: la bajada, el nombre y «Para».
  const nombre = nombreEnRenglones(ctx, t.nombre, width);
  const lhNombre = nombre.size * PT * 1.05;
  font(ctx, 500, 11.5, TEXTO);
  const bajada = wrap(ctx, t.adentro, width);
  const lhBajada = 11.5 * PT * 1.35;
  const lhPara = 13 * PT * 1.3;
  const block = lhPara + nombre.lines.length * lhNombre + 6 * MM + bajada.length * lhBajada;

  // La ilustración, enmarcada, entre los papelitos y la cinta.
  const techo = y + AIRE + 13 * MM;
  const piso = bottom - block - 9 * MM;
  const k = art === null ? 0 : Math.min(width / art.naturalWidth, (piso - techo) / art.naturalHeight);
  const aw = art === null ? width : art.naturalWidth * k;
  const ah = art === null ? piso - techo : art.naturalHeight * k;
  const sobra = (piso - techo - ah) / 2;
  const ay = techo + sobra;
  const caja = new Path2D();
  caja.roundRect(cx - aw / 2, ay, aw, ah, 4 * MM);
  if (art !== null) {
    ctx.save();
    ctx.clip(caja);
    ctx.drawImage(art, cx - aw / 2, ay, aw, ah);
    ctx.restore();
  }
  ctx.lineWidth = 0.9 * MM;
  ctx.strokeStyle = TINTA;
  ctx.stroke(caja);
  for (const p of PAPELITOS) papelito(ctx, cx + p[0] * MM, y + sobra + p[1] * MM, p);
  cinta(ctx, t.ocasion, cx, ay + ah, width);

  let yy = bottom - block;
  ctx.fillStyle = TINTA;
  font(ctx, 500, 13, TEXTO);
  yy += centered(ctx, [t.para], cx, yy, lhPara);
  font(ctx, 800, nombre.size, TITULOS);
  const ancho = Math.max(...nombre.lines.map((l) => ctx.measureText(l).width));
  yy += centered(ctx, nombre.lines, cx, yy, lhNombre);
  // Subrayado a mano alzada.
  const sw = Math.min(Math.max(ancho * 0.8, 26 * MM), width) / 2;
  ctx.beginPath();
  ctx.moveTo(cx - sw, yy + 2.4 * MM);
  ctx.bezierCurveTo(cx - sw * 0.4, yy + 0.6 * MM, cx + sw * 0.4, yy + 0.8 * MM, cx + sw, yy + 1.6 * MM);
  ctx.lineWidth = 1.3 * MM;
  ctx.lineCap = 'round';
  ctx.strokeStyle = NARANJA;
  ctx.stroke();
  yy += 6 * MM;
  font(ctx, 500, 11.5, TEXTO);
  ctx.fillStyle = TINTA;
  centered(ctx, bajada, cx, yy, lhBajada);
}

function contratapa(ctx: Ctx, t: CardTexts, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x, y, w, h);
  const cx = x + w / 2;
  const d = 25.4 * MM;
  coin(ctx, cx, y + 16 * MM + d / 2, d);
  // Al pie, «Hecho con ₿ regalalebitcoin.com» (en inglés y portugués, giftembitcoin.com).
  const foot = y + h - 11 * MM;
  font(ctx, 400, 9, TEXTO);
  const a = `${t.hecho} `;
  const aw = ctx.measureText(a).width;
  font(ctx, 700, 9, TEXTO);
  const b = t.dominio;
  const bw = ctx.measureText(b).width;
  const cd = 4.8 * MM;
  const total = cd + 2 * MM + aw + bw;
  let fx = cx - total / 2;
  coin(ctx, fx + cd / 2, foot - 9 * PT * 0.35, cd);
  fx += cd + 2 * MM;
  ctx.fillStyle = SUAVE;
  font(ctx, 400, 9, TEXTO);
  ctx.fillText(a, fx, foot);
  font(ctx, 700, 9, TEXTO);
  ctx.fillText(b, fx + aw, foot);
  // El remate, en el medio.
  if (t.remate !== '') {
    font(ctx, 800, 22, TITULOS);
    ctx.fillStyle = TINTA;
    const lines = wrap(ctx, t.remate, w - 20 * MM);
    const lh = 22 * PT * 1.1;
    const top = y + 16 * MM + d;
    const mid = top + (foot - 9 * PT - top) / 2;
    centered(ctx, lines, cx, mid - (lines.length * lh) / 2, lh);
  }
}

function mensaje(ctx: Ctx, t: CardTexts, x: number, y: number, w: number, h: number) {
  const left = x + 10 * MM;
  const width = w - 20 * MM;
  font(ctx, 400, 12, TEXTO);
  const lines = t.mensaje === '' ? [] : wrap(ctx, t.mensaje, width);
  const lh = 12 * PT * 1.55;
  const quote = t.mensaje === '' ? 0 : 44 * PT * 0.6 + 5 * MM;
  const sign = t.de === '' ? 0 : 5 * MM + 16 * PT * 1.2;
  let yy = y + (h - (quote + lines.length * lh + sign)) / 2;
  if (t.mensaje !== '') {
    font(ctx, 800, 44, TITULOS);
    ctx.fillStyle = ROSA;
    ctx.fillText('“', left, yy + 44 * PT * 0.75);
    yy += quote;
    font(ctx, 400, 12, TEXTO);
    ctx.fillStyle = TINTA;
    lines.forEach((l, i) => ctx.fillText(l, left, yy + lh * (i + 0.75)));
    yy += lines.length * lh;
  }
  if (t.de !== '') {
    font(ctx, 800, 16, TITULOS);
    ctx.fillStyle = TINTA;
    ctx.fillText(t.de, left, yy + 5 * MM + 16 * PT, width);
  }
}

function abrir(ctx: Ctx, t: CardTexts, link: string, x: number, y: number, w: number, h: number) {
  const left = x + 10 * MM;
  const width = w - 20 * MM;
  let yy = y + 11 * MM;
  // QR del link, con su marco.
  const box = 30 * MM;
  roundRect(ctx, left, yy, box, box, 3 * MM);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 0.8 * MM;
  ctx.strokeStyle = TINTA;
  ctx.stroke();
  const grid = encodeQR(link, 'raw', { ecc: 'medium', border: 2 });
  const inner = box - 3 * MM;
  const cell = inner / grid.length;
  ctx.fillStyle = '#000000';
  grid.forEach((row, gy) =>
    row.forEach((on, gx) => {
      if (on) ctx.fillRect(left + 1.5 * MM + gx * cell, yy + 1.5 * MM + gy * cell, cell + 0.5, cell + 0.5);
    }),
  );
  // Al lado del QR, el título y la bajada.
  const tx = left + box + 4 * MM;
  const tw = width - box - 4 * MM;
  font(ctx, 800, 18, TITULOS);
  ctx.fillStyle = TINTA;
  const title = wrap(ctx, t.abrir, tw);
  let ty = yy;
  title.forEach((l) => {
    ty += 18 * PT * 1.05;
    ctx.fillText(l, tx, ty);
  });
  font(ctx, 400, 10, TEXTO);
  wrap(ctx, t.todo, tw).forEach((l) => {
    ty += 10 * PT * 1.35;
    ctx.fillText(l, tx, ty + 1.5 * MM);
  });
  yy += Math.max(box, ty - yy) + 5 * MM;
  // Los pasos.
  font(ctx, 400, 10.5, TEXTO);
  const lh = 10.5 * PT * 1.35;
  t.pasos.forEach((p, i) => {
    ctx.fillText(`${i + 1}.`, left, yy + lh * 0.8);
    wrap(ctx, p, width - 5 * MM).forEach((l, j) => ctx.fillText(l, left + 5 * MM, yy + lh * (j + 0.8)));
    yy += wrap(ctx, p, width - 5 * MM).length * lh + 2 * MM;
  });
  // Abajo, el recuadro para escribir las 4 palabras a mano.
  font(ctx, 400, 8.5, TEXTO);
  const aviso = wrap(ctx, t.aviso, width - 8 * MM);
  const alh = 8.5 * PT * 1.35;
  const boxH = 4 * MM + 10.5 * PT * 1.3 + 3 * MM + 2 * (5 * MM + 10.5 * PT * 1.3 + 2 * MM) + 3 * MM + aviso.length * alh + 4 * MM;
  const by = y + h - 11 * MM - boxH;
  ctx.save();
  ctx.setLineDash([2 * MM, 1.4 * MM]);
  ctx.lineWidth = 0.6 * MM;
  roundRect(ctx, left, by, width, boxH, 4 * MM);
  ctx.stroke();
  ctx.restore();
  let wy = by + 4 * MM + 10.5 * PT;
  font(ctx, 700, 10.5, TEXTO);
  ctx.fillStyle = TINTA;
  ctx.fillText(t.palabras, left + 4 * MM, wy);
  wy += 3 * MM;
  const colW = (width - 8 * MM - 6 * MM) / 2;
  for (let r = 0; r < 2; r++) {
    wy += 5 * MM + 10.5 * PT;
    for (let c = 0; c < 2; c++) {
      const lx = left + 4 * MM + c * (colW + 6 * MM);
      ctx.fillText(String(r * 2 + c + 1), lx, wy);
      ctx.fillRect(lx, wy + 1.5 * MM, colW, 0.4 * MM);
    }
    wy += 2 * MM;
  }
  wy += 3 * MM;
  font(ctx, 400, 8.5, TEXTO);
  ctx.fillStyle = SUAVE;
  aviso.forEach((l, i) => ctx.fillText(l, left + 4 * MM, wy + alh * (i + 0.8)));
}

/** Dibuja la hoja A4 completa. Con «marca», la vista previa de lo gratis (no se baja). */
export async function drawCard(texts: CardTexts, link: string, art: HTMLImageElement | null, marca?: string): Promise<HTMLCanvasElement> {
  await Promise.all(
    [`800 40px ${TITULOS}`, `400 16px ${TEXTO}`, `500 16px ${TEXTO}`, `700 16px ${TEXTO}`].map((f) => document.fonts.load(f).catch(() => undefined)),
  );
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d') as Ctx;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);
  const pw = W / 2;
  const ph = H / 2;
  // Arriba, girada 180°: al doblar por la mitad horizontal hacia atrás queda derecha.
  for (const [i, draw] of [
    [0, (c: Ctx) => tapa(c, texts, art, 0, 0, pw, ph)],
    [1, (c: Ctx) => contratapa(c, texts, 0, 0, pw, ph)],
  ] as const) {
    ctx.save();
    ctx.translate(i * pw + pw, ph);
    ctx.rotate(Math.PI);
    draw(ctx);
    ctx.restore();
  }
  mensaje(ctx, texts, 0, ph, pw, ph);
  abrir(ctx, texts, link, pw, ph, pw, ph);
  if (marca !== undefined) {
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate(-Math.PI / 6);
    ctx.fillStyle = 'rgba(26, 21, 48, 0.22)';
    ctx.textAlign = 'center';
    font(ctx, 800, 72, TITULOS);
    for (const dy of [-H / 3, 0, H / 3]) ctx.fillText(marca.toUpperCase(), 0, dy);
    ctx.restore();
  }
  return canvas;
}

/** Vista preliminar liviana (a la mitad del tamaño), como data: para la etiqueta <img>. */
export function previewUrl(canvas: HTMLCanvasElement): string {
  const small = document.createElement('canvas');
  small.width = W / 2;
  small.height = Math.round(H / 2);
  small.getContext('2d')?.drawImage(canvas, 0, 0, small.width, small.height);
  return small.toDataURL('image/jpeg', 0.85);
}

export function canvasJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((ok, mal) => canvas.toBlob((b) => (b === null ? mal(new Error('jpeg')) : ok(b)), 'image/jpeg', 0.92));
}

/** PDF de una página A4 con la imagen JPEG a sangre (escrito a mano: catálogo, página, imagen). */
export async function jpegToPdf(jpeg: Blob, width = W, height = H): Promise<Blob> {
  const img = new Uint8Array(await jpeg.arrayBuffer());
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let size = 0;
  const push = (p: Uint8Array | string) => {
    const b = typeof p === 'string' ? enc.encode(p) : p;
    parts.push(b);
    size += b.length;
  };
  const obj = (n: number, body: string) => {
    offsets[n] = size;
    push(`${n} 0 obj\n${body}\nendobj\n`);
  };
  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>');
  offsets[4] = size;
  push(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.length} >>\nstream\n`);
  push(img);
  push('\nendstream\nendobj\n');
  const content = 'q 595.28 0 0 841.89 0 0 cm /Im0 Do Q';
  obj(5, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
  const xref = size;
  push(`xref\n0 6\n0000000000 65535 f \n${[1, 2, 3, 4, 5].map((n) => `${String(offsets[n]).padStart(10, '0')} 00000 n \n`).join('')}`);
  push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts as BlobPart[], { type: 'application/pdf' });
}
