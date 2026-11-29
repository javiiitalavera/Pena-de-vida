# Pena de vida

Juego de cartas narrativo para móvil y ordenador. Vives del año 0 al 100 equilibrando cuatro barras (Salud, Dinero, Cordura, Vínculos). Si una llega a 0 o a 100, mueres y recibes tu necrológica.

Hecho con HTML, CSS y JavaScript, sin frameworks ni instalación. Todo el contenido (cartas, rasgos, muertes, comodines) está en archivos `.json` dentro de `data/`, separado del motor.

## Cómo probarlo

Los `.json` no cargan si abres `index.html` con doble clic: el navegador lo bloquea. Hay dos opciones:

- **GitHub Pages** (recomendado). En el repositorio: *Settings → Pages → Deploy from a branch*, elige la rama y la carpeta `/ (root)`. Tendrás un enlace para abrirlo en el móvil.
- **En tu ordenador**: dentro de la carpeta del proyecto, ejecuta `python3 -m http.server 8000` y abre `http://localhost:8000`.

Añade `?debug` a la dirección (`index.html?debug`) para ver los números exactos, el id de cada carta y los flags activos.

## Controles

- **Móvil**: desliza la carta a izquierda o derecha. Mientras arrastras, la respuesta aparece sobre la carta (en Fácil, también unos puntos sobre las barras que cambiarán). Tocar una barra explica qué mide.
- **Ordenador**: arrastra la carta con el ratón, o usa `←` / `→` (la primera pulsación inclina la carta y muestra la respuesta; la segunda confirma). `Esc` cancela, `C` abre el comodín.

Cada carta son dos años de vida: unas 50 cartas del año 0 al 100 (`cartas_por_anio: 0.5` en `config.json`). Las anclas detienen el tiempo en su año exacto aunque sea impar.

## Revisor de cartas (control de calidad)

`revisor.html` (sin enlace en el juego: se abre escribiendo la dirección, `…/revisor.html`) sirve para revisar el contenido sin terminal:

- **Resumen**: cartas por etapa frente a las necesarias y equilibrio de cada barra.
- **Avisos**: errores que rompen el juego y problemas de diseño (falsos dilemas, opciones "todo ventaja" o "todo castigo", flags que nadie activa, textos demasiado largos…).
- **Cartas**: todas las cartas con sus efectos, leídas en masculino o en femenino, con filtros.
- **Simular**: juega 2.000 partidas automáticas y muestra edad media, % que llega a 100, causas de muerte y qué cartas no salen nunca.
- **Imágenes**: los nombres exactos de archivo que hay que generar y cuáles ya existen.

Lo mismo desde terminal: `node tools/revisar.mjs`. GitHub lo ejecuta en cada subida y marca en rojo si hay errores.

## Estructura

```
index.html            juego
revisor.html          revisor de cartas
css/                  estilos
js/engine.js          motor (reglas, mazos, efectos, muerte) — sin interfaz
js/main.js            interfaz del juego
js/validate.js        comprobaciones de calidad
js/simulate.js        simulador de partidas
js/text.js            concordancia de género {o/a}
data/config.json      barras, etapas, ritmo, rutas de imágenes, lista de archivos de cartas
data/cards/*.json     cartas, un archivo por etapa
data/traits.json      rasgos pasivos
data/jokers.json      comodines
data/deaths.json      textos de muerte por barra
assets/cards/         imagen propia de una carta: {id}.webp
assets/characters/    imagen de un personaje (se reutiliza): {personaje}.webp
assets/originales/    aquí se dejan las ilustraciones recibidas antes de importarlas (no se suben)
tools/importar_imagenes.py  convierte las ilustraciones a WebP 1024×1024
tools/revisar.mjs     validación + simulación por terminal
```

## Ilustraciones

1. Se reciben en PNG cuadrado, a la resolución original (1024 px o más), con el `id` de la carta como nombre: `enchufe.png`. Para la imagen de un personaje reutilizable: `personaje_abuela.png`.
2. Se dejan en `assets/originales/` y se ejecuta `python3 tools/importar_imagenes.py`.
3. El script comprueba que el nombre corresponde a una carta o personaje y guarda un WebP de 1024×1024 (unos 80 KB) en `assets/cards/` o `assets/characters/`.
4. También actualiza `assets/cards/indice.json`, la lista de cartas ilustradas: la portada elige una al azar cada vez que se abre el juego.

En el móvil la carta se dibuja a unos 290-360 px, que en pantallas de alta densidad son unos 900-1.000 píxeles reales: 1024 px se ve nítido y el WebP pesa la décima parte que un PNG.

## Formato de una carta

