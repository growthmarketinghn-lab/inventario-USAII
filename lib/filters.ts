export type Option={value:string;label:string};
export type FilterDef={key:string;label:string;kind:'text'|'choice'|'number'|'date';options?:Option[];scale?:number;sort?:boolean;single?:boolean};
export type Rule={op?:'contains'|'equals'|'starts'|'empty';text?:string;values?:string[];min?:string;max?:string};
export type FilterState={rules:Record<string,Rule>;sort:{key:string;ascending:boolean}|null};
export const blankFilters:FilterState={rules:{},sort:null};
export const choices=(values:Record<string,string>):Option[]=>Object.entries(values).map(([value,label])=>({value,label}));
export function hasRule(r?:Rule){return !!r&&(r.op==='empty'||!!r.text?.trim()||!!r.values?.length||!!r.min||!!r.max)}
export function likeEscape(v:string){return v.replace(/[%_\\]/g,'\\$&')}
export function validRule(def:FilterDef,r:Rule){
 if(def.kind==='number'){const min=r.min===''||r.min===undefined?null:Number(r.min),max=r.max===''||r.max===undefined?null:Number(r.max);return (min===null||Number.isFinite(min))&&(max===null||Number.isFinite(max))&&(min===null||max===null||min<=max)}
 if(def.kind==='date')return !r.min||!r.max||r.min<=r.max;
 return true;
}
function bounds(d:FilterDef,r:Rule){if(d.kind==='date')return {min:r.min?r.min+'T00:00:00-06:00':null,max:r.max?r.max+'T23:59:59.999-06:00':null};const n=(v?:string)=>v==null||v===''?null:Math.round(Number(v)*(d.scale??1));return {min:n(r.min),max:n(r.max)}}
export function queryFilters<T>(input:T,defs:FilterDef[],state:FilterState):T {
 // PostgREST's fluent builder keeps its generic row/response type; the definitions
 // supply a fixed allowlist of columns, not free-form field names.
 // eslint-disable-next-line @typescript-eslint/no-explicit-any
 let q=input as any;
 for(const d of defs){const r=state.rules[d.key];if(!hasRule(r)||!validRule(d,r))continue;
  if(d.kind==='choice'&&r.values?.length){
   const values=r.values.map(v=>v==='__true'?true:v==='__false'?false:v);
   // Empty strings and names containing punctuation must be quoted inside PostgREST IN.
   if(values.length===1)q=q.eq(d.key,values[0]);
   else q=q.filter(d.key,'in','('+values.map(v=>typeof v==='boolean'?String(v):JSON.stringify(v)).join(',')+')');
  }
  else if(d.kind==='text'){
   if(r.op==='empty')q=q.eq(d.key,'');
   else if(r.text?.trim()){const value=r.text.trim(),pattern=likeEscape(value);q=r.op==='equals'?q.eq(d.key,value):q.ilike(d.key,r.op==='starts'?pattern+'%':'%'+pattern+'%')}
  }else if(d.kind==='number'||d.kind==='date'){const {min,max}=bounds(d,r);if(min!==null)q=q.gte(d.key,min);if(max!==null)q=q.lte(d.key,max)}
 }
 const sort=state.sort&&defs.find(d=>d.key===state.sort?.key&&d.sort!==false);if(sort)q=q.order(sort.key,{ascending:state.sort!.ascending,nullsFirst:false});
 return q as T;
}
export function localFilters<T>(rows:T[],defs:FilterDef[],state:FilterState,get:(r:T,key:string)=>unknown){
 const result=rows.filter(row=>defs.every(d=>{const r=state.rules[d.key];if(!hasRule(r)||!validRule(d,r))return true;const value=get(row,d.key),s=String(value??''),t=r.text?.trim().toLowerCase()??'';
 if(d.kind==='choice')return r.values?.includes(s)||r.values?.includes(value===true?'__true':value===false?'__false':s);
 if(d.kind==='text')return r.op==='empty'?s==='':r.op==='equals'?s===r.text?.trim():r.op==='starts'?s.toLowerCase().startsWith(t):s.toLowerCase().includes(t);
 if(value==null)return false;const {min,max}=bounds(d,r),v=d.kind==='date'?new Date(s).getTime():Number(value),a=min===null?null:d.kind==='date'?new Date(String(min)).getTime():Number(min),b=max===null?null:d.kind==='date'?new Date(String(max)).getTime():Number(max);
 return (a===null||v>=a)&&(b===null||v<=b)
 }));
 const sort=state.sort;if(sort&&defs.some(d=>d.key===sort.key&&d.sort!==false))result.sort((a,b)=>{const x=get(a,sort.key),y=get(b,sort.key);if(x==null)return y==null?0:1;if(y==null)return -1;const c=typeof x==='number'&&typeof y==='number'?x-y:String(x).localeCompare(String(y),'es',{numeric:true});return sort.ascending?c:-c});
 return result;
}
export function ruleLabel(d:FilterDef,r:Rule){if(d.kind==='choice')return (r.values||[]).map(v=>d.options?.find(o=>o.value===v)?.label??v).join(', ');if(d.kind==='text')return r.op==='empty'?'Vacío':r.text||'';return [r.min?'Desde '+r.min:'',r.max?'Hasta '+r.max:''].filter(Boolean).join(' · ')}
