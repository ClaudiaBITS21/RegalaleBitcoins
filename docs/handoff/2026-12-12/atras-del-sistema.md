Estado: INTEGRADO (commit 740ad80, aj-033). Punto 3 (Android instalada) pendiente de confirmar: por ahora se muestra en toda app instalada.

# Handoff 12/12/2026: el atrás del sistema vuelve un paso, y el «← Atrás» de la web queda solo para la app instalada (aj-033)

Decisiones de Rodolfo del 12/12/2026, por chat. Revisado contra `main` en 877e0d7. Destino en el repo: `docs/handoff/2026-12-12/atras-del-sistema.md`. Ajuste del tablero de QA: **aj-033** (nombrarlo en el commit y al marcar este handoff como integrado, así el tablero lo da por publicado).

## Problema

- El «← Atrás» de la web se muestra en los pasos de armar un regalo, abrir un regalo y armar una lista en cualquier navegador, también en la compu, donde no hace falta (`Layout` en `apps/web/src/ui.tsx`, cuando recibe `onBack`).
- El atrás del sistema o del navegador vuelve un paso solo al armar un regalo (`give/GivePage.tsx`, con `pushState` y `popstate`). Al abrir un regalo (`claim/ClaimPage.tsx`) y al armar una lista (`lists/ListPage.tsx`) los pasos no entran al historial: el atrás del sistema saca de la pantalla, y el botón de la web es hoy la única forma de retroceder un paso.

## Decisiones

1. El atrás del sistema o del navegador (botón o gesto de Android, gesto de iOS, flecha del navegador en la compu) vuelve **un paso** en los tres flujos, en celular y en compu.
2. El «← Atrás» de la web se muestra **solo en la app instalada** (`isStandalone()`), que es donde no hay otro atrás a la vista. En el navegador no se muestra, ni en celular ni en compu.
3. **A confirmar por Rodolfo:** si en la app instalada de Android también se muestra. Este handoff asume que sí, en toda app instalada (más simple y no depende de detectar el sistema). Si Rodolfo decide «solo iPhone», se agrega esa condición y nada más cambia.

El orden importa: la parte 2 no sale sin la parte 1, para que nadie se quede sin forma de volver.

## 1. Atrás del sistema en abrir un regalo y en armar una lista

Mismo comportamiento que ya tiene `GivePage.tsx`:

- Cada avance de paso hace `history.pushState`; el `popstate` deja el flujo en el paso que corresponde. El «adelante» del navegador puede retomar el paso, como en regalar.
- **En el estado del historial va solo el número de paso (y la tanda).** Nada de palabras, claves, direcciones ni datos del regalo o de la lista.
- El botón «← Atrás» de la web pasa a llamar a `history.back()` en esos dos flujos, para que haya un solo camino y el historial no quede desfasado.
- `ClaimPage.tsx`: respetar la regla actual de `back`. En el primer paso el atrás sale de la pantalla como hoy. En `listo` (regalo ya recibido) el atrás no vuelve a los pasos anteriores. Mientras se está enviando, el atrás no cambia nada (igual que `busyRef` / `lockedRef` en regalar).
- `ListPage.tsx`: respetar los retrocesos que ya existen (`cuanto` y `pesos` vuelven a `lista`; `firma` vuelve a `cuanto`). Donde hoy `onBack` es `undefined`, el atrás del sistema sale de la pantalla.
- No se toca cómo se arma ni se firma ningún envío. Solo cambia la navegación entre pasos.

## 2. «← Atrás» de la web solo en la app instalada

En `Layout` (`apps/web/src/ui.tsx`):

- La barra de los pasos (`.barra-volver` con `onBack`) se renderiza solo si `isStandalone()`.
- `AppBack` queda como está: app instalada, todas las páginas menos el inicio, y no se repite cuando el paso ya trae su propio atrás.
- En `styles.css` quedan sin uso las reglas de `.barra-volver` para pantallas anchas que no sean de la app instalada (las del commit 48fa9af). Revisar cuáles siguen haciendo falta para una app instalada en pantalla grande y borrar el resto.
- Sin textos nuevos: se sigue usando `atras` en los cinco idiomas.

## Pruebas

- e2e, en navegador de escritorio y en celular: en los tres flujos, avanzar dos pasos y volver con el atrás del navegador; se queda en el paso anterior y conserva lo escrito.
- e2e: en navegador (no instalado) no hay «← Atrás» en ningún paso de los tres flujos.
- e2e emulando `display-mode: standalone`: el «← Atrás» aparece y vuelve un paso.
- Abrir un regalo: después de `listo`, el atrás no muestra de nuevo los pasos ni las palabras.
- A mano en un iPhone con la app instalada y en un Android con la app instalada.

## Fuera de alcance

- Lightning, USDT, custodia o cualquier cambio en fondos y claves.
- Cambios en el menú, la cabecera o el ícono de cuenta.

## Para el tablero de QA al publicarse

La comprobación `atras-01` (el «← Atrás» al armar un regalo en el celular) deja de valer en el navegador: se da de baja y se reemplaza por comprobaciones del atrás del sistema en los tres flujos y del botón en la app instalada. Lo hace la tarea diaria cuando el commit figure en `docs/versiones.md`.
