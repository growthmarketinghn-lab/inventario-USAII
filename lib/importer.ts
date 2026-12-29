import type {SupabaseClient} from '@supabase/supabase-js';
import type {ParseResult} from './dbf.ts';
async function call<T>(client:SupabaseClient,name:string,args:Record<string,unknown>){
 const {data,error}=await client.rpc(name,args);if(error)throw Error(error.message);return data as T
}
export async function stageImport(client:SupabaseClient,data:ParseResult,fileName:string,masterName:string|null,onProgress:(value:number,text:string,id?:string)=>void){
 const id=await call<string>(client,'begin_import',{p_file_name:fileName,p_master_name:masterName,p_digest:data.digest,p_master_digest:data.masterDigest,p_expected_series:data.series.length,p_expected_master:data.master.length,p_meta:data.meta});
 let done=0;const total=data.series.length+data.master.length;onProgress(0,'Preparando lotes…',id);
 try{
 for(const [kind,rows] of [['series',data.series],['master',data.master]] as const){
  for(let offset=0;offset<rows.length;offset+=400){
   const batch=rows.slice(offset,offset+400);
   await call<number>(client,'stage_batch',{p_import:id,p_kind:kind,p_rows:batch});done+=batch.length;onProgress(Math.round(done/total*95),`Cargados ${done.toLocaleString('es-HN')} de ${total.toLocaleString('es-HN')} registros`,id)
  }
 }
 const preview=await call<Record<string,number>>(client,'preview_import',{p_import:id});onProgress(100,'Listo para revisar',id);return {id,preview}
 }catch(e){try{await call(client,'cancel_import',{p_import:id})}catch{}throw e}
}
