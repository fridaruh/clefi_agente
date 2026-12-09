# Guía de despliegue del panel de seguimiento

Esta guía explica, paso a paso, cómo poner en marcha el panel de seguimiento de beneficiarios Clefi. Sigue los pasos en orden y marca cada casilla cuando la termines. Si algo no sale como aquí se describe, detente: anota lo que pasó y pide ayuda al equipo técnico.

**Qué significa "desplegar":** subir el programa a Railway para que quede encendido las 24 horas y el equipo pueda entrar desde el navegador.

## Palabras que aparecen en esta guía

- **Supabase:** el servicio donde vive la base de datos del proyecto (los datos de las personas, las preguntas, los resultados) y el sistema que confirma quién puede entrar.
- **Railway:** el servicio que mantiene encendidos los programas del proyecto. Aquí corren el motor (el que conversa por WhatsApp) y el panel.
- **Migración:** un archivo con instrucciones para cambiar la base de datos. Se aplica una vez y deja registro de que ya se aplicó.
- **Rama (branch):** una copia de prueba de la base de datos. Sirve para probar cambios sin tocar los datos reales. Puede requerir un plan de pago de Supabase.
- **Variable de entorno:** un dato de configuración (una dirección o una clave) que se guarda en Railway y no dentro de los archivos del proyecto.
- **Llave publicable y llave secreta (service_role):** la publicable puede estar en el navegador, porque las reglas de acceso protegen los datos. La secreta da acceso total a la base. Nunca sale del servidor.
- **RLS (seguridad a nivel de fila):** reglas de la base de datos que deciden qué filas puede ver cada persona.
- **Enlace mágico:** un correo con un botón para entrar al panel sin contraseña.
- **Cron:** una tarea que se repite sola a una hora fija. La expresión `0 * * * *` significa "cada hora, en el minuto 0".
- **Comando:** una instrucción que se escribe en la terminal (la ventana de texto de la computadora). Se copia tal cual, sin cambiar nada, salvo donde la guía indica.

---

## Antes de empezar

Revisa que tienes todo esto antes de tocar nada:

- [ ] Acceso al proyecto de Supabase `grrtbkxtlrtykxfttsdy`, con rol de dueño o administrador.
- [ ] Acceso al proyecto de Railway donde ya corre el motor del flujo 1.
- [ ] Confirmación de que el motor está en línea y responde. El panel le pide acciones (como enviar un enlace pendiente), así que el motor debe funcionar primero.
- [ ] Lista de correos y roles del equipo (pendiente PS7 del PRD). Sin esta lista no se pueden enviar invitaciones.
- [ ] Los logos originales en formato SVG (pendiente PS1 del PRD). Se necesitan para la parte visual del panel.
- [ ] Node.js 20 o más nuevo instalado en la computadora desde donde se ejecutan los comandos. Para comprobarlo, escribe `node -v` en la terminal.
- [ ] Acuerdo con el líder del proyecto (Frida) para los pasos que cambian la base de datos real. Son los pasos 3, 4, 6 y 7 de esta guía.

**Regla general:** antes de cualquier paso que no se pueda deshacer, explica al equipo qué va a pasar y pide confirmación.

---

> **Estado al 9 de diciembre de 2026:** los pasos 1 a 3 ya están hechos. La migración se aplicó directo en producción (sin rama) y la verificación de 6.7 dio 0 filas. Sigue desde el paso 4.

## 1. Probar la migración en una rama de Supabase

Objetivo: comprobar que el archivo de cambios funciona antes de aplicarlo a los datos reales.

- [ ] **1.1** Abre el archivo de la migración: `supabase/migrations/20261209174635_panel_seguimiento.sql`, dentro de la carpeta del repositorio. No lo edites.
- [ ] **1.2** Crea una rama de prueba. Desde la terminal, en la carpeta raíz del repositorio:

  ```bash
  npx supabase branches create panel-prueba
  ```

  También se puede crear desde el tablero de Supabase, en la sección de ramas (Branches).

  Si Supabase no ofrece ramas en el plan actual, usa un proyecto local. Para eso se necesita Docker instalado y se ejecuta `npx supabase start`. Esta opción también sirve para probar.

