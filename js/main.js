// Interfaz: pantallas, carta, barras y necrológica. La lógica está en engine.js.
import { cambiarMusica, prepararAudio, reproducirEfecto } from './audio.js';
import { cargarDatos } from './data.js';
import { Partida, construirNecrologia, evaluarDesbloqueos, rasgosDisponibles, comodinesDisponibles, etapaDeEdad, nivelesDificultad, nivelDificultad } from './engine.js';
import { cargarProgreso, guardarProgreso, registrarPartida, guardarPartida, cargarPartida, borrarPartida, cargarNivel, guardarNivel, archivarVida } from './storage.js';
import { montarImagen, fijarVariantes } from './images.js';
import { aplicarGenero } from './text.js';
import { icono } from './iconos.js';
import { activarSwipe, lanzar, entrar, volver } from './swipe.js';

const $ = (id) => document.getElementById(id);
const DEBUG = new URLSearchParams(location.search).has('debug');

let datos;
let progreso = cargarProgreso();
let partida = null;
let eleccion = {};
let marcado = null;
let ocupado = false;
let nivelAlAbrir = null;
// Parpadeos discretos: modificadores nuevos sin mirar y comodín al empezar o con una barra al límite.
let modsVistos = '';
let comodinAvisoCartas = 0;
let swipe;

function mostrar(id) {
  for (const s of document.querySelectorAll('.pantalla')) s.classList.toggle('activa', s.id === id);
  if (id !== 'pantalla-necrologica') cambiarMusica('musica');
}

function escapar(t = '') {
  return String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}

// ---------- inicio y preparación ----------

// Portada: una ilustración de carta al azar (de las que existen según assets/cards/indice.json).
let ilustraciones = [];
async function cargarIlustraciones() {
  try {
    const r = await fetch('assets/cards/indice.json', { cache: 'no-cache' });
    if (r.ok) {
      const indice = await r.json();
      ilustraciones = indice.ilustraciones || [];
      fijarVariantes(indice.variantes || []);
    }
  } catch {
    /* sin índice: portada sin ilustración */
  }
}

function pintarPortada() {
  const marco = $('portada-arte');
  if (!ilustraciones.length) { marco.replaceChildren(); return; }
  const id = ilustraciones[Math.floor(Math.random() * ilustraciones.length)];
  const img = new Image();
  img.alt = '';
  img.decoding = 'async';
  // El marco toma el color del papel de la ilustración: si sobra alto, parece la misma hoja.
  img.onload = () => {
    try {
      const c = document.createElement('canvas');
      c.width = c.height = 1;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 8, 8, 1, 1, 0, 0, 1, 1);
      const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
      marco.style.background = `rgb(${r}, ${g}, ${b})`;
    } catch { /* sin color, se queda el de por defecto */ }
  };
  img.src = datos.config.imagenes.cartas.replace('{id}', id);
  marco.replaceChildren(img);
}

const SUBTITULOS_INICIO = [
  'Polvo eres',
  'La vida que nadie pidió',
  'Solo de ida',
  'No se admiten devoluciones',
  'Un parpadeo entre dos nadas',
  'Ya queda menos',
  'Un trámite biológico',
  'Todo acabará pronto',
  'Sin punto de guardado',
  'Breve e innecesaria',
  'Un lunes tras otro',
  'Con fecha de caducidad',
  'Todo es provisional',
  'Un día más, un día menos',
  'El tiempo pasa igual',
  'Un paréntesis incómodo',
  'Puro relleno cósmico',
  'Materia prestada',
  'Accidente termodinámico',
  'Un suspiro en el vacío',
  'Solo malas decisiones',
  'Improvisando',
  'Tu peor enemigo',
  'Da igual lo que elijas',
  'El final es el mismo',
  'Sin moraleja',
  'Nadie lleva la cuenta',
  'Esfuerzo inútil',
  'Nada al otro lado',
  'Haciendo tiempo',
];

function pintarInicio() {
  pintarPortada();
  const p = progreso;
  const guardada = cargarPartida();
  $('btn-continuar').hidden = !guardada;
  $('btn-nueva').classList.toggle('primario', !guardada);
  if (guardada) $('btn-continuar').textContent = `Continuar · Año ${Math.floor(guardada.edad)}`;
  $('stats-inicio').textContent = p.partidas
    ? `${p.partidas} ${p.partidas === 1 ? 'vida' : 'vidas'} · récord: ${p.record} años${p.centenarios ? ` · ${p.centenarios} centenari${p.centenarios === 1 ? 'o' : 'os'}` : ''}`
    : '';
  $('stats-inicio').hidden = !p.partidas;
  mostrar('pantalla-inicio');
}

function nivelActual() {
  return nivelDificultad(datos.config, cargarNivel());
}

// Nadie elige cómo nace: sexo, rasgo y comodín salen al azar entre lo desbloqueado.
function nacer() {
  const azar = (lista) => lista[Math.floor(Math.random() * lista.length)];
  eleccion = {
    sexo: Math.random() < 0.5 ? 'M' : 'F',
    nivel: nivelActual()?.id,
    rasgoId: azar(rasgosDisponibles(datos, progreso.desbloqueados))?.id,
    comodinId: azar(comodinesDisponibles(datos, progreso.desbloqueados))?.id,
  };
  empezar();
}

// ---------- partida ----------

function empezar() {
  desbloqueadosEnPartida = [];
  partida = new Partida(datos, eleccion);
  modsVistos = firmaModificadores();
  comodinAvisoCartas = 3;
  montarJuego();
  siguiente();
  revelarNacimiento();
}

