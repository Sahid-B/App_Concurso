# Guion de demostración de Huella SD

## Preparación del equipo

1. El integrador ejecuta `npm ci` si cambiaron las dependencias. Solo una persona instala en Live Share.
2. Ejecutar `npm run doctor`; confirmar versión de Node y puertos.
3. Ejecutar una sola instancia de `npm run dev` y abrir la dirección Local que imprime Vite.
4. Tener una sesión para la familia y otra ventana privada para quien encuentra la mascota. Si se usa teléfono, abrir primero la dirección accesible de la PC en la misma red y generar el QR desde ella. `localhost` en el teléfono apunta al propio teléfono.
5. Usar exclusivamente datos ficticios y mantener visible la identificación de demostración. El ensayo HTTP automatizado se ejecuta con `npm run check` y no reemplaza este recorrido visual.

## Recorrido principal

| Paso | Acción | Resultado que se debe comprobar |
| --- | --- | --- |
| 1 | Abrir el espacio de la familia y registrar una mascota de ejemplo. | Aparece una sola ficha con sus datos y un QR propio. |
| 2 | Guardar una nota privada y dejar el teléfono sin publicar. | La nota sigue en el espacio privado y no se muestra en la ficha pública. |
| 3 | Abrir la ficha desde su QR en otra sesión. | La persona puede identificar a la mascota sin iniciar sesión ni ver campos privados. |
| 4 | Enviar un avistamiento con referencia escrita; ubicación opcional. | Hay confirmación de envío; el reporte no aparece públicamente. |
| 5 | Volver a la sesión de la familia y actualizar la bandeja. | El aviso pertenece a la mascota correcta y solo la familia lo recibe. |
| 6 | En la tarjeta, abrir «Activar aviso de pérdida», indicar fecha, sector y referencia; guardar primero sin publicar y luego autorizar comunidad. | La fecha se conserva al reabrir. Solo aparece en comunidad con permiso. «Gestionar aviso de pérdida» → «Confirmar que volvió a casa» retira el aviso y conserva el QR. |
| 7 | Renovar el enlace del QR. | El enlace anterior deja de abrir la ficha; el nuevo funciona. |
| 8 | Crear un recordatorio y completarlo. | La tarea queda guardada como realizada tras recargar. |

Los papeles, correos ficticios y datos de ejemplo de cada paso están en `docs/CONTEXTO_LOCAL.md`. Úsalos tal cual: no improvises nombres ni teléfonos reales durante la demostración.

## Recorrido de la red de apoyo

Requiere las cuatro cuentas ficticias de `docs/CONTEXTO_LOCAL.md`. Se muestra
después del recorrido principal, no en lugar de él.

| Paso | Acción | Resultado que se debe comprobar |
| --- | --- | --- |
| 9 | Abrir «Comunidad» y filtrar por especie y por fecha de pérdida. | Los contadores cambian con cada filtro. El aviso más reciente aparece primero y los avisos sin fecha quedan al final. |
| 10 | En una tarjeta de la comunidad, pulsar «Ver QR y descargar afiche». | Se descarga un PNG A4. Comprobar en voz alta que no contiene microchip ni notas privadas, y que el teléfono solo aparece si su familia lo autorizó. |
| 11 | Entrar a «Red de apoyo» → «Directorio» y filtrar por sector. | Cada ficha muestra su fuente con enlace y la fecha de consulta. Decir explícitamente que son referencias públicas y que ningún negocio ha sido contactado ni es aliado. |
| 12 | Buscar un sector sin coincidencias. | Aparece el estado vacío con «Limpiar filtros» y la aclaración de que el directorio no incluye todos los establecimientos. |
| 13 | Con la cuenta de quien encuentra, registrar un reporte de mascota encontrada sin QR. | Exige haber iniciado sesión. No se publica salvo que se autorice de forma explícita. |
| 14 | Con la dueña, invitar a `carlos.familiar@example.test` como **editor** y a `lucia.cuidadora@example.test` como **cuidadora** con vencimiento. | El lector no puede editar la ficha. Ninguno de los dos ve notas privadas, microchip ni las coordenadas de los avistamientos. |
| 15 | Crear un grupo de búsqueda e intercambiar un mensaje entre dos ventanas. | El mensaje aparece en la otra ventana sin recargar. El indicador muestra el estado de la conexión. |
| 16 | Revocar el acceso de la cuidadora mientras tiene el chat abierto. | Pierde el grupo de inmediato, sin necesidad de recargar. |
| 17 | Registrar una nota en la bitácora y cambiar el estado de revisión de un avistamiento. | Queda el historial con su autor y su fecha. |
| 18 | Cerrar el caso con «Ya está en casa». | Se retira el aviso de la comunidad, se conserva el QR y la bitácora mantiene el registro. |

## Si algo falla durante estos pasos

Los fallos conocidos y su forma de reproducirlos están en `docs/VERIFICACION.md`.
Si aparece uno durante la demostración, nómbralo como fallo conocido en vez de
atribuirlo a la red.

## Presentación breve entre dos integrantes

- Tú: explicar identificación y contacto en una situación de extravío; presentar el usuario inicial elegido.
- Said: explicar por qué la ficha pública es distinta de la privada y cómo se comprueba el propietario en la API.
- Ambos: demostrar el recorrido QR → avistamiento → bandeja, con papeles separados.
- Tú: explicar la hipótesis comercial: placa de compra única y, si el uso lo justifica, organización familiar mediante suscripción. Una declaración de interés no es una venta.
- Said: mostrar persistencia y una prueba de aislamiento entre cuentas; explicar los límites actuales.

## Afirmaciones que deben coincidir con el producto

El QR identifica una ficha; no es un localizador GPS. El directorio recoge referencias públicas con su fuente: ningún establecimiento ha sido contactado ni ha aceptado participar. El chat y la bitácora funcionan dentro de la aplicación; no hay moderación automática ni atención inmediata de los reportes. Las coordenadas de un avistamiento solo las ve la familia dueña, ni siquiera un familiar con permiso de edición. El aviso llega a la bandeja interna; no se promete SMS o WhatsApp automático. La app organiza cuidados indicados por el propietario; no diagnostica ni prescribe. Los planes todavía no cobran. El sistema necesita una URL accesible y almacenamiento persistente para funcionar fuera de la demo local.

## Si falla la conexión durante la presentación

Comprobar `/api/health` y los puertos antes de recargar repetidamente. Mostrar el recorrido en la PC anfitriona si el teléfono no accede a la red. Presentar una grabación previa únicamente como respaldo identificado; no atribuirle funcionamiento en vivo.
