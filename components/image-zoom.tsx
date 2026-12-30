'use client';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Minus,Plus,RotateCcw,X} from 'lucide-react';

const MIN=1,MAX=4,STEP=.5;
const clamp=(v:number)=>Math.max(MIN,Math.min(MAX,v));

/** Native modal top layer: works above gallery modals without clipping. */
export function ImageZoom({url,alt,onClose}:{url:string;alt:string;onClose:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null),stage=useRef<HTMLDivElement>(null),zoomRef=useRef(1);
 const [zoom,setZoom]=useState(1),[failed,setFailed]=useState(false),[dragging,setDragging]=useState(false);
 const anchor=useRef({x:.5,y:.5}),drag=useRef<{id:number;x:number;y:number;left:number;top:number}|null>(null);
 const closeRef=useRef(onClose);closeRef.current=onClose;
 function changeZoom(next:number){
  const z=clamp(next);if(z===zoomRef.current)return;
  const el=stage.current;
  if(el)anchor.current={x:(el.scrollLeft+el.clientWidth/2)/Math.max(1,el.scrollWidth),y:(el.scrollTop+el.clientHeight/2)/Math.max(1,el.scrollHeight)};
  if(z===1)anchor.current={x:.5,y:.5};
  zoomRef.current=z;setZoom(z);
 }
 useLayoutEffect(()=>{
  const el=stage.current;if(!el)return;
  el.scrollLeft=anchor.current.x*el.scrollWidth-el.clientWidth/2;
  el.scrollTop=anchor.current.y*el.scrollHeight-el.clientHeight/2;
 },[zoom]);
 useEffect(()=>{
  const el=dialog.current;if(!el)return;
  const previous=document.activeElement as HTMLElement|null;
  el.showModal();
  return()=>{if(el.open)el.close();previous?.focus()};
 },[]);
 useEffect(()=>{
  const el=stage.current;if(!el)return;
  function wheel(e:WheelEvent){if(!e.deltaY)return;e.preventDefault();changeZoom(zoomRef.current+(e.deltaY<0?STEP:-STEP))}
  el.addEventListener('wheel',wheel,{passive:false});return()=>el.removeEventListener('wheel',wheel);
 },[]);
 function stopDrag(){drag.current=null;setDragging(false)}
 return createPortal(<dialog ref={dialog} className="image-zoom-dialog" aria-label={'Vista ampliada: '+alt}
  onCancel={e=>{e.preventDefault();closeRef.current()}}
  onKeyDown={e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();closeRef.current()}else if(e.key==='+'||e.key==='='){e.preventDefault();changeZoom(zoomRef.current+STEP)}else if(e.key==='-'){e.preventDefault();changeZoom(zoomRef.current-STEP)}else if(e.key==='0'){e.preventDefault();changeZoom(1)}}}
  onClick={e=>{if(e.target===e.currentTarget){const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeRef.current()}}}>
   <header className="image-zoom-header"><div><h2>Vista de fotografía</h2><p>{alt}</p></div><button type="button" className="icon-btn" title="Cerrar (Esc)" aria-label="Cerrar vista ampliada" onClick={onClose} autoFocus><X size={21}/></button></header>
   <div ref={stage} className={'image-zoom-stage '+(zoom>1?'is-zoomed ':'')+(dragging?'is-dragging':'')} tabIndex={0} aria-label="Fotografía desplazable"
    onPointerDown={e=>{if(zoomRef.current===1||e.pointerType!=='mouse'||e.button!==0)return;const el=e.currentTarget;e.preventDefault();el.setPointerCapture(e.pointerId);drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,left:el.scrollLeft,top:el.scrollTop};setDragging(true)}}
    onPointerMove={e=>{const d=drag.current;if(!d||d.id!==e.pointerId)return;const el=e.currentTarget;el.scrollLeft=d.left+d.x-e.clientX;el.scrollTop=d.top+d.y-e.clientY}}
    onPointerUp={stopDrag} onPointerCancel={stopDrag} onLostPointerCapture={stopDrag}
    onDoubleClick={()=>changeZoom(zoomRef.current===1?2:1)}>
    {failed?<div className="image-zoom-error" role="alert">No se pudo cargar esta fotografía. Cierra la vista e intenta abrirla nuevamente.</div>:<div className="image-zoom-canvas" style={{width:zoom*100+'%',height:zoom*100+'%'}}><img src={url} alt={alt} draggable={false} onError={()=>setFailed(true)}/></div>}
   </div>
   <footer className="image-zoom-footer"><span className="image-zoom-hint">Usa la rueda o los botones para ampliar; arrastra para recorrer la foto.</span><div className="image-zoom-controls"><button type="button" className="icon-btn" aria-label="Reducir zoom" title="Reducir" disabled={zoom<=MIN||failed} onClick={()=>changeZoom(zoom-STEP)}><Minus size={19}/></button><strong aria-live="polite">{Math.round(zoom*100)}%</strong><button type="button" className="icon-btn" aria-label="Aumentar zoom" title="Ampliar" disabled={zoom>=MAX||failed} onClick={()=>changeZoom(zoom+STEP)}><Plus size={19}/></button><button type="button" className="icon-btn" aria-label="Restablecer zoom" title="Restablecer" disabled={zoom===1||failed} onClick={()=>changeZoom(1)}><RotateCcw size={17}/></button></div></footer>
 </dialog>,document.body);
}
