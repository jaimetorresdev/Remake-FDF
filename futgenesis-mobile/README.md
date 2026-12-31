# Futgenesis móvil · 0.1

Cliente independiente con las versiones Expo de la 1.7. Identificadores provisionales. No contiene cuentas, recursos ni URL del juego anterior.

Desde esta carpeta ejecuta `npm install` y `EXPO_PUBLIC_API_ORIGIN=https://host-de-pruebas.example npm start`. Sustituye el ejemplo por el origen HTTPS de la API de pruebas sin barra final ni /api. La clave de sesión queda vinculada al origen en SecureStore. Cerrar sesión borra la copia local. No revoca sesiones remotas.

El servidor necesita temporada activa, liga y clubes libres con clasificación. El flujo llega a la confirmación de club. Tras un corte al firmar, actualiza el perfil antes de volver a firmar. La CI usa una base desechable y HTTP local para probar las rutas sin credenciales externas. Exportar JavaScript no sustituye las pruebas en dispositivos ni la firma de binarios.
