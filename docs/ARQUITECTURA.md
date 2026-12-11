# Arquitectura y contrato de Huella SD

## Componentes

```mermaid
flowchart LR
  A[React y TypeScript] --> B[Cliente src/api.ts]
  B --> C[API Express /api]
  C --> D[SQLite local]
  E[Persona que encuentra la mascota] --> F[Ficha pública /p/token]
  F --> C
```

En desarrollo Vite escucha en 5173 y reenvía `/api` a Express en 3001. `npm run dev` inicia ambos procesos. Tras `npm run build`, `npm start` sirve la API y el directorio `dist/` desde Node. Los datos viven en `data/huella.sqlite`; el directorio se excluye de Git.

La configuración se encuentra en `.env.example`. `server/index.mjs` carga `.env` si existe. Vite carga `PORT` para el destino del proxy y `WEB_PORT` para la interfaz; rechaza puertos inválidos o iguales. Para un despliegue real deben configurarse URL pública, HTTPS y almacenamiento persistente, y verificarse el comportamiento de cookies y proxy en ese alojamiento.

## Datos y sesiones

| Tabla | Responsabilidad |
| --- | --- |
| `users` | Nombre, correo único, hash de contraseña, indicador de demo y fecha. |
| `sessions` | Hash de token aleatorio, propietario y expiración. |
| `pets` | Propietario, token público aleatorio, datos y fecha. |
| `reports` | Avistamientos asociados a mascota, lectura y fecha. |
| `reminders` | Cuidados del propietario asociados a una mascota. |
| `interests` | Interés declarado por un plan; no representa pagos. |
| `oauth_identities` | Identidad estable por proveedor y usuario; nunca se vincula solo por correo. |
| `oauth_requests` | Estado temporal de acceso social, hash de cookie, nonce o verificador PKCE y expiración. |

Las contraseñas se derivan mediante `scrypt` con sal aleatoria. El navegador recibe una cookie `huella_session` HttpOnly y SameSite Strict, con duración de siete días; en modo producción se configura Secure. Los tokens públicos de fichas se generan con aleatoriedad criptográfica y pueden renovarse.

La autorización se comprueba en cada operación privada mediante el propietario autenticado. Conocer el ID de una mascota no concede permiso para editarla.

## Tipos compartidos

`src/types.ts` es la referencia de frontend. `Pet` contiene la ficha privada; `PublicPet` es una proyección específica. `Dashboard` agrupa usuario, mascotas, recordatorios, avistamientos e interés comercial.

`PetInput`, `ReminderInput`, `SightingInput`, `RegistrationInput` y `LoginInput` describen los datos de entrada. `huellaApi` en `src/api.ts` ofrece funciones tipadas para esos recorridos. Usarlas es opcional: se conserva `api<T>(path, method, body)`. Ahora los errores son `ApiError`, compatibles con `Error`, y añaden `status` (0 en fallos de conexión). Así una pantalla puede abrir la demo solo ante un 401 y mostrar un fallo real de conexión en los demás casos. No se han cambiado endpoints ni respuestas del servidor.

No hagáis público `Pet` completo. Las notas privadas, microchip, correo, propietario y coordenadas de reportes quedan fuera de la ficha pública. El teléfono se devuelve públicamente solo si `showPhone` es verdadero. La comunidad requiere `status === 'lost'` y `publishCommunity === true`; volver a casa desactiva esa publicación.

## Endpoints

Todas las rutas parten de `/api`. Los errores de la API utilizan `{ "error": "mensaje" }`. Los cuerpos JSON y los tipos vigentes deben cotejarse con `server/app.mjs` antes de implementar cambios.

