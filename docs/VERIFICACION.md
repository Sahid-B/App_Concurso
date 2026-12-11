# Verificación y fallos reproducibles — 11 de diciembre de 2026

Cubre los recorridos por rol, la revisión de pantallas pequeñas y fallos, y el
estado real de cada comprobación. Lo que no se probó aparece como no probado.

## 1. Recorridos por rol

Automatizados en `tests/access-and-journeys.test.mjs` y ejecutables con
`npm test`. Cada caso levanta su propia instancia con SQLite en memoria.

| Recorrido | Qué comprueba | Estado |
| --- | --- | --- |
| Dueño | Alta, aviso de pérdida, bandeja, cierre de caso y QR renovado. | Aprobado |
| Visitante sin cuenta | Ficha pública sin notas privadas, microchip ni correo; teléfono solo con permiso. | Aprobado |
| Quien encuentra | Avistamiento por QR sin sesión; reporte sin QR que sí exige sesión y no publica por defecto. | Aprobado |
| Familiar lector y editor | Matriz de permisos; el lector no edita la ficha ni ve notas privadas. | Aprobado |
| Cuidador temporal | Acceso con vencimiento; pierde chat y SSE al vencer o al revocarse. | Aprobado |
| Persistencia | Todo sobrevive al reiniciar SQLite. | Aprobado |
| Revocación | Corte inmediato de lectura, escritura y canal abierto. | Aprobado |

**Coordenadas de avistamiento.** Siguen siendo exclusivas del dueño. Ningún
otro rol las recibe por ninguna ruta, y así lo fija una prueba dedicada.
Ampliar ese acceso exige definir consentimiento y acordar contrato con el
integrador; no se hizo en esta entrega.

## 2. Fallos encontrados

### Corregidos

**F-1. El menú lateral se partía en seis columnas entre 761 y 900 px.**
`src/navigation.css` forzaba `grid-template-columns: repeat(6, …)` a partir de
900 px, pero la barra inferior solo empieza a 760 px. En la franja intermedia
el menú seguía siendo la columna lateral de 205 px y quedaba repartido en seis
columnas de unos 31 px, con iconos y textos ilegibles.

*Reproducir:* abrir la aplicación y ajustar la ventana a 800 px de ancho.
*Causa:* el punto de corte del parche no coincidía con el de la barra.
*Corrección:* el parche se aplica ahora a 760 px y el número de columnas vive
junto al resto de la barra en `src/styles.css`, que ya declara las seis reales.

**F-2. El directorio consultaba al servidor en cada tecla y podía mostrar
resultados que no correspondían a lo escrito.**
`DirectoryPanel` lanzaba una petición por pulsación sin agrupar ni descartar
las anteriores. Con red lenta, una respuesta previa podía llegar después de
otra más reciente y sobrescribirla.

*Reproducir:* limitar la red a 3G en las herramientas del navegador, escribir
«veterinaria» en el buscador del directorio y observar la lista mientras
llegan las respuestas.
*Corrección:* se agrupan las pulsaciones con una espera de 250 ms y se
descartan las respuestas que llegan fuera de turno.

### Abiertos

**F-3. Objetivos táctiles por debajo de 44 px.** En pantallas de 480 px o
menos, los botones de `.support-navigation` conservan la altura mínima global
de 42 px. Son 2 px por debajo de la guía habitual. Impacto bajo; conviene
subirlos a 44 px cuando se retoque esa hoja.

**F-4. «Cuidado y agenda» puede partirse en tres líneas a 390 px.** Con seis
destinos, cada columna de la barra inferior mide unos 59 px y la etiqueta más
larga se reparte en varias líneas dentro de una altura mínima de 61 px. No
está comprobado en un teléfono real; si se confirma, la salida razonable es
una etiqueta corta para esa anchura.

**F-5. Revisión visual en teléfono físico: no realizada.** Es el pendiente más
antiguo del proyecto. Ninguna de las comprobaciones de este documento sustituye
abrir la aplicación en un teléfono, ni la lectura del QR desde otro aparato.

## 3. Comportamiento ante fallos

| Situación | Comportamiento actual | Comprobado |
| --- | --- | --- |
| Sin conexión | `ApiError` con `status: 0` y mensaje propio; cada panel ofrece reintentar. | Sí, por código y pruebas |
| Sesión caducada | 401; no se abre una demo por error ajeno a la sesión. | Sí |
| Ubicación rechazada | Aviso y continuación con la referencia escrita; nunca bloquea el envío. | Sí, por código |
| Directorio sin resultados | Estado vacío con «Limpiar filtros» y aclaración de que no están todos los establecimientos. | Sí, por código y prueba |
| Chat desconectado | Aviso «Conexión interrumpida», reconexión del navegador y recuperación del historial reciente al reabrir. | Sí, prueba de recuperación tras caída de SSE |
| Acceso revocado durante el chat | El canal se cierra y aparece el motivo. | Sí |
| Sección que no carga tras una actualización | `FeatureBoundary` ofrece recargar en vez de dejar la pantalla en blanco. | Por código |

## 4. Resultado de las comprobaciones

`npm run check` en esta entrega: pruebas de API aprobadas, TypeScript y Vite
compilados y ensayo HTTP completo. El número exacto de pruebas aparece en la
salida del comando. No se declara verificada la cámara, la lectura del QR entre
aparatos ni el diseño en un teléfono físico.
