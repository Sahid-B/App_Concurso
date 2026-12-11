# Despliegue completo de Huella SD

## Configuración vigente: demo gratuita

El usuario eligió una demostración gratuita. `render.yaml` ahora selecciona Free, sin disco, y `DATABASE_PATH=/tmp/huella.sqlite`. Los datos pueden perderse al reiniciar o desplegar: usar datos ficticios. Las instrucciones de disco y Starter que siguen son una alternativa de pago, no la configuración actual.

Para crear manualmente: Node, main, raíz vacía, build `npm ci --include=dev && npm run check`, start `npm start`, Health Check Path `/api/health`. Variables: `NODE_VERSION=24.14.0`, `NODE_ENV=production`, `DATABASE_PATH=/tmp/huella.sqlite`. Render proporciona PORT. No importar el .env local. APP_URL debe ser el origen HTTPS real o puede omitirse con el cambio de server/index.mjs que usa RENDER_EXTERNAL_URL.

El integrador debe subir los archivos de configuración a GitHub antes de desplegar. Seleccionar After CI Checks Pass para el despliegue automático. Si Render pide tarjeta para verificar la cuenta, la configuración Free no evita ese requisito; no contratar un plan de pago para sortearlo.

Comprobar estado Live, `/api/health`, cuenta ficticia, mascota, QR desde otra sesión y avistamiento privado. Free se suspende por inactividad; abrir antes de la presentación. Si la base se borra, los QR de sus registros anteriores dejan de funcionar.

## Alternativa con persistencia (requiere pago)

La configuración `render.yaml` publica la interfaz compilada y Express en un mismo servicio. Conserva SQLite en `/var/data/huella.sqlite`, dentro de un disco persistente. No utiliza Vercel ni requiere cambiar los endpoints del cliente.

## Activación por el integrador

1. Incorporar `render.yaml`, `.github/workflows/check.yml` y el cambio de `server/index.mjs` en GitHub, rama `main`.
2. En Render, elegir **New > Blueprint**, conectar el repositorio y revisar la configuración detectada. El servicio Starter y su disco tienen costo: comprobar el precio antes de confirmar su creación.
3. Confirmar la creación solo si se acepta el costo. La instalación y las comprobaciones se ejecutan antes del arranque. Render proporciona `PORT` y `RENDER_EXTERNAL_URL`; no importar el `.env` local.
4. Abrir la URL HTTPS asignada. Comprobar `/api/health`, registro de cuenta, mascota, QR desde otra sesión y avistamiento privado. Reiniciar el servicio y comprobar que persisten los datos.

La aplicación usa `APP_URL` si está definida; en caso contrario usa `RENDER_EXTERNAL_URL`. Al conectar un dominio propio, establecer `APP_URL` con su origen HTTPS y volver a desplegar. Mantener estable el dominio para conservar los QR impresos.

## Integración continua

GitHub Actions ejecuta `npm ci` y `npm run check` para cada push a `main` y pull request. `autoDeployTrigger: checksPass` indica a Render que espere las comprobaciones de GitHub antes de desplegar. La compilación de Render vuelve a ejecutar `npm run check`; si falla, no publica esa compilación. Comprobar en Settings que Auto-Deploy figura como **After CI Checks Pass**.

## Acceso social opcional

El correo y contraseña funcionan sin claves externas. Para activar Google, configurar `GOOGLE_CLIENT_ID` en Render y registrar el origen HTTPS exacto en Google Identity Services. Para GitHub, configurar `GITHUB_CLIENT_ID` y `GITHUB_CLIENT_SECRET` en Render; el callback de la OAuth App debe ser `https://DOMINIO/api/auth/github/callback`. No subir secretos al repositorio.

## Datos y operación

El despliegue crea una base nueva: no copia cuentas ni fotos de la computadora. La comunidad incluye ejemplos ficticios identificados como demo. No copiar bases personales al repositorio.

Mantener una sola instancia con este disco SQLite. Preparar y probar copias de seguridad antes de admitir datos reales. Revertir código no revierte la base de datos: evaluar compatibilidad antes de restaurar una versión. Los límites de solicitudes permanecen en memoria y no hay recuperación de contraseña ni envíos externos. AdSense y las funciones nuevas propuestas no forman parte de este despliegue.
