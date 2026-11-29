# Encargo para Gemini: historias encadenadas y cartas de tu situación

Contexto: en *Pena de vida* tu situación de vida (profesión, pareja, hijos, paro, jubilación, pueblo o ciudad) ya empuja las barras un poco en cada carta, y desde los 20 la mitad de las cartas salen de tu situación. Faltan dos cosas: **más cartas propias de cada situación** y **historias que continúen**, para que se note que vives una vida y no una lista de cartas sueltas.

Mismo tono de siempre: humor negro seco, castellano de España, frases cortas, sin moraleja. Efectos con números reales: lo habitual ±15 (±8 suave, ±23 fuerte). Cada opción toca dos barras, una sube y otra baja (salud, dinero, cordura, vinculos).

## 1. Historias encadenadas (10 historias de 2 o 3 cartas)

Cada historia empieza con una carta que, según lo que elijas, **encola** la siguiente un par de años después. La segunda carta es de tipo `"estado"` (solo sale si la encola la primera), y su texto tiene que recordar lo que pasó.

Ideas (cambia lo que quieras):

- Médica: error en una guardia → la familia denuncia → el juicio.
- Profesor: un alumno conflictivo → años después lo reencuentras.
- Hostelería: abres tu propio bar → la inspección de Sanidad → traspaso o ruina.
- Informática: tu app se hace viral → la compra una multinacional o te la copian.
- Funcionario: un expediente que se te pierde → reaparece veinte años después.
- Paro: un curso que no sirve → la entrevista donde te sirve.
- Hijos: tu hijo deja la carrera → vuelve a casa → monta algo (o no).
- Pareja: la crisis de los siete años → terapia de pareja o divorcio.
- Jubilación: te apuntas al coro / huerto / gimnasio de mayores → algo sale de ahí.
- Pueblo o ciudad: vuelves al pueblo / te vas a la ciudad.

Formato (JSON, mismo que las cartas actuales):

```json
{
  "id": "medica_error_guardia",
  "tipo": "etapa",
  "etapa": "30-49",
  "nombre": "La Guardia Larga",
  "texto": "…",
  "condiciones": { "requiere_flags": ["medico"] },
  "izquierda": {
    "texto": "…",
    "efectos": { "salud": -15, "cordura": 15 },
    "add_flags": ["error_guardia"],
    "encolar": [{ "id": "medica_denuncia", "en_anios": [2, 4] }],
    "consecuencia": "Frase corta que se lee al dar la vuelta a la carta."
  },
  "derecha": { "texto": "…", "efectos": { "dinero": 15, "salud": -15 } }
},
{
  "id": "medica_denuncia",
  "tipo": "estado",
  "nombre": "La Denuncia",
  "texto": "… (que recuerde lo de la guardia) …",
  "condiciones": { "requiere_flags": ["error_guardia"] },
  "izquierda": { … },
  "derecha": { … }
}
```

## 2. Cartas de tu situación (unas 30)

Que cada situación tenga más cartas propias, para que una vida de médica parezca de médica:

- 4 más por profesión (médico, funcionario, profesor, hostelería, informático, oficinista, autónomo).
- 6 para **jubilado** (estado nuevo; llega a los 62–68): `"requiere_flags": ["jubilado"]`, etapa 70-89 o edad [64, 85].
- 4 para **en paro** (`desempleado`).

Que **ninguna** carta genérica dé por hecho algo de tu vida (hijos, pareja, jefe, empresa) sin pedirlo en `requiere_flags`, o sin excluirlo con `excluye_flags`.
