'use client';
import {useEffect,useRef,useState} from 'react';
import {Camera,CheckCircle2,ImagePlus,LoaderCircle,Star,ChevronLeft,ChevronRight,Trash2,Images,Info} from 'lucide-react';
import {checked,getSupabase,rpc} from '@/lib/supabase';
import type {Photo} from '@/lib/types';
import {Empty,ErrorBox,Loading,PhotoView,message} from './ui';

const LIMIT=5;

async function compress(file:File){
 if(file.size>20*1024*1024||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Usa JPG, PNG o WEBP de hasta 20 MB.');
 const bitmap=await createImageBitmap(file);
 try{if(bitmap.width*bitmap.height>50_000_000)throw Error('La imagen es demasiado grande.');
 const scale=Math.min(1,1800/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
 const c=canvas.getContext('2d');if(!c)throw Error('No se pudo preparar la imagen.');
 c.fillStyle='#ffffff';c.fillRect(0,0,canvas.width,canvas.height);c.drawImage(bitmap,0,0,canvas.width,canvas.height);
 const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('No se pudo convertir la imagen')),'image/jpeg',.87));
 if(blob.size>5_500_000)throw Error('Imagen comprimida demasiado grande.');return blob}finally{bitmap.close()}
}
type Props={code:string;galleryId:string;canUpload:boolean;canEdit:boolean;notify:(m:string)=>void;onChange?:()=>void;onBusyChange?:(busy:boolean)=>void};
export function ModelGallery({code,galleryId,canUpload,canEdit,notify,onChange,onBusyChange}:Props){
 const [photos,setPhotos]=useState<Photo[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[files,setFiles]=useState<File[]>([]),[busy,setBusy]=useState(false),[progress,setProgress]=useState(''),[deletePhoto,setDeletePhoto]=useState<Photo|null>(null);
 const input=useRef<HTMLInputElement>(null);
 const running=useRef(false);
 async function fetchPhotos(){return await checked(getSupabase().from('model_images').select('*').eq('code',code).order('position').order('id')) as Photo[]}
 useEffect(()=>{let alive=true;setLoading(true);setError('');setFiles([]);fetchPhotos().then(p=>{if(alive)setPhotos(p)}).catch(e=>{if(alive)setError(message(e))}).finally(()=>{if(alive)setLoading(false)});return()=>{alive=false}},[code]);
 function toggleBusy(v:boolean){running.current=v;setBusy(v);onBusyChange?.(v)}
 async function reload(){const p=await fetchPhotos();setPhotos(p);onChange?.();return p}
 function choose(next:File[]){setError('');if(next.length>LIMIT-photos.length){setFiles([]);if(input.current)input.current.value='';setError('Selecciona como máximo '+(LIMIT-photos.length)+' fotografías.');return}setFiles(next)}
 async function upload(e:React.FormEvent){
  e.preventDefault();if(running.current||!canUpload||!files.length)return;setError('');toggleBusy(true);
  const bucket=getSupabase().storage.from('inventory-images');let added=0;
  try{
   const latest=await fetchPhotos();setPhotos(latest);
   if(latest.length+files.length>LIMIT)throw Error('La galería cambió. Selecciona solo las fotos que faltan.');
   for(const file of files){
    setProgress('Procesando '+(added+1)+' de '+files.length+'…');const compressed=await compress(file);
    const path='models/'+galleryId+'/'+crypto.randomUUID()+'.jpg';
    await checked(bucket.upload(path,compressed,{contentType:'image/jpeg',upsert:false}));
    try{await rpc('add_model_image',{p_code:code,p_path:path})}
    catch(err){const removed=await bucket.remove([path]);if(removed.error)notify('Hay un archivo pendiente de limpieza en Storage.');throw err}
    added++;
   }
   notify(added+' fotos guardadas para '+code+'.');
  }catch(e){setError((added?added+' fotos guardadas. ':'')+message(e))}
  finally{setFiles([]);if(input.current)input.current.value='';setProgress('');try{await reload()}catch(e){setError(message(e))}toggleBusy(false)}
 }
 async function action(p:Photo,kind:string){
  if(running.current||!canEdit)return;toggleBusy(true);setError('');
  try{const path=await rpc<string|null>('model_image_action',{p_code:code,p_image:p.id,p_action:kind});if(kind==='delete'&&path){const {error}=await getSupabase().storage.from('inventory-images').remove([path]);if(error)notify('Foto retirada; queda un archivo pendiente de limpieza.')}
   if(kind==='delete')notify('Galería de '+code+' actualizada.');
  }catch(e){setError(message(e))}
  finally{setDeletePhoto(null);try{await reload()}catch(e){setError(message(e))}toggleBusy(false)}
 }
 const remaining=Math.max(0,LIMIT-photos.length);
 return <div className="model-gallery">
  <div className="spread section-head"><div className="gallery-heading"><span className="gallery-emblem"><Images size={20}/></span><div><h2>Fotografías del modelo</h2><span className="muted">{code} · Galería compartida</span></div></div><span className={'photo-count '+(!remaining?'complete':'')}>{photos.length}/5</span></div>
  <div className="gallery-reference"><Info size={17}/><span>Imágenes de referencia para todas las series de este código. La condición y los detalles estéticos se registran por unidad.</span></div>
  {error&&<ErrorBox>{error}</ErrorBox>}
  {loading?<Loading/>:<>
   <div className="bar photo-bar"><span style={{width:Math.min(100,photos.length/LIMIT*100)+'%'}}/></div>
   {canUpload&&remaining>0&&<form onSubmit={upload} className="upload-form"><label className="drop-zone"><ImagePlus size={25}/><b>Seleccionar fotografías del modelo</b><span>{files.length?files.length+' archivos seleccionados':'JPG, PNG o WEBP · faltan '+remaining}</span><input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={busy} onChange={e=>choose(Array.from(e.target.files||[]))}/></label><button className="btn primary" disabled={!files.length||busy}>{busy?<LoaderCircle className="spin" size={17}/>:<Camera size={17}/>} {progress||'Subir al modelo'}</button></form>}
   {!remaining&&<div className="gallery-complete"><CheckCircle2 size={18}/> Galería completa. Las nuevas series la utilizarán automáticamente.</div>}
   {deletePhoto&&<div className="gallery-confirm" role="alert"><div><b>¿Retirar esta fotografía de {code}?</b><p>Se retirará de todas las series y sucursales de este modelo.</p></div><div className="actions"><button className="btn secondary small" disabled={busy} onClick={()=>setDeletePhoto(null)}>Cancelar</button><button className="btn danger-primary small" disabled={busy} onClick={()=>action(deletePhoto,'delete')}>{busy?'Retirando…':'Retirar foto'}</button></div></div>}
   {photos.length?<div className="photo-grid">{photos.map((p,i)=><div key={p.id} className="photo-card"><PhotoView path={p.path} className="gallery-photo" alt={'Vista de referencia '+(i+1)+' de '+code}/><div className="spread"><small>{i===0?'Principal':'Vista '+(i+1)}</small>{canEdit&&i!==0&&<button className="icon-btn" title="Hacer principal" aria-label="Hacer principal" disabled={busy} onClick={()=>action(p,'cover')}><Star size={15}/></button>}</div>{canEdit&&<div className="photo-tools"><button className="icon-btn" aria-label="Mover antes" disabled={busy||i===0} onClick={()=>action(p,'left')}><ChevronLeft size={16}/></button><button className="icon-btn" aria-label="Mover después" disabled={busy||i===photos.length-1} onClick={()=>action(p,'right')}><ChevronRight size={16}/></button><button className="icon-btn danger" aria-label="Eliminar foto del modelo" disabled={busy} onClick={()=>setDeletePhoto(p)}><Trash2 size={15}/></button></div>}</div>)}</div>:<Empty title="Sin fotografías del modelo" text="Carga una sola galería para todas sus unidades."/>}
   {!canEdit&&<p className="muted gallery-permissions">La portada, el orden y la eliminación se administran desde la cuenta de administrador.</p>}
  </>}
 </div>
}
