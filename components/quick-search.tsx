'use client';
import {useEffect,useId,useRef,useState,type RefObject} from 'react';
import {ArrowRight,LoaderCircle,Package,Search,X} from 'lucide-react';
import {getSupabase} from '@/lib/supabase';
import {queryQuickSearch,SEARCH_DELAY,SEARCH_MAX_LENGTH} from '@/lib/quick-search';
import {money} from './ui';

type Result={id:string;code:string;serial:string;name:string;brand:string;category:string;store_name:string;price_cents:number|null};

export function QuickSearch({inputRef,onSearch,onOpen}:{inputRef:RefObject<HTMLInputElement|null>;onSearch:(text:string)=>void;onOpen:(id:string,text:string)=>void}){
 const [draft,setDraft]=useState(''),[open,setOpen]=useState(false),[rows,setRows]=useState<Result[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState(false),[active,setActive]=useState(-1),[resolved,setResolved]=useState('');
 const listId=useId(),root=useRef<HTMLDivElement>(null);
 const value=draft.trim(),ready=resolved===value,show=open&&!!value;
 useEffect(()=>{
  if(!open||!value){setBusy(false);return}
  let alive=true;const controller=new AbortController();
  setRows([]);setActive(-1);setError(false);setBusy(true);setResolved('');
  const timer=window.setTimeout(async()=>{
   try{
    let req=getSupabase().from('inventory_list').select('id,code,serial,name,brand,category,store_name,price_cents').eq('present',true);
    req=queryQuickSearch(req,value,'items');
    const {data,error}=await req.order('updated_at',{ascending:false}).order('id').limit(8).abortSignal(controller.signal);
    if(error)throw Error(error.message);
    if(alive){setRows((data??[]) as Result[]);setResolved(value)}
   }catch{if(alive){setError(true);setResolved(value)}}
   finally{if(alive)setBusy(false)}
  },SEARCH_DELAY);
  return()=>{alive=false;window.clearTimeout(timer);controller.abort()};
 },[open,value]);
 useEffect(()=>{
  function outside(e:PointerEvent){if(!root.current?.contains(e.target as Node))setOpen(false)}
  document.addEventListener('pointerdown',outside);
  return()=>document.removeEventListener('pointerdown',outside);
 },[]);
 useEffect(()=>{if(show&&ready&&active>=0)document.getElementById(listId+'-'+active)?.scrollIntoView({block:'nearest'})},[active,show,ready,listId]);
 function select(id:string){setOpen(false);setActive(-1);setDraft('');inputRef.current?.blur();onOpen(id,value)}
 function submit(){if(!value)return;setOpen(false);setActive(-1);setDraft('');inputRef.current?.blur();onSearch(value)}
 return <div className="quick-search-root" ref={root} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))setOpen(false)}}>
  <form className="global-search" onSubmit={e=>{e.preventDefault();if(show&&ready&&active>=0&&rows[active])select(rows[active].id);else submit()}}>
   {busy&&show?<LoaderCircle size={18} className="spin"/>:<Search size={18}/>}
   <input ref={inputRef} value={draft} maxLength={SEARCH_MAX_LENGTH} autoComplete="off" placeholder="Buscar artículos, códigos o series" aria-label="Búsqueda rápida del inventario" role="combobox" aria-autocomplete="list" aria-expanded={show} aria-controls={show?listId:undefined} aria-activedescendant={show&&ready&&active>=0&&rows[active]?listId+'-'+active:undefined}
    onFocus={()=>setOpen(true)} onChange={e=>{setDraft(e.target.value);setOpen(true);setActive(-1)}}
    onKeyDown={e=>{
     if(e.key==='Escape'){e.stopPropagation();setOpen(false);setActive(-1);return}
     if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault();setOpen(true);
      if(ready&&rows.length)setActive(old=>e.key==='ArrowDown'?(old+1)%rows.length:(old<=0?rows.length-1:old-1));
     }
    }}/>
   {draft?<button type="button" className="quick-clear" title="Limpiar búsqueda" aria-label="Limpiar búsqueda rápida" onClick={()=>{setDraft('');setRows([]);setOpen(false);setActive(-1);inputRef.current?.focus()}}><X size={15}/></button>:<kbd>Ctrl K</kbd>}
  </form>
  {show&&<div className="quick-search-results">
   <div className="quick-results-heading"><strong>Coincidencias en inventario</strong><span>Hasta 8 resultados</span></div>
   <div className="quick-results-list" id={listId} role="listbox" aria-label="Resultados de búsqueda">
    {(!ready||busy)?<div className="quick-results-status" role="status"><LoaderCircle size={18} className="spin"/> Buscando…</div>:error?<div className="quick-results-status" role="status">No se pudo consultar. Intenta nuevamente.</div>:!rows.length?<div className="quick-results-status" role="status">No hay artículos que coincidan.</div>:rows.map((r,i)=><button type="button" tabIndex={-1} id={listId+'-'+i} key={r.id} role="option" aria-selected={active===i} className={'quick-result '+(active===i?'is-highlighted':'')} onPointerDown={e=>e.preventDefault()} onMouseEnter={()=>setActive(i)} onClick={()=>select(r.id)}>
      <span className="quick-result-icon"><Package size={19}/></span>
      <span className="quick-result-info"><strong>{r.name||'Modelo sin nombre'}</strong><small>{r.code} · {r.serial}</small><small>{[r.brand,r.category,r.store_name].filter(Boolean).join(' · ')}</small></span>
      <span className="quick-result-price">{money(r.price_cents)}<ArrowRight size={14}/></span>
     </button>)}
   </div>
   <button type="button" className="quick-results-all" onPointerDown={e=>e.preventDefault()} onClick={submit}>Ver todos los resultados <ArrowRight size={17}/></button>
  </div>}
 </div>
}
