Estado: INTEGRADO (commit 0aa5ee4)

# Handoff 9/12/2026: ícono de cuenta siempre visible, cambiar de cuenta y salir

Decisiones de Rodolfo del 9/12/2026. Revisado contra `main` en 5fd7285. Destino en el repo: `docs/handoff/2026-12-09/icono-de-cuenta.md`. Reemplaza a la primera versión de este handoff, que incluía alias e ícono por cuenta: **eso no va**.

## Problema

- Sin sesión no hay ícono de cuenta en la cabecera: la única puerta para entrar es «Mis regalos», tercer ítem del desplegable «recibir». Parece que hay que armar un regalo para entrar.
- «Salir» existe, pero es un texto chico al final del panel (`PanelPage.tsx`, `panel.salir`). Quien tiene más de una cuenta no encuentra cómo cambiar.
- Con sesión, el ícono va directo a `/panel`; solo el admin tiene menú.

## Decisiones

1. El ícono de cuenta se ve **siempre**, en compu y en celular, con y sin sesión.
2. Con sesión, **todos** tienen menú, con «Cambiar de cuenta» y «Salir».
3. En la pantalla de entrar va la línea «¿Todavía no tenés cuenta? Se crea cuando hacés tu primer regalo.» El alta sigue siendo solo al regalar.
4. **El menú no muestra el mail, ni alias, ni ícono propio de la cuenta.** No se agrega ningún dato nuevo a la cuenta ni cambia `/api/cuenta/sesion`. Para saber con qué cuenta se está, se entra a «Mis regalos», donde el panel ya muestra «Cuenta: {email}».
5. Al cambiar de cuenta o salir desde el menú, **se borra el borrador** del regalo a medio armar.

## 1. Ícono en la cabecera (`apps/web/src/ui.tsx`, `SiteHeader` y `AccountIcon`)

- Sacar la condición `signedIn &&` en `nav-compu` y `nav-movil`: `AccountIcon` se renderiza siempre.
- **Sin sesión:** la personita actual, en contorno, como link a `/panel`. `aria-label` y `title`: «Entrar».
- **Con sesión:** la misma personita, rellena, como botón que abre el menú. `aria-label`: «Tu cuenta». Es la misma para todas las cuentas.
- Mismo tamaño en los dos estados: la cabecera no se mueve cuando llega la respuesta de `/api/cuenta/sesion`. En las páginas prerenderizadas el HTML sale con el estado «sin sesión».
- «Mis regalos» sigue en el desplegable «recibir»: no se saca.

## 2. Menú con sesión (para todos)

Reusar `cuenta-menu` / `panel-cuenta`, que hoy solo ve el admin. Orden:

1. Mis regalos → `/panel`
2. Admin y Cupones (solo admin, como hoy, sin traducir)
3. Cambiar de cuenta
4. Salir

Comportamiento:

- **Cambiar de cuenta:** `accountApi.logout()`, borrar el borrador y navegar a `/panel` (queda en la pantalla de entrar).
- **Salir:** `accountApi.logout()`, borrar el borrador y quedarse en la página. Si la página necesita cuenta (`/panel`, `/admin`, `/cupones`), tiene que quedar en su estado «afuera» sin recargar a mano; en `/regalar`, el flujo vuelve al primer paso.
- **Borrador:** llamar a `borrarBorrador()` (`give/borrador.ts`) en las dos acciones. Si hay un borrador guardado, pedir confirmación antes: «Tenés un regalo a medio armar. Si salís, se borra.» Sin borrador, no se pregunta nada.
- El «Salir» del final del panel queda (hace lo mismo que el del menú, borrador incluido).
- **No cambia** «Usar otra cuenta» del paso Guardar (`give/SaveStep.tsx`, `guardar.otraCuenta`): ahí la persona está guardando ese regalo con otra cuenta y el borrador se tiene que conservar.

## 3. Pantalla de entrar (`PanelPage.tsx`, estado `afuera`)

Debajo de las formas de entrar, texto suave + botón en contorno a `/regalar`.

## Textos

| Clave sugerida | es (vos) | es (tú) | en | pt | it |
| --- | --- | --- | --- | --- | --- |
| `menu.entrar` | Entrar | Entrar | Sign in | Entrar | Accedi |
| `menu.cuenta` | Tu cuenta | Tu cuenta | Your account | Sua conta | Il tuo account |
| `menu.cambiarCuenta` | Cambiar de cuenta | Cambiar de cuenta | Switch account | Trocar de conta | Cambia account |
| `menu.salir` | Salir | Salir | Sign out | Sair | Esci |
| `menu.salirBorrador` | Tenés un regalo a medio armar. Si salís, se borra. | Tienes un regalo a medio armar. Si sales, se borra. | You have a gift in progress. If you sign out, it will be deleted. | Você tem um presente em andamento. Se sair, ele será apagado. | Hai un regalo in preparazione. Se esci, viene cancellato. |
| `panel.sinCuenta` | ¿Todavía no tenés cuenta? Se crea cuando hacés tu primer regalo. | ¿Todavía no tienes cuenta? Se crea cuando haces tu primer regalo. | Don't have an account yet? It's created when you make your first gift. | Ainda não tem conta? Ela é criada quando você faz seu primeiro presente. | Non hai ancora un account? Si crea quando fai il tuo primo regalo. |

El botón a `/regalar` de la pantalla de entrar usa `menu.regalar`.

## Para el tablero de QA (recorrido r8, al publicarse)

- Entrando a la web sin sesión, en la cabecera se ve el ícono de cuenta; al tocarlo se llega a la pantalla de entrar.
- En la pantalla de entrar se lee que la cuenta se crea al hacer el primer regalo, con un botón que lleva a Regalar.
- Con sesión, el ícono abre un menú con Mis regalos, Cambiar de cuenta y Salir; el mail no aparece en el menú.
- «Cambiar de cuenta» deja en la pantalla de entrar, y entrando con otra cuenta el panel muestra el mail y los regalos de esa otra.
- «Salir» deja en la misma página, con el ícono otra vez en estado sin sesión.
- Con un regalo a medio armar, salir desde el menú avisa que se borra; al aceptar, Regalar arranca de cero.
- En el paso Guardar de un regalo, «Usar otra cuenta» conserva lo que ya se había armado.
