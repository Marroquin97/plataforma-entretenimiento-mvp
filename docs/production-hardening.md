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

`prisma generate` solamente genera el cliente; no ejecutar `prisma db push`, `prisma migrate reset` ni comandos de esquema contra producción. Para probar el servidor sin escrituras de Crash, iniciar con `DATABASE_URL` ausente (`DATABASE_URL='' npm start`). Las operaciones que dependen de datos deben fallar de forma controlada en ese modo.

## Criterios para staging y posterior producción

1. Verificar que la rama independiente no dispare despliegues de producción. No aplicar el blueprint en automático; comprobar el nombre del servicio activo, rama, comando de build, health check y plan existente.
2. Confirmar respaldo/restauración en Neon y que staging tenga una **URL de conexión distinta**. No exponer cadenas de conexión. Obtener una restauración de prueba sin modificaciones de los originales y respetar límites del plan gratuito.
3. Configurar `PUBLIC_APP_ORIGINS` únicamente si hay dominios adicionales; Render proporciona `RENDER_EXTERNAL_URL`. Cada origen debe ser HTTP(S) exacto, sin ruta, comodines ni credenciales. Verificar el origen de la app Android y cualquier dominio personalizado en staging. En desarrollo/Docker sin orígenes remotos se admiten los loopback del puerto configurado.
4. Probar login, registro con cuenta de prueba, logout, panel administrativo, la app móvil, juego y auto-cashout con fichas de prueba en staging. Confirmar que un origen ajeno se rechaza y que el estado en tiempo real funciona en el dominio autorizado.
5. Verificar sin revelar valores que los secretos necesarios están configurados. **No rotar `PF_ENCRYPTION_KEY`** sin diseñar una migración que contemple todos los datos cifrados existentes; su cambio puede impedir la liquidación de rondas. Revisar el fallback de desarrollo, los límites de peticiones/abuso, los efectos secundarios del GET administrativo, los flujos de fallo de registro/sesión y las dependencias antes de liberar.
6. Revisar el diff completo y hacer una prueba de rollback. Solo tras una autorización nueva, acordar el cambio del comando de build activo (sin modificación automática de esquema), comprobar el plan de despliegue y decidir sobre merge/despliegue. No iniciar recursos facturables.

La fase 2 es incremental: pasar las pruebas unitarias no equivale a validar integración con Neon o a certificar seguridad completa. No usar este documento como autorización de producción.

## Fase 2 — controles de abuso y configuración segura

- Límites por ventana de un minuto. Por proceso: 120 login, 40 registro, 120 administración, 300 clics y 300 nuevos handshakes Socket.IO. Por origen de red verificado: 15, 8, 30, 60 y 45 respectivamente. Login añade una cuota de 12 intentos/minuto por cuenta normalizada (incluso si cambia la IP). Respuestas HTTP limitadas: `429`, `Retry-After`, `Cache-Control: no-store`. El posible bloqueo temporal de una cuenta, NAT compartido y ventanas fijas se deben valorar con tráfico real de staging.
- Los contadores están en memoria, con límite de claves y vencimiento. No crean tablas, no usan Redis ni requieren un servicio de pago. Se reinician al reiniciar el proceso, no se comparten entre múltiples instancias y no sustituyen la protección perimetral. No se aplican a jugadas ni a la liquidación interna de Crash para no interrumpir rondas; esos casos requieren análisis específico.
- Render: aplicar los límites globales y por cuenta mientras no se confirme la cadena del proxy. Para activar la cuota por IP en Render, verificar en staging la ruta de ingreso y qué valores de `X-Forwarded-For` agrega o sobrescribe el proveedor; comprobar que una cabecera inventada por el cliente no permite cambiar la IP seleccionada. Sólo entonces configurar `RATE_LIMIT_TRUST_PROXY_HOPS` (número exacto de proxies de confianza, desde la derecha). Sin proxy se usa la IP del socket. Nunca se adivina ni se confía en la primera IP suministrada por el cliente. Los valores no se registran; el origen IPv6 se agrupa por /64.
- Se elimina el fallback público de `PF_ENCRYPTION_KEY`. Con `DATABASE_URL` configurada, un secreto de cifrado o de auto-cashout ausente/placeholder impide arrancar el servidor. La administración se deshabilita si su token está ausente o es un placeholder. Las claves existentes no se reescriben y el esquema AES-256-GCM/derivación SHA-256 no cambia. Se probó la lectura de un cifrado creado con el formato anterior y la misma clave. **Antes de desplegar, comprobar que la clave existente es válida y que la restauración de staging puede descifrar las rondas; si se usó el antiguo fallback, no sustituirlo a ciegas: diseñar una migración de cifrado aislada.** Generar secretos independientes de al menos 32 bytes para nuevas instalaciones; no hay rotación automática. Los ejemplos de `.env` se dejan vacíos deliberadamente.
- Npm audit: 7 paquetes afectados inicialmente (6 altos, 1 moderado, 0 críticos); tras fijar PostCSS 8.5.35 y Effect 3.22.6 dentro de sus versiones mayores, quedan 4 entradas altas (`deepmerge-ts` y `tar`, más las dependencias Prisma que reflejan la primera). No se usó `npm audit fix --force`. Los cambios de mayor de `deepmerge-ts` y `tar` deben evaluarse conjuntamente con Prisma y Capacitor/Android; no se declara la auditoría resuelta ni se han actualizado Next, Prisma o Capacitor a una versión mayor.
- Mantener actualizada la versión 15 de Next.js; Next 15.5.31 incluye la actualización oficial de seguridad de diciembre de 2026, pero no evita avisos transitivos. El soporte de mantenimiento de Next.js 15 tiene fin anunciado para enero de 2027: planificar una migración separada a Next 16 con pruebas y compatibilidad del servidor personalizado.

