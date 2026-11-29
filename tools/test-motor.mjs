// Pruebas del motor: node tools/test-motor.mjs
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { cargarDatosCon } from '../js/data.js';
import { Partida, construirNecrologia, evaluarDesbloqueos } from '../js/engine.js';
import { rngSemilla } from '../js/simulate.js';
import { aplicarGenero } from '../js/text.js';
import { fileURLToPath } from 'node:url';
const raiz=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const datos = await cargarDatosCon(async r => JSON.parse(await readFile(path.join(raiz,r),'utf8')));
// Las pruebas de reglas usan dificultad neutra; la dificultad real se comprueba aparte al final.
const dificultadReal = datos.config.dificultad;
datos.config.dificultad = {};
const assert=(c,m)=>{ if(!c){console.log('FALLO',m); process.exitCode=1;} else console.log('ok',m); };
// play many games w/ prudent-ish (always pick side keeping safe) using immortal: reset pilares each turn
function jugar(sexo, rasgo, seed){ const p=new Partida(datos,{sexo,rasgoId:rasgo,rng:rngSemilla(seed)}); const vistas=[]; 
 while(!p.fin){ const c=p.siguienteCarta(); if(!c) break; vistas.push([c.id,p.anio]); for(const k in p.pilares)p.pilares[k]=50; p.elegir('izquierda'); }
 return {p,vistas}; }
