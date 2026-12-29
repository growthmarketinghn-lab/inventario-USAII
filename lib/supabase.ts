import {createClient,type SupabaseClient} from '@supabase/supabase-js';
let instance:SupabaseClient|undefined;
export function getSupabase(){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
 if(!url||!key)throw Error('Configura las variables de Supabase en .env.local.');
 return instance??=(createClient(url,key));
}
export async function checked<T>(p:PromiseLike<{data:T,error:{message:string}|null}>):Promise<T>{
 const {data,error}=await p;if(error)throw Error(error.message);return data
}
export async function rpc<T=unknown>(name:string,args?:Record<string,unknown>):Promise<T>{
 return await checked(getSupabase().rpc(name,args)) as T;
}
