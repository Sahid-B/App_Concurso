# Huella SD

Identificación digital de mascotas y coordinación del reencuentro con su familia en Santo Domingo de los Tsáchilas. Proyecto propio inspirado en el problema abordado por AnymalApp; no es una copia de su código ni un producto afiliado

La base combina React y TypeScript con una API Express y SQLite local. El QR abre una ficha pública; el propietario conserva un espacio privado para gestionar mascotas, avistamientos y cuidados.

## Empezar

Requisito: Node.js 22.18 o posterior compatible con `node:sqlite`; el mínimo declarado es 22.13. SQLite sigue siendo una API experimental en Node 22 y puede mostrar una advertencia al iniciar.

```powershell
git clone https://github.com/Sahid-B/App_Concurso.git
cd App_Concurso
git switch main
npm ci
npm run dev
```

Abre `http://localhost:5173`. Vite sirve la interfaz y reenvía `/api` al servidor de `http://localhost:3001`. Los datos se crean en `data/huella.sqlite`, excluido de Git. Nunca subas esa base con datos personales.

Si ya tienes el repositorio, guarda tus cambios antes de actualizar:

```powershell
git fetch origin
git switch main
git pull --ff-only
npm ci
npm run dev
```

## Trabajo del equipo

- [Plan completo y responsabilidades](docs/PLAN_EQUIPO.md).
- [Prompts para Claude Code, Said con Codex y el integrador](docs/PROMPTS.md).
- [Arquitectura y contrato de API](docs/ARQUITECTURA.md).
- [Estado de integración y pendientes por responsable](docs/INTEGRACION.md).
- [Guion reproducible de la demostración](docs/DEMO.md).
- [Directorios y encuentros sin QR](docs/DIRECTORIOS.md), [mensajería y casos](docs/MENSAJERIA.md) y [familia y cuidados](docs/FAMILIA.md).
- [Reglas compartidas para agentes](AGENTS.md) y [entrada para Claude Code](CLAUDE.md).

## Alcance de esta base

El backend incluye cuentas locales, sesión mediante cookie, mascotas, enlace público aleatorio, rotación del enlace, avistamientos privados, recordatorios y registro de interés en planes. La interfaz entrega el recorrido inicial; el trabajo visual y de robustez se divide en el plan del equipo.

### Cuentas, fichas y QR

- Al abrir sin sesión puedes registrarte, iniciar sesión o elegir una demo con datos ficticios. Desde «Mi cuenta» puedes cerrar la sesión. La demo y la cuenta propia tienen mascotas separadas.
- La pantalla ofrece crear cuenta con correo, continuar con Google y continuar con GitHub. Los proveedores sociales se habilitan cuando el servidor tiene su configuración; su primer acceso crea una cuenta sin contraseña. Usa el mismo método para volver a entrar. Las cuentas con el mismo correo no se fusionan automáticamente.
- «Añadir mascota» permite guardar fotografía JPG, PNG o WebP de hasta 2 MB, características, descripción pública y contacto autorizado. El botón de lápiz abre la edición de cada ficha. Las notas privadas y el microchip se gestionan en una sección desplegable.
- «Ver ficha y QR» permite abrir o copiar el enlace y descargar el QR como PNG. Editar la fotografía o los datos conserva el mismo enlace. Renovarlo explícitamente mediante la API invalida el anterior.

Para comprobar este recorrido usa una cuenta ficticia, registra una mascota con una foto de `public/images/`, edita su descripción y fotografía, recarga y verifica que los cambios permanezcan. Abre el QR antes y después de editar y compara el enlace. Cierra sesión, comprueba un acceso con contraseña incorrecta y vuelve a entrar con la correcta. Descarga el PNG desde un navegador habitual y escanéalo desde un equipo que tenga acceso al servidor. Comprueba que las notas privadas y el microchip queden fuera de la ficha pública.

Los datos de demostración son ficticios. Las fotos de ejemplo son ilustrativas y no acreditan la identidad de una mascota real.

