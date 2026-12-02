# Clase de prueba gratis o pagada

**Estado:** aprobado (2026-12-01).
**Pieza 2 de 4:** el pedido de Trini es que la prueba cueste $5.000.

## Objetivo

El admin decide en Configuración si la clase de prueba es **gratis** (como hoy) o **con precio**. Con precio, quien viene por primera vez la compra como un plan de 1 clase, la ve en "Sin compromiso" junto a Clase Suelta y la usa en una clase que acepte prueba.

## Decisiones (del usuario)

| Tema | Decisión |
|---|---|
| Dónde se configura | Configuración: "Precio de la clase de prueba" (0 = gratis) |
| Quién puede tomarla (gratis o pagada) | Solo quien **nunca** tuvo un plan ni una reserva en el centro, y no está marcado como cliente migrado |
| En qué clases | Solo en clases que "aceptan clase de prueba", usando los cupos de prueba |
| Plazo para usarla | 30 días desde la compra |
| Cancelación e inasistencia | Igual que una clase de un plan: si cancela a tiempo se le devuelve; si cancela tarde o no asiste, la pierde |
| Dónde se ve | Tienda y /horarios, en "Sin compromiso" (es un plan de 1 clase) |

## Cambios de comportamiento a revisar (afectan a la prueba gratis de hoy)

1. **Elegibilidad más estricta.** Hoy puede tomar la prueba gratis quien tuvo planes vencidos o reservas anteriores, siempre que no la haya usado. Ahora solo puede quien nunca tuvo un plan ni una reserva en el centro.
2. **Los cupos de prueba empiezan a respetarse.** `trialCapacity` se guarda en la clase pero hoy no se aplica, así que las pruebas llenan hasta el cupo total. Ahora, si la clase tiene cupo de prueba, no se aceptan más pruebas que ese número. Si el cupo de prueba está vacío, se mantiene lo de hoy: sin límite propio.

## Modelo

- `Plan.isTrial Boolean @default(false)`: marca el plan "Clase de prueba" que el sistema administra. No se crea un campo nuevo en Center: el modo pagado es "existe un plan de prueba no archivado", y su precio es el precio del plan. Así no hay dos fuentes de verdad.
- **Al guardar Configuración con precio > 0:**
  - Si ya hay un plan de prueba (aunque esté archivado), se actualiza el monto y se desarchiva.
  - Si no hay, se crea uno: "Clase de prueba", LIVE, 1 clase, `validityDays` 30, pago único, `isTrial`. Descripción: "Tu primera clase, para conocer el espacio y la práctica antes de elegir tu plan."
- **Al guardar con precio 0:** se archiva el plan de prueba y se vuelve al modo gratis.

## Reglas

**`isFirstTimer(userId, centerId)`**, nueva en application:
- `allowTrialClassPerPerson` está activo;
- no es cliente migrado;
- tiene 0 UserPlan en el centro;
- tiene 0 reservas en el centro, en cualquier estado.

Esta regla reemplaza la elegibilidad de la prueba gratis (`isUserTrialEligible`, `canShowTrialCta`).

**Compra:** `createPendingOrderForPlan` rechaza un plan `isTrial` si el usuario no es `isFirstTimer`, con el mensaje "La clase de prueba es solo para tu primera vez en el centro." Así queda protegida tanto la compra por MercadoPago como por transferencia.

**Reservar con el plan de prueba:**
- `findUsableLivePlans` solo considera el plan de prueba si la clase acepta prueba. En otra clase el plan no sirve, y el mensaje explica "Tu clase de prueba es para las clases marcadas como 'clase de prueba'".
- La reserva queda con `isTrial: true` y el `userPlanId` del plan de prueba. Así descuenta su clase, cuenta como "prueba usada" y dispara los correos de prueba.

**Cupo de prueba**, gratis o pagada: si `liveClass.trialCapacity != null` y las reservas de prueba confirmadas son ≥ ese cupo, se rechaza con `TRIAL_FULL`: "Ya no quedan cupos de prueba en esta clase."

