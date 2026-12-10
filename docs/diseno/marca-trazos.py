#!/usr/bin/env python3
"""Genera los trazos del logotipo (apps/web/src/content/marca-trazos.ts) para una marca nueva.

Las letras del logotipo son Bricolage Grotesque convertidas a curvas: la parte liviana en peso 600
y BITCOIN en 800, con 66 unidades de alto de mayúscula (la misma geometría del manual de identidad
v1, 19/10/2026: con «REGALALE» da los trazos que ya estaban, con diferencias de redondeo de una
décima).

Uso (necesita fonttools; las fuentes salen de node_modules, después de `pnpm install`):
    python3 docs/diseno/marca-trazos.py "GIFT’EM"          # una palabra
    python3 docs/diseno/marca-trazos.py "GIFT" "EM"        # varias: separadas por un espacio fino
Imprime el objeto para pegar en marca-trazos.ts.
"""
import sys
from pathlib import Path
from fontTools.pens.basePen import BasePen
from fontTools.ttLib import TTFont

RAIZ = Path(__file__).resolve().parents[2]
FUENTES = RAIZ / 'apps/web/node_modules/@fontsource/bricolage-grotesque/files'
CAP = 66.0  # alto de mayúscula, en unidades del logotipo
ESPACIO = 20.0  # entre palabras de la parte liviana y antes de BITCOIN (0,2 em), cuando hay más de una
X0, Y0 = 180.0, 117.5  # dónde arranca el texto en el logotipo horizontal (al lado de la caja)


def num(v):
    v = round(v, 1)
    return str(int(v)) if v == int(v) else str(v)


class Trazo(BasePen):
    def __init__(self, glifos, k, dx, dy):
        super().__init__(glifos)
        self.k, self.dx, self.dy, self.o, self.ult = k, dx, dy, [], None

    def p(self, pt):
        return num(pt[0] * self.k + self.dx), num(-pt[1] * self.k + self.dy)

    def _moveTo(self, pt):
        x, y = self.p(pt)
        self.o.append(f'M{x} {y}')
        self.ult = (x, y)

    def _lineTo(self, pt):
        x, y = self.p(pt)
        self.o.append(f'H{x}' if y == self.ult[1] else f'V{y}' if x == self.ult[0] else f'L{x} {y}')
        self.ult = (x, y)

    def _qCurveToOne(self, a, b):
        (x1, y1), (x, y) = self.p(a), self.p(b)
        self.o.append(f'Q{x1} {y1} {x} {y}')
        self.ult = (x, y)

    def _curveToOne(self, a, b, c):
        (x1, y1), (x2, y2), (x, y) = self.p(a), self.p(b), self.p(c)
        self.o.append(f'C{x1} {y1} {x2} {y2} {x} {y}')
        self.ult = (x, y)

    def _closePath(self):
        self.o.append('Z')


def palabras(partes, peso, dx=0.0, dy=0.0):
    """Los trazos de una o más palabras seguidas y su ancho total."""
    f = TTFont(FUENTES / f'bricolage-grotesque-latin-{peso}-normal.woff')
    glifos, cmap = f.getGlyphSet(), f.getBestCmap()
    k = CAP / f['OS/2'].sCapHeight
    x, out = 0.0, []
    for i, palabra in enumerate(partes):
        if i > 0:
            x += ESPACIO
        for letra in palabra:
            g = cmap[ord(letra)]
            t = Trazo(glifos, k, x + dx, dy)
            glifos[g].draw(t)
            out += t.o
            x += glifos[g].width * k
    return ''.join(out), round(x, 1)


def main(partes):
    sep = ESPACIO if len(partes) > 1 else 0.0
    _, wa = palabras(partes, 600)
    _, wb = palabras(['BITCOIN'], 800)
    v1, _ = palabras(partes, 600)
    v2, _ = palabras(['BITCOIN'], 800, wa + sep)
    p1, _ = palabras(partes, 600, X0, Y0)
    p2, _ = palabras(['BITCOIN'], 800, X0 + wa + sep, Y0)
    b2, _ = palabras(['BITCOIN'], 800)
    vw = round(wa + sep + wb, 1)
    campos = [('p1', p1), ('p2', p2), ('w', round(X0 + vw + 4, 1)), ('h', 157), ('v1', v1), ('v2', v2), ('vw', vw), ('cap', CAP), ('b1', v1), ('b2', b2), ('wa', wa), ('wb', wb)]
    print('{')
    for k, v in campos:
        print(f'  {k}: {chr(34) + v + chr(34) if isinstance(v, str) else v},')
    print('}')


if __name__ == '__main__':
    main(sys.argv[1:] or ['REGALALE'])
