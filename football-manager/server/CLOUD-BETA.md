# Regidor independiente y despliegue de pruebas

Servicios desplegables de forma independiente: API Fastify, motor FastAPI, PostgreSQL, Redis opcional según tareas habilitadas. La aplicación móvil necesita solo API HTTPS. El motor y la base de datos no se publican directamente. Para probar en la nube usar una base nueva con datos ficticios. El mismo artefacto backend sirve para alojar la API y lanzar el trabajo de turno.

1. Construir y versionar las imágenes backend y engine con el mismo commit. Aplicar migraciones con conexión directa y copia restaurable. La CI usa db push sobre una base desechable; verificar migrate deploy desde una copia antes de producción.
2. Configurar DATABASE_URL, DIRECT_URL, JWT_SECRET, CORS_ORIGINS, ENGINE_URL, ENGINE_API_KEY (secreto compartido), TZ=Europe/Madrid, TICK_ENABLED=false y TICK_QUEUE=off. No alojar credenciales en el móvil.
3. Crear un único trabajo gestionado con la imagen backend, comando `node dist/runDueTick.js`, las mismas variables y acceso privado a PostgreSQL y el motor. Ejecutarlo cada diez minutos para comprobar el vencimiento; la hora deportiva sigue en PostgreSQL. Evitar que el proveedor lance ejecuciones concurrentes si lo admite. El bloqueo en base de datos sigue siendo obligatorio.
4. Si el trabajo falla, registrar error y alertar. No forzar desbloqueo automáticamente. Comprobar si existe ejecución previa, el TickRun y sus TickStep. Los pasos en estado started pueden requerir conciliación manual. Restaurar copias en un entorno separado y comparar resultados.
5. Objetivos del ensayo: calendario persistente, reinicio API/motor, caída antes de un turno, caída durante una jornada, latencia, memoria, pico de almacenamiento; observar al menos dos semanas. Estimar coste con consumo real, incluyendo tráfico, copias, base de datos y minutos del trabajo. No se ha contratado infraestructura. Ningún plan gratuito garantiza operación indefinida.

Pruebas de la rama: el contrato de HTTP con el motor, la prueba PostgreSQL de reanudación, la prueba de regidor sin vencimiento, y exportación móvil. Una temporada de extremo a extremo y un despliegue cloud con datos ficticios siguen pendientes.

## Mundo ficticio de ensayo

En una base nueva denominada futgenesis_demo, aplicar el esquema y ejecutar `node scripts/seed-futgenesis-demo.mjs` desde el servidor compilado. Crea cuatro clubes ficticios con 72 jugadores y seis jornadas de ida y vuelta sin importar ninguna plantilla ni emblema real. Rechaza una base con clubes, usuarios o temporadas. La CI intenta ejecutar un turno vencido contra esta base y el motor HTTP, con dos disparos simultáneos.

El ensayo ampliado recorre también los días intermedios hasta disputar las seis jornadas y valida los 12 resultados, la clasificación y la ausencia de pasos pendientes. No prueba el cambio al siguiente año deportivo, operaciones de mercado concurrentes bajo carga ni una recuperación de proceso en pleno partido.