```json
{
  "id": "abuela_anis",
  "tipo": "etapa",
  "etapa": "0-3",
  "edad_sugerida": 2,
  "nombre": "La Abuela",
  "personaje": "abuela",
  "texto": "Insiste en mojar tu chupete en anís…",
  "condiciones": {
    "requiere_sexo": "F",
    "requiere_rasgo": ["hijo_de_papa"],
    "excluye_rasgo": [],
    "requiere_flags": ["casado"],
    "excluye_flags": [],
    "prioridad": "alta"
  },
  "izquierda": {
    "texto": "Chuparlo con entusiasmo",
    "efectos": { "salud": -10, "vinculos": 10 },
    "hito_biografico": "Desarrolló tolerancia al alcohol antes que el habla.",
    "add_flags": ["fumador"],
    "remove_flags": [],
    "encolar": [{ "id": "id_de_carta_estado", "en_anios": [2, 5] }]
  },
  "derecha": { "texto": "Escupírselo en el ojo", "efectos": { "salud": 5, "vinculos": -10 } }
}
```

Solo son obligatorios `id`, `tipo`, `nombre`, `texto` y las dos opciones con `texto` y `efectos`. Todo lo demás es opcional.

| Campo | Para qué sirve |
|---|---|
| `id` | Único, en minúsculas y con `_`. Es también el nombre de su imagen. |
| `tipo` | `ancla` (sale en un año exacto, con `"anio": 18`), `etapa` (sale al azar dentro de su etapa) o `estado` (solo sale si otra carta la encola). |
| `etapa` | `0-3`, `4-11`, `12-17`, `18-29`, `30-49`, `50-69`, `70-89`, `90-99`, o un rango que abarque varias: `18-49`. |
| `edad` | Opcional, estrecha el rango dentro de la etapa: `[60, 69]`. |
| `edad_sugerida` | La carta tiende a salir cerca de esa edad, sin estar fijada. |
| `personaje` | Id de personaje para reutilizar la misma imagen en varias cartas. |
| `condiciones` | Filtros: sexo, rasgo, flags. Las cartas con `requiere_flags` o `requiere_rasgo` tienen prioridad alta por defecto. |
| `condiciones.probabilidad` | Entre 0 y 1: en qué proporción de partidas puede salir. Sin ella, una carta disponible sale casi siempre (el juego intenta usar todas las cartas de cada etapa). Ej.: el Divorcio tiene 0.4. |
| `hito_biografico` | Frase para la necrológica si se elige esa opción. |
| `add_flags_por_sexo` | Flags extra según el sexo: `{ "F": ["embarazada"] }`. |
| `add_flags` / `remove_flags` | Cambian el estado vital (casado, oficinista, con_hijos…). Los flags de un mismo grupo de `config.json → grupos_flags` se excluyen entre sí: al hacerte funcionario dejas de ser oficinista sin tener que escribirlo. |
| `fin` | En la carta del año 100: `"fin": "centenario"` termina la partida. |
| `fin_texto`, `fin_titulo`, `fin_rango` | Junto a `fin`: texto, título y línea de edad propios en la pantalla final. Llegar a 100 no mata: la pantalla pasa de «Necrológica» a «Fe de vida». |
| `variantes_texto` | Lista de textos alternativos de la carta con condiciones (`requiere_flags`, `excluye_flags`, `requiere_sexo`…): sale el primero que encaje. Sirve para que una carta recuerde decisiones pasadas. |
| `grupo` | En anclas: de todas las del mismo grupo sale solo una por partida, al azar (p. ej. las tres cartas posibles del año 0). |
| `sorpresa` | En una opción: `{ "probabilidad": 0.25, "efectos": {…}, "mensaje": "…" }`. Con esa probabilidad la opción aplica estos efectos en vez de los normales y el juego muestra el mensaje (puede llevar `add_flags`/`remove_flags` propios). |
| `lote` | Número de lote en el que llegó la carta (para seguimiento). |

**Género**: `{o/a}` se convierte según el sexo del personaje: `maj{o/a}` → majo / maja, `{el/la}`, `señor{/a}`.

**Respuestas**: cortas, de 2 a 4 palabras (máximo unos 30 caracteres): se leen sobre la carta mientras se arrastra. El revisor avisa si pasan de 32.

**Valores**: ±10 por defecto; ±15 para decisiones fuertes; ±5 para efectos secundarios.

## Guardado

La partida en curso se guarda en el navegador después de cada carta. Si el móvil recarga la página, en la pantalla de inicio aparece «Continuar vida». Al morir se borra.

## Publicar cambios de código

Después de tocar algo en `css/` o `js/`, ejecuta `python3 tools/sellar_version.py`. Añade una versión a las direcciones de los archivos para que los móviles descarguen el código nuevo en vez de usar su copia guardada. GitHub avisa si se olvida.

## Sonido

Música («Vals de papel») y tres efectos (carta, comodín y final) en `assets/audio/`. El volumen de cada uno se ajusta en Ajustes y se recuerda en el navegador. Se usa Web Audio porque en iPhone el volumen de un elemento `<audio>` no se puede cambiar. El sonido empieza tras el primer toque y se pausa al cambiar de aplicación.

## Cómo funciona el tiempo

