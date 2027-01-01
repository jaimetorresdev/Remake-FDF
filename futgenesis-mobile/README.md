# Futgenesis móvil · 0.1

Cliente independiente con las versiones Expo de la 1.7. Identificadores provisionales. No contiene cuentas, recursos ni URL del juego anterior.

Desde esta carpeta ejecuta `npm install` y `EXPO_PUBLIC_API_ORIGIN=https://host-de-pruebas.example npm start`. Sustituye el ejemplo por el origen HTTPS de la API de pruebas sin barra final ni /api. La clave de sesión queda vinculada al origen en SecureStore. Cerrar sesión borra la copia local. No revoca sesiones remotas.

El servidor necesita temporada activa, liga y clubes libres con clasificación. El flujo llega a la confirmación de club. Tras un corte al firmar, actualiza el perfil antes de volver a firmar. La CI usa una base desechable y HTTP local para probar las rutas sin credenciales externas. Exportar JavaScript no sustituye las pruebas en dispositivos ni la firma de binarios.

## Equipo
Club muestra caja, aficionados, próximo turno en hora local y siguiente jornada de liga. Plantilla permite filtrar por posición. En Once desmarca un titular antes de sustituirlo. Guardar exige un portero y diez jugadores de campo disponibles. Actualizar o salir descarta cambios locales. El servidor rechaza cambios si el turno ha avanzado, está en ejecución o el once anterior ha cambiado. La elección es general y no sustituye instrucciones específicas de partido ni el modo vacaciones.

## Pizarra
La pestaña Pizarra muestra la próxima jornada de liga. La distribución inicial es automática y permite intercambiar jugadores entre puestos. Guarda el once general y los ajustes de ese encuentro en una transacción. Las sustituciones admiten hasta tres parejas distintas de jugadores, sin intercambiar portero por jugador de campo. Si el partido contiene instrucciones avanzadas, el editor conserva el texto original. Cambiar después el once en otra pantalla puede invalidar una sustitución. Revisa el plan antes del turno. El modo vacaciones puede delegar decisiones al asistente.

## Compatibilidad del motor
En el motor principal las sustituciones programadas surten efecto después de las jugadas del minuto de activación. Se recalculan los perfiles para las jugadas restantes sin volver a sortear el calendario. Las amarillas usan un flujo aleatorio separado. Esta revisión puede cambiar repeticiones históricas incluso sin sustituciones. Para auditar partidos anteriores conserva la versión original del motor junto con los datos del partido. El modo legacy y los cambios automáticos por lesión o fatiga conservan su tratamiento posterior al partido.

## Posiciones y roles
La pizarra usa el catálogo de puestos del servidor. Pulsa dos puestos de campo para intercambiarlos. Selecciona un puesto para elegir un rol compatible. Los roles modifican dos atributos efectivos en direcciones opuestas hasta cuatro puntos, sin modificar la ficha del jugador. Son parámetros iniciales sujetos a calibración. El motor usa la asignación del partido si el once completo sigue disponible; ante bajas o cambio de entrenador vuelve a la selección general. Un suplente conserva su posición natural al entrar. La migración MatchBoard es aditiva y debe aplicarse antes de arrancar la API nueva.

## Partidos
El listado muestra los últimos diez partidos propios sin adelantar el resultado. Abrir la crónica registra el partido como visto y permite avanzar jugada a jugada hasta el resumen. Si el servidor archivó la cronología, muestra el marcador y estadísticas disponibles. No reconstruye un partido desde una semilla ni expone campos internos.

## Meta beta
El presupuesto combinado de construcción y destrucción es 100. Si el total indicado excede el presupuesto, se normaliza de forma proporcional. Presión, ritmo y amplitud tienen costes tácticos en atributos del perfil. Véase football-manager/engine/reports/META-BETA.md para el experimento reproducible. Este ajuste necesita validación con temporadas reales de prueba.

## Gestión del club
Desde el vestuario se abre un panel independiente con tesorería, presupuesto, nómina mensual de jugadores (no incluye empleados), últimos doce registros financieros, clasificación de la liga actual con desempates canónicos, cantera y anuncios de mercado (20 por página). La clasificación es una vista deliberada que puede anticipar resultados. Solo se exponen ofertas activas en las que intervenga el club; el mercado no muestra atributos internos del jugador.
La incorporación manual de un juvenil exige un turno abierto, capacidad y fecha de generación cumplida. El servidor serializa solicitudes concurrentes y actualiza la próxima fecha en la misma transacción. No sustituye a la generación automática de la temporada. La aplicación no repite automáticamente operaciones tras una desconexión: refresca antes de reintentar.
La sesión caduca si cambia el club, rol, mánager o versión del token. Las peticiones se cancelan tras 15 segundos para no bloquear la interfaz indefinidamente.