let uroF=0, reglaM=0, anclaMal=0, coche=0; const anclas=Object.fromEntries(datos.cartas.filter(c=>c.tipo==='ancla'&&!c.condiciones&&!c.grupo).map(c=>[c.id,c.anio]));
for(let i=0;i<300;i++){ for(const s of ['M','F']){ const {p,vistas}=jugar(s,'ciudadano_estandar',i+1);
  for(const [id,a] of vistas){ if(id==='urologo'&&s==='F')uroF++; if(id==='regla_educacion_fisica'&&s==='M')reglaM++; if(id in anclas && anclas[id]!==a) anclaMal++; if(id==='coche_18')coche++; }
}}
assert(uroF===0,'urólogo nunca sale a mujeres'); assert(reglaM===0,'regla nunca sale a hombres'); assert(anclaMal===0,'anclas en su año exacto'); assert(coche===0,'carta de rasgo no sale sin rasgo');
// all anchors appear for ciudadano
const {vistas}=jugar('M','ciudadano_estandar',7); for(const id in anclas) assert(vistas.some(v=>v[0]===id), 'ancla vista '+id);
// trait hijo de papá
let p=new Partida(datos,{sexo:'M',rasgoId:'hijo_de_papa'}); assert(p.pilares.dinero===65,'hijo de papá empieza en 65');
p.carta={tags:[]}; let e=p.calcularEfectos({dinero:-15,cordura:-10}); assert(e.dinero===-15&&e.cordura===-15,'hijo de papá: cordura x1,5 '+JSON.stringify(e));
{ const q=new Partida(datos,{sexo:'M',rasgoId:'hijo_de_papa'}); q.flags.clear(); q.avanzarHasta(7); assert(q.pilares.dinero===75,'hijo de papá: la paga de papá cada 6 años '+q.pilares.dinero); }
p=new Partida(datos,{sexo:'M',rasgoId:'psicopata_funcional'}); e=p.calcularEfectos({vinculos:-10,cordura:-10}); assert(!e.cordura&&e.vinculos===-7,'psicópata anula cordura y pierde 30% menos de vínculos');
e=p.calcularEfectos({vinculos:10}); assert(e.vinculos===8,'psicópata sube vínculos x0.75 (7.5→8)');
p=new Partida(datos,{sexo:'M',rasgoId:'sindrome_del_impostor'}); p.avanzarHasta(11); assert(p.pilares.cordura===40,'impostor −5 a los 5 y 10: '+p.pilares.cordura);
// comodines
p=new Partida(datos,{sexo:'M',comodinId:'segunda_opinion'}); p.carta=p.porId.get('obstetra'); p.usarComodin(); assert(p.revelada && JSON.stringify(p.vistaPrevia('izquierda'))==='{"salud":15,"vinculos":-15}','segunda opinión revela sin cambiar nada'); p.elegir('izquierda'); assert(!p.revelada,'segunda opinión dura una carta');
p=new Partida(datos,{sexo:'M',comodinId:'orfidal'}); p.siguienteCarta(); p.pilares.cordura=20; p.usarComodin(); p.elegir('izquierda'); assert(p.pilares.cordura===50,'orfidal congela'); p.avanzarHasta(6); assert(!p.congelado,'orfidal caduca');
p=new Partida(datos,{sexo:'M',comodinId:'bomba_humo'}); const c1=p.siguienteCarta(); p.usarComodin(); assert(p.pilares.salud===50 && p.siguienteCarta().id!==c1.id,'bomba de humo descarta');
p=new Partida(datos,{sexo:'M',comodinId:'llamar_contacto'}); p.siguienteCarta(); p.pilares.salud=12; p.pilares.dinero=70; p.usarComodin(); assert(p.pilares.salud===37&&p.pilares.dinero===70,'contacto: la barra más extrema vuelve 25 hacia el centro');
{ const q=new Partida(datos,{sexo:'M',comodinId:'llamar_contacto'}); q.siguienteCarta(); q.pilares.cordura=60; q.usarComodin(); assert(q.pilares.cordura===50,'contacto: no se pasa del centro'); }
{ const q=new Partida(datos,{sexo:'M'}); q.flags.clear(); q.edad=30; q.flags.add('medico'); const nada={id:'x',izquierda:{texto:'',efectos:{}},derecha:{texto:'',efectos:{}}};
  q.carta=nada; q.elegir('izquierda');
  assert(q.pilares.dinero===52&&q.pilares.salud===48,'estado de vida: la medicina da +2 dinero y quita 2 de salud en cada carta '+JSON.stringify(q.pilares));
  q.flags.add('jubilado'); q.carta=nada; q.elegir('izquierda');
  assert(q.pilares.dinero===52&&q.pilares.salud===46&&q.pilares.cordura===52,'al jubilarte se apaga el trabajo y entra la jubilación '+JSON.stringify(q.pilares)); }
{ const q=new Partida(datos,{sexo:'M'}); q.flags.clear(); q.avanzarHasta(70); assert(q.flags.has('jubilado'),'jubilación automática'); }
{ const q=new Partida(datos,{sexo:'F'}); q.fin={causa:{tipo:'muerte',pilar:'vinculos',extremo:100},anio:9,pilares:q.pilares}; assert(construirNecrologia(q).texto.includes('gusanitos'),'muerte infantil por vínculos al 100'); }
assert(aplicarGenero('maj{o/a} {el/la} señor{/a}','F')==='maja la señora','género F'); assert(aplicarGenero('maj{o/a}','M')==='majo','género M');
// muerte y necrológica
p=new Partida(datos,{sexo:'F'}); p.carta=p.porId.get('obstetra'); p.pilares.salud=5; p.elegir('derecha'); assert(p.fin?.causa.pilar==='salud','muerte por salud 0');
p=new Partida(datos,{sexo:'F'}); p.flags.clear(); p.avanzarHasta(100); p.siguienteCarta(); p.elegir('izquierda'); assert(p.fin?.causa.tipo==='centenario','centenario');
assert(construirNecrologia(p).titulo==='Condena prorrogada' && construirNecrologia(p).cabecera==='Fe de vida','fluorescente: condena prorrogada');
// profesiones excluyentes y cartas que abarcan dos etapas
p=new Partida(datos,{sexo:'M'}); p.flags.add('oficinista'); p.carta=p.porId.get('examen_mir'); p.elegir('izquierda');
assert(p.flags.has('medico')&&!p.flags.has('oficinista'),'MIR activa médico y quita oficinista');
p.carta=p.porId.get('bootcamp'); p.elegir('izquierda'); assert(p.flags.has('informatico')&&!p.flags.has('medico'),'una sola profesión a la vez');
p=new Partida(datos,{sexo:'M'}); p.flags.add('medico'); p.avanzarHasta(40); assert(p.disponiblesEtapa(40).some(c=>c.id==='guardia_24h'),'guardia (18-49) disponible a los 40');
// lote 6: boda, familia, epidural, final, remates
p=new Partida(datos,{sexo:'F',rng:rngSemilla(1)}); p.avanzarHasta(22); for(const c of datos.cartas) if(c.tipo==='ancla'&&c.anio<=22) p.usadas.add(c.id); p.carta=p.porId.get('test_embarazo'); p.elegir('izquierda');
assert(p.flags.has('embarazada')&&!p.flags.has('con_hijos'),'test de embarazo: embarazada');
{ let vista=null; for(let k=0;k<6&&!vista;k++){ const c=p.siguienteCarta(); for(const x in p.pilares)p.pilares[x]=50; if(c.id==='epidural')vista=p.anio; else p.elegir('izquierda'); }
  assert(vista!==null && vista<=24,'epidural sale al año siguiente ('+vista+')'); p.elegir('derecha'); assert(p.flags.has('con_hijos')&&!p.flags.has('embarazada'),'epidural: con_hijos'); }
