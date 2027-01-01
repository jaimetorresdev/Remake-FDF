# Cribado del meta de Futgenesis — 1 de enero de 2027

`python meta_lab.py --seeds 20`: cinco formaciones, tres estilos, todos contra todos, 20 semillas y ambos lados. 9.120 encuentros por ejecución; 18.240 en total. Se genera una plantilla sintética por semilla, con nivel y especialización comparables. La puntuación normalizada es (victorias + 0,5 × empates) / partidos. No equivale al porcentaje de victorias.

| Estilo | Antes | Después |
|---|---:|---:|
| Neutral | 48,63% | 49,27% |
| Presión | 56,27% | 52,92% |
| Bloque | 45,10% | 47,82% |
| Combinación más favorable | 60,00% | 56,58% |
| Combinación menos favorable | 41,83% | 44,83% |

Presupuesto construcción/destrucción: si la suma excede 100, se escala proporcionalmente. La presión, el ritmo y la amplitud introducen compensaciones en el perfil. Los parámetros no están certificados como definitivos. Una reproducción histórica puede cambiar tras actualizar el motor. Con cinco puntos de diferencia de nivel el equipo superior logró 87,5% de puntuación en esta muestra pequeña; con diez, 97,5%. Se necesita estimar el efecto en competiciones largas.

Archivos meta-before.txt y meta-after.txt: salida completa del programa.

Limitaciones: no se incluyen los bonos TypeScript de formaciones, asignaciones personalizadas, mercado, desgaste entre jornadas, lesiones automáticas durante la simulación ni jugadores humanos estratégicos. Los 20 escenarios de semillas son compartidos entre cruces, por lo que 9.120 no son muestras independientes. Estos resultados son un cribado para orientar pruebas, no una certificación de equilibrio. Repetir con semillas fuera de muestra y plantillas heterogéneas; evaluar temporadas y no aprobar monetización que afecte a atributos competitivos.
