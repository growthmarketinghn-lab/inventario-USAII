'use client';
import {useEffect,useState,useRef} from 'react';
import {AlertCircle,CheckCircle2,ImageIcon,LoaderCircle,Package,ChevronLeft,ChevronRight,Info,X,Boxes,ShieldAlert,SquarePen,CheckCircle,FileCheck,ZoomIn} from 'lucide-react';
import {getSupabase} from '@/lib/supabase';
import {ImageZoom} from './image-zoom';
export const num=(v:number|null|undefined)=>Number(v??0).toLocaleString('es-HN');
export const money=(v:number|null)=>v===null?'Sin precio':new Intl.NumberFormat('es-HN',{style:'currency',currency:'HNL',minimumFractionDigits:2}).format(v/100);
export const date=(v:string|null|undefined)=>v?new Date(v).toLocaleString('es-HN',{timeZone:'America/Tegucigalpa',dateStyle:'medium',timeStyle:'short'}):'—';
export function Logo(){return <div className="logo"><div className="logo-symbol"><Boxes size={22} strokeWidth={1.9}/></div><div><strong>USA II</strong><small>Inventario</small></div></div>}
export function Heading({title,description,actions}:{title:string;description?:string;actions?:React.ReactNode}){return <div className="page-heading"><div><h1>{title}</h1>{description&&<p>{description}</p>}</div>{actions&&<div className="actions">{actions}</div>}</div>}
export function ErrorBox({children}:{children:React.ReactNode}){return <div className="error-box" role="alert"><AlertCircle size={18}/><div>{children}</div></div>}
export function Notice({children,warning=false}:{children:React.ReactNode;warning?:boolean}){return <div className={'notice '+(warning?'warning':'')}><Info size={19}/><div>{children}</div></div>}
export function Loading(){return <div className="loading"><LoaderCircle className="spin" size={23}/> Cargando información…</div>}
export function Empty({title,text}:{title:string;text:string}){return <div className="empty"><div className="empty-icon"><Package size={29}/></div><h3>{title}</h3><p>{text}</p></div>}
const LABELS:Record<string,string>={pending:'Pendiente',available:'Disponible',reserved:'Apartado',unavailable:'No disponible',retired:'Retirado',conflict:'Conflicto',ready:'Completo',staging:'En carga',completed:'Aplicada',cancelled:'Cancelada',active:'Activo',inactive:'Inactivo'};
export function Badge({status}:{status:string}){return <span className={'badge '+status}><span className="status-dot"/>{LABELS[status]||status}</span>}
export function Pagination({page,total,limit,onChange}:{page:number;total:number;limit:number;onChange:(p:number)=>void}){return <div className="pagination"><span>{num(total)} resultados · Página {page} de {Math.max(1,Math.ceil(total/limit))}</span><div className="flex"><button className="icon-btn" aria-label="Página anterior" onClick={()=>onChange(page-1)} disabled={page<=1}><ChevronLeft size={19}/></button><button className="icon-btn" aria-label="Página siguiente" onClick={()=>onChange(page+1)} disabled={page*limit>=total}><ChevronRight size={19}/></button></div></div>}
// Reuse signed URLs for the same shared image during one authenticated session.
let photoSession='';
const signedPhotos=new Map<string,{expires:number;promise:Promise<string>}>();
async function signedPhoto(path:string){
 const sb=getSupabase(),{data:{session}}=await sb.auth.getSession();
 const token=session?.access_token??'';
 if(photoSession!==token){signedPhotos.clear();photoSession=token}
 if(!token)return '';
 const cached=signedPhotos.get(path);
 if(cached&&cached.expires>Date.now())return cached.promise;
 if(signedPhotos.size>=300)signedPhotos.delete(signedPhotos.keys().next().value!);
 const promise=sb.storage.from('inventory-images').createSignedUrl(path,600)
  .then(({data,error})=>{if(error){if(photoSession===token)signedPhotos.delete(path);return ''}return data?.signedUrl??''});
 signedPhotos.set(path,{expires:Date.now()+480_000,promise});
 return promise;
}
export function PhotoView({path,className='',alt='Fotografía de referencia del modelo'}:{path:string|null;className?:string;alt?:string}){
 const [url,setUrl]=useState(''),[expanded,setExpanded]=useState(false);
 const currentPath=useRef(path);currentPath.current=path;
 useEffect(()=>{let live=true;setUrl('');setExpanded(false);if(path)void signedPhoto(path).then(url=>{if(live)setUrl(url)}).catch(()=>{if(live)setUrl('')});return()=>{live=false}},[path]);
 async function openZoom(){if(!path)return;const target=path;try{const fresh=await signedPhoto(target);if(currentPath.current!==target)return;if(fresh)setUrl(fresh);setExpanded(true)}catch{if(currentPath.current===target)setExpanded(true)}}
 return url?<><button type="button" className={'photo-zoom-trigger '+className} aria-label={'Ampliar '+alt} title="Ampliar fotografía" onClick={openZoom}><img className="photo-view" src={url} alt={alt}/><span className="photo-zoom-icon" aria-hidden="true"><ZoomIn size={16}/></span></button>{expanded&&<ImageZoom url={url} alt={alt} onClose={()=>setExpanded(false)}/>}</>:<div className={'photo-placeholder '+className}><ImageIcon size={23}/></div>
}
export function Modal({title,subtitle,icon,children,close,wide=false,warning=false}:{title:string;subtitle?:string;icon?:React.ReactNode;children:React.ReactNode;close:()=>void;wide?:boolean;warning?:boolean}){
 const ref=useRef<HTMLElement>(null),closeRef=useRef(close);closeRef.current=close;
 useEffect(()=>{const previous=document.activeElement as HTMLElement|null,overflow=document.body.style.overflow;document.body.style.overflow='hidden';const root=ref.current;const getFocus=()=>Array.from(root?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href],[tabindex="0"]')??[]).filter(x=>x.offsetParent!==null);
 const first=()=>root?.querySelector<HTMLElement>('[autofocus]')??getFocus()[0];first()?.focus();
 function key(e:KeyboardEvent){if(e.key==='Escape'){e.stopPropagation();closeRef.current()}if(e.key==='Tab'){const els=getFocus();if(!els.length){e.preventDefault();return}if(e.shiftKey&&document.activeElement===els[0]){e.preventDefault();els.at(-1)?.focus()}else if(!e.shiftKey&&document.activeElement===els.at(-1)){e.preventDefault();els[0].focus()}}}
 document.addEventListener('keydown',key);return()=>{document.body.style.overflow=overflow;document.removeEventListener('keydown',key);previous?.focus()}},[]);
 return <div className="modal-shade" onMouseDown={e=>{if(e.target===e.currentTarget)close()}}><section ref={ref} className={'modal '+(wide?'wide ':'')+(warning?'warning-modal':'')} role="dialog" aria-modal="true" aria-label={title}><div className="modal-header"><div className="modal-heading"><span className="modal-emblem">{icon??(warning?<ShieldAlert size={24}/>:<SquarePen size={23}/>)}</span><div><h2>{title}</h2>{subtitle&&<p>{subtitle}</p>}</div></div><button className="icon-btn modal-close" onClick={close} aria-label="Cerrar"><X size={20}/></button></div><div className="modal-body">{children}</div></section></div>
}
export function ConfirmModal({title,text,onConfirm,close,confirmLabel='Confirmar',busy=false}:{title:string;text:string;onConfirm:()=>void;close:()=>void;confirmLabel?:string;busy?:boolean}){return <Modal title={title} close={()=>{if(!busy)close()}} warning><p className="confirm-text">{text}</p><div className="modal-actions"><button className="btn secondary" disabled={busy} onClick={close}>Cancelar</button><button className="btn danger-primary" disabled={busy} onClick={onConfirm}>{busy?<LoaderCircle className="spin" size={17}/>:<CheckCircle2 size={17}/>} {confirmLabel}</button></div></Modal>}
export function message(err:unknown){return err instanceof Error?err.message:String(err)}