function continuar() {
  partida = Partida.restaurar(datos, cargarPartida());
  if (!partida) {
    borrarPartida();
    return pintarInicio();
  }
  modsVistos = firmaModificadores();
  comodinAvisoCartas = 0;
  montarJuego();
  if (partida.carta) mostrarCarta(partida.carta);
  else siguiente();
}

function montarJuego() {
  $('barras').replaceChildren(
    ...datos.config.pilares.map((p) => {
      const d = document.createElement('div');
      d.className = 'pilar';
      d.dataset.pilar = p.id;
      d.title = p.nombre;
      d.setAttribute('aria-label', p.nombre);
      d.tabIndex = 0;
      d.addEventListener('click', () => mostrarNombrePilar(d));
      d.innerHTML = `<span class="nombre-pilar" aria-hidden="true">${escapar(p.nombre)}</span><span class="punto"></span><div class="tubo"><div class="relleno"></div></div><span class="etiqueta">${icono(p.icono || p.id)}</span><span class="valor"></span><span class="tendencia"></span>`;
      return d;
    }),
  );
  // Modo dios: las barras no muestran su nivel.
  $('barras').classList.toggle('ocultas', !!partida.dif.barras_ocultas);
  mostrar('pantalla-juego');
  pintarBarras();
}

// Al tocar una barra aparece su nombre encima, un momento.
function mostrarNombrePilar(el) {
  for (const otro of $('barras').children) if (otro !== el) otro.classList.remove('nombrando');
  el.classList.add('nombrando');
  clearTimeout(el._temporizador);
  el._temporizador = setTimeout(() => el.classList.remove('nombrando'), 1500);
}

function guardar() {
  if (partida && !partida.fin) guardarPartida(partida.exportar());
}

function pintarBarras({ conEdad = true } = {}) {
  const deriva = partida.derivaPorCarta();
  for (const el of $('barras').children) {
    const id = el.dataset.pilar;
    const v = partida.pilares[id];
    el.querySelector('.relleno').style.height = `${Math.max(0, Math.min(100, v))}%`;
    el.querySelector('.valor').textContent = Math.max(0, Math.min(100, Math.round(v)));
    // La barra que acaba de moverse parpadea un instante (sin texto).
    if (el.dataset.antes != null && Number(el.dataset.antes) !== v) {
      el.classList.remove('cambia');
      void el.offsetWidth;
      el.classList.add('cambia');
    }
    el.dataset.antes = v;
    el.classList.toggle('peligro', v <= 20 || v >= 80);
    // Lo que tu vida le hace a esta barra en cada carta, en pequeño junto al número.
    const t = deriva[id] || 0;
    const tend = el.querySelector('.tendencia');
    tend.textContent = t ? `${t > 0 ? '+' : '−'}${Math.abs(t)}` : '';
    tend.className = `tendencia${t > 0 ? ' sube' : t < 0 ? ' baja' : ''}`;
    el.classList.toggle('congelado', partida.congelado?.pilar === id);
    el.title = DEBUG ? `${el.getAttribute('aria-label')}: ${v}` : el.getAttribute('aria-label');
  }
  const y = partida.anio;
  // Mientras se lee el dorso, la cabecera sigue siendo la de la carta decidida.
  if (conEdad) {
    $('edad-anio').textContent = `Año ${y}`;
    const etapa = etapaDeEdad(datos.config, Math.min(y, 99))?.nombre || '';
    const motivo = motivoCarta(partida.carta);
    $('edad-etapa').textContent = motivo ? `${etapa} · ${motivo}` : etapa;
  }
  pintarComodinBoton();
  pintarModificadores();
  pintarEstados();
  if (DEBUG) {
    $('debug').hidden = false;
    $('debug').textContent = `${partida.carta?.id || '—'} · edad ${partida.edad.toFixed(2)} · ${Object.entries(partida.pilares).map(([k, v]) => `${k[0]}${v}`).join(' ')} · flags: ${[...partida.flags].join(',') || '—'}`;
  }
}

// Si la carta sale por tu rasgo, tu profesión o tu situación, se dice junto a la etapa.
const NOMBRES_ESTADO = { soltero: 'Solter{o/a}', casado: 'Casad{o/a}', divorciado: 'Divorciad{o/a}', viudo: 'Viud{o/a}' };
function motivoCarta(carta) {
  const co = carta?.condiciones;
  if (!co) return '';
  if (co.requiere_rasgo) {
    const ids = [].concat(co.requiere_rasgo);
    const r = datos.rasgos?.find?.((x) => ids.includes(x.id)) || (partida.rasgo && ids.includes(partida.rasgo.id) ? partida.rasgo : null);
    if (r) return aplicarGenero(r.nombre, partida.sexo);
  }
  const nombres = { ...NOMBRES_ESTADO, ...(datos.config.efectos_flags?._nombres || {}) };
  const f = (co.requiere_flags || []).find((x) => nombres[x]);
  return f ? aplicarGenero(nombres[f], partida.sexo) : '';
}

function pintarComodinBoton() {
  const b = $('btn-comodin');
  // Sin comodín el hueco se mantiene, para que Ajustes no se mueva.
  b.style.visibility = partida.comodin ? '' : 'hidden';
  if (!partida.comodin) return;
  const restantes = partida.comodinesRestantes;
  // Con varios usos (Fácil) se ve cuántos quedan.
  b.innerHTML = icono(partida.comodin.icono) + (partida.maxComodin > 1 && restantes ? `<span class="usos">${restantes}</span>` : '');
  const nombre = partida.comodinUsado
    ? `${partida.comodin.nombre} (usado)`
    : `Comodín: ${partida.comodin.nombre}${partida.maxComodin > 1 ? ` (quedan ${restantes})` : ''}`;
  b.setAttribute('aria-label', nombre);
  b.title = nombre;
  b.classList.toggle('usado', partida.comodinUsado);
  b.disabled = !partida.puedeUsarComodin() || ocupado;
  const alLimite = Object.values(partida.pilares).some((v) => v <= 20 || v >= 80);
  b.classList.toggle('avisa', partida.puedeUsarComodin() && (comodinAvisoCartas > 0 || alLimite));
}

