# Handoff 14/12/2026: propuesta a medios — sale el pedido de aclarar la colaboración y los cupos se muestran como número

**Estado: INTEGRADO (commit pendiente).** Decisiones de Rodolfo del 14/12/2026. Revisado contra `main` en c26a6bf. Toca solo la página `/medios/CODIGO`. Original en el Drive: «2026-12-14 - propuesta a medios, pedidos y cupos.md».

## Decisiones de Rodolfo (14/12/2026)

1. El pedido de aclarar que es una colaboración **sale por ahora** de «Qué te pido» (ni como pedido ni como sugerencia). Criterio: el pedido 1 («que lo pruebes… si no te convence, no lo recomiendes») ya ampara: no se obliga al medio a comentarlo ni se le paga por hacerlo; solo recibe beneficios para poder probarlo. Reemplaza el punto 3 del handoff del 7/12 (textos de medios), donde era un pedido.
2. Se **eliminan los puntitos de colores** de los cupos. La cantidad de cupos se destaca como número sobre un fondo.

## 1. «Qué te pido»: quedan tres pedidos

| Clave | Hoy | Nuevo |
| --- | --- | --- |
| `medios.p-1` | «Que lo pruebes antes de recomendarlo. Si no te convence, no lo recomiendes.» | sin cambios |
| `medios.p-2` | «Que el link vaya en la descripción o en las notas del episodio. Una mención hablada sola no llega con tu código.» | sin cambios |
| `medios.p-3` | «Que aclares que esta colaboración es porque te parece un producto que vale la pena comentar.» | «Que no prometas precio ni rendimiento. Es un regalo, no una inversión.» (el texto que hoy es `p-4`) |
| `medios.p-4` | «Que no prometas precio ni rendimiento. Es un regalo, no una inversión.» | se elimina |

- `medios.tsx`: la lista numerada recorre `p-1`, `p-2`, `p-3`.
- `medios.e-2` («(colaboración)») **no cambia**.
- No agregar ninguna línea de sugerencia en su lugar.

## 2. Cupos: número destacado, sin puntitos

- Quitar el `div.medios-cupos` con un `<i>` por cupo, la constante `n` y las 4 reglas `.medios-cupos` de `styles.css`.
- En su lugar, una insignia con la cantidad (número grande en Bricolage Grotesque 800 y la palabra «cupos»), fondo `--amarillo`, borde `--tinta`, esquinas redondeadas; el texto al lado (debajo en celular).
- Claves: `medios.cupos-n` (nueva) «cupos» (singular «cupo» si `maxUsos` es 1); `medios.cupos-p` «Cada cuenta usa el código una vez, y vale hasta el {fecha}.»
- El número y la palabra se leen juntos como texto; sin `role="img"`. El número es `datos.maxUsos` tal cual, sin tope de 500. No mostrar cuántos quedan.

## Idiomas

Textos en castellano con vos. Tú, pt, en e it los ajusta Code.

## Para el tablero de QA (cuando se publique)

- r1 (visitante): en `/medios/CODIGO`, «Qué te pido» tiene tres puntos numerados: probarlo, el link en la descripción y no prometer precio.
- r1: en la misma página, debajo del cupón se ve la cantidad de cupos como número destacado sobre fondo de color, y no hay puntitos.
