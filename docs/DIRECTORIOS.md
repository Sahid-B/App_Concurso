# Directorios y reportes sin QR

## Procedencia y actualización

Las fichas de apoyo se guardan en `directory_entries`. Su siembra es idempotente, solo cuando `createApp` recibe `seed: true`. No se consulta una API externa durante el uso de la aplicación ni se descargan directorios automáticamente.

Consulta de fuentes: **11 de diciembre de 2026**. `updatedAt` corresponde a la revisión de la ficha local. No significa que el proveedor haya confirmado disponibilidad ese día.

| Entrada | Procedencia primaria | Datos incluidos |
| --- | --- | --- |
| Hospital Veterinario Santa Martha | [Sitio del hospital](https://hosvetsantamartha.com/) | Nombre, sector Santa Martha, dirección y teléfono publicados por el establecimiento. |
| Dirección de Gestión Ambiental y Fauna Urbana | [Trámite del GAD Municipal en Gob.ec](https://www.gob.ec/gadmsd/tramites/programacion-esterilizacion-perros-gatos) | Ubicación en la ex Escuela 9 de Octubre, teléfono y referencia a la extensión 4142 publicada en el trámite. |
| Centro de Atención Ciudadana del Municipio | [Trámite del GAD Municipal en Gob.ec](https://www.gob.ec/gadmsd/tramites/programacion-esterilizacion-perros-gatos) | Ubicación municipal en Av. Quito y Tulcán y propósito de recepción de solicitudes. |

Se usa «Av. Quito» como zona de consulta para los dos puntos municipales: es la vía que consta en la fuente, no un barrio inferido. Ninguna entrada afirma ser refugio disponible o punto de recepción de mascotas. No hay una alianza comercial ni una validación de calidad. No se anuncian horarios, precios ni atención garantizada; se debe confirmar con la entidad antes de acudir.

Para actualizar una ficha, revisar su fuente primaria y modificar sus datos y `updatedAt` en la base mediante una operación local controlada. La siembra usa `INSERT OR IGNORE` para respetar actualizaciones existentes. No hay escritura administrativa pública del directorio en este MVP.

## API

- `GET /api/directory?sector=&kind=vet|support&q=` devuelve `{items,sectors}`. La búsqueda no distingue tildes ni mayúsculas; sector es coincidencia completa y `q` busca nombre, zona, dirección y descripción.
- Cada ficha contiene `id,name,kind,sector,address,phone,sourceName,sourceUrl,updatedAt,demo,description`.
- `POST /api/found-reports`, con sesión, recibe `{species,description,sector,reference,foundDate,photo?,publishCommunity?}`. `species` es `Perro` o `Gato`, la fecha usa `YYYY-MM-DD` y debe existir y no ser futura en Ecuador. La foto opcional usa el mismo validador de las fichas de mascotas. El permiso de publicación vale `false` si se omite.
- `GET /api/found-reports?sector=&species=` devuelve un array público, limitado a 100 resultados, de reportes `open` con publicación autorizada. No entrega ID de cuenta, correo, teléfono ni coordenadas.
- `GET /api/found-reports/mine` requiere sesión y devuelve un array de los reportes propios, con `publishCommunity` y su estado.
- `PATCH /api/found-reports/:id` recibe `{status:'open'|'resolved',publishCommunity?:boolean}`. Solo el autor puede modificarlo. Resolver retira la publicación; reabrir no la reactiva sin permiso.

La proyección pública contiene `id,species,description,sector,reference,foundDate,photo,status,createdAt,updatedAt,demo`. Las respuestas privadas añaden únicamente `publishCommunity`; el autor se obtiene de la sesión y nunca de un campo enviado por el cliente. Los campos desconocidos del cuerpo se descartan. La descripción y referencia son textos públicos elegidos por quien reporta: la interfaz debe explicar que no se escriba una dirección personal ni datos de contacto en ellos.

El reporte sin QR comunica un encuentro, no acredita la propiedad ni entrega automáticamente una mascota. No envía mensajes externos. Se identifica como demostración cuando pertenece a una sesión de demo.

## Integración

`installDirectory({app,db,auth,limit,photoSchema,now,seed})` debe ejecutarse después de crear `users`, antes de las rutas de contenido estático y del 404. Usa las mismas comprobaciones de origen, sesión y errores de Express que la aplicación principal. No reemplaza rutas existentes.