p=new Partida(datos,{sexo:'M'}); p.avanzarHasta(30); p.carta=p.porId.get('formar_familia'); p.elegir('izquierda'); assert(p.flags.has('con_hijos')&&!p.flags.has('embarazada'),'familia hombre: con_hijos sin embarazo');
assert(p.cola.length===1 && !require_ok(p),'epidural encolada pero no sale a hombres');
function require_ok(p){ for(let k=0;k<4;k++){ const c=p.siguienteCarta(); if(c?.id==='epidural') return true; for(const x in p.pilares)p.pilares[x]=50; p.elegir('izquierda'); } return false; }
p=new Partida(datos,{sexo:'M'}); p.carta=p.porId.get('boda'); p.elegir('izquierda'); assert(p.flags.has('casado')&&!p.flags.has('soltero'),'boda: casado');
p.carta=p.porId.get('divorcio'); p.elegir('izquierda'); assert(p.flags.has('divorciado')&&!p.flags.has('casado'),'divorcio: divorciado');
p=new Partida(datos,{sexo:'F'}); p.flags.clear(); p.avanzarHasta(100); assert(p.siguienteCarta()?.id==='centenario','carta del año 100'); p.elegir('izquierda'); assert(p.fin?.causa.tipo==='centenario','la carta final termina la partida');
p=new Partida(datos,{sexo:'M',rasgoId:'genetica_de_cucaracha'}); e=p.calcularEfectos({salud:-10}); const e2=p.calcularEfectos({salud:10}); assert(e.salud===-5&&e2.salud===7,'cucaracha pérdidas x0.5, ganancias x0.7');
p=new Partida(datos,{sexo:'F'}); p.avanzarHasta(9); p.siguienteCarta(); p.pilares.dinero=105; p.comprobarMuerte(); assert(construirNecrologia(p).texto.includes('atragantada'),'muerte infantil por dinero 100, en femenino');
// desbloqueo por cualquier extremo
{ const nuevos=evaluarDesbloqueos(datos,{causa:{tipo:'muerte',pilar:'cordura',extremo:0}},[]); assert(nuevos.some(r=>r.id==='sindrome_del_impostor'),'impostor se desbloquea también con Cordura a 0'); }
// lote 15: comodines desbloqueables, viejo rencoroso, tos de la pareja
{ const { comodinesDisponibles }=await import('../js/engine.js');
  assert(comodinesDisponibles(datos,[]).map(c=>c.id).join()==='bomba_humo','solo la bomba de humo al principio');
  const n41=evaluarDesbloqueos(datos,{anio:41,causa:{tipo:'muerte',pilar:'salud',extremo:0}},[]).map(x=>x.id); assert(n41.includes('orfidal')&&!n41.includes('llamar_contacto'),'orfidal al superar 40');
  const n100=evaluarDesbloqueos(datos,{anio:100,causa:{tipo:'centenario'}},[]).map(x=>x.id); assert(n100.includes('viejo_rencoroso')&&n100.includes('llamar_contacto'),'centenario: viejo rencoroso + contacto');
  const nv=evaluarDesbloqueos(datos,{anio:20,causa:{tipo:'muerte',pilar:'vinculos',extremo:100}},[]).map(x=>x.id); assert(nv.includes('segunda_opinion'),'segunda opinión al morir por una barra al 100'); }
