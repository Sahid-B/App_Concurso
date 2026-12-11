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

1. Endurecer `contactPhone`: el validador de la base acepta siete signos de puntuación sin dígitos. Validar longitud de dígitos después de limpiar formato y añadir un caso que reproduzca el fallo. Acordar si se admiten números internacionales y documentar el formato para Claude.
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
