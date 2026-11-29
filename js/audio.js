// Música y efectos. Se usa Web Audio porque en iOS el volumen de <audio> no se puede cambiar:
// solo así funcionan los controles de volumen (y el 0) en el iPhone.
const CLAVE = 'pena-de-vida.audio.v1';
const ARCHIVOS = {
  musica: 'assets/audio/vals-de-papel.mp3',
  muerte: 'assets/audio/muerte.mp3',
  centenario: 'assets/audio/centenario.mp3',
  boton: 'assets/audio/boton.mp3',
  confirmar: 'assets/audio/confirmar.mp3',
  abrirAjustes: 'assets/audio/abrir-ajustes.mp3',
  cerrarAjustes: 'assets/audio/cerrar-ajustes.mp3',
  carta: 'assets/audio/carta.mp3',
  comodin: 'assets/audio/comodin.mp3',
};
const niveles = { musica: 30, efectos: 55 };

let ctx = null;
const ganancia = {};
const sonidos = new Map(); // nombre -> promesa del buffer decodificado
let fuenteMusica = null;
let escenaMusical = { pista: 'musica', iniciada: false };

function cargarNiveles() {
  try {
    const g = JSON.parse(localStorage.getItem(CLAVE));
    for (const c of Object.keys(niveles)) {
      const v = g?.[c];
      if (Number.isInteger(v) && v >= 0 && v <= 100) niveles[c] = v;
    }
  } catch {
    /* sin almacenamiento: valores por defecto */
  }
}

function guardarNiveles() {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(niveles));
  } catch {
    /* nada */
  }
}

function crearContexto() {
  if (ctx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  for (const c of Object.keys(niveles)) {
    ganancia[c] = ctx.createGain();
    ganancia[c].connect(ctx.destination);
  }
  aplicarVolumen();
}

function aplicarVolumen() {
  if (!ctx) return;
  for (const c of Object.keys(niveles)) ganancia[c].gain.value = niveles[c] / 100;
}

function cargar(nombre) {
  if (!sonidos.has(nombre)) {
    sonidos.set(
      nombre,
      fetch(ARCHIVOS[nombre])
        .then((r) => {
          if (!r.ok) throw new Error(`No se pudo cargar ${nombre}`);
          return r.arrayBuffer();
        })
        .then((b) => new Promise((ok, ko) => ctx.decodeAudioData(b, ok, ko)))
        .catch((error) => {
          sonidos.delete(nombre);
          throw error;
        }),
    );
  }
  return sonidos.get(nombre);
}

async function arrancarMusica() {
  const escena = escenaMusical;
  if (!ctx || escena.iniciada || !niveles.musica || document.hidden) return;
  escena.iniciada = true;
  try {
    const buffer = await cargar(escena.pista);
    if (escena !== escenaMusical) return;
    if (!niveles.musica || document.hidden) {
      escena.iniciada = false;
      return;
    }
    const fuente = ctx.createBufferSource();
    const volumen = ctx.createGain();
    fuente.buffer = buffer;
    fuente.loop = escena.pista === 'musica';
    fuente.connect(volumen);
    volumen.connect(ganancia.musica);
    const activa = { fuente, volumen };
    fuente.onended = () => {
      fuente.disconnect();
      volumen.disconnect();
      if (fuenteMusica === activa) fuenteMusica = null;
    };
    fuente.start();
    fuenteMusica = activa;
  } catch {
    escena.iniciada = false;
  }
}

export function cambiarMusica(pista) {
  if (escenaMusical.pista === pista) return;
  if (fuenteMusica) {
    const { fuente, volumen } = fuenteMusica;
    const ahora = ctx.currentTime;
    volumen.gain.setValueAtTime(volumen.gain.value, ahora);
    volumen.gain.linearRampToValueAtTime(0, ahora + 0.2);
    fuente.stop(ahora + 0.2);
    fuenteMusica = null;
  }
  escenaMusical = { pista, iniciada: false };
  arrancarMusica();
}

export function reproducirEfecto(nombre) {
  if (!ctx || !niveles.efectos || document.hidden) return;
  cargar(nombre)
    .then((buffer) => {
      if (!niveles.efectos || document.hidden) return;
      const fuente = ctx.createBufferSource();
      fuente.buffer = buffer;
      fuente.connect(ganancia.efectos);
      fuente.start();
    })
    .catch(() => {});
}

export function prepararAudio() {
  cargarNiveles();

  // El navegador solo deja sonar audio tras un gesto del usuario.
  const desbloquear = () => {
    crearContexto();
    if (!ctx) return;
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    arrancarMusica();
    if (!sonidos.has('boton')) {
      for (const nombre of Object.keys(ARCHIVOS)) {
        if (nombre !== 'musica') cargar(nombre).catch(() => {});
      }
    }
  };
  for (const ev of ['pointerup', 'touchend', 'click', 'keydown']) document.addEventListener(ev, desbloquear, true);

  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend().catch(() => {});
    else ctx.resume().then(arrancarMusica).catch(() => {});
  });

  for (const canal of Object.keys(niveles)) {
    const control = document.getElementById('vol-' + canal);
    const salida = document.getElementById('nivel-' + canal);
    control.value = niveles[canal];
    salida.value = control.value + '%';
    control.addEventListener('input', () => {
      niveles[canal] = Number(control.value);
      salida.value = control.value + '%';
      aplicarVolumen();
      if (canal === 'musica') arrancarMusica();
      guardarNiveles();
    });
    if (canal === 'efectos') control.addEventListener('change', () => reproducirEfecto('carta'));
  }

  const dialogo = document.getElementById('ajustes');
  for (const boton of document.querySelectorAll('[data-ajustes]')) {
    boton.addEventListener('click', () => {
      reproducirEfecto('abrirAjustes');
      dialogo.showModal();
    });
  }
  dialogo.addEventListener('close', () => reproducirEfecto('cerrarAjustes'));
  document.addEventListener('click', (e) => {
    const boton = e.target.closest('button:enabled');
    if (!boton || boton.matches('[data-ajustes], #ajustes button, #dlg-usar')) return;
    const confirmar = boton.matches('.primario, #btn-nueva, [data-sexo], .lista-elecciones button');
    reproducirEfecto(confirmar ? 'confirmar' : 'boton');
  }, true);
}
