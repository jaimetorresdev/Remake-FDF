# Remake-FDF y Futgenesis · prueba de viabilidad

Revisión de Remake-FDF f7a4840 y fdf-nube ad62a41. Este candidato requiere un entorno de prueba aislado. No iniciar con una partida existente que tenga un turno incompleto.

## Puesta en marcha sobre una copia

1. Crear copia restaurable de PostgreSQL, verificar la restauración y parar todos los productores de turnos. Confirmar que no hay TickRun en curso ni trabajos pendientes en Redis.
2. En la copia existente aplicar la columna opcional mediante el SQL siguiente. En una base nueva aplicar el esquema Prisma completo del proyecto.

        ALTER TABLE "TickStep" ADD COLUMN IF NOT EXISTS "resultJson" TEXT;

3. Desde football-manager/server ejecutar npm ci, npx prisma generate, npm run build y npm test contra una base desechable. Para los ensayos aislados ejecutar node tests/turn-recovery.mjs con Node 24.
4. En API y trabajo externo configurar TICK_ENABLED=false, TICK_QUEUE=off y la misma TZ, por ejemplo Europe/Madrid. Configurar DATABASE_URL, ENGINE_URL, las credenciales del motor y el resto de parámetros de entorno del servidor. Verificar que la opción administrativa de turnos está activa. Usar un único programador. El proceso externo consulta /health antes de ejecutar un turno vencido.
5. Lanzar npm run tick:execute con el artefacto compilado. Si falta nextTickAt se inicializa la próxima hora de juego, sin adelantar la partida. Un proceso periódico puede comprobar vencimientos cada diez minutos con la expresión UTC */10 * * * *. Cada ejecución procesa como máximo un turno vencido. No sustituir el calendario deportivo por 144 turnos diarios. El mercado independiente requiere separar tareas del turno.
6. Simular dos activaciones concurrentes, vencimientos atrasados, un reinicio entre partidos y progresión, un cambio de temporada, el fallo del motor y una caída tras confirmar. Verificar que el turno solo avanza una vez por cita y que los efectos económicos y deportivos coinciden. Medir duración completa, arranque en frío, memoria, almacenamiento y tráfico antes de estimar el coste. No se ha desplegado ningún recurso.

## Recuperación y límites

- Una desconexión durante forma, moral periódica o continuidad de estilos debe revertir tanto la marca como el efecto en PostgreSQL. El resumen de partidos se conserva para las fases posteriores.
- Los pasos compuestos guardan started antes de actuar. Una interrupción ambigua bloquea su repetición. Parar productores, descartar procesos vivos y conciliar los efectos contra la copia previa. Si no pueden acreditarse, restaurar la copia completa en un entorno separado. Nunca eliminar marcas, liberar el bloqueo o rebobinar solo el reloj a ciegas.
- Queda pendiente hacer reanudable cada partido con sus efectos posteriores (experiencia, moral, fatiga), granularizar las operaciones de mercado y minimizar las pausas manuales. Un error absorbido dentro de un servicio puede seguir sin llegar al orquestador. El cierre de un turno no hace atómicas todas sus fases.
- La cola Redis opcional conserva restricciones de recuperación. Para esta prueba externa dejarla apagada. No activar a la vez el cron interno, el proceso programado y el webhook.
- El motor oficial requiere Python. Congelar versión y datos de entrada por partido antes de una competición pública. Las pruebas tácticas locales pueden conservar su motor alternativo.

## Datos obtenidos en la revisión previa

Se invocaron directamente 124 funciones de prueba Python y 13 validaciones con unittest.assertRaises en lugar de pytest.raises. El motor local procesó tres lotes de 96 partidos con FastAPI TestClient en 0,687, 0,639 y 0,634 s, sin PostgreSQL, arranque de nube ni red. Se usaron los datos de tests/test_batch.py. La respuesta por lote fue de 3.415.753 bytes. No equivale al coste de un turno.

Con calibrate.make_roster se generaron 1.000 parejas por escenario con random.Random(50000+i), prefijos H y A, semilla de partido i y sedes intercambiadas. Sin cambios tácticos y con 4-4-2, las siguientes medias sirven como línea base, no como pronóstico de producción.

| Niveles | Partidos | Goles por partido | Empate | Victoria del superior |
|---|---:|---:|---:|---:|
| 75 y 75 | 2.000 | 2,09 | 34,70 % | — |
| 80 y 75 | 2.000 | 2,37 | 23,10 % | 68,75 % |
| 90 y 58 | 2.000 | 5,66 | 0 % | 100 % |

No extrapolar a todas las formaciones. Probar perfiles variados, césped, plantillas reales del generador y órdenes antes de recalibrar.

## Cliente móvil independiente

La 1.7 espera formularios en /sp/juego/api.php, un indicador ed=1 y datos dentro de d. Su servidor predeterminado es managerfdf.com. Cambiar solo el dominio falla. El catálogo PHP incluye 78 rutas y 66 entradas de acciones, no necesariamente todas consumidas.

| Flujo | Adaptación necesaria |
|---|---|
| Acceso | Convertir nick y clave al JSON username y password de /api/auth/login. Revisar alta, renovación y borrado de cuenta |
| Tácticas | Transformar códigos numéricos, órdenes y ventanas al modelo formation y subsLogic. Validar ida y vuelta |
| Mercado | Mapear identificadores y errores, probar dos compradores y una oferta caducada |
| Partidos | Sustituir la página y el JSON de FDF por reproducción del timeline del remake. El motor genera eventos zonales, no trayectorias precisas |
| Avisos | Separar los recordatorios locales de Expo y las suscripciones Web Push del servidor. Añadir registro de dispositivo móvil |
| Universo | Inventario de derechos de código, arte y textos, base ficticia nueva y prueba de red sin solicitudes a FDF |

Primera prueba de producto propuesta: registro, elegir club, guardar once, resolver partido, consultar clasificación y abrir repetición en Android e iOS con la red de FDF bloqueada.
