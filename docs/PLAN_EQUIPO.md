# Plan del equipo: Huella SD

La base ya está integrada en `main`. Este documento sirve para trabajar en paralelo desde esa rama. `codex/huella-sd-base` conserva la primera entrega; no es la referencia para cambios posteriores. Consulta `docs/INTEGRACION.md` para conocer las entregas y pendientes actuales.

## Producto y demostración

Huella SD conecta una ficha digital de mascota con un QR que puede acompañar una placa física. Quien encuentra a la mascota consulta los datos públicos y puede enviar un avistamiento. El propietario lo recibe en su bandeja privada y gestiona el estado y los cuidados de la mascota.

El recorrido que debe funcionar es: abrir demo o crear cuenta, registrar mascota, editarla, abrir o descargar QR, consultar ficha desde otra sesión, enviar avistamiento y encontrarlo en la bandeja del propietario. Marcar una mascota como extraviada y publicarla en comunidad es una decisión explícita de su propietario.

La identidad es propia. AnymalApp inspira el problema de identificación y reencuentro; no se ha reutilizado su código ni se conoce su implementación interna.

## Qué existe y qué queda por completar

La base aporta API Express, SQLite, cuentas locales, sesiones, fichas privadas y públicas, reportes, recordatorios y registro de interés en planes. La interfaz inicial permite continuar sin montar servicios externos.

Cada responsable debe confirmar que su recorrido funciona sobre el commit recibido. Las áreas pendientes son el acabado de interfaz, ampliación de pruebas, robustez de despliegue y validación con usuarios. No hay cobros, correo de recuperación, notificaciones externas, geolocalización continua ni un backend en la nube. El QR contiene una URL; el dispositivo que lo escanea necesita poder acceder a ese host.

## División de trabajo

| Responsable | Archivos propios | Trabajo prioritario | Evidencia de entrega |
| --- | --- | --- | --- |
| Claude Code, revisado por ti | `src/App.tsx`, `src/styles.css`, `src/components.tsx`, `src/PublicProfile.tsx`, componentes visuales nuevos | Pulir dashboard, formularios, QR y ficha pública; adaptar a 390 px; foco visible, errores y estados de carga | Recorrido completo en escritorio y celular, lista de archivos y resultado de build |
| Said con Codex | `server/`, `tests/` | Probar aislamiento de cuentas, datos públicos, rotación de QR, validación y persistencia; corregir fallos reproducibles | Pruebas de API que pasen y explicación de los permisos |
| Tú, integrador y responsable de producto | `src/types.ts`, `src/api.ts`, dependencias, configuración, Git y `docs/` | Congelar contrato, combinar entregas, probar flujo entre sesiones, preparar QR accesible y defender negocio | `npm run check`, demo ensayada, README actualizado y entrega registrada |

Claude y Codex son herramientas de apoyo. Tú y Said deben decidir, revisar y poder explicar los cambios; las bases no permiten delegar completamente el desarrollo.

## Cómo colaborar sin conflictos

### Con Live Share sobre una sola PC

1. El anfitrión abre esta carpeta y comparte la sesión de VS Code con Said. Inicia sesión de Live Share si se solicita.
2. Todos ven los mismos archivos. Acordad propietario de cada archivo antes de editar.
3. Solo tú manejas Git, terminales de instalación y configuración. Mantén una rama compartida de integración mientras trabajan en la misma carpeta.
4. Claude modifica exclusivamente frontend; Said y Codex modifican backend y pruebas. Avisa al otro antes de tocar un contrato.
5. No utilicéis `git switch` desde dos sesiones de Live Share. Cambiar la rama en esa carpeta cambia el trabajo de todos.
6. El anfitrión arranca una sola instancia de `npm run dev`; comparte el servidor desde Live Share cuando lo necesiten.

### Con clones independientes en diferentes equipos

Cada persona ejecuta `npm ci` en su clon. Desde la base común:

```powershell
git fetch origin
git switch main
git pull --ff-only
```

Frontend crea `feature/frontend-claude`; Said crea `feature/backend-said`. El integrador combina primero el cambio de backend compatible y después frontend, comprueba el flujo y publica la integración. Ramas distintas requieren clones distintos o worktrees; no usen esas instrucciones de cambio de rama simultáneamente sobre una única carpeta compartida.

Cada entrega debe indicar: commit de partida, archivos cambiados, comportamiento añadido, comprobaciones realizadas y pendiente conocido. Eviten cambios de formato o nombres ajenos a la tarea.

## Contrato que se congela al comenzar

