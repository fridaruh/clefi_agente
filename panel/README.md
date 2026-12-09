# Panel de seguimiento de beneficiarios Clefi

Aplicación web para el equipo de Clefi. Permite seguir a cada persona del programa en su camino al crédito: en qué etapa va, cómo cambia su diagnóstico, qué le falta para cada aliado y cuánto impacto genera el programa.

El diseño completo está en `docs/PRD-panel-seguimiento.md`. La guía para ponerlo en línea está en [`../docs/guia-despliegue-panel.md`](../docs/guia-despliegue-panel.md).

> **Palabras útiles.** **Next.js** es el marco con el que está escrito el panel. **Variable de entorno** es un dato de configuración (una dirección o una clave) que vive fuera de los archivos del proyecto. **Llave publicable** es una clave que puede usarse en el navegador porque las reglas de acceso protegen los datos. **Llave secreta** (service_role) da acceso total a la base y nunca sale del servidor.

## Módulos

Los roles y permisos se revisan dos veces: en el servidor del panel y en la base de datos (RLS).

| Módulo | Ruta | Quién | Qué hace |
|---|---|---|---|
| Ingreso | `/ingresar` | Todos | Enlace mágico al correo. Solo entra quien un administrador invitó. |
| Embudo | `/embudo` | Todos (formador solo sus talleres) | Tablero y tabla con cada persona en su etapa, filtros en la dirección de la página, registrar etapa, enviar enlace pendiente, exportar CSV. |
| Beneficiarios | `/beneficiarios` y `/beneficiarios/[id]` | Todos | Búsqueda y ficha: resumen, respuestas, evolución, aliados y conversación. Documento enmascarado con botón Revelar (queda registrado). |
| Dashboard | `/dashboard` | Todos | Movilidad 🟡 → 🟢, semáforo por taller, formador o municipio, conversión, razones del "No", indicadores de apoyo y CSV. |
| Plantilla y contenidos | `/agente/plantilla` | Admin | Editor de la plantilla del resultado con vista previa tipo WhatsApp, versiones y publicación; contenidos por detalle. |
| Canal y costos | `/agente/canal` | Admin | Estado de WhatsApp, consumo del modelo y costo por usuario. |
| Configuración | `/agente/configuracion` | Admin | Textos de preguntas, puntajes (cambio protegido), requisitos de aliados con vista previa de impacto, URL de aliados. |
| Historial de cambios | `/agente/historial` | Admin | Quién cambió qué y cuándo. |
| Equipo | `/equipo` | Admin | Invitar, cambiar rol, desactivar. |

Pruebas rápidas sin base de datos: `npx tsx scripts/probar-plantilla.ts` y `npx tsx scripts/probar-metricas.ts`.

## Estructura de carpetas

- `src/app/`: páginas y rutas. Las rutas del panel viven en `(panel)/`. La pantalla de ingreso está en `ingresar/` y la de cuentas sin acceso en `sin-acceso/`.
- `src/lib/`: funciones compartidas. Incluye los clientes de Supabase (`supabase/`), la conexión con el motor (`motor.ts`), formatos y filtros.
- `src/components/`: piezas visuales reutilizables (encabezado, filtros, logos, insignias, indicadores y ayudas).
- `src/types/`: descripción de las tablas de la base de datos que usa el código.
- `src/middleware.ts`: revisa la sesión en cada petición y manda a `/ingresar` a quien no tenga sesión.
- `scripts/`: herramientas de apoyo. `generar-semilla-panel.mjs` genera el SQL de datos iniciales a partir del código del motor. La migración ya incluye esos datos, así que el script solo hace falta si hay que regenerarlos.
- `public/marca/`: carpeta para los logos en SVG. Está vacía hasta que el equipo entregue los archivos originales (pendiente PS1). Cuando lleguen, cambiar `USAR_SVG` a `true` en `src/components/marca/Logos.tsx`.

## Cómo correrlo en tu computadora

Requisitos: Node.js 20 o más nuevo (`node -v` para revisar).

1. Entra a la carpeta del panel y copia el archivo de ejemplo de variables:

   ```bash
   cp .env.ejemplo .env.local
   ```

2. Abre `.env.local` y completa los valores. Pide al equipo técnico los que no tengas.
3. Instala las librerías (solo la primera vez):

   ```bash
   npm install
   ```

4. Arranca el servidor de desarrollo:

   ```bash
   npm run dev
   ```

5. Abre [http://localhost:3000](http://localhost:3000) en el navegador.

Para revisar el código:

```bash
npm run lint
npm run build
```

## Reglas de seguridad

- **Nunca** pongas la llave secreta (service_role) en el panel. Las tareas que la necesitan corren en el motor.
- **Nunca** subas al repositorio el archivo `.env.local`, ni otros archivos `.env`. Ya están en `.gitignore`, pero revisa antes de cada envío.
- `MOTOR_PANEL_TOKEN` se usa solo en el servidor. No le pongas el prefijo `NEXT_PUBLIC_`, porque ese prefijo hace visible el valor en el navegador.
- Las variables `NEXT_PUBLIC_` quedan incluidas al momento de construir el panel. Si cambian, hay que volver a desplegar.
- Los datos de las personas son información financiera personal. No los copies en chats, correos o archivos del repositorio.

## Despliegue

El panel se despliega en Railway como un servicio aparte del motor, con la carpeta `panel` como raíz, `npm run build` para construir y `npm run start` para iniciar. Los pasos completos, con las variables, la migración de la base de datos y la lista de comprobación, están en [`../docs/guia-despliegue-panel.md`](../docs/guia-despliegue-panel.md).
