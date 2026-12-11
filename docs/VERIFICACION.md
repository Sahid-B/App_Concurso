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

**F-3. Objetivos táctiles por debajo de 44 px.** Los botones generales medían
42 px, los de las tarjetas de mascota 37 px y los de icono 40 px.

*Reproducir:* abrir la aplicación en un teléfono y pulsar el botón de QR de una
tarjeta; el área sensible es menor que la yema del dedo.
*Corrección:* dentro de `@media (pointer: coarse)` todos suben a 44 px, incluido
el botón de QR de la tarjeta. Con ratón se conservan los tamaños compactos del
diseño, porque el problema es del dedo y no del puntero.

**F-4. «Cuidado y agenda» se partía en varias líneas a 390 px.** Con seis
destinos, cada columna de la barra inferior mide unos 59 px y la etiqueta más
larga no cabía en una línea.

*Reproducir:* abrir la aplicación a 390 px de ancho y mirar la barra inferior.
*Corrección:* por debajo de 430 px cada destino muestra una etiqueta corta
—Inicio, Mascotas, Cuidados, Comunidad, Avisos, Apoyo—. El nombre completo se
conserva en `aria-label`, de modo que un lector de pantalla sigue anunciando
«Cuidado y agenda» y no la abreviatura.

### Abiertos

**F-5. Revisión visual en teléfono físico: no realizada.** Es el pendiente más
antiguo del proyecto y el único que no se puede cerrar desde el código. Las
correcciones F-3 y F-4 se razonaron sobre la hoja de estilos y la aritmética de
anchos, no sobre un aparato real. Ninguna comprobación de este documento
sustituye abrir la aplicación en un teléfono ni leer el QR desde otro aparato.

*Cómo cerrarlo:* ejecutar `npm run doctor` para conocer la dirección de red de
la PC anfitriona, abrirla desde el teléfono en la misma red y recorrer
`docs/DEMO.md` completo. Anotar aquí lo que se encuentre.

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

`npm run check` en esta entrega: 40 pruebas aprobadas, TypeScript y Vite
compilados y ensayo HTTP completo.

**Intermitencia de transporte, no del código.** Una ejecución terminó con
25/40 y todos los fallos fueron `ETIMEDOUT` al conectar con el servidor de
prueba, sin ninguna aserción de permisos fallida. Las dos ejecuciones
siguientes, sin cambiar nada, dieron 40/40. Se midió la máquina en ese momento:
cuatro procesos `node` vivos y 36 conexiones TCP en `TIME_WAIT`. El origen es
el agotamiento de sockets locales al abrir y cerrar un servidor por prueba, y
el mismo síntoma aparece fuera de las pruebas: un `git fetch` falló a la vez
con `getaddrinfo() thread failed to start`. Antes de dar por bueno un fallo de
`npm test`, cerrar los servidores de desarrollo sueltos y repetir. No se declara verificada la cámara, la lectura del QR entre
aparatos ni el diseño en un teléfono físico.
