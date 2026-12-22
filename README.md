# Plataforma de entretenimiento MVP

MVP mobile-first con Next.js, Tailwind CSS, Node.js/TypeScript, PostgreSQL/Prisma y contenedor Android mediante Capacitor.

> **Free-to-Play obligatorio:** todos los saldos son fichas virtuales sin valor monetario. No se conecta ninguna pasarela ni se procesan depósitos, retiros o transferencias de dinero real.

## Publicar en Render + Neon en 4 pasos

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/Marroquin97/plataforma-entretenimiento-mvp)

1. **Crea una base dedicada en Neon Free.** En Neon → Connect, copia la conexión PostgreSQL con TLS (`sslmode=require`). Usa preferentemente la conexión directa para aplicar el esquema. No la publiques en GitHub.
2. **Pulsa Deploy to Render.** Conecta GitHub y pega la conexión de Neon en el campo `DATABASE_URL` del formulario del Blueprint. Confirma el servicio Free. Para cambiarla después: servicio → Environment → DATABASE_URL. Render generará los tres secretos y ejecutará instalación, Prisma y compilación automáticamente.
3. **Comprueba y administra.** Abre `https://TU-SITIO.onrender.com/api/health`: debe mostrar `status: ok` y `database: connected`. En Render → Environment copia `ADMIN_TOKEN` y úsalo en `https://TU-SITIO.onrender.com/admin`. Allí verás usuarios y clics por oferta, origen y juego.
4. **Administra tus ofertas desde el celular.** En `/admin`, edita título, insignia, descripción, código, enlace HTTPS, botón y condiciones de cada oferta. Marca «Activar oferta en la web» y pulsa «Guardar cambios». Puedes desactivarla en el mismo formulario. No necesitas editar GitHub ni volver a desplegar. Usa las promociones y enlaces aprobados por tus socios.

**Base de datos:** el repositorio usa `prisma db push --accept-data-loss` porque todavía no tiene migraciones. En cada despliegue sincroniza el esquema y puede eliminar datos si hay cambios incompatibles. Usa una base dedicada y respalda antes de cambiar el esquema. Conserva `PF_ENCRYPTION_KEY` entre despliegues para poder leer las rondas guardadas.

