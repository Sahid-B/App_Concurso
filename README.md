# Huella SD

Identificación digital de mascotas y coordinación del reencuentro con su familia en Santo Domingo de los Tsáchilas. Proyecto propio inspirado en el problema abordado por AnymalApp; no es una copia de su código ni un producto afiliado.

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
- [Reglas compartidas para agentes](AGENTS.md) y [entrada para Claude Code](CLAUDE.md).

## Alcance de esta base

El backend incluye cuentas locales, sesión mediante cookie, mascotas, enlace público aleatorio, rotación del enlace, avistamientos privados, recordatorios y registro de interés en planes. La interfaz entrega el recorrido inicial; el trabajo visual y de robustez se divide en el plan del equipo.

### Cuentas, fichas y QR

- Al abrir sin sesión puedes registrarte, iniciar sesión o elegir una demo con datos ficticios. Desde «Mi cuenta» puedes cerrar la sesión. La demo y la cuenta propia tienen mascotas separadas.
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

`npm run check` ejecuta las pruebas del backend, compila la interfaz y ensaya el recorrido HTTP con dos cuentas y un visitante. El ensayo utiliza una base temporal que se elimina al terminar; no toca `data/huella.sqlite`. Comprueba además que los datos persisten después de reiniciar el servidor. No reemplaza la comprobación de interfaz en navegador o teléfono.

Para probar el QR desde un teléfono en la misma red, abre la interfaz usando la IP accesible de la PC y genera el QR desde esa dirección. Verifica que el teléfono pueda abrirla. La geolocalización del navegador puede exigir HTTPS; la referencia escrita sigue disponible.

Publicar la aplicación requiere un servicio capaz de ejecutar Node y un volumen persistente para SQLite. Una publicación únicamente estática no ejecuta esta API. Antes de un piloto con datos reales, completar HTTPS, respaldos, recuperación de cuentas, consentimiento y retención de datos, y pruebas de acceso entre propietarios.

## Propuesta de negocio por validar

La ficha y el contacto para el reencuentro constituyen el servicio principal. Una hipótesis posterior es vender placas físicas y ofrecer un plan familiar por organización de cuidados y uso compartido. El precio, costos de la placa, disposición a pagar y frecuencia de uso deben comprobarse con entrevistas y un piloto. El prototipo no representa una suscripción ya comercializada.

## Créditos y referencias

- [AnymalApp y su reconocimiento en FonQuito 2023](https://www.lahora.com.ec/archivo/FonQuito-impulsa-23-emprendimientos-con-fondos-de-capital-semilla-20231221-0048.html): referencia del problema de identificación y reencuentro.
- [Habilidades de Emil Kowalski](https://github.com/emilkowalski/skills), revisión `8191efe18fc813cc77854c0b7dc10960d18130fa`: instrucciones de diseño y animación conservadas en `.agents/skills/`, con su licencia MIT en `.agents/skills/EMIL-LICENSE`.
- Fotos ilustrativas de Unsplash: [Luna](https://images.unsplash.com/photo-1552053831-71594a27632d), [Milo](https://images.unsplash.com/photo-1573865526739-10659fec78a5), [Rocky](https://images.unsplash.com/photo-1543466835-00a7907e9de1), [Nala](https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba). Las imágenes se incluyen como ejemplos locales para la demostración.

## Concurso y uso de IA

Las bases entregadas permiten IA como apoyo, exigen dominio técnico de ambos integrantes y prohíben delegar completamente el desarrollo a agentes autónomos. Cada persona debe revisar, ejecutar y poder explicar sus cambios. Elaboren el código y los entregables dentro del periodo que establezca la organización. El plan reserva tiempo para pruebas, README, modelo de negocio y defensa conjunta.
