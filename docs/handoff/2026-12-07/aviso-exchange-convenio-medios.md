# Handoff 7/12/2026: aviso del exchange en «Vendelos», convenio para exchanges de Argentina y textos de la propuesta a medios

**Estado: INTEGRADO (PR «Aviso del exchange, convenio Argentina y textos de medios»).** Lo ABIERTO del punto 2 sigue pendiente del abogado: ningún exchange se marca con convenio hasta que exista el modelo. Textos y decisiones aprobados por Rodolfo el 7/12/2026. Revisado contra `main` en 3ec2db4. Lo marcado **ABIERTO** se consulta antes de tocarlo.

Sale de una revisión legal de los servicios para empresas, exchanges y medios, hecha contra el repo y el texto de la RG CNV 1172/2026. No es asesoramiento legal: los artículos citados los confirma el abogado.

**Empresas: no se toca nada.** Todavía no está resuelto cómo se instrumenta.

## Decisiones de Rodolfo (7/12/2026)

1. El bloque del exchange en «Vendelos» es un espacio pago y tiene que decirlo, pero **sin la palabra «patrocinado»**. La frase es «{Exchange} apoya a Regalale Bitcoin.» y va en todos los casos. Reemplaza lo decidido el 1/12 («no va ningún aviso»), en `docs/handoff/2026-12-01/que-hago-con-mis-bitcoins.md`, punto 4.
2. Un exchange que opera en Argentina necesita un convenio firmado antes de mostrarse en Argentina. La cuenta del exchange se lo explica con un texto corto.
3. En la propuesta a medios sale «No KYC. No Travel Rule.», cambia el pedido de aclarar la colaboración y se suma el pedido de no prometer precio.

## 1. Aviso en «Vendelos» (plus pago)

Criterio: la recomendación es de la persona; el apoyo es del exchange. Se dicen las dos cosas por separado.

El aviso va **chico, debajo del botón** «Ir a {Exchange}», en el mismo lugar donde hoy va la nota. Nunca arriba de «te recomienda».

| Caso | Texto principal (no cambia) | Debajo del botón |
| --- | --- | --- |
| Quien regala eligió «Sí» | «{De} te recomienda {Exchange}, una plataforma para comprar y vender bitcoin. Podés probarla vos también.» | «La recomendación es real y de {De}. {Exchange} apoya a Regalale Bitcoin.» |
| «Sí», sin nombre de quien regala | «Quien te regaló te recomienda {Exchange}, …» | «La recomendación es real y de quien te regaló. {Exchange} apoya a Regalale Bitcoin.» |
| Quien regala eligió «No» | «Este regalo se armó desde un link de {Exchange}, una plataforma para comprar y vender bitcoin.» | «{Exchange} apoya a Regalale Bitcoin.» |
| Entró por el link del exchange y mira la sección | «Te invita {Exchange}, una plataforma para comprar y vender bitcoin.» | «{Exchange} apoya a Regalale Bitcoin.» |

Cambios:

- `apps/web/src/i18n/*.ts`: clave nueva (por ejemplo `ex.vender.apoya`) con «{exchange} apoya a Regalale Bitcoin.». `ex.vender.nota` y `ex.vender.notaAnonimo` siguen y se les suma la frase nueva a continuación.
- `apps/web/src/exchangeVender.tsx`: hoy los casos «No» e «invitado» no tienen nota; pasan a tenerla.
- **Solo en «Vendelos».** La franja «Te invita…» y el bloque de «¿No tenés bitcoin?» son gratis: no llevan el aviso.
- No usar «patrocinado», «espacio pago», «acompaña este regalo» ni «con la asistencia de».
- Marca: «Regalale Bitcoin» con vos, «Regálale Bitcoin» con tú; sin acento en en, pt e it.

### En la cuenta del exchange

- La vista previa de «Vendelos» (`ex.cuenta.vistaVender`, `vistaSi`, `vistaNo`) usa el mismo componente: tiene que mostrar el aviso igual que la web (criterio del 30/11: lo que ve el exchange coincide con lo que se muestra).
- `ex.vidriera.vender` pasa a: «Tu exchange en «Vendelos», para quien recibe un regalo armado por tu link. Se muestra con la leyenda «{Exchange} apoya a Regalale Bitcoin».»

### En la política de privacidad

En el párrafo «Exchanges que invitan» de `apps/web/src/privacidad.tsx`, sumar:

> Algunos exchanges pagan por aparecer en «Vendelos». Lo indicamos con la frase «apoya a Regalale Bitcoin».

## 2. Exchanges que operan en Argentina: convenio

Por qué: la RG CNV 1172/2026 (art. 35, a confirmar) permite que un tercero le refiera clientes a un PSAV inscripto si solo redirige y facilita el contacto, que es lo que hace la web, pero pide que eso quede en un convenio informado a la CNV dentro de los 5 días.

### Texto en la cuenta del exchange

Aparece en `/exchange` **solo si Argentina (`AR`) está entre los países elegidos**, debajo del selector de países:

> **Si operás en Argentina**
> La CNV pide que, cuando alguien le acerca clientes a un exchange inscripto, haya un convenio firmado. Es un acuerdo corto: dice que Regalale Bitcoin solo muestra tu marca y tu link, y que no recibe órdenes ni fondos ni actúa en tu nombre. Te lo mandamos antes de activarte en Argentina. Informarlo a la CNV te corresponde a vos.

### Comportamiento