| Función | Comportamiento y límite |
| --- | --- |
| Ficha pública | Expone únicamente los campos previstos; teléfono visible solo si el propietario lo autoriza. |
| QR | Contiene un enlace a la ficha. Otro dispositivo necesita poder acceder a la URL del servidor. `localhost` solo funciona en la misma máquina. |
| Avistamiento | Se guarda en la bandeja del propietario. La ubicación se adjunta solo si quien reporta decide compartirla. |
| Comunidad | Publicación voluntaria de mascotas marcadas como extraviadas. |
| Recordatorios | Se consultan y completan dentro de la aplicación; no hay notificaciones push, SMS ni correos automáticos. |
| Planes | Registro de interés comercial. No hay cobros, renovación automática ni funciones premium habilitadas por pago. |
| Identificación | El QR no proporciona seguimiento GPS continuo. |
| Cuentas | Registro e inicio local; la base no incluye verificación de correo ni recuperación de contraseña. |
| Red de apoyo | Directorio con filtros por sector, procedencia y fecha de consulta. Confirma la atención con la entidad. |
| Encontradas sin QR | Reportes con publicación voluntaria y conversación privada con su autor; cerrar el reporte lo retira de la comunidad. |
| Mensajes y casos | Grupos por mascota, participantes, mensajes persistentes y actualización por SSE. Bloqueo y reporte pendiente; no hay moderación automática ni atención inmediata. La pantalla muestra los últimos 200 mensajes. |
| Familia y cuidados | Solo lectura, colaborador o cuidador temporal; el servidor comprueba revocación y vencimiento. Historial con autor y recordatorios compartidos. Solo el propietario modifica la ficha. |

## Comandos

```powershell
npm run dev       # Interfaz y API
npm run test      # Pruebas del servidor
npm run build     # Comprobación TypeScript y compilación de interfaz
npm run check     # Pruebas y compilación
npm run smoke     # Ensayo de reencuentro y persistencia con SQLite temporal
npm run doctor    # Diagnóstico de Node, configuración y direcciones para la demo
npm start         # API y dist/ si ya se ejecutó build
```

Ejecuta las comprobaciones antes de integrar. Un comando documentado no implica que sus pruebas hayan pasado: incluye el resultado real de tu ejecución en cada entrega.

## Configuración

Puedes copiar `.env.example` a `.env`. Las variables son `PORT` (API), `WEB_PORT` (Vite, por defecto 5173), `APP_URL`, `DATABASE_PATH` y `NODE_ENV`. Vite toma `PORT` para apuntar a la misma API. Ambos puertos deben ser diferentes. Los secretos y archivos `.env` locales permanecen fuera de Git.

### Google y GitHub opcionales

1. Copia `.env.example` a `.env` y configura `APP_URL` con el origen exacto que abrirá el usuario. Para la configuración local de Google preparada en este equipo se usa `http://localhost:4317`, con `PORT=4317`. Ejecuta `npm run build` y `npm start` para servir interfaz y API en esa dirección. En desarrollo con Vite registra también su origen en Google y usa ese origen como `APP_URL`.
2. En Google Cloud crea un cliente OAuth de tipo aplicación web. Añade el origen de `APP_URL` a **Orígenes autorizados de JavaScript** y copia el ID en `GOOGLE_CLIENT_ID`. Se utiliza el botón oficial de Google Identity Services y se verifica su ID token en el servidor. Este flujo emergente no necesita `GOOGLE_CLIENT_SECRET` ni una URI de redirección de Google.
3. En la OAuth App de GitHub configura **Homepage URL** con `APP_URL` y **Authorization callback URL** con `APP_URL` seguido de `/api/auth/github/callback`. Para el ejemplo local es `http://localhost:4317/api/auth/github/callback`. Guarda su ID y secreto en `GITHUB_CLIENT_ID` y `GITHUB_CLIENT_SECRET`, únicamente en `.env` del servidor. Los permisos solicitados son perfil y correo; no se pide acceso a repositorios.
4. Reinicia el servidor al cambiar la configuración. Abre la dirección con `localhost` si ese fue el origen registrado; `127.0.0.1` y una IP de red son orígenes diferentes.