- [ ] **1.3** Aplica la migración en la rama. Si la creaste desde el tablero, ejecuta el contenido del archivo en el editor SQL de esa rama. Si usas la terminal, pide al equipo técnico el comando exacto para aplicarla a una rama.
- [ ] **1.4** Corre las pruebas de la carpeta `supabase/tests/` (178 comprobaciones de seguridad y de las vistas). El archivo README de esa carpeta explica cómo correrlas en una rama de Supabase. Si alguna falla, no sigas.
- [ ] **1.5** Revisa que la migración y las pruebas terminaron sin errores. Si aparece un error, copia el mensaje completo y avisa al equipo técnico antes de seguir.

---

## 2. Confirmar que el motor usa la llave secreta

Objetivo: asegurarse de que el motor se conecta con la llave secreta (service_role). Si usara la publicable, la migración le quitaría el acceso a la base y el motor dejaría de funcionar.

- [ ] **2.1** Abre Railway, entra al servicio del motor y ve a la pestaña **Variables**.
- [ ] **2.2** Busca la variable `SUPABASE_SERVICE_ROLE_KEY`. Confirma que existe.
- [ ] **2.3** En Supabase, ve a **Project Settings > API Keys** y confirma que la llave que se guardó en esa variable es la **secreta** (service_role). La publicable no sirve para esto.
- [ ] **2.4** No copies el valor de la llave en ningún chat, correo o archivo. Solo se revisa el tipo de llave.

Si la variable tiene la llave publicable, detente y avisa al equipo técnico.

---

## 3. Aplicar la migración en producción

**Este paso cambia la base de datos real. Pide confirmación al líder del proyecto antes de empezar.**

- [ ] **3.1** Si no lo hiciste antes, inicia sesión y enlaza el proyecto. Desde la carpeta raíz del repositorio:

  ```bash
  npx supabase login
  npx supabase link --project-ref grrtbkxtlrtykxfttsdy
  ```

- [ ] **3.2** Aplica las migraciones pendientes:

  ```bash
  npx supabase db push
  ```

- [ ] **3.3** Espera a que termine. No cierres la terminal durante el proceso.
- [ ] **3.4** Abre el editor SQL de Supabase (**SQL Editor**), pega la consulta de verificación y ejecútala. Debe devolver 0 filas:

  ```sql
  -- Debe devolver 0 filas
  select grantee, table_name, privilege_type
  from information_schema.role_table_grants
  where table_schema = 'public' and grantee in ('anon', 'PUBLIC');
  ```

- [ ] **3.5** Si la consulta devuelve filas, detente. Significa que una persona sin sesión podría leer datos. Avisa al equipo técnico antes de seguir.

---

## 4. Configurar el acceso en Supabase Auth

Objetivo: que solo entren las personas que un administrador invitó. Auth es el módulo de Supabase que maneja el ingreso de usuarios.

Estos ajustes se hacen en el tablero de Supabase, en la sección **Authentication**.

- [ ] **4.1** Ve a **Sign In / Providers** y desactiva **"Allow new users to sign up"**. Así nadie puede crear su propia cuenta.
- [ ] **4.2** En el mismo lugar, deja activo solo el inicio de sesión por correo con enlace mágico. Desactiva los proveedores que no se usen.
- [ ] **4.3** Ve a **URL Configuration** y deja como única dirección de redirección la del panel. Si todavía no tienes esa dirección, deja este punto pendiente y vuelve a él después del paso 5.7.
- [ ] **4.4** Ve a **Sessions** y configura la duración de la sesión en 8 horas. Esta opción depende del plan de Supabase. Si el plan no la permite, anótalo y avisa al equipo.
- [ ] **4.5** Ve a **Advisors > Security** y revisa las alertas. Resuelve cada una antes de abrir el panel al equipo. Si una alerta no se entiende, pide ayuda antes de ignorarla.
- [ ] **4.6** Ve a **Database > Extensions**. Si el panel no usa GraphQL (no lo usa), desactiva la extensión `pg_graphql`.
- [ ] **4.7** Confirma que no agregaste tablas al servicio de tiempo real (Realtime). Las tablas nuevas no deben aparecer ahí.

