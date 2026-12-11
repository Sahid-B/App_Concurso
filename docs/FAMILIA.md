# Familia, cuidadores y cuidados

El módulo `server/family.mjs` amplía SQLite mediante tablas idempotentes `family_members` y `care_history`. El integrador lo instala después de preparar sesiones y mascotas, antes del manejador de rutas no encontradas. No necesita dependencias nuevas ni servicios externos.

## Permisos

| Rol de API | Nombre recomendado en pantalla | Lectura de mascota y cuidados | Registrar cuidados y gestionar recordatorios | Chat del caso | Editar ficha, eliminarla o gestionar accesos |
| --- | --- | --- | --- | --- | --- |
| `owner` | Propietario | Sí | Sí | Sí | Sí |
| `viewer` | Solo lectura | Sí | No | No | No |
| `editor` | Colaborador de cuidados | Sí | Sí | Sí | No |
| `caregiver` | Cuidador temporal | Sí, mientras esté vigente | Sí, mientras esté vigente | Sí, mientras esté vigente | No |

`owner` es una respuesta del sistema; no puede concederse como rol familiar. El acceso se concede a una cuenta existente mediante su correo. No se envía una invitación por correo, SMS ni WhatsApp. La persona destinataria ve la mascota al consultar su apartado de familia.

El cuidador temporal necesita `expiresAt` como fecha y hora ISO 8601 con zona horaria, posterior al momento actual y a un máximo de 30 días. Los otros roles pueden incluir una expiración con esos mismos límites. Se normaliza a UTC. No se acepta un acceso temporal sin fecha ni se depende de que la interfaz o un trabajo programado lo cierre.

`accessPet(petId,userId,capability)` devuelve la fila de la mascota autorizada o `null`. Las capacidades válidas son `read`, `care` y `chat`; una capacidad desconocida deniega el acceso. En cada lectura y escritura se comprueba la existencia del permiso, su rol, `revoked_at` y el vencimiento contra el reloj del servidor. Un registro de cuidador sin vencimiento o con fecha inválida se deniega por defecto. El módulo de mensajería debe volver a consultar esta función durante las conexiones activas para aplicar también las revocaciones y vencimientos al chat.

## Contrato HTTP

Todas las rutas parten de `/api`, requieren la sesión existente y conservan el formato de error `{error: "mensaje"}`. Una mascota inaccesible devuelve 404 sin revelar si pertenece a otra familia.

| Método y ruta | Entrada | Respuesta |
| --- | --- | --- |
| `GET /family/pets` | — | Array de `{pet,role,expiresAt,owner}`; incluye propias y compartidas vigentes. |
| `GET /pets/:id/members` | Solo propietario. | Array de `{id,userId,name,role,expiresAt,revokedAt}`; conserva también accesos revocados para revisión. |
| `POST /pets/:id/members` | Solo propietario. `{email,role,expiresAt?}`. | Miembro creado (201) o actualizado/reactivado (200). |
| `DELETE /pets/:id/members/:memberId` | Solo propietario. | `{ok:true}`. Revoca sin borrar el registro. |
| `GET /pets/:id/care` | Permiso `read`. | `{history,reminders}`. |
| `POST /pets/:id/care` | Permiso `care`. `{title,note?,occurredAt?}`. | Entrada del historial (201). |
| `POST /pets/:id/care/reminders` | Permiso `care`. `{title,kind,date}`. | Recordatorio (201), inicialmente `done:false`. |
| `PATCH /pets/:id/care/reminders/:reminderId` | Permiso `care`. `{done:boolean}`. | Recordatorio actualizado y evento de historial si cambió su estado. |

`expiresAt` y `revokedAt` son `null` cuando no existen. Las identidades de miembros contienen nombre e ID, sin correo ni credenciales. Una mascota admite hasta 20 registros de acceso sin revocar; los accesos existentes pueden modificarse o reactivarse. Una persona no puede añadirse a sí misma como familiar de su propia mascota.

La ficha propia conserva su proyección privada. La compartida tiene los campos de `Pet`, pero `privateNotes` y `microchip` están vacíos; `contactPhone` solo se entrega con `showPhone`. Se construye una proyección explícita para evitar que futuros campos privados se filtren al añadirlos a la ficha. El historial de cuidados es información compartida entre los miembros vigentes; las notas privadas de la ficha permanecen exclusivas del propietario.

## Persistencia e historial

El historial devuelve hasta las 200 entradas más recientes, ordenadas por fecha de realización y creación. Cada entrada contiene `{id,petId,actorId,actorName,action,title,note,occurredAt,createdAt}`. `action` vale `care`, `reminder-created`, `reminder-completed`, `reminder-reopened` o `reminder-deleted`. Las fechas de cuidados no pueden estar en el futuro. Las notas de cuidados son texto limitado a 1.000 caracteres, sin HTML ejecutable por el servidor.

Los recordatorios usan la tabla original `reminders`: su `owner_id` siempre corresponde al propietario de la mascota, aunque los cree un familiar. Así permanecen visibles en el dashboard existente y no se convierten en datos de la cuenta del cuidador. Las operaciones siempre restringen tanto el ID del recordatorio como el ID de mascota; conocer uno no concede acceso al otro.

La creación o actualización del estado y su evento de historial se guardan en una única transacción. Repetir `done:true` cuando ya está realizado no duplica el historial. El módulo devuelve también `recordReminderChange(petId,actorId,title,note = '',action = 'reminder-completed')`, que permite al integrador auditar las rutas anteriores de recordatorios; en esas rutas el llamador debe incluirlo en la transacción correspondiente y evitar registrar un cambio de estado que no ocurrió. Los tipos de cuidado son los ya existentes: `Cita veterinaria`, `Vacunación indicada`, `Cuidado diario` y `Otro`. Las fechas de recordatorio usan `YYYY-MM-DD` y se validan contra el calendario. Se admiten hasta 200 recordatorios por mascota. Son recordatorios dentro de la aplicación, sin promesa de notificaciones externas ni prescripciones veterinarias.

La revocación no elimina el historial registrado mientras había permiso. El propietario y los otros miembros vigentes pueden seguir consultándolo. Eliminar la mascota borra sus accesos e historial por claves foráneas; eliminar una cuenta deja el actor del historial como `Cuenta eliminada`.

## Verificación

`tests/family.test.mjs` comprueba separación entre propietario, lector y editor; proyección sin secretos; vencimientos inválidos; vencimiento forzado directamente en SQLite; revocación inmediata y aislamiento entre mascotas; autoría de cuidados; cambio de estado del recordatorio sin duplicar bitácora; y conservación tras reiniciar una base temporal. No utiliza las cuentas ni la base de desarrollo.
