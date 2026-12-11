# Estado de integración — 11 de diciembre de 2026

## Referencia y coordinación

La base inicial `9622726` ya está en `main`. En Live Share se utiliza una sola carpeta: el integrador maneja Git e instalaciones. Claude conserva la propiedad de las pantallas y Said la del servidor y sus pruebas. Los cambios de esta entrega de integración se limitan a contratos, cliente HTTP, configuración, scripts y documentación.

## Contrato disponible para ambos equipos

- `src/types.ts`: se añaden tipos de entrada sin cambiar las respuestas existentes.
- `src/api.ts`: se conserva `api<T>(path, method, body)` y se añade `huellaApi`, que agrupa las operaciones con tipos de entrada y salida.
- `ApiError` mantiene `message` y añade `status`: 401 significa falta de sesión; 0 significa que no se pudo conectar. No convertir todos los errores de sesión en una nueva demo.
- La separación `Pet` / `PublicPet`, los nombres de las rutas y los campos de consentimiento no cambian.
- `PORT` configura la API y el destino del proxy; `WEB_PORT` configura Vite.

## Verificación de integración

Se ejecutó `npm run check`: ocho pruebas de API aprobadas, TypeScript y Vite compilados, y ensayo HTTP completo aprobado. El ensayo comprobó dos cuentas separadas, visitante público, avistamiento privado, recordatorio completado, regreso a casa, revocación de QR y conservación de datos después de reiniciar SQLite. Los datos se crearon en un directorio temporal; la base de desarrollo no se modificó.

`npm run doctor` validó Node y configuración básica. Sus direcciones de red son candidatas: todavía se necesita comprobar desde el teléfono cuál es accesible. No se declara verificada la cámara, la geolocalización, el diseño móvil ni una publicación externa.

## Siguiente entrega de Said y Codex

1. Resuelto en la integración del aviso: `contactPhone` exige entre 7 y 15 dígitos después de limpiar formato. Se admiten números internacionales con `+` y formato con espacios, paréntesis o guiones; una prueba rechaza un teléfono compuesto solo por signos.
2. Preparar manejo de errores de inicio y configuración de producción: SQLite, puerto ocupado, URL y cookies detrás del alojamiento elegido.
3. Mantener el contrato estable. Entregar cambios en `server/` y `tests/` con comprobaciones reproducibles.

## Revisión para Claude con emil-design-eng

Estos son criterios de revisión de código y tareas de interfaz, no cambios realizados por el integrador ni una auditoría visual terminada.

| Before | After | Why |
| --- | --- | --- |
| El inicio captura cualquier fallo de `/session` y abre una demo. | Abrir demo solo ante `ApiError.status === 401`; mostrar error y reintento para fallos de conexión o servidor. | Evita ocultar una caída del servicio y crear cuentas de prueba por un error ajeno a la sesión. |
| El QR de la base inicial solo se abría o copiaba. | Completar y comprobar descarga de QR, foco de diálogo y estados de error. | La placa debe poder salir del navegador y el usuario debe saber si la descarga terminó. |
| `button:active` también aplica una escala al activarlo por teclado. | Limitar el movimiento de presión al modo de puntero; conservar foco y respuesta instantánea con teclado. | La habilidad pide que las acciones iniciadas por teclado no añadan movimiento. |
| El flujo completo de alta, edición y extravío no estaba cerrado en la primera base. | Completar los formularios sobre los contratos publicados y recuperar datos tras recargar. | La continuidad del recorrido importa más que añadir decoración. |

Para movimiento ocasional: aplicar la habilidad `animate`, la curva y tiempos existentes, transiciones de `transform` y `opacity`, alternativa de movimiento reducido y hover limitado a dispositivos compatibles. No se necesita instalar otra librería de movimiento.

## Qué sigue en integración

Recibir las entregas, comprobar el recorrido de `docs/DEMO.md` en dos sesiones reales y verificar el QR desde otro dispositivo. Integrar solo archivos acordados. No afirmar que el prototipo está listo para usuarios reales hasta completar recuperación de cuenta, alojamiento, consentimiento y operación definidos por el equipo.

## Contacto autorizado y aviso de pérdida

Por solicitud directa del usuario, el integrador completó este recorrido entre interfaz, contrato y servidor sobre las entregas ya incorporadas. Se añadió `lostDate`, con valor vacío para registros antiguos, y `PATCH /pets/:id/lost-notice`. La operación modifica solo el aviso y conserva los permisos y los demás datos de la mascota.

| Función | Estado y comportamiento |
| --- | --- |
| 4. Contacto autorizado en ficha pública | Cubierto. El servidor excluye el teléfono sin permiso y la ficha ofrece llamada y WhatsApp solo cuando recibe ese teléfono. La prueba cubre autorización y revocación. |
| 5. Activar aviso de pérdida | Cubierto. Cada tarjeta abre el formulario de fecha, sector, referencia y consentimiento de comunidad. También se incluyen esos datos al registrar una mascota perdida. Se puede corregir el aviso y confirmar el regreso a casa, retirando publicación, fecha y referencia sin cambiar el QR. |

Comprobación: diez pruebas de API, compilación y ensayo HTTP con persistencia de la fecha tras reiniciar. El recorrido de navegador se verificó con datos ficticios en memoria: activar sin publicar, autorizar comunidad, abrir ficha pública con fecha y teléfono oculto y confirmar regreso a casa. Queda pendiente comprobarlo en un teléfono físico. No se enviaron avisos externos.

Se incorporó `800e69b` de Sahid-B: corrige únicamente la puntuación del README y no modifica funciones. Los cambios simultáneos del afiche y otras mejoras de interfaz se conservan como trabajo de su autor, fuera del commit de este aviso.