| Método y ruta | Acceso | Resultado o efecto |
| --- | --- | --- |
| `GET /health` | Público | Estado de la API. |
| `GET /session` | Sesión | Usuario seguro; 401 si no hay sesión. |
| `POST /demo` | Público, limitado | Reutiliza sesión existente o crea un espacio de prueba con datos ficticios. |
| `POST /register` | Público, limitado | `{name,email,password}`; crea cuenta y sesión. Contraseña mínima de diez caracteres. |
| `POST /login` | Público, limitado | `{email,password}`; crea sesión. |
| `POST /logout` | Sesión si existe | Revoca token y limpia cookie. |
| `GET /auth/config` | Público | ID público de Google y disponibilidad de GitHub. Nunca devuelve secretos. |
| `POST /auth/google/start` | Público, limitado | Genera nonce y cookie HttpOnly de acceso temporal. |
| `POST /auth/google` | Público, limitado | Verifica `{credential}` con la biblioteca oficial, audiencia, nonce y correo verificado; crea o reutiliza identidad y sesión. |
| `GET /auth/github/start` | Público, limitado | Redirige al proveedor con state y desafío S256 PKCE. |
| `GET /auth/github/callback` | Público, limitado | Consume state, intercambia código en servidor, exige correo principal verificado y abre sesión. |
| `GET /dashboard` | Propietario | `{user,pets,reminders,reports,interest}` de la cuenta. |
| `POST /pets` | Propietario | Crea ficha validada. Máximo actual de veinte mascotas por cuenta. |
| `PUT /pets/:id` | Dueño | Reemplaza datos editables validados de su mascota. |
| `PATCH /pets/:id/lost-notice` | Dueño | Activa o actualiza `{status:"lost",lostDate,neighborhood,lastSeen,publishCommunity}`; `{status:"home"}` cierra el aviso. Conserva el resto de la ficha y sus permisos de contacto. |
| `POST /pets/:id/rotate-token` | Dueño | Renueva token; el enlace anterior deja de abrir la ficha. |
| `DELETE /pets/:id` | Dueño | Elimina mascota y recursos dependientes. |
| `GET /public/pets/:token` | Público | Proyección `PublicPet`; no devuelve la ficha privada. |
| `GET /community` | Público | Fichas extraviadas con publicación consentida. |
| `POST /public/pets/:token/reports` | Público, limitado | Crea aviso privado para el dueño de la mascota. |
| `PATCH /reports/:id` | Dueño | Marca su avistamiento como leído. |
| `POST /reminders` | Dueño | Crea `{petId,title,kind,date,done}`. |
| `PATCH /reminders/:id` | Dueño | Modifica `{done}`. |
| `DELETE /reminders/:id` | Dueño | Elimina su recordatorio. |
| `POST /plan-interest` | Propietario | `{plan: "Familiar" | "Comunidad"}`; guarda interés sin cobrar. |

## Datos de mascota

Los campos editables son `name`, `species`, `breed`, `age`, `sex`, `color`, `photo`, `status`, `neighborhood`, `lastSeen`, `lostDate`, `publicNotes`, `privateNotes`, `microchip`, `contactPhone`, `contactName`, `showPhone` y `publishCommunity`.

`lostDate` es el día de la pérdida en formato `YYYY-MM-DD`, independiente de `createdAt`. Se valida que exista en el calendario y no sea posterior al día actual de Ecuador. La operación de aviso exige esa fecha, sector, última referencia y un booleano explícito de publicación. Las fichas antiguas sin fecha devuelven `lostDate: ""`; no se inventa la fecha a partir de su creación. POST y PUT conservan la compatibilidad con esas fichas y validan la fecha cuando se proporciona. Al guardar estado `home`, se borran fecha y referencia de pérdida y se desactiva la publicación. La proyección pública entrega fecha y referencia solo cuando el estado es `lost`.

El teléfono admite formato con `+`, espacios, paréntesis y guiones, con 7 a 15 dígitos. Publicar un aviso no cambia `showPhone`: autorizar la comunidad y autorizar llamadas/WhatsApp son decisiones separadas.

`species` admite `Perro` o `Gato`; `sex`, `Hembra` o `Macho`; `status`, `home` o `lost`. La foto admite imágenes de ejemplo permitidas o una imagen JPG, PNG o WebP codificada como data URL y validada, de hasta 2 MB. La API limita la solicitud JSON a 4 MB.

Un avistamiento requiere `location` y `note`. `name` y `contact` son opcionales. `coordinates`, si el usuario decide compartirlas, contiene `latitude` y `longitude` dentro de sus rangos válidos. Esas coordenadas solo se entregan al propietario en su bandeja.

Los tipos de recordatorio son `Cita veterinaria`, `Vacunación indicada`, `Cuidado diario` y `Otro`; la fecha usa `YYYY-MM-DD`. El sistema organiza indicaciones del propietario y no genera prescripciones ni consejos veterinarios.

