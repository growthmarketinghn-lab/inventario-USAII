import {NextResponse} from 'next/server';
import {createClient} from '@supabase/supabase-js';
const stores=new Set(['01','02','04','05','06','07']);
export const runtime='nodejs';
function json(message:string,status:number){return NextResponse.json({error:message},{status})}
export async function POST(req:Request){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,anon=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,secret=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!anon||!secret)return json('Configuración de Auth administrativa incompleta.',503);
 const token=req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];if(!token)return json('Sesión requerida.',401);
 const auth=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}}),srv=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user},error:authError}=await auth.auth.getUser(token);if(authError||!user)return json('Sesión no válida.',401);
 const {data:actor,error:actorError}=await srv.from('profiles').select('id,role,active').eq('id',user.id).maybeSingle();if(actorError||!actor?.active||actor.role!=='admin')return json('Acceso administrativo requerido.',403);
 try{
 const body=await req.json();const action=body.action;
 if(action==='create'){
  const email=String(body.email??'').trim().toLowerCase(),name=String(body.full_name??'').trim(),password=String(body.password??''),role=body.role,store=role==='store'?body.store_code:null;
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254||name.length<1||name.length>120||password.length<12||password.length>128||!['admin','store'].includes(role)||(role==='store'&&!stores.has(store)))return json('Datos inválidos; contraseña de 12 a 128 caracteres y sucursal obligatoria para empleados.',400);
  const {data,error}=await srv.auth.admin.createUser({email,password,email_confirm:true});if(error||!data.user)return json(error?.message??'No se pudo crear la cuenta.',400);
  const id=data.user.id;const {error:insertError}=await srv.from('profiles').insert({id,email,full_name:name,role,store_code:store,active:true});
  if(insertError){await srv.auth.admin.deleteUser(id);return json(insertError.message,400)}
  await srv.from('events').insert({actor:user.id,kind:'usuario_creado',detail:{usuario:id,rol:role,sucursal:store}});
  return NextResponse.json({ok:true})
 }
 const id=String(body.id??'');if(!/^[0-9a-f-]{36}$/i.test(id))return json('Identificador inválido.',400);
 const {data:target}=await srv.from('profiles').select('*').eq('id',id).maybeSingle();if(!target)return json('Usuario no encontrado.',404);
 if(action==='toggle'){
  if(id===user.id)return json('No puedes desactivar tu propia cuenta.',400);
  const {error}=await srv.from('profiles').update({active:!target.active}).eq('id',id);if(error)return json(error.message,400);
  await srv.from('events').insert({actor:user.id,kind:'usuario_estado',detail:{usuario:id,activo:!target.active}});
 }else if(action==='password'){
  const password=String(body.password??'');if(password.length<12||password.length>128)return json('La contraseña debe tener de 12 a 128 caracteres.',400);
  const {error}=await srv.auth.admin.updateUserById(id,{password});if(error)return json(error.message,400);
  await srv.from('events').insert({actor:user.id,kind:'usuario_contrasena',detail:{usuario:id}});
 }else return json('Acción inválida.',400);
 return NextResponse.json({ok:true});
 }catch(e){console.error('Error en usuarios',e instanceof Error?e.name:'unknown');return json('No se pudo completar la operación.',500)}
}