---

## 5. Crear el servicio del panel en Railway

- [ ] **5.1** En el mismo proyecto de Railway donde está el motor, crea un servicio nuevo a partir del repositorio.
- [ ] **5.2** En la configuración del servicio, en **Root Directory**, escribe `panel`. Así Railway solo toma la carpeta del panel.
- [ ] **5.3** Configura los comandos:
  - Comando de construcción (Build): `npm run build`
  - Comando de inicio (Start): `npm run start`
- [ ] **5.4** En la pestaña **Variables**, crea estas cuatro variables. Son las mismas que aparecen en el archivo `panel/.env.ejemplo`:

  | Variable | Qué es | Cuidado |
  |---|---|---|
  | `NEXT_PUBLIC_SUPABASE_URL` | La dirección del proyecto de Supabase: `https://grrtbkxtlrtykxfttsdy.supabase.co` | No es secreta. |
  | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | La llave publicable, en **Project Settings > API Keys**. | Puede verse en el navegador porque las reglas de acceso protegen los datos. Nunca pongas aquí la llave secreta. |
  | `MOTOR_API_URL` | La dirección pública del motor en Railway, sin barra al final. | Es la dirección que el panel usa para pedir acciones al motor. |
  | `MOTOR_PANEL_TOKEN` | Una contraseña compartida entre el panel y el motor. | Debe ser exactamente igual al valor de `PANEL_TOKEN` en el motor. Usa un texto largo y aleatorio. Solo se guarda en Railway. |

- [ ] **5.5** Revisa que `MOTOR_PANEL_TOKEN` sea idéntico a `PANEL_TOKEN` del motor. Si no coinciden, el panel no podrá pedir acciones al motor.
- [ ] **5.6** Recuerda que las variables que empiezan con `NEXT_PUBLIC_` se incorporan al momento de construir el panel. Si las cambias, vuelve a desplegar el servicio.
- [ ] **5.7** Genera una dirección pública para el panel en **Settings > Networking** (Generate Domain). Guárdala. Es la dirección del panel que se usa en los pasos 4.3 y 6.1.
- [ ] **5.8** Revisa en la pestaña **Deployments** que el despliegue termine sin errores.

---

## 6. Variables nuevas del motor y revisión del canal

Estos cambios se hacen en el servicio del motor en Railway, pestaña **Variables**.

- [ ] **6.1** Agrega estas variables:

  | Variable | Qué es | Notas |
  |---|---|---|
  | `PANEL_URL` | La dirección pública del panel, sin barra al final. | El PRD no detalla para qué la usa el motor. Confirma con el equipo técnico antes de dar esto por cerrado. |
  | `OPENCLAW_ESTADO_URL` | La dirección del servicio de OpenClaw que informa si el WhatsApp sigue conectado. | Depende del pendiente PS2. Si el equipo técnico todavía no lo entrega, deja la variable vacía y avisa: la revisión del canal no podrá leer el estado. |
  | `OPENCLAW_ESTADO_TOKEN` | La clave para consultar esa dirección. | Igual que las demás claves: solo en Railway. |
  | `RESEND_API_KEY` | La clave del servicio de correo Resend. | Con ella, el motor envía el correo de alerta a los administradores cuando el canal falla dos veces seguidas. Sin ella, la alerta solo queda en el registro del motor. |
  | `ALERTA_REMITENTE` | La dirección desde la que sale el correo de alerta. | Debe pertenecer a un dominio verificado en Resend. |