**Modo gratis:** funciona como hoy (reserva con `isTrial` sin plan), con la elegibilidad nueva y el cupo de prueba. En modo pagado ya no se ofrece la prueba gratis.

## Tienda, /horarios y textos

- **Tienda (con login):** el plan de prueba solo aparece si el usuario es `isFirstTimer`. Va en "Sin compromiso".
- **/horarios (público, ISR):** el plan de prueba aparece en "Sin compromiso" con la nota "Solo para tu primera vez". "Comprar" pasa por login. Si al entrar ya no le corresponde, la tienda no lo muestra.
- **Home y barra lateral (`toLivePlans`):** excluyen el plan de prueba.
- **Regla de copy (usuario):** en modo pagado ningún texto dice "gratis" ni "sin costo"; todos dicen "Clase de prueba" con su precio.
- **Textos "gratis" / "sin costo":** con precio, muestran "Clase de prueba ($5.000)" y llevan a comprarla (`/panel/tienda?plan=<id>`). Sin precio, quedan como hoy. Lugares:
  - `ReservasPanel.tsx:257,318`
  - `app/panel/page.tsx:173`
  - `AgendaSection.tsx:356`
  - `FirstClassSection` (CTA)
  - `EditClientForm.tsx:163`

  Se resuelve una sola vez por request (`getTrialOffer(centerId) → { price: number | null, planId }`) y se pasa como prop.

## Catálogo de pruebas (se escriben antes del código)

**Elegibilidad (unit, `isFirstTimer`)**
- P1: usuario nuevo → elegible.
- P2: con un UserPlan, aunque esté vencido → no elegible.
- P3: con una reserva en cualquier estado, incluida CANCELLED → no elegible.
- P4: cliente migrado → no elegible.
- P5: `allowTrialClassPerPerson` apagado → no elegible.

**Configuración (unit del caso de uso)**
- C1: precio 5000 sin plan de prueba → crea uno con 1 clase, 30 días e `isTrial`.
- C2: precio 7000 con el plan archivado → lo desarchiva y actualiza el monto, sin crear un segundo plan.
- C3: precio 0 → lo archiva.
- C4: un precio negativo o no entero → error de validación.

**Compra**
- K1: quien no es `isFirstTimer` compra el plan de prueba → rechazado, sin crear la orden.
- K2: quien es `isFirstTimer` → se crea la orden. Activarla da un UserPlan de 1 clase con 30 días.

**Reserva**
- R1: con el plan de prueba en una clase que acepta prueba → reserva con `isTrial` y `userPlanId`, y descuenta 1.
- R2: con el plan de prueba en una clase que no acepta prueba → rechazo con mensaje claro, sin consumir.
- R3: con el plan de prueba y además otro plan → en una clase sin prueba usa el otro; en una clase con prueba se mantiene la selección de siempre.
- R4: cancelar a tiempo la reserva de prueba pagada → devuelve la clase, igual que un plan.
- R5: cupo de prueba 2 con 2 pruebas confirmadas → `TRIAL_FULL`, tanto gratis como pagada.
- R6: cupo de prueba vacío (null) → sin límite propio, como hoy.
- R7: en modo pagado, alguien sin plan intenta la prueba gratis → no se ofrece ni se acepta.

**Tienda (unit de helpers)**
- T1: el plan de prueba se filtra para no elegibles y se muestra para elegibles.
- T2: `toLivePlans` lo excluye.

**E2E**
- E1: el admin pone un precio en Configuración → aparece "Clase de prueba $5.000" en "Sin compromiso" de /horarios.
- E2: un alumno nuevo lo ve en la tienda; un alumno con historial no lo ve.
- E3: el admin vuelve a 0 → desaparece y vuelve "Clase de prueba gratis" en Reservas.
- E4: regresión: los specs actuales de prueba gratis siguen pasando, ajustados a la regla nueva si alguno dependía de planes vencidos.

## Fuera de alcance

- Cambiar los correos de confirmación de prueba, que ya funcionan con `isTrial`.
- Una prueba por disciplina: sigue siendo una por centro.