function siguiente() {
  const carta = partida.siguienteCarta();
  procesarEventos();
  if (!carta) return acabar();
  mostrarCarta(carta);
}

function mostrarCarta(carta) {
  guardar();
  const t = (x) => partida.texto(x);
  $('carta-texto').textContent = partida.textoDe(carta);
  $('carta-nombre').textContent = t(carta.nombre);
  // Pista del gesto solo en las primeras cartas de la primera partida.
  $('pista').hidden = !(progreso.partidas === 0 && partida.historial.length < 3);
  // En ordenador, la pista explica el teclado; en móvil, el gesto.
  $('pista').textContent = matchMedia('(hover: hover) and (pointer: fine)').matches
    ? '← → para ver las opciones · repite la flecha para elegir'
    : '← Desliza la carta para decidir →';
  $('carta-sello').hidden = !partida.invertida && !partida.revelada;
  $('carta-dorso').hidden = true;
  montarImagen($('carta-imagen'), datos.config, carta, partida.sexo);
  limpiarVista();
  entrar($('carta'));
  ocupado = false;
  swipe.bloquear(false);
  pintarBarras();
}

function vistaPrevia(lado) {
  if (!partida?.carta) lado = null;
  // Con vista_previa_barras = false (todos los niveles menos Fácil) no hay puntos: solo el texto de la opción.
  const revelada = !!partida?.revelada;
  const conPuntos = revelada || partida?.dif.vista_previa_barras !== false;
  const deltas = lado && conPuntos ? partida.vistaPrevia(lado) : {};
  for (const el of $('barras').children) {
    const d = deltas[el.dataset.pilar] || 0;
    const punto = el.querySelector('.punto');
    const mag = Math.abs(d);
    // Con dificultad.puntos_por_magnitud = false, todos los puntos son iguales: sabes qué barra cambia, no cuánto.
    const tamano = partida.dif.puntos_por_magnitud === false && !revelada ? ' p2' : mag <= 8 ? ' p1' : mag <= 15 ? ' p2' : ' p3';
    punto.className = `punto${mag ? tamano : ''}`;
    el.querySelector('.delta')?.remove();
    if ((DEBUG || revelada) && d) el.insertAdjacentHTML('beforeend', `<span class="delta">${d > 0 ? '+' : '−'}${Math.abs(d)}</span>`);
  }
  const etiqueta = $('carta-eleccion');
  if (lado) {
    // Un dado discreto si esa opción puede salir mal (o bien) por azar.
    const conAzar = partida.carta[lado].sorpresa && partida.dif.sorpresas !== 0;
    etiqueta.innerHTML = escapar(partida.texto(partida.carta[lado].texto)) + (conAzar ? ` <span class="azar" title="Puede salir distinto">${icono('dado')}</span>` : '');
    etiqueta.className = `carta-eleccion visible ${lado}`;
  } else {
    etiqueta.className = 'carta-eleccion';
  }
}

function limpiarVista() {
  marcado = null;
  vistaPrevia(null);
}

async function decidir(lado) {
  if (ocupado || !partida.carta) return;
  ocupado = true;
  swipe.bloquear(true);
  vistaPrevia(lado);
  reproducirEfecto('carta');
  const resultado = partida.elegir(lado);
  if (comodinAvisoCartas > 0) comodinAvisoCartas--;
  anunciarDesbloqueosPorEdad();
  const mensajes = [resultado?.sorpresa, resultado?.consecuencia].filter(Boolean);
  if (mensajes.length) {
    // La carta vuelve al centro y se da la vuelta: el mensaje está en su dorso.
    limpiarVista();
    volver($('carta'));
    await esperar(220);
    pintarBarras({ conEdad: false });
    for (const m of mensajes) await leerDorso(m);
  }
  await lanzar($('carta'), lado);
  pintarBarras();
  mostrarDeriva(resultado?.deriva);
  procesarEventos();
  if (partida.fin) return setTimeout(acabar, 350);
  siguiente();
}

// Comodines que se ganan al cumplir cierta edad: se anuncian en el momento y se guardan ya,
// aunque la partida no llegue a terminarse.
let desbloqueadosEnPartida = [];
function anunciarDesbloqueosPorEdad() {
  const nuevos = evaluarDesbloqueos(datos, { anio: partida.anio, causa: { tipo: 'en_curso' } }, progreso.desbloqueados);
  if (!nuevos.length) return;
  progreso = { ...progreso, desbloqueados: [...progreso.desbloqueados, ...nuevos.map((x) => x.id)] };
  guardarProgreso(progreso);
  desbloqueadosEnPartida.push(...nuevos);
}

function nombreOrigen(e) {
  if (e.texto) return aplicarGenero(e.texto, partida.sexo);
  const n = datos.config.efectos_flags?._nombres?.[e.origen];
  return n ? aplicarGenero(n, partida.sexo) : '';
}