- [ ] **6.2** Espera a que Railway vuelva a desplegar el motor y confirma que el despliegue termina sin errores.
- [ ] **6.3** Crea una tarea programada (cron) para el motor con esta configuración:
  - Horario: `0 * * * *` (cada hora, en el minuto 0).
  - Comando: `npm run revisar-canal`.

  El script `revisar-canal` está en el `package.json` de la raíz del repositorio, el mismo que usa el motor.
- [ ] **6.4** Espera una hora y revisa en Supabase (**Table Editor**, tabla `canal_estado`) que aparezca una fila nueva con la fecha de la revisión.

---

## 7. Crear el primer administrador

Como el registro está cerrado (paso 4.1), la primera cuenta se invita desde Supabase. Después, el resto del equipo se invita desde el panel, en el módulo Equipo.

- [ ] **7.1** En Supabase, ve a **Authentication > Users** y haz clic en **Invite**. Escribe el correo de la persona administradora.
- [ ] **7.2** La persona recibe un correo de invitación y lo acepta. Confirma que su correo aparece en la lista de **Users**.
- [ ] **7.3** Abre el **SQL Editor** de Supabase y ejecuta este SQL. Antes, reemplaza `CORREO` por el correo exacto de la persona, en minúsculas. Si el administrador no se llama Frida, cambia también el nombre:

  ```sql
  insert into public.equipo (user_id, nombre, correo, rol)
  select id, 'Frida', email, 'admin' from auth.users where email = 'CORREO';
  ```

  Si el correo no aparece en **Users**, la consulta no inserta nada. Primero termina el paso 7.1.
- [ ] **7.4** Comprueba que la fila se creó con este SQL:

  ```sql
  select nombre, correo, rol, activo from public.equipo;
  ```

  Debe aparecer una fila con `rol` igual a `admin` y `activo` igual a `true`.
- [ ] **7.5** Entra al panel con la dirección del paso 5.7, escribe el correo del administrador en la pantalla de ingreso y abre el enlace mágico que llega al correo. Debes ver el panel. Si ves la pantalla "Tu cuenta no tiene acceso al panel", revisa el paso 7.4.
- [ ] **7.6** Ahora el administrador puede invitar al resto del equipo desde el módulo Equipo del panel.
- [ ] **7.7** Vuelve al paso 4.3 y, si quedó pendiente, agrega la dirección del panel en **URL Configuration**.

---

## 8. Generar los tipos de la base de datos

Los tipos son la descripción de las tablas que el código del panel usa para no equivocarse al leer datos. Se generan a partir de la base de datos real.

- [ ] **8.1** Desde la terminal, entra a la carpeta del panel y genera los tipos:

  ```bash
  cd panel
  npx supabase gen types typescript --project-id grrtbkxtlrtykxfttsdy > src/types/supabase.ts
  ```

- [ ] **8.2** Revisa que el archivo `src/types/supabase.ts` se creó y no está vacío.
- [ ] **8.3** Avisa al equipo técnico que existe un archivo `src/types/db.ts` escrito a mano. El equipo decide cuál de los dos usa el código del panel.

Si el comando pide iniciar sesión, usa el mismo inicio de sesión del paso 3.1.

---

## 9. Lista de comprobación final

Estos son los criterios de aceptación de la sección 14 del PRD. Algunos se revisan ahora y otros se revisarán en las fases siguientes del plan de entrega (sección 15).

**Ahora (fase 1)**

