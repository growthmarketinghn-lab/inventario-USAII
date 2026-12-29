# USA II · Sistema de inventario administrativo
**Versión 5.0 — Next.js + TypeScript + Supabase + Vercel**

Esta entrega incorpora galerías de cinco fotografías compartidas por código de modelo, sin duplicar imágenes por número de serie ni por sucursal. Conserva los filtros avanzados, marcas, login y diseño de V4. Incluye únicamente el sistema administrativo; no contiene el catálogo público.

## Actualizar desde V4 (IMPORTANTE)

1. Realiza una copia de seguridad de la base de datos **y de los archivos del bucket privado** `inventory-images`.
2. En **Supabase → SQL Editor**, ejecuta **solo** `supabase/migrations/003_model_gallery.sql` una vez. Si vienes de V2/V3 y aún no aplicaste `002_brands_filters.sql`, aplícala primero. No ejecutes 001 de nuevo.
3. Sustituye el código de V4 por el contenido del proyecto V5; conserva las variables privadas de Supabase. Mantén `vercel.json` junto a `package.json`. La carpeta `public/` contiene solo la foto del login; nunca subas `tests/`, `app/` o `supabase/` ahí.
4. Ejecuta `npm ci` y `npm run dev`, o actualiza el repositorio y despliega en Vercel con el framework Next.js. Aplica la migración antes de desplegar, en una ventana en la que no se esté cargando fotos desde la app anterior.
5. En **Modelos**, busca un código, abre **Fotos** y carga las cinco vistas. También puedes completar su galería al abrir una serie en Artículos. Una foto se guarda una vez, y la portada y cantidad aparecen en todas las unidades automáticamente. No hay que importar el maestro ni las series otra vez por la migración.
6. Si ya tenías fotografías por serie, revisa las galerías generadas. La migración elige hasta cinco archivos existentes por código, prioriza la unidad con más fotos (da preferencia a las actuales en empate) y completa con otras unidades si hace falta. No copia archivos ni borra los originales. Las fotos antiguas permanecen archivadas en `public.images`; antes de liberar almacenamiento revisa qué objetos ya no están referenciados por `public.model_images` y respáldalos. **Nunca borres metadatos de Storage mediante SQL**. Usa las herramientas de Storage de Supabase para una limpieza voluntaria posterior de los archivos archivados no seleccionados. Para revisar las rutas que no forman parte de ninguna galería, puedes consultar (solo lectura):

   ```sql
   select i.code, i.serial, im.path
   from public.images im
   join public.items i on i.id=im.item_id
   where not exists (select 1 from public.model_images m where m.path=im.path)
   order by i.code, i.serial;
   ```

### Galerías y permisos
- Cada código posee cinco espacios, independientemente de cuántas series o tiendas lo tengan. Las nuevas series consultan la galería existente en tiempo real, incluso si todas las anteriores fueron retiradas.
- Un empleado puede completar las fotos de un modelo que tenga unidades actuales en su sucursal. Solo el administrador puede reordenar, cambiar la portada o quitar fotos, porque afecta a todas las sucursales.
- Las fotos son **de referencia del modelo**, no certifican el estado de una unidad. Precio, condición estética, notas y disponibilidad siguen por serie. El catálogo público futuro debe mostrar esa distinción.
- El panel mide modelos únicos con galería incompleta y modelos con galería completa. El filtro de Artículos cuenta unidades; desde el panel, el administrador puede abrir los modelos actuales pendientes de fotos.
- La interfaz reutiliza las URLs firmadas por sesión, evitando solicitudes repetidas para una misma fotografía. Los archivos de nuevas galerías se almacenan como `models/<gallery_id>/<uuid>.jpg` en el bucket privado; las fotos anteriores conservan su ruta para no duplicar espacio.

El campo MARCA del DBF original contiene códigos sin descripciones y está vacío para la mayoría de los modelos. Por ello la migración identifica las marcas presentes en los nombres de origen usando alias explícitos, no supone el significado de los códigos FoxPro. Los artículos no reconocidos deben completarse manualmente en Modelos. Desactivar una marca conserva las vinculaciones existentes; renombrarla actualiza las unidades por medio del modelo.

Los filtros de Artículos, Modelos, Incidencias y Auditoría se aplican antes de paginar en Supabase (también al CSV de Artículos). En Usuarios y Marcas se filtra la lista cargada; en Importaciones, los 50 registros recientes de la vista histórica. Haz clic en el encabezado de cada columna para ordenar, elegir valores o aplicar condiciones y rangos. El buscador general sigue disponible como acceso rápido.

## 1. Requisitos
- Node.js 22.x (22.13 o posterior).
- Una cuenta de Supabase y un proyecto nuevo y privado de USA II.
- Cuenta de GitHub y Vercel para publicación administrativa.
- Los archivos DBF originales de USA II. No se incluye una copia de ellos ni de sus registros en este ZIP, para no exponer información del inventario en el código.

## 2. Preparar el proyecto en Supabase

