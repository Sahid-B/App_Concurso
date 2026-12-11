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

Las funciones que siga desarrollando Claude se comprueban cuando entregue los formularios correspondientes. No se presenta un endpoint probado como si su pantalla ya estuviera terminada.

## Presentación breve entre dos integrantes

- Tú: explicar identificación y contacto en una situación de extravío; presentar el usuario inicial elegido.
- Said: explicar por qué la ficha pública es distinta de la privada y cómo se comprueba el propietario en la API.
- Ambos: demostrar el recorrido QR → avistamiento → bandeja, con papeles separados.
- Tú: explicar la hipótesis comercial: placa de compra única y, si el uso lo justifica, organización familiar mediante suscripción. Una declaración de interés no es una venta.
- Said: mostrar persistencia y una prueba de aislamiento entre cuentas; explicar los límites actuales.

## Afirmaciones que deben coincidir con el producto

El QR identifica una ficha; no es un localizador GPS. El aviso llega a la bandeja interna; no se promete SMS o WhatsApp automático. La app organiza cuidados indicados por el propietario; no diagnostica ni prescribe. Los planes todavía no cobran. El sistema necesita una URL accesible y almacenamiento persistente para funcionar fuera de la demo local.

## Si falla la conexión durante la presentación

Comprobar `/api/health` y los puertos antes de recargar repetidamente. Mostrar el recorrido en la PC anfitriona si el teléfono no accede a la red. Presentar una grabación previa únicamente como respaldo identificado; no atribuirle funcionamiento en vivo.