- [ ] **Tablas privadas (criterio 1):** la consulta de verificación del paso 3.4 devuelve 0 filas.
- [ ] **Tablas privadas (criterio 1):** con la llave publicable y sin sesión, una petición a cualquier tabla devuelve error de permiso. Se puede probar con una herramienta como el navegador o una consulta de prueba desde la terminal.
- [ ] **Tablas privadas (criterio 1):** una cuenta con sesión pero sin fila activa en `equipo` recibe 0 filas. Prueba con una cuenta de prueba y después desactívala.
- [ ] **Tablas privadas (criterio 1):** no es posible crear una cuenta desde la pantalla de ingreso. Prueba con un correo que nunca se haya invitado.
- [ ] **Tablas privadas (criterio 1):** el control de acceso por rol (un formador solo ve sus talleres) se confirma con las pruebas automáticas por rol. Las escribe otro equipo.
- [ ] **Diseño (criterio 9):** el panel usa la tipografía Lexend, los logos aparecen según el manual y los textos cumplen contraste AA.

**Después (fases 2 a 5)**

- [ ] **Embudo (criterio 2):** 20 casos de prueba, uno por cada combinación de etapa y ruta. Fase 2.
- [ ] **Ficha (criterio 4):** los detalles resueltos coinciden con la diferencia entre dos versiones. Fase 2.
- [ ] **Movilidad (criterio 3):** con 3 personas de prueba, la métrica muestra 50% y la tasa de repetición 67%. Fase 3.
- [ ] **Plantilla (criterio 5):** un cambio publicado aparece en el siguiente resultado en menos de 2 minutos. Fase 4.
- [ ] **Configuración (criterio 6):** cambiar la URL de un aliado vuelve automáticos los envíos futuros y queda en la auditoría. Fase 4.
- [ ] **Canal (criterio 7):** al desconectar la sesión de prueba, el panel muestra 🔴 en la siguiente revisión y llega el correo de alerta tras la segunda falla. Fase 5. La revisión horaria ya corre desde el paso 6.3.
- [ ] **Costos (criterio 8):** el total de tokens del panel coincide con la suma de `uso_modelo` del periodo. Fase 5.

---

## 10. Qué hacer si algo sale mal

**Cómo volver atrás**

- La migración agrega tablas, funciones, vistas y políticas. También quita permisos a `anon` y `public` en lo que ya existía, quita permisos a `authenticated` en las tablas existentes y cambia la vista `respuestas_vigentes`. Revertir esos permisos requiere trabajo técnico. Por eso el paso 1 existe: no se aplica nada a la base real sin probarlo antes.
- Para cortar el acceso al panel de inmediato, desactiva el servicio del panel en Railway (puedes pausarlo o quitarlo del proyecto). El motor no depende del panel, así que el agente de WhatsApp sigue funcionando.
- Para cortar el acceso a los datos de una persona, quítale el permiso en la base. Ejecuta esta consulta en el SQL Editor y reemplaza `CORREO`:

  ```sql
  update public.equipo set activo = false where correo = 'CORREO';
  ```

  Con `activo` en `false`, la base deja de mostrar datos a esa cuenta, aunque siga teniendo sesión.

**Problemas frecuentes**

- **El panel dice que no tiene conexión con el motor:** revisa que `MOTOR_API_URL` no tenga barra al final y que `MOTOR_PANEL_TOKEN` sea igual a `PANEL_TOKEN` en el motor (paso 5.5).
- **El panel no carga después de cambiar una variable `NEXT_PUBLIC_`:** vuelve a desplegar el servicio del panel (paso 5.6).
- **La revisión del canal no aparece en `canal_estado`:** revisa que la tarea programada exista y que el script `revisar-canal` esté en el motor (paso 6.3).
- **La alerta no llega por correo:** revisa `RESEND_API_KEY` y `ALERTA_REMITENTE` (paso 6.1). La alerta también queda en el registro del motor.
- **Alguien ve datos que no debería ver:** desactiva el servicio del panel (ver arriba) y avisa al líder del proyecto de inmediato.

**Reglas de seguridad que aplican en todos los pasos**

- Las llaves y las contraseñas nunca se escriben en chats, correos o archivos del repositorio.
- El archivo `.env.local` nunca se sube al repositorio.
- Si algo no coincide con esta guía, detente y avisa. Es mejor pausar que cambiar los datos reales a ciegas.
