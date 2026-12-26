# PlayZone — fase 2: endurecimiento en rama aislada

Rama: `fix/production-hardening`. Este documento y sus cambios no autorizan un merge, un despliegue, una migración ni una modificación de secretos o datos de producción.

## Cambios de esta fase

- Render: el blueprint de la rama ya no ejecuta `prisma db push --accept-data-loss` en la compilación. El blueprint no ha sido aplicado al servicio en producción. Verificar también el comando real del servicio en el panel de Render antes de desplegar.
- Next.js: configuración de salida compatible con el servidor personalizado.
- Socket.IO: lista explícita de orígenes para el handshake (incluidos WebSockets); se elimina la aceptación de cualquier origen, se limita el tamaño de los mensajes entrantes y se desactiva CORS con credenciales. El canal actual únicamente publica el estado de rondas. No es un canal privado de autenticación.
- HTTP: se rechazan solicitudes de escritura de orígenes no autorizados. Se conserva el tráfico sin Origin que no se identifica como cross-site, incluido el cliente interno autenticado de Crash. Esta barrera no sustituye sesiones, autorización ni un limitador de peticiones.
- Autenticación: JSON con tipos explícitos, límite de 16 KiB de cuerpo, correo de hasta 254 caracteres y contraseña de hasta 1024 bytes. Se mantiene el mínimo de registro de 10 caracteres, el hash scrypt, las sesiones y las fichas virtuales. No se cambia ninguna cuenta existente.
- Administración y auto-cashout: comparación de secretos mediante digests de longitud fija; autorización administrativa sin caché. No se cambian valores de secretos.

## Validación reproducible sin base de datos de producción

Usar Node.js 22 (la versión definida en Render). Nunca importar un archivo `.env` de producción para estas pruebas. Emplear valores de prueba y una URL deliberadamente local/no productiva:

```sh
export DATABASE_URL='postgresql://sandbox:sandbox@127.0.0.1:1/sandbox?schema=public'
export ADMIN_TOKEN='local-test-only'
export PF_ENCRYPTION_KEY='local-test-only'
export CRASH_RUNTIME_TOKEN='local-test-only'
export NEXT_TELEMETRY_DISABLED=1
npm ci --include=dev
npx prisma generate
npm test
npm run typecheck
npm run build
node tests/smoke-server.mjs
```

`prisma generate` solamente genera el cliente; no ejecutar `prisma db push`, `prisma migrate reset` ni comandos de esquema contra producción. Para probar el servidor sin escrituras de Crash, iniciar con `DATABASE_URL` ausente (`env -u DATABASE_URL npm start`). Las operaciones que dependen de datos deben fallar de forma controlada en ese modo.

## Criterios para staging y posterior producción

1. Verificar que la rama independiente no dispare despliegues de producción. No aplicar el blueprint en automático; comprobar el nombre del servicio activo, rama, comando de build, health check y plan existente.
2. Confirmar respaldo/restauración en Neon y que staging tenga una **URL de conexión distinta**. No exponer cadenas de conexión. Obtener una restauración de prueba sin modificaciones de los originales y respetar límites del plan gratuito.
3. Configurar `PUBLIC_APP_ORIGINS` únicamente si hay dominios adicionales; Render proporciona `RENDER_EXTERNAL_URL`. Cada origen debe ser HTTP(S) exacto, sin ruta, comodines ni credenciales. Verificar el origen de la app Android y cualquier dominio personalizado en staging. En desarrollo/Docker sin orígenes remotos se admiten los loopback del puerto configurado.
4. Probar login, registro con cuenta de prueba, logout, panel administrativo, la app móvil, juego y auto-cashout con fichas de prueba en staging. Confirmar que un origen ajeno se rechaza y que el estado en tiempo real funciona en el dominio autorizado.
5. Verificar sin revelar valores que los secretos necesarios están configurados. **No rotar `PF_ENCRYPTION_KEY`** sin diseñar una migración que contemple todos los datos cifrados existentes; su cambio puede impedir la liquidación de rondas. Revisar el fallback de desarrollo, los límites de peticiones/abuso, los efectos secundarios del GET administrativo, los flujos de fallo de registro/sesión y las dependencias antes de liberar.
6. Revisar el diff completo y hacer una prueba de rollback. Solo tras una autorización nueva, acordar el cambio del comando de build activo (sin modificación automática de esquema), comprobar el plan de despliegue y decidir sobre merge/despliegue. No iniciar recursos facturables.

La fase 2 es incremental: pasar las pruebas unitarias no equivale a validar integración con Neon o a certificar seguridad completa. No usar este documento como autorización de producción.