## Evidencia de validación — 26 de diciembre de 2026

- Commit de código `8fa37b7`: 34 pruebas automatizadas superadas, Prisma validate/generate, TypeScript, build de 41 páginas y smoke test HTTP/Socket.IO con Node.js 22.24.0. La prueba del servidor no usó una base de datos y verificó el 429 incluso con cabeceras X-Forwarded-For suministradas por el cliente. El servidor rechazó una configuración de base de datos sin clave de cifrado, antes de conectarse.
- Neon staging: restauración marcada como completa; el snapshot de pre-hardening sigue listado. Se consultó únicamente el catálogo de staging: 10 tablas y 92 columnas coinciden con el modelo Prisma generado, sin columnas faltantes, adicionales ni diferencias de tipo o nulabilidad detectadas. No se consultaron registros de usuarios ni se escribieron datos. Esto no verifica todavía índices, restricciones, todas las reglas de negocio ni descifrado de datos reales.
- Producción: main permaneció en su commit original y Render conservó su despliegue existente; no se aplicaron cambios de infraestructura. Los cuatro avisos restantes de npm y la prueba integral en staging siguen siendo condiciones de revisión antes del despliegue.


## Fase 2 — validación funcional aislada (26 de diciembre de 2026)

Se incorporó una suite de integración con PostgreSQL real. El script `tests/integration-local-postgres.mjs` crea **su propio clúster en un directorio temporal**, genera credenciales de prueba, escucha exclusivamente en 127.0.0.1, crea una base vacía, aplica el esquema de Prisma allí (sin `--accept-data-loss`), inicia la aplicación local, realiza las pruebas y detiene/elimina el clúster. No acepta CONNECTION_STRING/DATABASE_URL de entrada ni utiliza los datos de Neon. Si no puede detener un proceso de PostgreSQL, conserva el directorio temporal para un cierre seguro.

### Correcciones verificadas

- Crash: admisión únicamente durante WAITING y antes de startAt. Se bloquea la fila de la ronda antes de los bloqueos de cuenta/apuesta para serializar admisión, cobro y cierre del runtime. La respuesta de cobro ya no expone el punto de explosión antes de CRASHED. El auto-cashout exige coincidir con el objetivo que se guardó en la apuesta y que el multiplicador real lo haya alcanzado. Interfaz manual/auto ajustada para esperar una nueva ronda. Sin cambios de algoritmos de probabilidad ni esquema.
- Fichas: entradas numéricas explícitas, aceptación correcta de centavos (incluidos 1.10 y 1.13), rechazo de coerciones, fracciones de centavo, parámetros fuera de rango y acciones desconocidas. Las solicitudes inválidas no reservan saldo.
- Verificación con cuatro cuentas sintéticas, las seis variantes de motores nativos, recarga concurrente, sesión y logout, panel administrativo, clic de afiliado sintético y conciliación de saldos contra movimientos. Se verificó que cobros simultáneos no duplicaran premios, que la ronda perdida quedara cerrada y que no aparecieran depósitos, retiros ni transferencias monetarias.

### Ejecutar

Usar Node 22 y PostgreSQL instalado localmente (initdb y pg_ctl). Con `npm ci --include=dev`, generar Prisma y compilar usando la configuración de prueba descrita anteriormente, sin credenciales de producción. Después:

```sh
# Opcional, si los binarios de PostgreSQL no están en PATH:
export PLAYZONE_TEST_PG_BIN='/ruta/a/postgresql/bin'
npm run test:integration
```

Resultados: Node 22.24.0, PostgreSQL 17.12, 37 pruebas unitarias superadas, build y smoke test sin base superados, 9 grupos de integración funcional superados. El test usa datos ficticios y se ejecuta localmente; **no se ha lanzado el runtime contra staging restaurada ni producción**. No se rotaron claves ni se añadió una dependencia de PostgreSQL al proyecto.

Pendientes antes de un despliegue: revisar los cuatro avisos transitivos ya documentados, validar Android, verificar la cadena de proxies y los secretos existentes sin exponerlos, revisar límites de abuso en jugadas y probar descifrado/restauración y rollback con autorización separada. En Render, el servicio activo aún contiene el comando de compilación peligroso; no aplicar el blueprint ni fusionar esta rama hasta resolverlo. El cambio de admisión en Crash es deliberado para proteger las rondas: el usuario debe esperar a WAITING para una nueva apuesta.
