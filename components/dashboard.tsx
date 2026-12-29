'use client';
import {useEffect,useState} from 'react';
import {ArrowUpRight,FileUp,Image,Package,ShieldAlert,Store,CheckCircle2,CalendarDays,RefreshCw,ChevronRight,ChartNoAxesColumnIncreasing,ImageOff,Database,FileCheck,ArrowRight} from 'lucide-react';
import {getSupabase,rpc,checked} from '@/lib/supabase';
import {Profile,Stats,ImportJob,Item} from '@/lib/types';
import {Heading,Loading,ErrorBox,num,date,message,Empty,money,Badge,PhotoView} from './ui';
import type {Filters} from './inventory';
const shortDate=()=>new Intl.DateTimeFormat('es-HN',{timeZone:'America/Tegucigalpa',day:'numeric',month:'long',year:'numeric'}).format(new Date());
function state(i:Item){return !i.present?'retired':i.conflict?'conflict':i.review}
export function Dashboard({profile,goInventory,goImport,openItem,goPhotoModels}:{profile:Profile;goInventory:(f:Partial<Filters>)=>void;goImport:()=>void;openItem:(id:string)=>void;goPhotoModels:()=>void}){
 const [stats,setStats]=useState<Stats|null>(null),[last,setLast]=useState<ImportJob|null>(null),[recent,setRecent]=useState<Item[]>([]),[error,setError]=useState(''),[loading,setLoading]=useState(true);
 async function load(){setLoading(true);setError('');try{
 const sb=getSupabase(),requests=[rpc<Stats>('dashboard_stats'),checked(sb.from('inventory_list').select('*').eq('present',true).order('first_seen',{ascending:false}).order('id',{ascending:true}).limit(5))] as const;
 const [s,items]=await Promise.all(requests);setStats(s);setRecent(items as Item[]);
 if(profile.role==='admin'){const r=await checked(sb.from('imports').select('*').eq('status','completed').order('finished_at',{ascending:false}).limit(1).maybeSingle());setLast(r as ImportJob|null)}
 }catch(e){setError(message(e))}finally{setLoading(false)}}
 useEffect(()=>{void load()},[profile.role]);
 const admin=profile.role==='admin',complete=stats?Math.max(0,stats.photo_models-stats.photo_models_pending):0;
 const completedPct=stats?.photo_models?Math.round(complete/stats.photo_models*100):0;
 return <div className="dashboard">
  <div className="dashboard-heading"><div><div className="dash-date"><CalendarDays size={15}/>{shortDate()}</div><h1>Panel general</h1><p className="dash-subtitle">{admin?'Resumen del inventario de USA II':'Inventario de tu sucursal'}</p></div><div className="actions"><button className="btn secondary refresh-btn" onClick={load} disabled={loading}><RefreshCw size={16} className={loading?'spin':''}/> Actualizar</button>{admin&&<button className="btn primary" onClick={goImport}><FileUp size={18}/> Importar inventario</button>}</div></div>
  {error&&<ErrorBox>{error}</ErrorBox>}{!stats?<Loading/>:<>
  <div className="metric-grid">{[
   {label:'Inventario actual',value:stats.total,detail:stats.stores.length+' sucursales',icon:Package,theme:'teal',mode:'active'},
   {label:'Modelos sin galería completa',value:stats.photo_models_pending,detail:'Menos de 5 fotos por código',icon:Image,theme:'blue',mode:'photos'},
   {label:'Fichas completas',value:stats.ready,detail:'Registros disponibles y completos',icon:CheckCircle2,theme:'green',mode:'ready'},
   {label:'Series en conflicto',value:stats.conflicts,detail:'Duplicados detectados',icon:ShieldAlert,theme:'amber',mode:'conflicts'}
  ].map(m=><button className="metric card" key={m.label} onClick={()=>m.mode==='photos'&&admin?goPhotoModels():goInventory({mode:m.mode})}><div className="metric-head"><span className={'metric-icon '+m.theme}><m.icon size={22} strokeWidth={1.9}/></span><span className="metric-link"><ArrowUpRight size={17}/></span></div><div className="metric-number">{num(m.value)}</div><div className="metric-label">{m.label}</div><div className="metric-footer"><span>{m.detail}</span></div></button>)}</div>
  <div className="dashboard-charts">
   <section className="card distribution-card"><div className="card-heading"><div><h2>Inventario por sucursal</h2><span>{num(stats.total)} unidades en total</span></div><span className="chip"><Store size={15}/>{stats.stores.length} tiendas</span></div>
    {stats.stores.length?<div className="branch-chart">{stats.stores.map((s,index)=>{const max=Math.max(1,...stats.stores.map(x=>x.total)),pct=stats.total?Math.round(s.total/stats.total*1000)/10:0;return <button key={s.code} className="branch-row" title={'Ver '+s.name} onClick={()=>goInventory({store:s.code})}><span className="branch-label"><span className="branch-code">{s.code}</span><span>{s.name}</span></span><span className="branch-track"><span style={{width:(s.total/max*100)+'%',background:['#178e83','#3ca8a0','#17786f','#6bbeb5','#318f95','#85c3bd'][index%6]}}/></span><span className="branch-count">{num(s.total)}</span><span className="branch-percent">{pct.toFixed(1)}%</span><ChevronRight size={15}/></button>})}</div>:<Empty title="Sin sucursales" text="No hay datos de inventario."/>}
   </section>
   <section className="card photo-summary"><div className="card-heading"><div><h2>Control de fotografías</h2><span>Galerías por código de modelo</span></div><span className="metric-icon teal tiny"><Image size={19}/></span></div>
    <div className="donut-wrap"><div className="donut" style={{background:stats.photo_models?'conic-gradient(var(--accent) 0 '+completedPct+'%, var(--chart-track) '+completedPct+'% 100%)':'var(--chart-track)'}} role="img" aria-label={completedPct+'% de modelos con cinco fotografías'}><div className="donut-center"><strong>{completedPct}%</strong><span>Completado</span></div></div></div>
    <div className="legend-row"><span><i className="legend-dot accent"/> Con 5 o más fotos</span><b>{num(complete)}</b></div><button className="legend-row clickable" onClick={()=>admin?goPhotoModels():goInventory({mode:'photos'})}><span><i className="legend-dot neutral"/> Fotos pendientes</span><b>{num(stats.photo_models_pending)} <ChevronRight size={15}/></b></button>
   </section>
  </div>
  <div className="dashboard-lower">
   <section className="card table-card recent-card"><div className="table-title"><div><h2>Artículos recientes</h2><span className="muted">Últimas unidades registradas</span></div><button className="btn secondary small" onClick={()=>goInventory({})}>Ver inventario <ArrowRight size={15}/></button></div>{recent.length?<div className="table-scroll"><table><thead><tr><th>Artículo</th><th>Sucursal</th><th>Precio</th><th>Estado</th><th></th></tr></thead><tbody>{recent.map(i=><tr key={i.id}><td><div className="product-cell"><PhotoView path={i.cover_path} className="thumb"/><div><b>{i.name||'Sin nombre'}</b><small>{i.code} · {i.serial}</small></div></div></td><td>{i.store_name}</td><td className="price">{money(i.price_cents)}</td><td><Badge status={state(i)}/></td><td><button className="icon-btn row-open" title="Ver artículo" aria-label="Ver artículo" onClick={()=>openItem(i.id)}><ChevronRight size={17}/></button></td></tr>)}</tbody></table></div>:<Empty title="Sin artículos registrados" text="No hay unidades en el inventario."/>}</section>
   <section className="card sync-card"><div className="card-heading"><div><h2>{admin?'Última importación':'Resumen de sucursal'}</h2><span>{admin?(last?date(last.finished_at):'Sin importaciones'):'Estado de las unidades'}</span></div><span className="metric-icon blue tiny"><Database size={19}/></span></div>{admin?(last?<><div className="sync-file"><span className="metric-icon green tiny"><FileCheck size={20}/></span><div><b>{last.file_name}</b><small>Importación aplicada</small></div><CheckCircle2 size={18}/></div><div className="sync-stats">{[['Nuevas unidades','nuevos'],['Actualizadas','actualizados'],['Retiradas','retirados'],['Incidencias','incidencias']].map(([l,k])=><div className="data-row" key={k}><span>{l}</span><b>{num(Number(last.report?.[k]??0))}</b></div>)}</div><button className="btn secondary sync-action" onClick={goImport}>Ver importaciones <ArrowRight size={16}/></button></>:<Empty title="Sin importaciones" text="El historial aparecerá aquí."/>):<div className="sync-stats"><div className="data-row"><span>Disponibles</span><b>{num(stats.available)}</b></div><div className="data-row"><span>Por revisar</span><b>{num(stats.pending)}</b></div><div className="data-row"><span>Retiradas</span><b>{num(stats.retired)}</b></div><div className="data-row"><span>Fichas completas</span><b>{num(stats.ready)}</b></div></div>}</section>
  </div>
 </>}</div>
}
