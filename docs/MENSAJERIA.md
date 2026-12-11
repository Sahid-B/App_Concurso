# Mensajería privada y bitácora de casos

El módulo `server/messaging.mjs` se monta desde `createApp` antes de servir la aplicación. Comparte sesión, comprobación de propietario, límites y SQLite con el servidor principal. `installMessaging` devuelve `close()` y `recordCaseEvent(petId,actorId,kind,note)`; el integrador registra activaciones, cierres y nuevos avistamientos mediante esa función.

## Contrato HTTP

Todos los endpoints requieren sesión. Los cuerpos y las respuestas usan JSON; los errores conservan `{error}`.

| Método y ruta bajo `/api` | Entrada y resultado |
| --- | --- |
| `GET /conversations` | Lista de conversaciones a las que la cuenta tiene acceso vigente. |
| `POST /conversations` | `{petId,title}` crea un grupo de la mascota; solo su dueño. Alternativamente `{foundReportId,title}` inicia coordinación privada sobre un encontrado sin QR. Se proporciona exactamente uno de los dos identificadores. |
| `GET /conversations/:id` | `{conversation,participants,messages}`. Hasta los últimos 200 mensajes, ordenados de antiguo a reciente. |
| `POST /conversations/:id/messages` | `{body}` entre 1 y 2000 caracteres; devuelve el mensaje persistido. |
| `POST /conversations/:id/participants` | `{email}` de una cuenta existente; solo quien administra el grupo puede invitar. No se envía correo externo. |
| `DELETE /conversations/:id/participants/:userId` | El administrador retira la participación explícita; se comprueban de inmediato los canales abiertos. |
| `GET /conversations/:id/events` | SSE con eventos `ready`, `message` y `access-revoked`. |
| `GET /blocks` | Bloqueos realizados por la propia cuenta: `[{userId,name,createdAt}]`. |
| `POST /blocks` | `{userId}` bloquea otra cuenta y comprueba canales abiertos. |
| `DELETE /blocks/:userId` | Revoca el bloqueo realizado por la cuenta actual. |
| `POST /conversations/:id/report` | `{reason}` de 5 a 600 caracteres; devuelve `{id,status:"pending",createdAt,message}`. |
| `PATCH /reports/:id/review` | Solo el dueño de la mascota; `{status:"new"\|"reviewing"\|"confirmed"\|"dismissed"}` devuelve `{reportId,status,updatedAt}`. |
| `GET /pets/:id/timeline` | `{events,reviews}` privado del caso. Dueño o acceso familiar con capacidad `chat`. |
| `POST /pets/:id/timeline` | `{note}` de 3 a 600 caracteres, conserva autor y fecha. |

Una conversación tiene `{id,petId,foundReportId,ownerId,title,createdAt}`. Para grupos por mascota, `foundReportId` es `null`; para encontrados, `petId` es `null`. Un participante entrega `{id,name,role:"owner"|"participant"|"family"}`. Un mensaje entrega `{id,conversationId,senderId,senderName,body,createdAt}`. El contenido es texto; la interfaz debe representarlo como texto, sin interpretar HTML.

La bitácora devuelve eventos `{id,kind,note,actorName,createdAt}` y revisiones `{reportId,status,updatedAt}`. Cada cambio de estado de un avistamiento añade un evento, conservando los cambios anteriores. Los avistamientos sin estado explícito se interpretan como `reviewing` cuando `seen` es verdadero y `new` en caso contrario. La operación original de marcar como leído sigue disponible y no sobrescribe una revisión explícita.

## Participantes, familia y encontrados

El dueño de la mascota crea y administra sus grupos. Una cuenta invitada tiene acceso al grupo concreto, sin recibir acceso a la ficha privada de la mascota. Solo se muestran nombres e identificadores de participantes; no sus correos, contraseñas, notas privadas ni microchip.

Un editor familiar o cuidador temporal entra por `accessPet(petId,userId,'chat')` en cada solicitud. No se convierte automáticamente en participante permanente. Al revocar o vencer ese acceso, pierde chat y bitácora. Una invitación explícita independiente, hecha por el dueño, concede acceso al grupo concreto hasta que se retire esa invitación; revocar familia y retirar invitaciones son operaciones separadas.

Para iniciar chat de un encontrado sin QR, el servidor obtiene `author_id` del reporte. El autor siempre puede crear el grupo; otra cuenta necesita que el reporte siga abierto y tenga autorización comunitaria. Se añade al solicitante como participante y el autor administra el grupo. Repetir el inicio reutiliza una conversación existente del solicitante. La lista pública de encontrados no publica contactos ni identidad del autor. Tras resolver o retirar un aviso, no se abren nuevas conversaciones desde cuentas externas; sus participantes actuales conservan la coordinación privada.

## Bloqueo y reportes

El bloqueo es bidireccional para interactuar: se deniega el acceso completo a un grupo cuando entre sus participantes explícitos/administrador y quien intenta entrar existe un bloqueo en cualquier dirección. También se omiten mensajes de autores bloqueados, incluidos familiares que entraron por permisos vigentes. No se puede invitar a un participante si tiene un bloqueo con otro integrante explícito. El bloqueo no borra el historial.

En grupos compartidos, un bloqueo puede dejar el grupo indisponible para las dos cuentas involucradas. El administrador conserva la posibilidad de retirar participantes para separar la coordinación. Cada usuario solo puede consultar o revocar los bloqueos que él mismo creó. Se puede reportar un grupo del que se forma parte incluso después de bloquear, sin volver a entregar su historial.

Los reportes se guardan con estado `pending` en SQLite. No existe todavía una consola de moderación ni atención inmediata o revisión automática. Un reporte no afirma que su contenido se haya investigado.

## Tiempo real y persistencia

SSE entrega el mensaje después de guardarlo en SQLite. Cada emisión y una comprobación cada dos segundos vuelven a validar sesión y acceso; la eliminación de un participante o un bloqueo dispara la comprobación inmediatamente. La pérdida de permisos cierra el canal con `access-revoked`. Al reconectar, la interfaz debe volver a consultar el historial y combinar mensajes por ID para evitar duplicados. No se implementa repetición de eventos con `Last-Event-ID`.

El servidor admite hasta cinco conexiones SSE por cuenta, cinco grupos por mascota, veinte conversaciones por reporte encontrado y veinte invitados por grupo. Las escrituras e inicios de canal tienen límites de frecuencia. Se conservan mensajes, participantes, bloqueos, reportes, revisiones y bitácora en tablas con claves foráneas. La migración de la primera tabla de desarrollo conserva grupos y mensajes al permitir conversaciones de encontrados sin QR.

La emisión en vivo opera dentro de una sola instancia Node. El almacenamiento persiste al reiniciar, pero varias instancias necesitarían un canal de eventos compartido. El chat no tiene cifrado de extremo a extremo. Para uso fuera de la red local se necesita HTTPS y la configuración de sesión del alojamiento. No se envían mensajes por WhatsApp, correo ni SMS.

## Comprobación

`node --test tests/messaging.test.mjs` comprueba HTTP y SSE reales: aislamiento entre cuentas/grupos, revocación de participantes, vencimiento de sesión, vencimiento familiar, bloqueo/desbloqueo, reportes privados, historial de revisión, coordinación de encontrados con consentimiento, persistencia tras reiniciar y migración de la primera tabla sin perder mensajes. La comprobación completa de integración es `npm run check` y corresponde al integrador al combinar todas las entregas.