## Módulos de red de apoyo

Los módulos se instalan antes de servir la aplicación compilada y del 404. `server/family.mjs` expone `accessPet` para comprobar permisos vigentes; `server/messaging.mjs` lo vuelve a consultar en lecturas, escrituras y canales SSE. `runtime.close()` cierra sus temporizadores y canales antes de SQLite. Las operaciones antiguas de recordatorios también registran autor y acción en el historial de cuidados.

- Directorio, procedencia, consulta y encontrados sin QR: [DIRECTORIOS.md](DIRECTORIOS.md).
- Conversaciones, bloqueo, reporte y revisión de avistamientos: [MENSAJERIA.md](MENSAJERIA.md).
- Familia, vencimientos y cuidados: [FAMILIA.md](FAMILIA.md).

La interfaz está en «Red de apoyo», con clientes tipados en `src/support-api.ts` y `src/support-types.ts`. Los formularios usan los diálogos Base UI existentes, Sonner, campos nativos y errores del servidor. La sección se carga bajo demanda; un límite de errores permite recargar si una actualización retira su bundle anterior. SSE sincroniza el historial al abrir o reconectar. Un permiso expirado o revocado deja de conceder acceso aunque la pantalla siga abierta.

«Mensajes y casos» permite aparecer en línea de forma voluntaria con una cuenta propia. La presencia se asocia a la sesión, se renueva cada 20 segundos con la app visible y caduca en 60 segundos. Ocultarse o cerrar sesión retira la presencia de esa sesión. El listado entrega ID y nombre, excluye cuentas de demo y bloqueos en ambas direcciones. Cada par tiene un solo chat directo privado. Ambos deben estar en línea para crearlo. Después pueden volver al historial aunque estén desconectados. El chat reutiliza el canal SSE y las acciones de bloqueo y reporte. La lista se actualiza cada cinco segundos mientras está abierta.

El directorio usa CesiumJS para mostrar imágenes satelitales centradas en Santo Domingo. Al tocar un marcador se filtra el directorio por sector. Define `VITE_CESIUM_TOKEN` antes de compilar, también en Render si se usa allí. Como el token se utiliza en el navegador, limita sus permisos a lectura del recurso de imágenes y a los orígenes de la app. El esquema de sectores está disponible sin Cesium ni conexión.

## Límites actuales

Los accesos sociales se configuran opcionalmente con `GOOGLE_CLIENT_ID`, `GITHUB_CLIENT_ID` y `GITHUB_CLIENT_SECRET`. Los estados de acceso vencen a los diez minutos y se consumen una sola vez. Su cookie es HttpOnly y SameSite Lax para permitir el regreso desde GitHub. La sesión de aplicación conserva SameSite Strict. El servidor no almacena ID tokens ni tokens de acceso de los proveedores. Las contraseñas de cuentas sociales son nulas y estas cuentas no pueden entrar mediante el formulario de contraseña. Un correo existente produce un error en lugar de unir cuentas; el registro local no verifica correo.

- Base SQLite de una instancia; todavía no hay sincronización de nube ni despliegue configurado.
- La cookie protege el acceso desde navegador; los límites de solicitudes se mantienen en memoria de esa instancia.
- No hay verificación de correo, recuperación de contraseña ni auditoría completa de cuenta.
- Las imágenes se almacenan dentro del JSON de mascota; antes de escalar se debe evaluar almacenamiento de objetos y límites operativos.
- Los avisos se consultan dentro de la app; no se envían notificaciones externas.
- La demo comunitaria usa ejemplos ficticios y debe permanecer identificada como tal.
- El QR apunta al origen desde el que se genera; una dirección local no equivale a una URL pública.

## Comprobación mínima

Las pruebas de `tests/` verifican autorización entre cuentas, privacidad de proyección, rotación de token, avistamientos y recordatorios. `npm run check` ejecuta pruebas, build y `scripts/smoke.mjs`. Este último arranca una instancia temporal y comprueba aplicación compilada, ficha, reporte privado, recordatorio, revocación de QR y persistencia tras reiniciar. No utiliza la base de desarrollo. El integrador también comprueba manualmente el recorrido en dos sesiones y el diseño móvil antes de declarar la entrega lista.