1. Crea un proyecto en Supabase y guarda su contraseña de base de datos en un lugar seguro.
2. Ve a **SQL Editor**, crea una consulta, copia el contenido completo de `supabase/migrations/001_inventory.sql` y ejecútalo una sola vez en el proyecto nuevo. La migración crea tablas, vistas, funciones, seis sucursales, políticas Row Level Security y un bucket privado llamado `inventory-images`. A continuación ejecuta `supabase/migrations/002_brands_filters.sql` y `supabase/migrations/003_model_gallery.sql` en este orden antes de iniciar V5.
3. Ve a **Authentication → Users** y crea el primer usuario (correo y contraseña segura, confirmar el correo si corresponde). No abras el registro público; desactiva la opción de permitir nuevas inscripciones si está habilitada. Las cuentas restantes serán creadas desde el panel por un administrador.
4. Abre `supabase/bootstrap_admin.sql`. Sustituye el correo de ejemplo por el correo exacto del primer usuario, ejecuta en SQL Editor y confirma que aparezca el perfil de administrador.
5. Obtén la URL del proyecto y la clave pública anon/publishable en los ajustes del proyecto. La clave **service_role** se utiliza exclusivamente en el servidor para crear usuarios, desactivar perfiles y cambiar contraseñas; nunca se debe compartir ni usar como variable NEXT_PUBLIC. Si el proyecto utiliza claves nuevas, usa la clave secreta de servidor adecuada.
6. En Storage confirma que el bucket sea privado y que el tamaño de archivo configurado sea al menos 5.5 MB. No hagas público el bucket.

## 3. Ejecutar desde Windows

Extrae el ZIP y abre PowerShell o Visual Studio Code dentro de la carpeta `usa2-next`.

```powershell
npm ci
Copy-Item .env.example .env.local
```

Edita `.env.local` con los valores de tu proyecto:

```
NEXT_PUBLIC_SUPABASE_URL=https://TU-PROYECTO.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=TU_CLAVE_PUBLICA
SUPABASE_SERVICE_ROLE_KEY=TU_CLAVE_SECRETA
```

No guardes las claves reales en GitHub. Arranca:

```powershell
npm run dev
```

Abre http://localhost:3000 e inicia sesión con la cuenta de administrador. La primera vez, las métricas de inventario estarán en cero hasta aplicar la carga inicial.

## 4. Primera carga (archivos entregados)

En **Importaciones** selecciona:
- `inv_serie.dbf` (obligatorio y completo).
- Activa **Actualizar maestro de productos** y selecciona `INV_INVENTARIO.DBF` para la carga inicial. En adelante, esta opción se usa solo cuando ingresan códigos nuevos.

Pulsa **Preparar importación**, revisa el informe previo y pulsa **Aplicar importación**. Los DBF son procesados en un Web Worker del navegador; solo se envían registros seleccionados en lotes de hasta 400 a Supabase. Nunca se envían los 41 MB de archivos originales por una función de Vercel.

Resultado verificado con las copias originales:
- 114,250 registros de serie leídos.
- 31,804 excluidos por ubicación.
- 80,084 excluidos por salida o anulación.
- 2,362 candidatos, de los cuales 3 no tienen identificación completa.
- **2,359 unidades válidas**, 9,966 modelos maestros y 10 incidencias.
- Dos modelos desconocidos requieren nombre; las series en conflicto y precios inválidos requieren corrección.

| Código | Sucursal | Unidades candidatas |
|---|---|---:|
| 01 | Guamilito | 442 |
| 02 | El Benque | 360 |
| 04 | El Progreso | 470 |
| 05 | Terminal | 307 |
| 06 | Puerto Cortés | 379 |
| 07 | Calpules | 401 |

Los códigos 03 (sin tienda), 08 y 09 (bodegas) se excluyen. Las categorías iniciales se sugieren mediante palabras del nombre maestro; deben revisarse cuando corresponda.

## 5. Uso del sistema

- **Panel general**: existencias, métricas de fichas y fotos, distribución gráfica por sucursal, artículos recientes y última importación.
- **Inventario**: búsqueda por serie, código, nombre o marca, filtros de tienda/estado, paginación, exportación CSV (respeta los permisos y filtros), detalle de unidad.
- **Disponibilidad comercial**: por revisar, disponible, apartado, no disponible. El precio de venta y ubicación vienen de FoxPro y solo cambian por importación.
- **Fotografías**: añadir JPG, PNG o WEBP, hasta cinco por código; compresión a JPEG, portada, orden y eliminación por administrador. Todas las series comparten la galería. El bucket es privado; se crean URLs firmadas temporales.
- **Marcas**: alta, edición, activación/desactivación, alias, detección y consulta de modelos asociados.
- **Modelos**: editar nombre comercial, marca, categoría y descripción. El nombre original del maestro se conserva; un nombre editado a mano no se sobreescribe automáticamente.
- **Importaciones**: selecciona o arrastra el inv_serie.dbf diario; el maestro se mantiene como opción desplegable. Incluye preparación, confirmación atómica, reportes e historial.
- **Incidencias**: identificación incompleta, serie duplicada, producto sin nombre, precio inválido.
- **Usuarios**: crear, activar/desactivar y cambiar contraseñas. Un empleado se asigna a una única sucursal.
- **Auditoría**: registro de ingresos, movimientos, retiros, ediciones, fotos y acciones de usuarios.

