# Prompts para trabajar desde la base

Pegad un prompt en cada herramienta y revisad cada entrega. Estos textos no inician agentes ni sesiones automáticamente. Usad tareas pequeñas y comprobad los archivos antes de integrar.

## Claude Code: interfaz

```text
Estamos desarrollando Huella SD para un concurso de dos estudiantes.
Lee AGENTS.md, CLAUDE.md y docs/ARQUITECTURA.md antes de editar.
Lee .agents/skills/emil-design-eng/SKILL.md. Si añades movimiento,
lee .agents/skills/animate/SKILL.md y RECIPES.md.

Tu responsabilidad es frontend: src/App.tsx, src/styles.css,
src/components.tsx, src/PublicProfile.tsx y componentes nuevos.
Said y Codex trabajan en server/ y tests/. El integrador controla
src/types.ts, src/api.ts, dependencias, contratos y Git.

Primera tarea: comprueba el recorrido existente y mejora la claridad
de registrar mascota, abrir QR y enviar avistamiento desde la ficha pública.
Mantén una identidad propia de Huella SD en español. Adapta a 390 px,
usa Base UI para diálogos, Sonner para avisos, foco visible y estados
de carga y error. Las animaciones serán breves, con movimiento reducido.

No cambies endpoints ni campos de la API. No añadas cobros, GPS continuo,
push ni funciones premium ficticias. Distingue los datos de demostración.
No cambies de rama ni instales paquetes en la carpeta de Live Share.

Explica el enfoque antes de editar. Al terminar indica archivos cambiados,
comportamiento, resultado de npm run build y pendientes reales.
Nosotros revisamos y decidimos la integración.
```

## Said con Codex: backend y pruebas

```text
Estamos desarrollando Huella SD. Lee AGENTS.md y docs/ARQUITECTURA.md.
Trabajas exclusivamente en server/ y tests/. Claude trabaja en frontend;
el integrador controla contratos, src/types.ts, src/api.ts y dependencias.

Primera tarea: ejecuta las pruebas y comprueba aislamiento entre dos cuentas,
proyección pública de mascotas y rotación del QR. Añade comprobaciones
significativas donde falten y corrige fallos reproducibles.

La respuesta pública no debe filtrar notas privadas, microchip, email,
identificador del propietario ni coordenadas de los reportes. Solo el dueño
puede editar sus mascotas, leer sus avistamientos y cambiar sus cuidados.
Los avistamientos públicos se guardan en la bandeja privada correspondiente.
La comunidad solo incluye mascotas lost con publishCommunity verdadero.

Conserva Node 22 y SQLite local. No cambies nombres de endpoints ni formatos
sin proponer el cambio al integrador. No agregues servicios externos o pagos.
En Live Share no cambies ramas ni ejecutes instalaciones simultáneas.

Trabaja por tarea pequeña. Entrega archivos, fallo que corregiste,
resultado de npm run test y cualquier límite conocido. Debemos poder
explicar y reproducir cada cambio.
```

## Tú con Codex: integración

```text
Actúa como apoyo de integración de Huella SD. Lee AGENTS.md,
docs/PLAN_EQUIPO.md y docs/ARQUITECTURA.md.
Claude modifica frontend y Said con Codex modifica server/ y tests/.
Yo decido los contratos, dependencias, merges y alcance del producto.

Primera tarea: revisa git status y las entregas recibidas sin sobrescribir
cambios en curso. Detecta incompatibilidades de API y comunícalas antes de
editar. Mantén src/types.ts y src/api.ts como referencia común.

Después de combinar una entrega, ejecuta npm run check. Comprueba con dos
sesiones: crear mascota, abrir ficha pública, reportar avistamiento y verlo
solo como propietario. Revisa que los datos persistan al recargar.

Actualiza README con lo que realmente funciona. La demo usa datos ficticios.
No describas interés comercial como cobro ni recordatorios internos como
notificaciones externas. Solo publica en GitHub cuando yo lo autorice.
Devuelve un resumen de cambios, verificaciones y próximo bloqueo concreto.
```

## Tareas siguientes listas para asignar

| Destino | Tarea acotada | Se acepta cuando |
| --- | --- | --- |
| Claude | Pulir la ficha pública en móvil | Foto, contacto autorizado y formulario de avistamiento son legibles y accesibles a 390 px. |
| Claude | Mejorar el diálogo QR | Puede abrir, copiar y descargar el enlace correcto; explica el acceso desde otro dispositivo. |
| Said + Codex | Comprobar permisos cruzados | La cuenta B no puede leer o modificar recursos privados de A. |
| Said + Codex | Fortalecer datos y validación | Fechas, imágenes y campos inválidos se rechazan con respuestas útiles. |
| Integrador | Ensayar reencuentro | Una sesión pública envía un aviso y el propietario lo ve tras actualizar su bandeja. |
| Tú y Said | Validar propuesta comercial | Registran observaciones reales y distinguen interés, uso y pago. |