- Cada carta hace avanzar la edad. Si una etapa tiene suficientes cartas, salen unas 1,5 por año (`cartas_por_anio` en `config.json`). Si tiene pocas, el juego salta años para no repetir cartas.
- Las anclas detienen el tiempo en su año exacto. Las cartas encoladas, también.
- Al llegar a 100 sale la carta del año 100, si existe, y después la necrológica de centenario.

## Dificultad

En `config.json → dificultad`:

- `volatilidad` y `volatilidad_desde`: multiplica todos los efectos de las decisiones a partir de esa edad (ahora ×1,5 desde el año 0, para compensar que cada carta son dos años).
- `castigo_edad`: a partir de `desde`, las pérdidas se multiplican por `mult` (ahora ×1,4 desde los 65: de viejo cada golpe pesa más).
- `vista_previa_barras`: con `false` no aparece ningún punto sobre las barras al arrastrar; solo se ve el texto de la opción.
- `puntos_por_magnitud`: con `false`, los puntos de vista previa son todos del mismo tamaño; sabes qué barra cambia, pero no cuánto.

Además hay cuatro niveles, elegibles en Ajustes (`config.json → niveles_dificultad`). Cada nivel sobrescribe los campos anteriores y añade:

- `sorpresas`: probabilidad fija de todas las sorpresas (0 = ninguna). Sin ella, cada carta usa la suya.
- `comodines`: usos del comodín por partida (0 = sin comodín y sin pantalla para elegirlo).
- `barras_ocultas`: no se ve el nivel de las barras.

| Nivel | Puntos al arrastrar | Efectos | Sorpresas | Comodín |
|---|---|---|---|---|
| Fácil | sí, con tamaño según el efecto | ×1,5 | no | 3 usos |
| Normal | no | ×1,5 | 25 % | 1 uso |
| Difícil | no | ×1,85 (vejez ×1,5) | 50 % | no |
| Modo dios | no, y barras ocultas | ×1,85 (vejez ×1,5) | 50 % | no |

Una partida guarda su nivel: si se cambia en Ajustes a mitad de una vida, vale para la siguiente.

El revisor (pestaña Simular) y `node tools/revisar.mjs` permiten medir el efecto de cada cambio.

## Rasgos

Se definen en `data/traits.json` con reglas genéricas, así que un rasgo nuevo no necesita tocar el código:

- `multiplicador`: `{ "pilar": "dinero", "signo": "negativo", "mult": 0.5 }`. `signo` puede ser `positivo`, `negativo` o `ambos`; `pilar` puede ser `*` para todos.
- `anula`: si una opción baja X, no baja Y.
- `periodico`: efecto automático cada N años.
- `transferencia`: si una decisión baja X, suma un efecto extra (p. ej. Viejo Rencoroso: bajar Vínculos da +5 Salud).
- `inicio`: valores de partida distintos de 50.
- `desbloqueo`: `inicial`, `muerte` (pilar; `extremo` 0 o 100 es opcional: sin él vale morir por esa barra en cualquiera de los dos extremos) o `centenario`.

No hay pantallas de elección: «Nueva vida» empieza en el año 0 con sexo, rasgo y comodín al azar entre los desbloqueados. La primera carta llega boca abajo con lo que ha tocado (p. ej. «Mujer · Hija de Papá») y se da la vuelta al tocar.

Los comodines están en `data/jokers.json` con cinco acciones: `descartar`, `invertir`, `congelar`, `efecto_directo` y `equilibrar` (la barra más alejada de 50 vuelve `cantidad` puntos hacia el centro). También se desbloquean: `inicial`, `edad` (`min`: edad alcanzada), `muerte` (pilar y extremo opcionales) o `centenario`.

## Estados de vida con efecto

`config.json → efectos_flags` da a algunos estados (profesión, pueblo o ciudad, hijos, tabaco, hernia) reglas como las de los rasgos mientras estén activos. Son sutiles (±10-20 %): por ejemplo, de médico ganas un 15 % más de dinero y pierdes un 10 % más de Cordura.

## Archivo y compartir

Tocar las estadísticas de la portada abre el archivo: muertes por causa, lo que falta por desbloquear y las últimas 30 vidas. En la necrológica, «Compartir» genera una imagen PNG; en el móvil abre el menú de compartir y en el ordenador la descarga.

## Vocación y profesiones

A los 16 sale una de tres cartas de vocación (Medicina/Magisterio, Informática/Derecho, bar/negocio propio). La elegida marca un camino (`via_*`) y programa la carta de acceso a esa profesión unos años después (el MIR, la oposición, el máster…). Quien rechaza esa carta vuelve al camino general (Mercado Laboral, entrevistas). `condiciones.prioridad_con_flags` sube la prioridad de una carta si tienes alguno de esos estados.

## Ritmo de la vejez y necrológica

`config.json → ritmo_vejez`: desde los 75, cada carta cubre 3 años en lugar de 2.

La necrológica ya no lista anécdotas: muestra quién fuiste en una línea («Médica. Casada. Con hijos. De pueblo.»), la causa de la muerte y un epitafio al azar de `data/epitafios.json` (filtrado por edad, causa y estados de vida).