No hay publicación en internet ni una ruta de catálogo: el indicador «registros completos» es únicamente preparación interna.

## 6. Reglas de sincronización y seguridad

- La clave estable de origen es empresa + código + serie; cada unidad tiene un UUID propio para notas y condición. Las fotografías se consultan por código de modelo. La serie se trata como texto; se detectan duplicados incluso entre códigos y se bloquean.
- Se considera candidato un registro de las tiendas habilitadas con RESTA_TIPO vacío y ANULADO no verdadero. **Regla provisional**, porque aún no se ha documentado el significado de ESTADO, RESTA_TIPO y ANULADO. Los nuevos artículos quedan por revisar. Un cambio de ESTADO o reaparición también vuelve a revisión.
- El archivo diario debe ser una instantánea completa. Desapariciones retiran la unidad sin borrar fotos ni historial; más del 30% de retiradas exige confirmación explícita. Un archivo anterior según fecha de encabezado se rechaza cuando ambas fechas son reconocibles. La fecha se interpreta según la convención de este FoxPro año de encabezado abreviado; no sustituye la validación por el responsable.
- Importación en dos fases: staging, preview y finalize; no se modifican datos activos antes de confirmar. Se evita aplicar una carga si otra fue confirmada después de iniciarla.
- Roles, perfiles activos, RLS en tablas y Storage, funciones RPC con autorización y actualización controlada. Empleados ven solo su tienda y no pueden alterar precio, código, sucursal, importaciones ni usuarios. El administrador puede gestionar todas las tiendas. Las claves públicas no conceden acceso anónimo.
- Las imágenes viven fuera del repositorio. Si falla la eliminación física después de retirar metadatos, se muestra aviso y un administrador debe limpiar el objeto huérfano en Storage. Una foto no registrada no cuenta para completar la ficha.
- Antes de producción, activa autenticación segura/MFA y protección de cuentas según las opciones del proyecto, usa contraseñas robustas, define copias de seguridad de BD y Storage, y revisa disponibilidad con la persona encargada de FoxPro. No asignes usuarios reales a una base de prueba.

## 7. Despliegue en Vercel

1. Crea un repositorio privado en GitHub. Sube el contenido del proyecto sin `node_modules`, `.next`, archivos DBF ni `.env.local` (el .gitignore incluido los excluye).
2. Importa el repositorio en Vercel como un proyecto de Next.js. Si subiste la carpeta contenedora, configura Root Directory como `usa2-next`.
3. En Environment Variables agrega las tres variables de la sección 3. La clave service_role debe ser exclusivamente de servidor. Usa variables/proyectos separados para pruebas y producción, evitando conectar previews públicas a producción.
4. Despliega. Abre la URL administrativa de Vercel con HTTPS e inicia sesión. Configura el dominio empresarial si se desea.
5. Verifica con dos cuentas (administrador y empleado de distintas sucursales), carga de fotos desde una sucursal y segunda importación real. Se incluye vercel.json para Next.js, pero el dominio y despliegue requieren tus cuentas.

## 8. Pruebas

```bash
npm test
npm run typecheck
npm run build
npm run test:sql
# Prueba con las copias reales, desde el proyecto:
npm run test:sql -- ../inv_serie.dbf ../INV_INVENTARIO.DBF
```

Las pruebas SQL usan PGlite (PostgreSQL en WebAssembly) con esquemas de Auth y Storage simulados; nunca tocan tu proyecto Supabase real. Verifican la migración, importación, permiso por sucursal, bloqueo de acceso anónimo, fotos, disponibilidad, reimportación, actualización y retirada. TypeScript y el build de Next.js fueron verificados. La prueba V5 comprueba además la migración de las fotos previas, límite de cinco, permisos, portada compartida y herencia automática de nuevas series. Las pruebas de interfaz e importación con Chromium realizadas en V4 no sustituyen una prueba de la nueva galería en producción. Se requiere validación final de Auth/Storage/RLS y usuarios en tu Supabase alojado.

## 9. Estructura

- `app/`: Next.js App Router, pantalla administrativa y ruta de cuentas.
- `components/`: panel, inventario, imágenes, modelos, importaciones, permisos e historial.
- `lib/`: parser DBF TypeScript, Web Worker, importador por lotes, conexión Supabase y tipos.
- `supabase/migrations/`: estructura SQL, RLS, RPC, Storage y seis sucursales.
- `supabase/bootstrap_admin.sql`: alta inicial de administrador.
- `tests/`: pruebas del parser y de la base.
- `scripts/import-initial.ts`: herramienta opcional para preparar una carga inicial vía CLI; requiere credenciales del administrador como variables de entorno y confirma desde la interfaz.
- `package-lock.json`: dependencias reproducibles.

Esta versión es preparada para despliegue, no está alojada todavía. Realiza una carga inicial y una segunda carga de prueba en un proyecto Supabase separado antes de adoptar el sistema en las sucursales.
