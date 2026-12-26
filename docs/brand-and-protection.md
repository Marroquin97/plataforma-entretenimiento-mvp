# PlayZone: identidad y protección

## Identidad visual

Paleta centralizada en `src/app/globals.css`:

| Uso | Color |
| --- | --- |
| Fondo obsidiana | `#080d19` |
| Superficies | `#101a2b`, `#16243a` |
| Acción principal cobalto | `#4f7cff` |
| Acento jade | `#65e6bd` |
| Recompensas virtuales | `#f2c66d` |

Tipografía de sistema sin descargas externas. Gradientes y movimientos ligeros,
con soporte para movimiento reducido. Las ilustraciones de cada juego conservan
su temática; el catálogo y los controles pertenecen a la identidad de PlayZone.

## Animaciones e integración

Un iframe muestra las animaciones originales del proveedor. No cambia su calidad
ni convierte los gráficos sencillos de los motores propios en arte elaborado.
La configuración `src/config/games-catalog.ts` contiene las categorías, rutas,
fuentes y URLs. Los doce externos conservan puntos independientes de PlayZone.

Para un juego nuevo, utilizar un enlace oficial autorizado para publicación,
comprobar controles móviles, publicidad y disponibilidad, y asignar categorías.
No extraer URLs temporales de otra web de demos. El acceso gratuito a una demo
no demuestra que su publicación en otra plataforma esté autorizada.

Fuentes del modelo de integración:
- https://gamemonetize.com/faq
- https://gamedistribution.com/publishers/embedded-links/

## Protección técnica aplicada

`next.config.ts` desactiva la cabecera identificadora de Next y establece:
- bloqueo de incrustación de PlayZone en sitios de terceros;
- bloqueo de objetos embebidos y limitación de los proveedores de iframe;
- bloqueo de cámara, micrófono y geolocalización;
- `nosniff`, política de referente y restricción de la URL base.

Estas medidas no son una auditoría integral ni protegen la propiedad intelectual.
El código enviado al navegador y sus imágenes siguen siendo descargables.
Las cabeceras no reemplazan autenticación, autorización o controles de base de datos.

## Protección del proyecto: acciones pendientes del propietario

El 23 de diciembre de 2026 la API pública de GitHub identificó el repositorio
`Marroquin97/plataforma-entretenimiento-mvp` como público. No se modificó su visibilidad.
Si se quiere restringir acceso futuro al código, revisar primero la autorización
del despliegue en Render y después decidir el cambio a privado. Eso no elimina
copias que ya hayan sido descargadas.

Habilitar 2FA en las cuentas propietarias, revisar colaboradores, limitar permisos,
mantener copias de seguridad y verificar que las claves estén en el entorno del
servidor. `.env` está excluido por Git; en los archivos de entorno versionados solo
se encontró `.env.example` y el archivo de tipos `next-env.d.ts`. Esto no sustituye
una revisión del historial en busca de credenciales expuestas.

Para una posible venta, preparar inventario de código propio, dependencias,
recursos y permisos de terceros. Los juegos externos no pasan a ser propiedad
de PlayZone por estar incrustados. No se ha establecido una valoración comercial
ni se afirma que el producto esté listo para apuestas con dinero real.
