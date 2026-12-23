# Catálogo y aislamiento de cuentas

## Catálogo

`src/config/games-catalog.ts` es la única fuente de rutas, categorías, nombres,
iconos, colores y URLs. Hay 12 variantes visuales de los seis motores existentes
(no doce mecánicas nuevas) y doce juegos externos. Las rutas originales siguen
funcionando. Las variantes nativas comparten las reglas y el saldo PTS del usuario
autenticado; no se modificaron probabilidades ni tablas de premios.

Para añadir una variante, definir un ID único, `type: 'native'`, `engine`, nombre,
icono, gradiente Tailwind completo y categorías. La página se genera al compilar.
Para cambiar un externo, editar `url` y `source` de su entrada. El hostname debe
estar en `allowedEmbedUrl`; usar únicamente el embed autorizado por el proveedor.
No apuntar a páginas de catálogo o páginas de apuestas con dinero real.

Las URLs de GameMonetize se obtuvieron de sus snippets públicos el 23 de diciembre
de 2026; las doce respondieron HTTP 200. Esto no certifica el funcionamiento de
todos sus recursos, anuncios, controles móviles o restricciones territoriales.
Fishing Game está publicado como juego de escritorio. El usuario puede reintentar
si el proveedor falla. El iframe solo se crea al pulsar Jugar, tiene sandbox, no
recibe credenciales de PlayZone ni puede acreditar PTS. No se añade puente
postMessage para confiar en puntuaciones externas. Los proveedores pueden mostrar
publicidad; las condiciones del catálogo siguen aplicando.

No se agregaron dependencias de pago, compras ni servicios nuevos. Los prompts de
afilación a apuestas reales se excluyen de las salas de juego compartidas y no se
agregan a los embeds.

## Cuentas

- La cookie HttpOnly existente sigue siendo la autoridad de autenticación.
- Las mutaciones de juegos y faucet exigen `x-playzone-user` coincidente con la
  sesión. No es una credencial: evita que una pestaña antigua use inadvertidamente
  la nueva sesión. Clientes anteriores deben recargar después del despliegue.
- Lecturas privadas y autenticación llevan `Cache-Control: private, no-store`.
- Cierre/cambio de sesión invalida estado y peticiones pendientes en otras pestañas.
  LocalStorage contiene solo un marcador de invalidación y favoritos por ID de
  usuario, nunca tokens o saldos.
- GET de juegos devuelve el ID autenticado. El cliente deja de usar resultados
  de una identidad anterior y detiene las jugadas automáticas al desmontar.
- Inicio de jugadas bloquea la fila del usuario antes de comprobar rondas activas,
  para serializar inicios simultáneos de una misma cuenta. Saldo y libro de
  movimientos continúan en transacciones; cobrar/revelar filtra por usuario.

## Rendimiento

- Links de Next reemplazan recargas completas del catálogo. Prefetch masivo de
  las 24 salas está desactivado; búsqueda/filtros se resuelven en memoria.
- Socket.IO se importa únicamente al entrar a Crash y conserva una conexión
  estable al cambiar de jugada.
- Sincronización de una jugada Crash pasa de 500 ms a 2 segundos, sin peticiones
  solapadas y se pausa con la pestaña oculta. El cambio de fase fuerza una lectura.
- El runtime usa temporizador secuencial, conserva la ronda global en memoria y
  no permite ticks superpuestos. Mantiene el intervalo de 100 ms durante RUNNING;
  usa 500 ms fuera de la ronda. Requiere una sola instancia del runtime, como el
  despliegue actual; no es una solución de coordinación multi-instancia.
- Snapshot elimina la suma de todo el historial y usa `User.totalPlayed`, que el
  motor incrementa transaccionalmente. Si se importaron datos históricos sin ese
  acumulador, debe reconciliarse antes de usar esa estadística.
- Tarjetas usan render diferido, animaciones de transform y reduced-motion.

## Comprobaciones

Ejecutar `node --test tests/playzone.test.cjs`, `npm run typecheck` y `npm run build`.
Las pruebas de API/servicio usan dobles de autenticación y Prisma: verifican
rechazo de identidades cruzadas, pertenencia de rondas, catálogo y política de
caché; no sustituyen una prueba con PostgreSQL.

Prueba pendiente con base de datos de ensayo (no utilizar cuentas reales):
1. Crear A y B en perfiles independientes; cada uno inicia con 1000 PTS.
2. Jugar y recargar A; comprobar que B permanece intacto.
3. Intentar cobrar la ronda A desde B: debe responder 404 y no crear movimientos.
4. Cambiar de cuenta con dos pestañas abiertas: la anterior debe limpiar saldo y
   rechazar acciones antiguas con 409; al recargar debe mostrar la cuenta nueva.
5. Enviar dos inicios simultáneos de Mines para A: solo uno debe permanecer activo.
6. Comprobar faucet concurrente, saldo/libro de movimientos y liquidación Crash.
7. Probar embeds en Android y escritorio y medir latencia p50/p95 en Render.

No hay DATABASE_URL configurada en este entorno de trabajo. No se afirma una
mejora medida de latencia en producción ni verificación integral de PostgreSQL.

Verificación local completada: 11 pruebas automatizadas, typecheck y build;
portada y 24 rutas generadas respondieron HTTP 200 en el servidor de producción
local; ruta desconocida respondió 404; API de juegos anónima 401; cabeceras de
caché privada comprobadas por HTTP. No se ejecutó un navegador gráfico.