p=new Partida(datos,{sexo:'M',rasgoId:'viejo_rencoroso'}); assert(p.pilares.salud===35&&p.pilares.cordura===65,'viejo rencoroso empieza 35/65');
p.carta={tags:[]}; e=p.calcularEfectos({vinculos:-10,dinero:5}); assert(e.salud===5,'bajar vínculos da +5 salud');
p=new Partida(datos,{sexo:'M',rasgoId:'psicopata_funcional'}); p.carta={tags:[]}; e=p.calcularEfectos({dinero:10}); assert(e.dinero===12,'psicópata gana un 20% más de dinero');
assert(datos.cartas.find(c=>c.id==='curso_inem').etapa==='18-49','curso del INEM desde los 18');
// guardar/restaurar, variantes de texto, final con texto propio
{ const p1=new Partida(datos,{sexo:'F',rasgoId:'hijo_de_papa',comodinId:'orfidal',rng:rngSemilla(4)}); for(let k=0;k<30;k++){ p1.siguienteCarta(); for(const x in p1.pilares)p1.pilares[x]=50; p1.elegir('izquierda'); } p1.siguienteCarta();
  const p2=Partida.restaurar(datos, JSON.parse(JSON.stringify(p1.exportar())));
  assert(p2 && p2.carta.id===p1.carta.id && p2.anio===p1.anio && JSON.stringify(p2.pilares)===JSON.stringify(p1.pilares) && [...p2.flags].join()===[...p1.flags].join() && p2.rasgo.id==='hijo_de_papa','restaurar partida guardada (año '+p1.anio+')'); }
{ const c=datos.cartas.find(x=>x.id==='centenario'); const a=new Partida(datos,{sexo:'M'}); const b=new Partida(datos,{sexo:'M'}); b.flags.add('con_hijos');
  assert(!a.textoDe(c).includes('biznietos') && b.textoDe(c).includes('biznietos'),'biznietos solo con hijos'); }
{ const a=new Partida(datos,{sexo:'F'}); a.flags.clear(); a.avanzarHasta(100); a.siguienteCarta(); a.elegir('derecha'); const n=construirNecrologia(a);
  assert(n.texto.includes('guardería') && n.rango==='Edad oficial: 00 años' && n.cabecera==='Fe de vida','la prórroga: fe de vida, edad 00'); }