El contrato vigente está en `docs/ARQUITECTURA.md` y en `src/types.ts`. Conservad `/api`, la cookie `huella_session`, `status: home | lost`, `showPhone`, `publishCommunity` y la separación entre `Pet` y `PublicPet`. Los tipos de entrada y `huellaApi` permiten implementar formularios sin reconstruir rutas. La función `api(path, method, body)` existente sigue disponible y compatible.

Cuando sea imprescindible cambiar un contrato, Said propone el cambio al integrador, este ajusta los tipos y lo comunica a Claude. No se modifica un campo silenciosamente desde un solo lado.

## Agenda de cuatro horas

Los tiempos son relativos al comienzo oficial. Si el cierre es a las 11:00 según las bases entregadas, ajustad la hora de inicio y entregad con margen.

| Tiempo | Claude y revisión frontend | Said y Codex | Tú |
| --- | --- | --- | --- |
| 0–15 min | Ejecutar base y leer guía de diseño | Ejecutar API y pruebas, leer contrato | Confirmar alcance y repartir archivos |
| 15–60 min | Formularios y ficha pública claros | Permisos, validaciones y rotación de QR | Validar recorrido y preparar datos ficticios |
| 60–110 min | Dashboard y bandeja; responsive | Pruebas de avistamientos y privacidad | Integrar primer cambio y comprobar sesiones separadas |
| 110–150 min | Mejorar QR, errores y estados vacíos | Recordatorios y casos de error | Preparar un enlace accesible para demo externa |
| 150–185 min | Corregir defectos observados | Corregir fallos de pruebas | Verificar demo completa y modelo comercial |
| 185–215 min | Comprobación final de teclado y móvil | Comprobación final de permisos y persistencia | Ejecutar `npm run check` y completar README |
| 215–240 min | Ensayo de exposición conjunto | Ensayo de exposición conjunto | Repositorio público, formulario y margen de entrega |

Al minuto 60 debe poder crearse una mascota. Al 110 debe existir un avistamiento que llegue solo al dueño. Al 150 se congela el alcance. Si se atrasan, se reduce decoración y funciones secundarias; se mantienen los datos persistentes, permisos y recorrido principal.

## Criterios para integrar

- La aplicación inicia con las instrucciones del README en un clon limpio.
- Crear y editar mascota persiste tras recargar.
- El QR abre la ficha correcta y un token renovado invalida el anterior.
- La respuesta pública excluye notas privadas, microchip, correo y coordenadas.
- Una cuenta no puede editar mascotas, reportes o recordatorios de otra.
- Publicar en comunidad exige consentimiento y estado extraviado.
- Cada tarjeta permite activar y gestionar un aviso con fecha real de pérdida, sector y última referencia. Confirmar el regreso a casa retira la publicación y conserva el QR.
- Un avistamiento válido aparece en la bandeja de su propietario.
- Los recordatorios pueden crearse y completarse sin anunciar un envío externo.
- El interés en planes no simula un pago ni habilita una suscripción real.
- Los formularios muestran errores, impiden envíos duplicados y funcionan con teclado.
- `npm run check` termina correctamente; se registran limitaciones de verificación visual o de dispositivo.

## Qué hacer después del MVP

Prioridad posterior al concurso: elegir alojamiento Node con volumen persistente y HTTPS; completar recuperación y verificación de cuentas; definir consentimiento y borrado; obtener placas de ejemplo; probar con familias y una veterinaria o tienda local. Evaluar coadministración familiar y notificaciones con su infraestructura real antes de anunciarlas.

El negocio por validar combina una placa de compra única y, si existe valor recurrente, un plan familiar por cuidados y coordinación. Entrevistad a cinco propietarios y dos negocios de mascotas. Preguntad por experiencias recientes de extravío, organización de cuidados y disposición a probar. No presentéis entrevistas como ventas ni interés como ingreso.

## Presentación de diez minutos

Tú presentas usuario, problema y propuesta de valor durante dos minutos. Said explica en un minuto la separación de ficha pública y privada. Ambos demuestran durante cuatro minutos: mascota, QR, avistamiento y bandeja. Dedican un minuto al modelo comercial y dos a preguntas y margen. Cada uno debe explicar un componente desarrollado con ayuda de la otra herramienta.

Los entregables del concurso incluyen código en repositorio público, README, modelo de negocio y demostración. Las bases facilitadas también requieren registrar la URL del repositorio en el formulario antes del cierre. Comprobad el horario y enlace oficial con la organización; no dejéis ese registro para el último minuto.