La autenticación social requiere internet. No hay unión de proveedores ni recuperación de cuenta en este prototipo. Si ya existe un correo local o de otro proveedor, entra con el método original. `npm run test` comprueba los flujos sociales con proveedores simulados, verificación de nonce/state, PKCE, rechazos y sesiones; no sustituye el acceso real y consentimiento en Google/GitHub.

Comprobación manual con cada proveedor configurado: entrar, comprobar una cuenta propia sin mascotas de demo, crear una ficha, cerrar sesión y volver a entrar con el mismo proveedor para verificar que la ficha permanezca. Cancelar GitHub debe mostrar un mensaje y permitir volver a elegir el método. Ningún secreto debe aparecer en `/api/auth/config`, el código del navegador o el repositorio.

`npm run check` ejecuta las pruebas del backend, compila la interfaz y ensaya el recorrido HTTP con dos cuentas y un visitante. El ensayo utiliza una base temporal que se elimina al terminar; no toca `data/huella.sqlite`. Comprueba además que los datos persisten después de reiniciar el servidor. No reemplaza la comprobación de interfaz en navegador o teléfono.

Para probar el QR desde un teléfono en la misma red, abre la interfaz usando la IP accesible de la PC y genera el QR desde esa dirección. Verifica que el teléfono pueda abrirla. La geolocalización del navegador puede exigir HTTPS; la referencia escrita sigue disponible.

Publicar la aplicación requiere un servicio capaz de ejecutar Node y un volumen persistente para SQLite. Una publicación únicamente estática no ejecuta esta API. Antes de un piloto con datos reales, completar HTTPS, respaldos, recuperación de cuentas, consentimiento y retención de datos, y pruebas de acceso entre propietarios.

## Propuesta de negocio por validar

La ficha y el contacto para el reencuentro constituyen el servicio principal. Una hipótesis posterior es vender placas físicas y ofrecer un plan familiar por organización de cuidados y uso compartido. El precio, costos de la placa, disposición a pagar y frecuencia de uso deben comprobarse con entrevistas y un piloto. El prototipo no representa una suscripción ya comercializada.

## Créditos y referencias

- [AnymalApp y su reconocimiento en FonQuito 2023](https://www.lahora.com.ec/archivo/FonQuito-impulsa-23-emprendimientos-con-fondos-de-capital-semilla-20231221-0048.html): referencia del problema de identificación y reencuentro.
- [Habilidades de Emil Kowalski](https://github.com/emilkowalski/skills), revisión `8191efe18fc813cc77854c0b7dc10960d18130fa`: instrucciones de diseño y animación conservadas en `.agents/skills/`, con su licencia MIT en `.agents/skills/EMIL-LICENSE`.
- Acceso social basado en [Google Identity Services](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token) y el [flujo OAuth de GitHub](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps). El botón de Google lo dibuja su SDK; los demás iconos provienen de Lucide.
- Fotos ilustrativas de Unsplash: [Luna](https://images.unsplash.com/photo-1552053831-71594a27632d), [Milo](https://images.unsplash.com/photo-1573865526739-10659fec78a5), [Rocky](https://images.unsplash.com/photo-1543466835-00a7907e9de1), [Nala](https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba). Las imágenes se incluyen como ejemplos locales para la demostración.

## Concurso y uso de IA

Las bases entregadas permiten IA como apoyo, exigen dominio técnico de ambos integrantes y prohíben delegar completamente el desarrollo a agentes autónomos. Cada persona debe revisar, ejecutar y poder explicar sus cambios. Elaboren el código y los entregables dentro del periodo que establezca la organización. El plan reserva tiempo para pruebas, README, modelo de negocio y defensa conjunta.
