import {readFile} from 'node:fs/promises';
import {createClient} from '@supabase/supabase-js';
import {parseFiles} from '../lib/dbf.ts';
import {stageImport} from '../lib/importer.ts';
const [seriesPath,masterPath]=process.argv.slice(2);
if(!seriesPath||!process.env.NEXT_PUBLIC_SUPABASE_URL||!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY||!process.env.USA2_ADMIN_EMAIL||!process.env.USA2_ADMIN_PASSWORD)throw Error('Configura URL, clave pública, correo y contraseña de administrador en variables de entorno. Indica ruta inv_serie.dbf y maestro opcional.');
const client=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const {error}=await client.auth.signInWithPassword({email:process.env.USA2_ADMIN_EMAIL,password:process.env.USA2_ADMIN_PASSWORD});if(error)throw error;
// readFile buffers can be backed by a larger allocation; use exact byte range.
const exact=async(p:string)=>{const b=await readFile(p);return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength) as ArrayBuffer};
const data=await parseFiles(await exact(seriesPath),masterPath?await exact(masterPath):undefined);
const {id,preview}=await stageImport(client,data,seriesPath.split(/[\\/]/).pop()!,masterPath?.split(/[\\/]/).pop()??null,(p,t)=>console.log(p+'%',t));
console.log('Carga preparada, confirma desde la interfaz (Importaciones):',id,preview);
await client.auth.signOut();