// Lo que tu vida te hace cada pocos años se junta en un solo aviso: «Médica · Fumadora: +5 Dinero, −10 Salud».
function procesarEventos() {
  const suma = {};
  const quienes = [];
  for (const e of partida.sacarEventos()) {
    if (e.tipo === 'periodico') {
      for (const [p, v] of Object.entries(e.deltas)) suma[p] = (suma[p] || 0) + v;
      const n = nombreOrigen(e);
      if (n && !quienes.includes(n)) quienes.push(n);
    }
    if (e.tipo === 'estado' && e.texto) avisar(e.texto);
    if (e.tipo === 'descongelado') avisar(`Se acabó el efecto sobre ${nombrePilar(e.pilar)}`);
  }
  const partes = Object.entries(suma).filter(([, v]) => v).map(([p, v]) => `${v > 0 ? '+' : '−'}${Math.abs(v)} ${nombrePilar(p)}`);
  if (partes.length) avisar(`${quienes.join(' · ')}: ${partes.join(', ')}`, 2800);
  pintarBarras();
}

function nombrePilar(id) {
  return datos.config.pilares.find((p) => p.id === id)?.nombre || id;
}

// Avisos en cola: uno detrás de otro, sin pisarse.
const colaAvisos = [];
let avisoEnCurso = false;
function avisar(texto, ms = 2400) {
  colaAvisos.push({ texto, ms });
  if (!avisoEnCurso) siguienteAviso();
}

function siguienteAviso() {
  const el = $('aviso');
  const aviso = colaAvisos.shift();
  avisoEnCurso = !!aviso;
  if (!aviso) return (el.hidden = true);
  el.hidden = true;
  void el.offsetWidth; // reinicia la animación de entrada
  el.textContent = aviso.texto;
  el.hidden = false;
  setTimeout(siguienteAviso, aviso.ms);
}

// Se cierra al tocar la pantalla o pulsar una tecla, o sola a los 3,5 s.
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

// Media vuelta hasta el canto, se cambia la cara y termina el giro.
async function girarCarta(alDorso, texto) {
  const carta = $('carta');
  carta.classList.add('girando');
  carta.style.transform = 'rotateY(90deg)';
  await esperar(160);
  $('carta-dorso').textContent = texto || '';
  $('carta-dorso').hidden = !alDorso;
  carta.style.transform = 'rotateY(0deg)';
  await esperar(160);
  carta.classList.remove('girando');
}

// Se cierra al tocar la pantalla o pulsar una tecla, o sola a los 4 s.
async function leerDorso(texto) {
  await girarCarta(true, texto);
  await esperarToque();
}

// Se sigue al tocar la pantalla o pulsar una tecla, o solo a los 4 s.
function esperarToque(ms = 4000) {
  return new Promise((resolver) => {
    const cerrar = () => {
      clearTimeout(t);
      document.removeEventListener('pointerdown', cerrar, true);
      document.removeEventListener('keydown', cerrar, true);
      resolver();
    };
    const t = setTimeout(cerrar, ms);
    setTimeout(() => {
      document.addEventListener('pointerdown', cerrar, true);
      document.addEventListener('keydown', cerrar, true);
    }, 300);
  });
}

// La primera carta llega boca abajo: por detrás, con qué has nacido.
async function revelarNacimiento() {
  ocupado = true;
  swipe.bloquear(true);
  const dorso = $('carta-dorso');
  const rasgo = partida.rasgo ? aplicarGenero(partida.rasgo.nombre, partida.sexo) : '';
  const r = partida.rasgo;
  const detalle = r && r.id !== 'ciudadano_estandar' ? [r.ventaja, r.contrapartida].filter((x) => x && x !== 'Ninguna.').map((x) => aplicarGenero(x, partida.sexo)).join(' ') : '';
  dorso.innerHTML = `<span class="dorso-nacimiento"><small>Naces:</small><b>${partida.sexo === 'F' ? 'Mujer' : 'Hombre'}</b>${rasgo ? `<span>${escapar(rasgo)}</span>` : ''}${detalle ? `<em>${escapar(detalle)}</em>` : ''}${partida.comodin ? `<small>Comodín: ${escapar(partida.comodin.nombre)}</small>` : ''}</span>`;
  dorso.hidden = false;
  $('carta-texto').style.visibility = 'hidden';
  // Se queda hasta que tocas; si no, más tiempo cuanto más texto hay.
  await esperarToque(Math.min(16000, 7000 + dorso.textContent.length * 60));
  await girarCarta(false);
  $('carta-texto').style.visibility = '';
  ocupado = false;
  swipe.bloquear(false);
}

// ---------- comodín ----------

function abrirComodin() {
  if (!partida.puedeUsarComodin() || ocupado) return;
  comodinAvisoCartas = 0;
  $('btn-comodin').classList.remove('avisa');
  $('dlg-icono').innerHTML = icono(partida.comodin.icono);
  $('dlg-nombre').textContent = partida.comodin.nombre;
  $('dlg-desc').textContent = partida.comodin.descripcion;
  $('dialogo-comodin').showModal();
}

async function usarComodin() {
  $('dialogo-comodin').close();
  const r = partida.usarComodin();
  if (!r) return;
  reproducirEfecto('comodin');
  if (r.accion === 'descartar') {
    ocupado = true;
    swipe.bloquear(true);
    limpiarVista();
    const carta = $('carta');
    carta.classList.add('saliendo');
    carta.style.transform = 'translateY(-40px) scale(0.9)';
    await new Promise((res) => setTimeout(res, 300));
    procesarEventos();
    return siguiente();
  }
  guardar();
  if (r.accion === 'invertir' || r.accion === 'revelar') {
    $('carta-sello').textContent = r.accion === 'revelar' ? 'Segunda opinión' : 'Efectos invertidos';
    $('carta-sello').hidden = false;
    vistaPrevia(marcado);
  }
  pintarBarras();
  procesarEventos();
  if (partida.fin) setTimeout(acabar, 350);
}

// ---------- final ----------

