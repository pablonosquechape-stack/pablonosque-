# AUDIOVISUAL MANAGER PRO

Sistema de gestión de producción audiovisual, evidencias documentales, facturación y cobros.
Interfaz en español · Moneda ARS (y USD por separado, sin conversión) · Zona horaria Buenos Aires.

## Stack y justificación

| Capa | Tecnología |
|---|---|
| Frontend / backend | Next.js 15 (App Router, Server Actions) + React 19 + TypeScript |
| Interfaz | Tailwind CSS 4, componentes propios con el estilo de shadcn/ui, íconos lucide |
| Base de datos | PostgreSQL 16 (sirve el de **Supabase** o uno propio) con Drizzle ORM y migraciones SQL |
| Archivos | Almacenamiento real: disco (`STORAGE_DRIVER=local`) o **Supabase Storage** / cualquier S3 (`STORAGE_DRIVER=s3`) |
| Gráficos | Recharts |
| Validación | Zod (en el servidor, en cada acción) |
| OCR | tesseract.js (idioma español, alojado en la propia app) + lectura de texto de PDF (unpdf) |
| Exportación | pdfkit (PDF), exceljs (Excel), CSV |

**Diferencias con la preferencia original, y por qué:**

- **Autenticación propia en lugar de Supabase Auth.** Usa contraseñas con bcrypt, sesiones en la base con cookie httpOnly y límite de intentos. Los permisos (administrador o cliente, y la separación por cliente) se validan en el servidor en cada página, acción y descarga. Así toda la app funciona igual con Supabase o con un PostgreSQL propio, y se puede probar de punta a punta.
- **RLS de Supabase como defensa adicional.** La migración habilita RLS en todas las tablas sin políticas. Si la clave pública `anon` de Supabase se filtrara, la API REST igual no podría leer ni escribir nada.
- **El historial no se puede alterar.** Dos *triggers* en la base impiden modificar o borrar el historial y el registro de actividad.
- **Formularios con Server Actions + Zod en vez de React Hook Form.** Hay menos código en el cliente y la validación vive en el servidor, que es donde importa.

## Instalación local

Requisitos: Node 22+, PostgreSQL 16 y `pg_dump` para los respaldos.

```bash
cp .env.example .env        # completar DATABASE_URL, APP_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD
npm install                 # también copia el motor OCR a public/ocr
npm run db:migrate          # crea las tablas
npm run db:seed             # crea el administrador y los clientes/proyectos iniciales
npm run dev                 # http://localhost:3000
```

Pruebas automáticas: `npm test` (cálculos financieros y lectura de facturas).

## Despliegue recomendado (para usarlo a diario desde PC y celular)

**Opción A: Supabase + un servidor Node (Railway, Render, Fly.io o un VPS).**

1. En Supabase, crear un proyecto y copiar la *connection string* (modo **Session**, puerto 5432) en `DATABASE_URL`.
2. En Storage, crear un bucket **privado** `evidencias`. En *Storage → S3 Connection*, generar las claves y completar las variables `S3_*` con `STORAGE_DRIVER=s3`.
3. Desplegar con el `Dockerfile` incluido. Las migraciones se aplican solas al arrancar. Ejecutar `npm run db:seed` una vez.
4. Definir `APP_URL=https://tu-dominio` (con https, la cookie de sesión pasa a ser `Secure`).

**Opción B: todo en un VPS** con `docker compose up -d` (incluye PostgreSQL y un volumen persistente para los archivos).

> No se recomienda Vercel: limita el tamaño de cada petición (unos 4,5 MB), y aquí los videos se suben enteros, en streaming, a través del servidor.

## Respaldos y recuperación

- `npm run backup` genera un `pg_dump` de la base y un `.tar.gz` de los archivos (si están en disco) en `./backups`, y borra los de más de 30 días. Conviene programarlo con cron, por ejemplo `0 3 * * *`.
- Para restaurar: `bash scripts/restore.sh backups/db_FECHA.dump backups/archivos_FECHA.tar.gz`.
- Con Supabase, además, quedan los respaldos diarios del plan y conviene activar el versionado del bucket.
- Desde la app, en *Usuarios → Respaldo de datos*, se puede descargar un JSON con todos los registros (sin contraseñas).
- Lo eliminado va a la **Papelera** y se puede restaurar. Clientes, trabajos, facturas y pagos nunca se borran definitivamente.

## Módulos

- **Panel general**: indicadores calculados en vivo, 5 gráficos y próximas entregas.
- **Clientes y proyectos**: sin límites, con permisos del portal configurables por cliente.
- **Producción**: ficha completa del video, código automático `AV-AAAA-NNNN`, 13 estados de producción, y estados de aprobación y pago independientes entre sí. Vista en tabla con filtros y vista Kanban con arrastrar y soltar.
- **Archivo documental y evidencias**: carga múltiple, arrastrar y soltar, pegar con Ctrl+V, vista previa, reproducción de video con streaming por rangos, huella SHA-256, enlaces temporales firmados y validación del contenido real del archivo.
- **Expediente de cada video**: HISTORIAL Y EVIDENCIAS (línea de tiempo con autor, fecha, adjuntos y enlaces) y expediente imprimible para usar como prueba.
- **Finanzas**: facturas (también una factura para varios trabajos), pagos (también varios por trabajo), anulación, control de sobrepago, y totales por cliente y por mes. Al cargar una factura, el OCR propone los datos y el usuario los **confirma manualmente**. Un pago solo cuenta si el usuario lo registra y confirma; adjuntar un comprobante no alcanza.
- **Calendario y alertas**: entregas, aprobaciones esperadas, vencimientos, pagos, atrasos y trabajos sin aprobación.
- **Informes**: por cliente o consolidado, mensual o por período; vista web, PDF, Excel y CSV.
- **Portal del cliente**: solo lectura y solo sus datos. Puede comentar, aprobar o pedir correcciones si se lo habilita.
- **Seguridad**: roles, registro de actividad inalterable, confirmación antes de eliminar y papelera.

Los umbrales de las alertas (días) se configuran en `src/lib/constants.ts` (`ALERTS`).