**Alcance del plan gratuito:** [Render Free](https://render.com/docs/free) suspende servicios inactivos y tiene cuotas; [Neon Free](https://neon.com/pricing) también limita recursos. El endpoint de salud diagnostica disponibilidad, no garantiza servicio permanente ni evita la suspensión. Crash y las consultas de salud consumen recursos de PostgreSQL. El Blueprint selecciona Free, pero no garantiza costo cero fuera de las cuotas ni ingresos por afiliación.

`SANDBOX_MODE=false` no habilita pagos: PlayZone sigue usando exclusivamente fichas virtuales. El Blueprint inicia `npm start`, incluido el servidor Socket.IO de Crash. La aprobación de socios y las URLs reales siguen siendo necesarias para monetizar.

## Requisitos

- Node.js 22+, npm 10+
- Docker Desktop / Docker Engine
- Para Android: Android Studio, Android SDK y JDK 21

## Desarrollo local

```bash
cp .env.example .env
docker compose up -d db
npm install
npx prisma generate
npx prisma db push
npm run dev
```

Abre http://localhost:3000. La ruta `/admin` usa el token configurado en `ADMIN_TOKEN`. Cambia el token de ejemplo antes de compartir el servicio. `POST /api/faucet` entrega 500 fichas gratis cada 12 horas. Los seis juegos están en `/games/crash`, `/games/mines`, `/games/plinko`, `/games/dice`, `/games/limbo` y `/games/fortune`. Las rondas guardan sus apuestas y resultados en PostgreSQL. Cambia `PF_ENCRYPTION_KEY` y `CRASH_RUNTIME_TOKEN` por valores aleatorios antes de compartir el servicio.

## Levantar aplicación y base de datos con Docker

```bash
cp .env.example .env
docker compose up --build
```

Abre http://localhost:3000. PostgreSQL escucha en `localhost:5432`; Compose sincroniza el esquema con Prisma antes de arrancar el backend.

## Generar APK Android

Capacitor empaqueta la web desplegada en un WebView. Primero despliega el sitio Next.js con sus API y configura una URL HTTPS pública del servidor:

1. Instala Android Studio y el SDK Android. Define `CAPACITOR_SERVER_URL=https://TU-DOMINIO` en la terminal donde ejecutarás los comandos de Capacitor.
2. Instala dependencias: `npm install`.
3. Crea el proyecto nativo: `npx cap add android` (solo la primera vez).
4. Sincroniza Capacitor: `npx cap sync android`.
5. Abre Android Studio: `npx cap open android`.
6. En Android Studio selecciona **Build > Build Bundle(s) / APK(s) > Build APK(s)**.
7. El APK debug se genera en `android/app/build/outputs/apk/debug/app-debug.apk`.

Para compilar desde terminal, después de instalar Android SDK y configurar `ANDROID_HOME`:

```bash
npx cap add android
npx cap sync android
cd android
./gradlew assembleDebug
```

El APK queda en `android/app/build/outputs/apk/debug/app-debug.apk`. `capacitor.config.ts` lee `CAPACITOR_SERVER_URL` del entorno del proceso; define la URL HTTPS del backend Next.js antes de ejecutar `npx cap sync android`. No uses una URL localhost en el APK instalado en un teléfono.

## Estado del MVP

Incluye seis juegos sandbox (Crash, Mines, Plinko, Dice, Limbo y Fortune Slot), resultados HMAC-SHA256 verificables, semilla de servidor cifrada en reposo, historial de apuestas, ledger transaccional de créditos y bloqueo optimista de saldo. Crash usa Socket.IO con rondas globales. Las cuentas se registran en `/api/auth/register`, reciben un ID único y usan sesiones HttpOnly con contraseñas `scrypt`. El registro entrega 1,000 fichas y registra el bono en el ledger. La recarga entrega 500 cada 12 horas o con saldo menor a 100, con bloqueo transaccional para evitar duplicados simultáneos. Las rutas bancarias responden 410.

Las ofertas se administran en `/admin` y se guardan en la tabla `AffiliateOffer`. `src/config/affiliates.ts` solo aporta los tres registros iniciales cuando la tabla está vacía: se crean desactivados y nunca reemplazan ediciones existentes. Los cambios llegan a nuevas visitas inmediatamente y a páginas abiertas al volver a enfocarlas o en aproximadamente 60 segundos. Si PostgreSQL no responde, se ocultan las ofertas; no se publican ejemplos como respaldo. `/admin` muestra clics por oferta, origen y juego; no mide registros, depósitos ni conversiones del socio.

## Verificación web y Android

```bash
npm run typecheck
npm run build
npx cap sync android
```

Para compilar el APK se necesita Android Studio, Android SDK y JDK 21; este repositorio configura Capacitor para conectarse a una URL HTTPS del backend Next.js mediante `CAPACITOR_SERVER_URL`.

## Administración móvil y material de lanzamiento

- El despliegue de Render aplica el nuevo modelo con el comando Prisma del Blueprint. En local, ejecuta `npx prisma generate` y `npx prisma db push`. No se ha aplicado el esquema a una base remota desde este repositorio.
- La API pública `/api/affiliates` entrega solo ofertas activas con URLs válidas. `/api/admin/affiliates` requiere ADMIN_TOKEN para guardar. Si dos sesiones editan la misma oferta, la edición antigua recibe un conflicto y debe recargar el panel.
- El token se conserva únicamente en sessionStorage de la pestaña. Usa «Cerrar sesión» al terminar en dispositivos compartidos.
- [AFILIADOS_KIT.md](AFILIADOS_KIT.md): solicitudes ES/EN para cuatro programas, sin afirmar aprobación ni métricas inexistentes.
- [MARKETING_CERO_PESOS.md](MARKETING_CERO_PESOS.md): cinco guiones de 15 segundos y notas de medición.