function acabar() {
  borrarPartida();
  const n = construirNecrologia(partida);
  const nuevos = evaluarDesbloqueos(datos, partida.fin, progreso.desbloqueados);
  progreso = registrarPartida(progreso, partida.fin, nuevos);
  progreso = archivarVida(progreso, {
    anio: partida.fin.anio,
    titulo: n.titulo,
    barra: n.barra,
    sexo: partida.sexo,
    rasgo: n.rasgo,
    centenario: n.centenario,
    vida: n.vida,
    fecha: new Date().toISOString().slice(0, 10),
  });
  progreso.vistas = [...new Set([...(progreso.vistas || []), ...partida.usadas])];
  if (partida.fin.causa.final) progreso.finales = [...new Set([...(progreso.finales || []), partida.fin.causa.final])];
  guardarProgreso(progreso);
  ultimaNecrologia = n;

  const art = $('necrologica');
  art.classList.toggle('centenario', n.centenario);
  art.innerHTML = `
    <p class="necro-cabecera">${escapar(n.cabecera)}</p>
    <p class="necro-cruz">${n.centenario ? '✶' : '†'}</p>
    <p class="necro-rango">${n.rango}</p>
    <p class="necro-sub">${n.sexo === 'F' ? 'Mujer' : 'Hombre'}${n.rasgo ? ` · ${escapar(n.rasgo)}` : ''}${partida.nivel && partida.nivel !== 'normal' ? ` · ${escapar(nivelDificultad(datos.config, partida.nivel).nombre)}` : ''}</p>
    ${n.vida ? `<p class="necro-vida">${escapar(n.vida)}</p>` : ''}
    <section class="necro-seccion"><h4>${escapar(n.titulo || 'Causa de la muerte')}</h4>${n.barra ? `<p class="necro-barra">${escapar(n.barra)}</p>` : ''}<p class="necro-causa">${escapar(n.texto)}</p></section>
    ${n.epitafio ? `<p class="necro-epitafio">${escapar(n.epitafio)}</p>` : ''}`;
  // Desbloqueos de esta vida: los de edad se anunciaron durante la partida; aquí van todos juntos.
  const todos = [...desbloqueadosEnPartida, ...nuevos];
  const nombres = (clase) => todos.filter((x) => x._clase === clase).map((x) => aplicarGenero(x.nombre, partida.sexo)).join(', ');
  $('desbloqueos').textContent = [
    nombres('rasgo') && `Nuevo rasgo desbloqueado: ${nombres('rasgo')}`,
    nombres('comodin') && `Nuevo comodín desbloqueado: ${nombres('comodin')}`,
  ].filter(Boolean).join(' · ');
  mostrar('pantalla-necrologica');
  cambiarMusica(n.centenario ? 'centenario' : 'muerte');
  $('pantalla-necrologica').scrollTop = 0;
}

// ---------- dificultad (Ajustes) ----------

function pintarSelectorNivel() {
  const niveles = nivelesDificultad(datos.config);
  const actual = nivelActual()?.id;
  $('niveles').replaceChildren(
    ...niveles.map((n) => {
      const op = document.createElement('label');
      op.className = 'nivel';
      op.innerHTML = `<input type="radio" name="nivel" value="${n.id}"${n.id === actual ? ' checked' : ''}>
        <span class="casilla" aria-hidden="true"></span><span class="nivel-nombre">${escapar(n.nombre)}</span>${n.cambios ? `<span class="nivel-cambios" hidden>${escapar(n.cambios)}</span>` : ''}`;
      op.querySelector('input').addEventListener('change', () => {
        guardarNivel(n.id);
        // Solo se explica la opción que acabas de marcar.
        for (const c of $('niveles').querySelectorAll('.nivel-cambios')) c.hidden = !op.contains(c);
        reproducirEfecto('boton');
        describirNivel();
      });
      return op;
    }),
  );
  describirNivel();
}

// Qué modifica los números de esta vida: rasgo, estados de vida, nivel y comodín activo.
function porcentaje(mult) {
  const p = Math.round((mult - 1) * 100);
  return `${p > 0 ? '+' : '−'}${Math.abs(p)} %`;
}

// Cada regla en una fila: icono de la barra, qué le pasa en pocas palabras y cuánto.
function describirRegla(r) {
  const ico = (id) => icono(datos.config.pilares.find((x) => x.id === id)?.icono || id);
  const pct = (m) => `${Math.abs(Math.round((m - 1) * 100))} %`;
  const nom = (id) => nombrePilar(id);
  const min = (id) => nom(id).toLowerCase();
  if (r.tipo === 'multiplicador') {
    const n = nom(r.pilar).endsWith('s') ? 'n' : '';
    if (r.signo === 'ambos') return { ico: ico(r.pilar), texto: `${nom(r.pilar)} se mueve${n} ${r.mult > 1 ? 'más' : 'menos'}`, cifra: pct(r.mult) };
    const sube = r.signo === 'positivo';
    return { ico: ico(r.pilar), texto: `${nom(r.pilar)} ${sube ? 'sube' : 'baja'}${n} ${r.mult > 1 ? 'más' : 'menos'}`, cifra: pct(r.mult) };
  }
  if (r.tipo === 'anula') return { ico: ico(r.si.pilar), texto: `Perder ${min(r.si.pilar)} no te quita ${min(r.anula.pilar)}`, cifra: '' };
  const lista = (ef) => Object.entries(ef).map(([k, v]) => `${v > 0 ? '+' : '−'}${Math.abs(v)} ${min(k)}`).join(', ');
  if (r.tipo === 'transferencia') return { ico: ico(r.si.pilar), texto: `Perder ${min(r.si.pilar)} te da ${lista(r.efectos)}`, cifra: '' };
  // Lo periódico, una fila por barra: «Salud cada 5 años   −5».
  if (r.tipo === 'por_carta') {
    return Object.entries(r.efectos).map(([k, v]) => ({ ico: ico(k), texto: `${nom(k)} en cada carta`, cifra: `${v > 0 ? '+' : '−'}${Math.abs(v)}` }));
  }
  if (r.tipo === 'periodico') {
    return Object.entries(r.efectos).map(([k, v]) => ({ ico: ico(k), texto: `${nom(k)} cada ${r.cada_anios} años`, cifra: `${v > 0 ? '+' : '−'}${Math.abs(v)}` }));
  }
  return null;
}

