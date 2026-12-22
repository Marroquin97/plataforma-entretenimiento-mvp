# Plataforma de entretenimiento MVP

MVP mobile-first con Next.js, Tailwind CSS, Node.js/TypeScript, PostgreSQL/Prisma y contenedor Android mediante Capacitor.

> **Sandbox obligatorio:** todos los saldos son créditos virtuales de prueba. No se conecta ninguna pasarela, SPEI u OXXO real; los depósitos son un webhook simulado. Los retiros son solicitudes demostrativas. No hay dinero real ni valor de canje.

## Requisitos

- Node.js 22+, npm 10+
- Docker Desktop / Docker Engine
- Para Android: Android Studio, Android SDK y JDK 17

## Desarrollo local

```bash
cp .env.example .env
docker compose up -d db
npm install
npx prisma generate
npx prisma db push
npm run dev
```

Abre http://localhost:3000. La ruta `/admin` usa el token configurado en `ADMIN_TOKEN`. Cambia el token de ejemplo antes de compartir el servicio. El endpoint `POST /api/deposit` acepta `{ "amount": 100, "method": "SPEI", "bonus": true }`; solo devuelve un comprobante de simulación. Los seis juegos están en `/games/crash`, `/games/mines`, `/games/plinko`, `/games/dice`, `/games/limbo` y `/games/fortune`. Las rondas guardan sus apuestas y resultados en PostgreSQL. Cambia `PF_ENCRYPTION_KEY` y `CRASH_RUNTIME_TOKEN` por valores aleatorios antes de compartir el servicio.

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

Incluye seis juegos sandbox (Crash, Mines, Plinko, Dice, Limbo y Fortune Slot), resultados HMAC-SHA256 verificables, semilla de servidor cifrada en reposo, historial de apuestas, ledger transaccional de créditos y bloqueo optimista de saldo. Crash usa Socket.IO con rondas globales. Las cuentas se registran en `/api/auth/register`, reciben un ID único y usan sesiones HttpOnly con contraseñas `scrypt`. Los depósitos de prueba se acreditan directamente al saldo/puntos del usuario con referencia idempotente; `/api/transfer` permite transferir puntos entre usuarios registrados de forma atómica.

Los pagos, SPEI, OXXO, retiros y transferencias bancarias reales no están habilitados. `SANDBOX_MODE=true` solo acredita créditos virtuales. Antes de producción hay que integrar una pasarela autorizada, verificar la firma de sus webhooks, usar `DATABASE_URL` con TLS, rotar `PF_ENCRYPTION_KEY`, `ADMIN_TOKEN` y `CRASH_RUNTIME_TOKEN`, activar HTTPS y completar los controles legales, antifraude, KYC/AML y límites de operación.

## Verificación web y Android

```bash
npm run typecheck
npm run build
npx cap sync android
```

Para compilar el APK se necesita Android Studio, Android SDK y JDK 17; este repositorio configura Capacitor para conectarse a una URL HTTPS del backend Next.js mediante `CAPACITOR_SERVER_URL`.