// anclas alternativas y arcos
{ const vistos={}; for(let s=1;s<=300;s++){ const p=new Partida(datos,{sexo:'M',rng:rngSemilla(s)}); const c0=p.siguienteCarta(); p.elegir('izquierda'); const c1=p.siguienteCarta(); vistos[c0.id]=(vistos[c0.id]||0)+1; vistos[c1.id]=(vistos[c1.id]||0)+1; if(c0.anio!==0||c1.anio!==1) vistos.mal=(vistos.mal||0)+1; }
  // Cada carta de un grupo debe salir al menos la mitad de lo que le tocaría por reparto uniforme.
  const grupos={}; for(const c of datos.cartas) if(c.tipo==='ancla'&&c.grupo&&c.anio<=1) (grupos[c.grupo]??=[]).push(c.id);
  const bienRepartido=Object.values(grupos).every(ids=>ids.every(id=>(vistos[id]||0)>300/ids.length/2));
  assert(!vistos.mal && bienRepartido,'años 0 y 1: una carta al azar de cada grupo '+JSON.stringify(vistos)); }
{ const p=new Partida(datos,{sexo:'F'}); p.carta=p.porId.get('comunion'); p.elegir('derecha'); assert(p.flags.has('sobre_comunion'),'la Comunión activa el arco del sobre'); }
// una ancla cuyo año ya pasó no sale tarde (partidas guardadas con otra versión del mazo)
{ const p=new Partida(datos,{sexo:'M',rng:rngSemilla(2)}); const e=p.exportar(); e.edad=3; e.usadas=['obstetra','pediatra_vacunas']; e.anclasDescartadas=[]; e.cartaId=null;
  const q=Partida.restaurar(datos,e); const c=q.siguienteCarta(); assert(c && c.tipo!=='ancla' && q.anio===3,'ancla de un año pasado no sale tarde ('+c?.id+')'); }
// dificultad: se aplica según config (volatilidad desde una edad y castigo de pérdidas desde otra)
{ datos.config.dificultad = dificultadReal; const dif=dificultadReal; const r=(v)=>Math.sign(v)*Math.round(Math.abs(v));
  const esperado=(anio)=>{ const vol=anio>=(dif.volatilidad_desde??0)?(dif.volatilidad??1):1; const cas=dif.castigo_edad&&anio>=dif.castigo_edad.desde?dif.castigo_edad.mult:1; return {salud:r(-10*vol*cas),dinero:r(10*vol)}; };
  const p=new Partida(datos,{sexo:'M'}); p.carta={tags:[]}; const vistos=[]; let ok=true;
  for(const a of [0,30,70]){ p.avanzarHasta(a); const e=p.calcularEfectos({salud:-10,dinero:10}); vistos.push(e); ok = ok && JSON.stringify(e)===JSON.stringify(esperado(a)); }
  assert(ok,'dificultad aplicada según config '+JSON.stringify(vistos)); datos.config.dificultad = {}; }
// sorpresas: con rng bajo se dispara (otros efectos + mensaje); con rng alto, efectos normales
{ const g=datos.cartas.find(c=>c.id==='gimnasio');
  const a=new Partida(datos,{sexo:'M',rng:()=>0}); a.edad=35; a.carta=g; const ra=a.elegir('izquierda');
  const b=new Partida(datos,{sexo:'M',rng:()=>0.99}); b.edad=35; b.carta=g; const rb=b.elegir('izquierda');
  assert(ra.sorpresa?.includes('tirón') && a.pilares.salud===35 && !rb.sorpresa && b.pilares.salud===65,'sorpresa del gimnasio'); }
// sorpresa en una opción derecha
{ const c=datos.cartas.find(x=>x.id==='hacienda_dividendo'); const a=new Partida(datos,{sexo:'F',rng:()=>0}); a.carta=c; const r=a.elegir('derecha');
  assert(r.sorpresa?.includes('expediente') && a.pilares.dinero===73 && a.pilares.cordura===65,'sorpresa en opción derecha (Hacienda) '+JSON.stringify(a.pilares)); }