// Rasgo, estados de vida y comodín activo: qué está modificando los números de esta vida.
function nombreDeOrigen(origen) {
  if (origen === 'rasgo') return partida.rasgo ? aplicarGenero(partida.rasgo.nombre, partida.sexo) : '';
  if (origen.startsWith('edad:')) return datos.config.efectos_edad?.find((e) => `edad:${e.id}` === origen)?.nombre || '';
  return aplicarGenero(datos.config.efectos_flags?._nombres?.[origen] || origen, partida.sexo);
}

function modificadoresActuales() {
  const grupos = new Map();
  for (const r of partida.reglasActivas()) {
    const lista = grupos.get(r.origen) || [];
    lista.push(r);
    grupos.set(r.origen, lista);
  }
  const mods = [];
  for (const [origen, reglas] of grupos) {
    const textos = reglas.flatMap(describirRegla).filter(Boolean);
    const nombre = nombreDeOrigen(origen);
    if (textos.length && nombre) mods.push({ nombre, detalle: textos, origen });
  }
  if (partida.congelado) {
    const id = partida.congelado.pilar;
    mods.push({ nombre: partida.comodin?.nombre || 'Comodín', origen: 'comodin', detalle: [{ ico: icono(datos.config.pilares.find((x) => x.id === id)?.icono || id), texto: `${nombrePilar(id)} congelada`, cifra: '' }] });
  }
  return mods;
}

// El icono solo se ve si hay algo que mostrar; el hueco se mantiene para que nada se mueva.
// Quién eres ahora, en una línea discreta bajo las barras: «Menor · Psicópata Funcional».
function pintarEstados() {
  const nombres = modificadoresActuales().filter((m) => m.origen !== 'comodin').map((m) => m.nombre);
  $('estados-vida').textContent = nombres.join(' · ');
}

// Tras cada carta, lo que ha empujado tu vida sube o baja flotando junto a cada barra.
function mostrarDeriva(deriva = {}) {
  for (const el of $('barras').children) {
    const v = deriva[el.dataset.pilar];
    if (!v) continue;
    const f = document.createElement('span');
    f.className = `deriva-flota ${v > 0 ? 'sube' : 'baja'}`;
    f.textContent = `${v > 0 ? '+' : '−'}${Math.abs(v)}`;
    el.append(f);
    setTimeout(() => f.remove(), 1400);
  }
}

function firmaModificadores() {
  return JSON.stringify(modificadoresActuales());
}

function pintarModificadores() {
  const b = $('btn-mods');
  b.classList.toggle('avisa', firmaModificadores() !== modsVistos);
}

function abrirModificadores() {
  if (ocupado) return;
  const mods = modificadoresActuales();
  const fila = (d) => `<div class="mod-fila"><span class="mod-ico">${d.ico}</span><span class="mod-texto">${escapar(d.texto)}</span><span class="mod-cifra">${d.cifra}</span></div>`;
  // El rasgo ya va en el título: sus reglas salen primero, sin repetir el nombre.
  const rasgoNombre = partida.rasgo ? aplicarGenero(partida.rasgo.nombre, partida.sexo) : '';
  $('lista-mods').innerHTML = mods.length
    ? mods.map((m, i) => `<li>${i === 0 && partida.rasgo && m.nombre === rasgoNombre ? '' : `<b>${escapar(m.nombre)}</b>`}${m.detalle.map(fila).join('')}</li>`).join('')
    : '<li class="mod-vacio">Nada te altera. De momento.</li>';
  $('titulo-mods').innerHTML = `${escapar(rasgoNombre || 'Sin rasgo')}<small>${partida.sexo === 'F' ? 'Mujer' : 'Hombre'} · ${partida.anio} años</small>`;
  modsVistos = firmaModificadores();
  $('btn-mods').classList.remove('avisa');
  $('dialogo-mods').showModal();
}

function describirNivel() {
  const n = nivelActual();
  // Una partida en curso conserva su nivel; el cambio vale para la siguiente.
  const enCurso = partida && !partida.fin && partida.nivel !== n?.id && $('pantalla-juego').classList.contains('activa');
  $('nivel-nota').hidden = !enCurso;
}

// ---------- archivo de difuntos ----------

let ultimaNecrologia = null;

