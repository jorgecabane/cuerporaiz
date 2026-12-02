# Planes mensuales/trimestrales, topes por período y etiqueta de modalidad

**Estado:** diseño y catálogo de pruebas aprobados (2026-11-30).
**Pieza 1 de 4:** planes y switch. Las siguientes son clase de prueba configurable, rediseño de /horarios y MCP admin.

## Objetivo

Cuerpo Raíz lanza hoy precios nuevos y planes trimestrales. El alumno elige entre Mensual y Trimestral en la tienda. Un trimestral de "12 clases/mes" permite como máximo 12 clases por mes durante 3 meses, y congelar el plan no le hace perder ni clases ni tiempo.

## Decisiones (del usuario)

| Tema | Decisión |
|---|---|
| Precios de los planes que siguen | Se edita el precio en el mismo plan; no se crean planes nuevos |
| "6 Clases al Mes" | Se archiva; los alumnos activos lo usan hasta su vencimiento |
| Cupo del trimestral | 3× clases en total **y** máximo N por mes |
| Qué es un "mes" | Ventanas desde la fecha de compra (15 ene → 14 feb, …) |
| Freeze | El mes en que se congela se alarga por los días congelados; los siguientes se corren |
| Topes día/semana | Se empiezan a aplicar, con la misma lógica que el mensual |
| Switch | Simple: filtra por período y muestra vigencia y tope; no muestra ahorro |
| Planes de 1 clase | Van en una sección aparte, "Sin compromiso", fuera del switch |
| "En vivo" / "Presencial" | Configurable por centro con una lista: Presencial · Online · Presencial y online · En vivo |

## Modelo

- `Plan.maxReservationsPerMonth Int?`: nuevo, null = sin tope.
- `UserPlanFreeze { id, userPlanId, frozenAt, unfrozenAt? }`: nuevo, historial de freezes. Lo escriben los tres caminos de freeze/unfreeze: el endpoint admin, el webhook de suscripción y el cron `plan-unfreeze`. No hay backfill: ningún plan con tope mensual existe antes de este cambio.
- `Center.liveModalityLabel` (enum `PRESENTIAL | ONLINE | HYBRID | LIVE`, default `LIVE`). Para cuerporaiz se setea `PRESENTIAL`.

## Regla de topes (dominio puro, `lib/domain/plan-limits.ts`)

**Qué se cuenta:** las reservas del **mismo UserPlan** con estado CONFIRMED, ATTENDED, NO_SHOW o LATE_CANCELLED; CANCELLED no cuenta. Es la misma regla que `classesUsed`. Cada reserva se ubica por el `startsAt` de **su clase**, no por la fecha en que se reservó.

**Ventanas:**
- **Día:** día civil en la TZ del centro.
- **Semana:** lunes a domingo, en la TZ del centro.
- **Mes:** "tiempo activo" desde `validFrom`.
  - `t_activo(X) = X − (tiempo congelado antes de X)`, donde un freeze abierto cuenta hasta X.
  - Mes k = `[validFrom + k meses, validFrom + (k+1) meses)` medido en `t_activo`, con la misma aritmética que la vigencia. `computeValidUntil` ahora usa `addValidityPeriod`, en UTC, con el desborde de JS: 31 ene + 1 mes = 3 mar.
  - Consecuencia: el mes del freeze dura lo que duró el freeze de más, y los siguientes se corren. El vencimiento ya se corre hoy (`validUntilAfterFreeze`), así que siguen siendo 3 meses activos.

**Al reservar:**
1. Al seleccionar el plan, se descarta cualquier plan del alumno que tenga algún tope alcanzado para esa clase.
2. Si no queda ninguno, el error es `PLAN_LIMIT_REACHED` con un mensaje en el que el tope se renueva, por ejemplo: "Ya usaste tus 12 clases de este mes del plan. Se renueva el 15 de febrero." (fecha en la TZ del centro).
3. Si el alumno tiene otro plan sin tope alcanzado, se usa ese sin preguntar; si hay más de uno, aplica la selección de siempre.