// niveles de dificultad
{ const gim=datos.cartas.find(c=>c.id==='gimnasio'); const comodinId=datos.comodines[0].id;
  const f=new Partida(datos,{sexo:'M',nivel:'facil',comodinId,rng:()=>0}); f.carta=gim; const rf=f.elegir('izquierda');
  assert(!rf.sorpresa && f.maxComodin===3 && f.comodinesRestantes===3,'fácil: sin sorpresas y tres comodines');
  const d=new Partida(datos,{sexo:'M',nivel:'dificil',comodinId,rng:()=>0.4}); d.carta=gim; const rd=d.elegir('izquierda');
  assert(rd.sorpresa && !d.comodin && !d.puedeUsarComodin(),'difícil: sorpresa al 50 % y sin comodín');
  const e=new Partida(datos,{sexo:'M',nivel:'dificil'}); e.carta={tags:[]};
  const vd=e.dif.volatilidad, redo=(v)=>Math.sign(v)*Math.round(Math.abs(v));
  assert(JSON.stringify(e.calcularEfectos({salud:-10,dinero:10}))===JSON.stringify({salud:redo(-10*vd),dinero:redo(10*vd)}) && vd>dificultadReal.volatilidad,'difícil: efectos más fuertes que normal (×'+vd+')');
  const n=new Partida(datos,{sexo:'M',rng:()=>0.4}); n.carta=gim; const rn=n.elegir('izquierda');
  assert(n.nivel==='normal' && !rn.sorpresa && n.maxComodin===1,'normal por defecto: sorpresa con la probabilidad de la carta');
  const g=new Partida(datos,{sexo:'F',nivel:'dios',comodinId}); const q=Partida.restaurar(datos,g.exportar());
  assert(q.nivel==='dios' && q.dif.barras_ocultas && !q.comodin,'modo dios se guarda y se restaura');
  const t=new Partida(datos,{sexo:'M',nivel:'facil',comodinId:datos.comodines.find(c=>c.accion==='invertir').id}); t.carta=gim;
  t.usarComodin(); t.usarComodin(); const r=Partida.restaurar(datos,t.exportar()); r.carta=gim;
  assert(r.comodinesRestantes===1 && r.usarComodin() && !r.puedeUsarComodin(),'fácil: tres usos del comodín, también tras restaurar'); }

// Los relatos originales y los nuevos comparten el sorteo por pilar y extremo.
{
  for (const pilar of datos.config.pilares) {
    for (const extremo of [0, 100]) {
      const entrada = datos.muertes[pilar.id][extremo];
      const relatos = [entrada, ...entrada.alternativas];
      const causa = { tipo: 'muerte', pilar: pilar.id, extremo };
      assert(relatos.length === 3, 'tres relatos para ' + pilar.id + ' ' + extremo);
      for (const sexo of ['M', 'F']) {
        for (const [i, relato] of relatos.entries()) {
          const partida = new Partida(datos, { sexo, rng: rngSemilla(1) });
          partida.fin = { causa, anio: 42, pilares: partida.pilares };
          partida.rng = () => (i + 0.5) / relatos.length;
          const necrologia = construirNecrologia(partida);
          assert(necrologia.titulo === aplicarGenero(relato.titulo, sexo)
            && necrologia.texto === aplicarGenero(relato.texto, sexo),
          'relato completo para ' + pilar.id + ' ' + extremo + ' (' + sexo + ', ' + i + ')');
        }
      }
      const partida = new Partida(datos, { sexo: 'F', rng: rngSemilla(1) });
      partida.fin = { causa, anio: 12, pilares: partida.pilares };
      partida.rng = () => 0.99;
      const textoInfancia = entrada.variantes?.[0]?.texto ?? entrada.texto;
      assert(construirNecrologia(partida).texto === aplicarGenero(textoInfancia, 'F'),
        'relato de infancia para ' + pilar.id + ' ' + extremo);
    }
  }
}
// consecuencias: frase al ganar un estado de vida
{ const c=datos.cartas.find(x=>x.id==='oposicion'); const p=new Partida(datos,{sexo:'F',rng:()=>0.99}); p.carta=c; const r=p.elegir('izquierda');
  assert(r.consecuencia==='Ya eres funcionaria: tienes el sueldo asegurado y el tedio también.' && p.flags.has('funcionario'),'consecuencia con género al hacerse funcionaria');
  const q=new Partida(datos,{sexo:'M',rng:()=>0.99}); q.carta=c; assert(!q.elegir('derecha').consecuencia,'sin consecuencia en la otra opción'); }
