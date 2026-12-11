# Instrucciones de trabajo para Huella SD

## Objetivo

Construir una aplicación propia de identificación de mascotas y coordinación del reencuentro, con un MVP demostrable y comprensible por los dos integrantes del concurso. Las instrucciones del usuario prevalecen sobre este documento.

## Arranque y comprobaciones

- Usa Node 22.18 o posterior compatible con `node:sqlite`.
- Instala con `npm ci`; inicia con `npm run dev`.
- Antes de entregar código, ejecuta `npm run check` y reporta el resultado real.
- Mantén `package-lock.json` sincronizado. Acuerda cambios de dependencias con el integrador.

## Propiedad de archivos

- **Claude Code / frontend:** `src/App.tsx`, `src/styles.css`, `src/components.tsx`, `src/PublicProfile.tsx` y nuevos componentes visuales.
- **Said + Codex / backend:** `server/`, `tests/`, validaciones, permisos y persistencia.
- **Integrador:** `src/types.ts`, `src/api.ts`, `package.json`, `package-lock.json`, configuración, documentación e integración de Git.
- Si una tarea exige salir de esa propiedad, explica el contrato requerido al integrador antes de editar. No sobrescribas cambios ajenos.

## Contratos y alcance

- Consulta `docs/ARQUITECTURA.md` antes de consumir o cambiar endpoints.
- El backend es la autoridad para autenticación, propiedad y proyección de datos públicos.
- Las notas privadas, microchip, correo y coordenadas de reportes no deben aparecer en respuestas públicas.
- Las publicaciones comunitarias requieren estado `lost` y consentimiento `publishCommunity`.
- Los planes registran interés; no simules cobros o servicios premium efectivos.
- Los recordatorios son internos a la aplicación. No anuncies push, correo, SMS o seguimiento GPS.
- No agregues servicios externos, pagos o IA en el producto por defecto. Claude y Codex se utilizan como apoyo al desarrollo.

## Diseño

Para cambios de interfaz lee `.agents/skills/emil-design-eng/SKILL.md`. Para animaciones lee `.agents/skills/animate/SKILL.md` y sus recetas. Conserva su licencia y procedencia. Usa Base UI para diálogos y Sonner para notificaciones.

Mantén español claro, navegación con teclado, foco visible, mensajes de error útiles y diseño adaptable a celular. Usa transiciones breves de `transform` y `opacity`, con alternativa para movimiento reducido. Las acciones repetitivas de teclado no necesitan animación. Evita indicadores inventados de seguridad, salud o impacto.

## Colaboración

En Live Share todos editan el mismo checkout. Solo el integrador cambia la rama, instala dependencias, crea commits y hace push. No ejecutes `git switch`, `git reset`, limpieza de archivos ni instalaciones simultáneas mientras otra persona trabaja.

Con clones independientes, cada persona usa su rama y entrega un cambio pequeño con archivos, comportamiento y validación. El integrador combina los cambios y vuelve a comprobar el recorrido completo.

## Datos y entrega

No subas `.env`, `data/`, credenciales, imágenes personales o bases de datos de usuarios. Usa datos ficticios para las demostraciones. Mantén las restricciones reales en el README y los criterios de entrega en `docs/PLAN_EQUIPO.md`.

No publiques, actives cobros ni envíes mensajes a terceros sin autorización del usuario. No prometas ganar el concurso. Toda salida de IA debe revisarse y poder ser explicada por los integrantes.