**Retroactividad:** no hay. Un freeze puede mover una reserva ya hecha a otro mes y dejarlo sobre el tope, pero solo se valida al reservar; nunca se cancela nada.

## Tienda

- **Switch:** usa el `validityPeriod` de los planes visibles que no son de 1 clase. Solo aparece si hay más de un período. Los planes sin período (vigencia en días, biblioteca) se ven siempre.
- **Por defecto:** el período más corto, Mensual.
- **Tarjeta:** muestra "Vigencia 1 mes / 3 meses" y "Máx. N por mes / por semana / por día".
- **Sección "Sin compromiso":** reúne todo plan con `maxReservations === 1`. Va abajo del switch y siempre está visible.
- **Badge del tipo LIVE:** usa la etiqueta del centro, en la tienda, en la lista de planes del admin y en el formulario de planes.
- **/horarios:** la barra lateral pasa a mostrar solo planes del período más corto. El rediseño completo es la pieza 3.

## Datos prod (después del deploy, con OK sobre el script exacto)

**Editar precio:**
- Ilimitado: 88.000 → 99.000
- 12 clases: 76.000 → 84.000
- 8 clases: 58.000 → 64.000
- 4 clases: 36.000 → 40.000

**Sin cambios:** Clase Suelta (12.000).

**Archivar:** 6 Clases al Mes.

**Crear** (LIVE, QUARTERLY, ONE_TIME):

| Plan | Precio | Clases en total | Tope por mes |
|---|---|---|---|
| Ilimitado (Trimestral) | 265.000 | ilimitado | — |
| 12 Clases al Mes (Trimestral) | 225.000 | 36 | 12 |
| 8 Clases al Mes (Trimestral) | 175.000 | 24 | 8 |
| 4 Clases al Mes (Trimestral) | 110.000 | 12 | 4 |

**Etiqueta:** `liveModalityLabel = PRESENTIAL`.

## Catálogo de pruebas (se escriben antes del código)

### Unit — ventanas (`plan-limits.test.ts`)

**Mes, sin freeze**
- M1: compra 15 ene 10:00 → la clase del 14 feb 23:00 cae en el mes 0 y la del 15 feb 10:00 en el mes 1.
- M2: compra 31 ene → el mes 1 empieza el 3 mar, igual que la vigencia mensual. Se mantiene el comportamiento actual de `validUntil`.
- M3: compra 15 dic → el mes 1 cruza de año (15 ene); el mes 2 va de 15 feb a 15 mar.
- M4: la clase justo en `validFrom` cae en el mes 0, y la del último ms del mes 0 también.
- M5: la ventana usa instantes UTC, así que un cambio de horario en Chile no corre los meses.

**Mes, con freeze**
- F1: compra 15 ene, freeze del 1 al 15 feb (14 d) → el mes 0 se alarga hasta el 28 feb y el mes 1 empieza el 1 mar.
- F2: un freeze en el mes 2 alarga solo el mes 2; los meses 0 y 1 no cambian.
- F3: dos freezes en meses distintos → cada uno alarga el suyo y todos los siguientes acumulan el corrimiento.
- F4: dos freezes en el mismo mes → ese mes se alarga por la suma.
- F5: con el freeze abierto (sigue congelado), una clase durante el freeze cae en el mes en que se congeló.
- F6: freeze y unfreeze el mismo día (0 d) → no corre nada.
- F7: un freeze que cruza el borde de un mes corre ese borde completo, así que no se pierde tiempo activo.
- F8: el vencimiento (`validUntilAfterFreeze`) y el fin del mes 2 coinciden siempre en un trimestral, con 0, 1 o 2 freezes. Este es el invariante de no perder tiempo.

**Día y semana**
- D1: la clase a las 23:30 en Chile cuenta en ese día y no en el día UTC siguiente.
- S1: el domingo 23:00 y el lunes 08:00 en Chile caen en semanas distintas.
- S2: una semana que cruza el cambio de mes o de año sigue siendo de lunes a domingo.

### Unit — conteo y decisión

