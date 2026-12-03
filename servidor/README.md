# servidor

Todo lo que corre en servidores.

- `motor/`: el motor del flujo 1 (diagnóstico, puntaje y ruteo a aliados). Corre en Railway. Ver `motor/README.md` para probarlo y ponerlo en marcha.
- OpenClaw y Baileys corren en el VPS de Hostinger; la guía para conectarlos con el motor está en `agente/openclaw-instrucciones.md`.

Las claves y contraseñas van en un archivo `.env` (o en las variables de Railway) que nunca se comparte. Hay una plantilla en `.env.ejemplo`, en la raíz del proyecto.