function pintarArchivo() {
  const p = progreso;
  const sexo = p.archivo?.[0]?.sexo || 'M';
  // Las ocho muertes posibles más el centenario: cuántas veces, o «—» si aún no.
  const causas = [];
  for (const pilar of datos.config.pilares) {
    for (const extremo of [0, 100]) {
      const veces = p.muertes[`${pilar.id}_${extremo}`] || 0;
      causas.push(`<li class="${veces ? '' : 'pendiente'}"><span>${escapar(pilar.nombre)}: ${extremo}</span><b>${veces || '—'}</b></li>`);
    }
  }
  causas.push(`<li class="${p.centenarios ? '' : 'pendiente'}"><span>Año 100</span><b>${p.centenarios || '—'}</b></li>`);
  const bloqueados = [
    ...datos.rasgos.map((r) => ({ ...r, clase: 'Rasgo' })),
    ...datos.comodines.map((c) => ({ ...c, clase: 'Comodín' })),
  ].filter((x) => x.desbloqueo && x.desbloqueo.tipo !== 'inicial' && !p.desbloqueados.includes(x.id));
  const vidas = (p.archivo || []).map(
    (v) => `<li><b>${v.anio} ${v.anio === 1 ? 'año' : 'años'}</b><span>${escapar([v.vida, v.titulo].filter(Boolean).join(' '))}</span></li>`,
  );
  const totalCartas = datos.cartas.filter((c) => !c.izquierda?.fin).length;
  const vistas = (p.vistas || []).filter((id) => datos.cartas.some((c) => c.id === id)).length;
  const finales = new Set(datos.cartas.flatMap((c) => ['izquierda', 'derecha'].map((l) => c[l]?.fin_id).filter(Boolean)));
  const coleccion = `<section><h3>Colección</h3><ul class="archivo-causas">
      <li><span>Cartas vistas</span><b>${vistas} / ${totalCartas}</b></li>
      <li><span>Muertes distintas</span><b>${Object.keys(p.muertes).filter((k) => k !== 'centenario').length} / ${datos.config.pilares.length * 2}</b></li>
      <li><span>Finales del año 100</span><b>${(p.finales || []).length} / ${finales.size}</b></li>
    </ul></section>`;
  $('archivo').innerHTML = `
    <p class="archivo-cifras">${p.partidas} ${p.partidas === 1 ? 'vida' : 'vidas'} · récord ${p.record} años${p.centenarios ? ` · ${p.centenarios} centenari${p.centenarios === 1 ? 'o' : 'os'}` : ''}</p>
    ${coleccion}
    <section><h3>Causas</h3><ul class="archivo-causas">${causas.join('')}</ul></section>
    ${bloqueados.length ? `<section><h3>Por desbloquear</h3><ul class="archivo-lista">${bloqueados.map((x) => `<li><b>${escapar(aplicarGenero(x.nombre, sexo))}</b><span>${x.clase} · ${escapar(x.desbloqueo.texto || '')}</span></li>`).join('')}</ul></section>` : ''}
    ${vidas.length ? `<section><h3>Últimas vidas</h3><ul class="archivo-lista">${vidas.join('')}</ul></section>` : ''}`;
  mostrar('pantalla-archivo');
  $('pantalla-archivo').scrollTop = 0;
}

// ---------- compartir la necrológica como imagen ----------

function lineasDeTexto(ctx, texto, ancho) {
  const lineas = [];
  let linea = '';
  for (const palabra of texto.split(/\s+/)) {
    const prueba = linea ? `${linea} ${palabra}` : palabra;
    if (ctx.measureText(prueba).width > ancho && linea) {
      lineas.push(linea);
      linea = palabra;
    } else linea = prueba;
  }
  if (linea) lineas.push(linea);
  return lineas;
}

function dibujarNecrologia(n) {
  const W = 1080, M = 90, P = 70, anchoTexto = W - 2 * M - 2 * P;
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  const serif = 'Georgia, "Times New Roman", serif';
  const sans = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  // Primero se mide, luego se pinta: el alto depende del texto.
  const bloques = [];
  const anadir = (texto, fuente, alto, color, espacio = 0) => {
    ctx.font = fuente;
    for (const l of lineasDeTexto(ctx, texto, anchoTexto)) bloques.push({ l, fuente, alto, color });
    if (espacio) bloques.push({ espacio });
  };
  const tinta = '#1d1a14', suave = 'rgba(29,26,20,0.7)', rojo = '#c4553f';
  anadir(n.cabecera, `600 30px ${sans}`, 44, tinta);
  anadir(n.centenario ? '✶' : '†', `48px ${serif}`, 60, tinta);
  anadir(n.rango, `bold 78px ${serif}`, 92, tinta);
  bloques.push({ raya: 4 });
  anadir([n.sexo === 'F' ? 'Mujer' : 'Hombre', n.rasgo].filter(Boolean).join(' · '), `italic 34px ${serif}`, 50, suave, 24);
  if (n.vida) anadir(n.vida, `34px ${serif}`, 50, tinta, 20);
  bloques.push({ raya: 1 });
  anadir(n.titulo || 'Causa de la muerte', `600 32px ${sans}`, 48, tinta);
  if (n.barra) anadir(n.barra, `600 28px ${sans}`, 42, rojo);
  anadir(n.texto, `38px ${serif}`, 56, tinta, 24);
  if (n.epitafio) {
    bloques.push({ raya: 1 });
    anadir(n.epitafio, `italic 36px ${serif}`, 54, tinta, 10);
  }
  const altoPapel = P * 2 + bloques.reduce((s, b) => s + (b.alto || b.espacio || (b.raya ? 36 : 0)), 0);
  const H = M * 2 + altoPapel + 120;
  c.width = W;
  c.height = H;
  ctx.fillStyle = '#16140f';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#efe6d2';
  ctx.fillRect(M, M, W - 2 * M, altoPapel);
  ctx.strokeStyle = tinta;
  ctx.lineWidth = 2;
  ctx.strokeRect(M, M, W - 2 * M, altoPapel);
  let y = M + P;
  ctx.textBaseline = 'top';
  for (const b of bloques) {
    if (b.espacio) { y += b.espacio; continue; }
    if (b.raya) {
      ctx.fillStyle = b.raya > 1 ? tinta : '#bfb29d';
      ctx.fillRect(M + P, y + 14, anchoTexto, b.raya);
      y += 36;
      continue;
    }
    ctx.font = b.fuente;
    ctx.fillStyle = b.color;
    ctx.fillText(b.l, M + P, y);
    y += b.alto;
  }
  ctx.font = `bold 44px ${serif}`;
  ctx.fillStyle = '#ece4d2';
  ctx.fillText('Pena de vida', M, M + altoPapel + 40);
  ctx.font = `26px ${sans}`;
  ctx.fillStyle = '#a59c88';
  ctx.textAlign = 'right';
  ctx.fillText('javiiitalavera.github.io/Pena-de-vida', W - M, M + altoPapel + 52);
  return c;
}

