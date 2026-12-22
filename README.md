# Plataforma de entretenimiento MVP

MVP mobile-first con Next.js, Tailwind CSS, Node.js/TypeScript, PostgreSQL/Prisma y contenedor Android mediante Capacitor.

> **Free-to-Play obligatorio:** todos los saldos son fichas virtuales sin valor monetario. No se conecta ninguna pasarela ni se procesan depósitos, retiros o transferencias de dinero real.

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

Las ofertas se editan en `src/config/affiliates.ts`: nombre, bono, código, URL y condiciones. Los destinos de ejemplo quedan inactivos hasta reemplazarlos. `/admin` muestra clics por oferta, origen y juego; no mide registros, depósitos ni conversiones del socio.

## Despliegue y configuración

1. Configura PostgreSQL y `DATABASE_URL`, `ADMIN_TOKEN`, `PF_ENCRYPTION_KEY`, `CRASH_RUNTIME_TOKEN` en el alojamiento. Usa HTTPS y una conexión PostgreSQL con TLS en producción. No publiques secretos como variables NEXT_PUBLIC.
2. Ejecuta `npm ci`, `npx prisma generate` y `npx prisma db push` sobre una base nueva (en bases existentes, revisa los cambios y crea respaldo antes de sincronizar). Compila con `npm run build` y arranca con `npm start`.
3. El servicio necesita un proceso Node persistente para Socket.IO y Crash. Un despliegue que ejecute solamente funciones Next.js no inicia `server.mjs`. La portada compila sin base de datos; cuentas, fichas, juegos y tracking requieren PostgreSQL operativo y muestran errores controlados si está ausente.
4. Para Android configura `CAPACITOR_SERVER_URL` con la URL HTTPS y sincroniza de nuevo. Los enlaces de afiliados usan `target="_blank"` y `rel="noopener noreferrer sponsored"`. Verifica la apertura en navegador en un dispositivo antes de distribuir el APK.

Para una prueba gratuita, crea un Web Service en [Render](https://render.com/docs/free) conectado a este repositorio, con build `npm ci && npx prisma generate && npm run build` y start `npm start`. Conecta una base [Neon Free](https://neon.com/pricing) mediante DATABASE_URL y aplica el esquema antes de usar las cuentas. Render suspende servicios gratuitos inactivos y los recomienda para pruebas, no para producción. Crash mantiene actividad de base de datos y puede consumir la cuota de Neon.

Los planes gratuitos tienen cuotas y pueden suspender servicios inactivos; no se garantiza disponibilidad continua ni costo cero. No hay un despliegue público ni APK actualizado verificados por esta compilación.

## Verificación web y Android

```bash
npm run typecheck
npm run build
npx cap sync android
```

Para compilar el APK se necesita Android Studio, Android SDK y JDK 21; este repositorio configura Capacitor para conectarse a una URL HTTPS del backend Next.js mediante `CAPACITOR_SERVER_URL`.