- Campo nuevo en `exchanges`: convenio de Argentina firmado (sí/no, con fecha). Lo marca un admin desde `AdminExchanges`, con passkey, y queda en `registro_admin`.
- Mientras no esté marcado, **el exchange no se muestra a visitantes de Argentina**, aunque esté activo y tenga `AR` en sus países. En el resto de sus países se ve normal. Aplica a la franja, a «¿No tenés bitcoin?» y a «Vendelos».
- El filtro va en el servidor: `GET /api/exchanges/:slug` devuelve los países sin `AR` si falta el convenio.
- En la cuenta del exchange, con `AR` elegido y sin convenio: «En Argentina todavía no se muestra: falta el convenio.»
- El mail de «Pedido de activación» avisa si el pedido incluye Argentina.
- En el admin, la fila del exchange muestra «Argentina: falta convenio» o «Argentina: convenio del {fecha}».

### Otro texto que cambia

- `ex.gana.4`: de «Sin costo ni acuerdo comercial. Nunca te pasamos datos de las personas.» a **«Sin costo. Nunca te pasamos datos de las personas.»** (no puede decir «sin acuerdo» si en Argentina hay un convenio).

### ABIERTO

- El texto del convenio modelo lo redacta el abogado. Hasta que exista, ningún exchange se marca con convenio.
- Quién informa el convenio a la CNV: la RG no lo dice expresamente. El texto de arriba dice que le corresponde al exchange; si el abogado dice otra cosa, se corrige la última oración.
- Si hay que mostrar algún dato de inscripción del exchange (la RG pide que la publicidad identifique al PSAV registrado): lo define el abogado. No agregarlo por cuenta propia.

## 3. Propuesta a medios (`/medios/CODIGO`)

En `apps/web/src/i18n/*.ts` (prefijo `medios.`) y `apps/web/src/medios.tsx`:

| Clave | Hoy | Nuevo |
| --- | --- | --- |
| `medios.w-2` | «El sitio nunca tiene los fondos: salen de la billetera de quien regala y terminan en la de quien recibe. No KYC. No Travel Rule.» | «El sitio nunca tiene los fondos: salen de la billetera de quien regala y terminan en la de quien recibe. No pedimos documentos porque no custodiamos nada.» |
| `medios.p-3` | «Que aclares que es una colaboración.» | «Que aclares que esta colaboración es porque te parece un producto que vale la pena comentar.» |
| `medios.p-4` (nueva) | — | «Que no prometas precio ni rendimiento. Es un regalo, no una inversión.» |

- `medios.tsx` hoy recorre `p-1`, `p-2`, `p-3`: sumar `p-4`.
- Reemplaza la decisión del 6/12 («No KYC. No Travel Rule.: se deja»). Anotarlo en `docs/handoff/2026-12-06/propuesta-medios.md`.
- `medios.e-2` («(colaboración)») no cambia.
- La fila «Sin KYC» de `/comparativa` no cambia.

## Idiomas

Los textos de arriba son castellano con vos. Tú, pt, en e it los traduce Code, como el 6/12.

## Pruebas

- `apps/web/test/vender.test.ts`: los cuatro casos de la tabla del punto 1 muestran el aviso; la franja y «¿No tenés bitcoin?» no.
- `apps/api/test/exchanges.test.ts`: exchange activo con `AR` y sin convenio → la respuesta pública no incluye `AR`; con convenio, sí. Marcar el convenio pide passkey y queda en el registro.
- Web: el texto «Si operás en Argentina» aparece solo con `AR` elegido.

## Para el tablero de QA (cuando se publique)

- r15 (exchange): abrir un regalo armado por el link de un exchange con plus y mirar «Vendelos» en los dos casos (Sí y No): debajo del botón se lee «{Exchange} apoya a Regalale Bitcoin.».
- r15: en la cuenta del exchange, elegir Argentina entre los países y ver el texto del convenio; quitarla y ver que desaparece.
- r15: con un exchange activo sin convenio, entrar por su link desde Argentina y ver la web normal, sin su marca.
- r16 (admin): marcar el convenio de un exchange y ver que pasa a mostrarse en Argentina.
- r1 (visitante): en `/medios/CODIGO`, «Qué te pido» tiene cuatro puntos y «Autocustodia de punta a punta» ya no menciona KYC ni Travel Rule.

## Pendiente fuera del código

- Abogado, en la ampliación del dictamen: si «apoya a Regalale Bitcoin» más la línea de la política alcanza como aviso de espacio pago; convenio modelo de referenciamiento y quién lo informa; si recomendar exchanges inscriptos requiere algo más (arts. 33 a 35 de la RG 1172/2026).
- Sigue pendiente de antes: Términos y Condiciones publicados y leyenda de no inscripción en el pie, antes de aprobar el primer exchange.

## Notas de la integración (Code, 7/12/2026)

- Aviso: `ex.vender.apoya` («{Exchange} apoya a Regalale Bitcoin.»; con tú, «Regálale»). La nota
  debajo del botón la arma `sellNoteKeys` (`apps/web/src/exchange.ts`): con «Sí», la de la
  recomendación y después el apoyo; con «No» e «invitado», solo el apoyo. La vista previa del panel
  usa el mismo componente, así que muestra lo mismo. La franja y «¿No tenés bitcoin?» no cambian.
- Convenio: `exchanges.convenio_ar` (migración 057). Acción del admin `convenio` (passkey,
  `registro_admin`). `GET /api/exchanges/:slug` saca `AR` de los países mientras falte; como la web
  decide por esos países, vale para la franja, «¿No tenés bitcoin?» y «Vendelos». La cuenta del
  exchange recibe `convenioAr`. El mail de pedido de activación dice si incluye Argentina.
- En inglés, portugués e italiano el texto del convenio aclara qué es la CNV («el regulador del
  mercado de valores de Argentina»).