async function compartirNecrologia(n) {
  if (!n) return;
  const blob = await new Promise((r) => dibujarNecrologia(n).toBlob(r, 'image/png'));
  const archivo = new File([blob], 'necrologica.png', { type: 'image/png' });
  try {
    if (navigator.canShare?.({ files: [archivo] })) {
      await navigator.share({ files: [archivo], title: 'Pena de vida' });
      return;
    }
  } catch (e) {
    if (e?.name === 'AbortError') return;
  }
  // Sin menú de compartir (ordenador): se descarga la imagen.
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'necrologica.png';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// ---------- arranque ----------

function conectarEventos() {
  for (const b of document.querySelectorAll('.icono-btn.ajustes, .portada-ajustes')) b.innerHTML = icono('ajustes');
  pintarSelectorNivel();
  {
    const v = document.querySelector('link[rel="stylesheet"][href*="v="]')?.href.match(/v=([\w]+)/)?.[1];
    if (v) $('acerca-version').textContent = `Versión ${v}`;
  }
  for (const b of document.querySelectorAll('[data-ajustes]')) b.addEventListener('click', () => {
    const enJuego = $('pantalla-juego').classList.contains('activa') && partida && !partida.fin;
    $('btn-salir').hidden = !enJuego;
    nivelAlAbrir = nivelActual()?.id;
    for (const c of $('niveles').querySelectorAll('.nivel-cambios')) c.hidden = true;
    describirNivel();
  });
  // Salir al inicio: la vida queda guardada y se retoma con «Continuar».
  $('btn-acerca').addEventListener('click', () => $('dialogo-acerca').showModal());
  $('btn-salir').addEventListener('click', () => {
    guardar();
    $('ajustes').close();
    pintarInicio();
  });
  // Cambiar la dificultad a mitad de vida no la cambia ya: se avisa al cerrar.
  $('ajustes').addEventListener('close', () => {
    const n = nivelActual();
    const enJuego = $('pantalla-juego').classList.contains('activa') && partida && !partida.fin;
    if (enJuego && n?.id !== nivelAlAbrir && n?.id !== partida.nivel) avisar(`${n.nombre}: desde tu próxima vida`, 3000);
  });
  prepararAudio();
  $('btn-nueva').addEventListener('click', nacer);
  $('btn-continuar').addEventListener('click', continuar);
  $('btn-otra').addEventListener('click', pintarInicio);
  $('btn-compartir').addEventListener('click', () => compartirNecrologia(ultimaNecrologia));
  $('stats-inicio').addEventListener('click', pintarArchivo);
  $('btn-volver-archivo').addEventListener('click', pintarInicio);
  $('btn-comodin').addEventListener('click', abrirComodin);
  $('btn-mods').innerHTML = icono('ficha');
  $('btn-mods').addEventListener('click', abrirModificadores);
  $('estados-vida').addEventListener('click', abrirModificadores);
  $('dlg-cancelar').addEventListener('click', () => $('dialogo-comodin').close());
  $('dlg-usar').addEventListener('click', usarComodin);

  swipe = activarSwipe($('carta'), {
    alMover: (lado) => vistaPrevia(lado),
    alSoltar: (lado) => decidir(lado),
    alCancelar: () => limpiarVista(),
  });

  document.addEventListener('keydown', (e) => {
    if (!$('pantalla-juego').classList.contains('activa') || document.querySelector('dialog[open]') || ocupado) return;
    const lado = { ArrowLeft: 'izquierda', ArrowRight: 'derecha', a: 'izquierda', d: 'derecha' }[e.key];
    if (lado) {
      e.preventDefault();
      if (marcado === lado) return decidir(lado);
      marcado = lado;
      vistaPrevia(lado);
      const x = lado === 'izquierda' ? -48 : 48;
      $('carta').classList.add('volviendo');
      $('carta').style.transform = `translateX(${x}px) rotate(${x / 18}deg)`;
    } else if (e.key === 'Escape') {
      limpiarVista();
      volver($('carta'));
    } else if (e.key === 'c') abrirComodin();
  });
}

async function arrancar() {
  try {
    datos = await cargarDatos();
  } catch (err) {
    const el = $('error-carga');
    el.hidden = false;
    el.innerHTML = `<strong>No se han podido cargar los datos.</strong>
      <span>Si has abierto el archivo con doble clic, el navegador bloquea la lectura de los .json. Ábrelo desde GitHub Pages o con un servidor local: <code>python3 -m http.server</code> y entra en <code>http://localhost:8000</code>.</span>
      <small>${escapar(err.message)}</small>`;
    return;
  }
  conectarEventos();
  // Un subtítulo al azar en cada carga de la página.
  $('subtitulo-inicio').textContent = SUBTITULOS_INICIO[Math.floor(Math.random() * SUBTITULOS_INICIO.length)];
  await cargarIlustraciones();
  pintarInicio();
  // La portada no se enseña hasta tener texto, botones e ilustración: así no se recoloca al cargar.
  const img = $('portada-arte').querySelector('img');
  if (img && !img.complete) {
    await Promise.race([
      new Promise((r) => { img.addEventListener('load', r, { once: true }); img.addEventListener('error', r, { once: true }); }),
      new Promise((r) => setTimeout(r, 1500)),
    ]);
  }
  $('pantalla-inicio').classList.remove('preparando');
}

arrancar();