- C1: CANCELLED no cuenta; CONFIRMED, ATTENDED, NO_SHOW y LATE_CANCELLED sí.
- C2: solo cuenta las reservas de ese UserPlan, no las de otro plan del mismo alumno.
- C3: la reserva cuenta según la fecha de la clase, no la de reserva: reservar hoy una clase del mes siguiente consume el tope del mes siguiente.
- C4: con el tope en 12 y 11 usadas, la 12ª se permite y la 13ª se rechaza.
- C5: sin topes (null), nunca se rechaza.
- C6: con varios topes, el primero que se alcanza rechaza y el mensaje nombra ese tope.
- C7: el mensaje lleva la fecha de renovación del tope correcto en la TZ del centro: mañana para el día, el lunes para la semana y el inicio del próximo mes activo para el mes.
- C8: si el próximo mes activo empieza después del vencimiento, el mensaje no promete una renovación ("Ya usaste las clases de este mes").
- C9: el tope total (`classesTotal`) se sigue aplicando igual. 36 usadas dan "plan agotado" aunque el mes tenga cupo.

### Integración — reserve-class (mocks de repos)

- R1: un solo plan con el tope alcanzado → `PLAN_LIMIT_REACHED` con el mensaje; no se crea la reserva ni se incrementa `classesUsed`.
- R2: el plan A tiene el tope alcanzado y el B está libre → se reserva con B sin pedir selección.
- R3: hay dos planes libres y uno con tope → la selección ofrece solo los libres.
- R4: el alumno elige explícitamente (`userPlanId`) un plan con el tope alcanzado → `PLAN_LIMIT_REACHED`, no `PLAN_NOT_VALID`.
- R5: re-reservar una clase cancelada a tiempo cuenta como una reserva nueva para el tope.
- R6: el admin que reserva por un alumno (`onBehalfOfStudent`) respeta el tope, con un mensaje en tercera persona.
- R7: las reservas de prueba (trial) no pasan por topes de plan.
- W1: subir desde la lista de espera también respeta el tope. Comparte con reservar el helper `findUsableLivePlans`.

### Integración — freeze history

- H1: el freeze del admin crea una fila con `frozenAt`; el unfreeze la cierra con `unfrozenAt`.
- H2: el cron `plan-unfreeze` cierra la fila abierta.
- H3: el webhook de suscripción (PAUSED → AUTHORIZED) abre y cierra filas.
- H4: el unfreeze sin una fila abierta (planes congelados antes del deploy) no falla.

### Tienda (unit de helpers)

- T1: el agrupamiento por período ignora los planes de 1 clase y los planes sin período.
- T2: con un solo período no hay switch.
- T3: los planes de 1 clase van a "Sin compromiso".
- T4: la etiqueta de la modalidad sale del centro, con LIVE como default.

### E2E (Playwright, centro e2e-test)

- E1: compra o asignación de un trimestral con tope 2 por mes → reserva 2 clases del mes y la 3ª muestra el mensaje del tope.
- E2: la 3ª reserva en una clase del mes siguiente sí se permite.
- E3: la tienda con mensuales y trimestrales tiene un switch que cambia las tarjetas; "Sin compromiso" queda visible en ambos.
- E4: el admin cambia la modalidad a Presencial en Configuración y la tienda muestra "Presencial".
- E5: el panel de planes permite guardar "Máx. por mes", y se ve en la tarjeta de la tienda.
- E6: regresión: los specs actuales de reservas, freeze y tienda pasan sin cambios.

## Decisiones tomadas durante la implementación

- **El tope también aplica a la lista de espera** (`promote-from-waitlist`). Si no, la lista de espera servía para saltárselo.
- **Formulario de planes:** al editar, un tope vacío ahora se borra. Antes, `?? undefined` impedía quitarlo, y como ahora los topes se aplican, el admin tiene que poder sacarlos.
- **Vigencia en UTC:** `computeValidUntil` ahora suma meses en UTC. Es idéntico en Vercel, que corre en UTC, y garantiza el invariante F8.

## Fuera de alcance

- Mostrar el ahorro del trimestral, porque se eligió el switch simple.
- Validar topes retroactivamente.
- La clase de prueba pagada, que es la pieza 2.
