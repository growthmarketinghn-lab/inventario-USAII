import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {parseFiles} from '../lib/dbf.ts';
const db=new PGlite();
const admin='11111111-1111-4111-8111-111111111111',staff='22222222-2222-4222-8222-222222222222';
const query=async(s,p=[])=>db.query(s,p);
try {
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create schema storage;
 create table auth.users(id uuid primary key,email text);
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 grant usage on schema public,auth,storage to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit int,allowed_mime_types text[]);
 create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
 alter table storage.objects enable row level security;grant select,insert,delete on storage.objects to authenticated;
 `);
 await db.exec(readFileSync('supabase/migrations/001_inventory.sql','utf8'));
 await query('insert into auth.users values ($1,$2),($3,$4)',[admin,'admin@usa2.test',staff,'staff@usa2.test']);
 await query("insert into public.profiles(id,email,full_name,role,store_code) values ($1,'admin@usa2.test','Admin','admin',null),($2,'staff@usa2.test','Staff','store','01')",[admin,staff]);
 async function asUser(id){await db.exec("reset role");await query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.exec('set role authenticated')}
 await asUser(admin);
 const fixture=process.argv[2];
 const series=fixture?await parseFiles(exact(fixture),process.argv[3]?exact(process.argv[3]):undefined):null;
 function exact(p){const b=readFileSync(p);return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)}
 const simple=[{row_no:1,company:'01',code:'LA1',serial:'SERIE1',serial2:'',store_code:'01',price_cents:100000,source_state:'0',source_exit:'',source_annul:''},{row_no:2,company:'01',code:'LA1',serial:'SERIE2',serial2:'',store_code:'02',price_cents:120000,source_state:'0',source_exit:'',source_annul:''}];
 const src=series?.series||simple,master=series?.master||[{row_no:1,code:'LA1',name:'Lavadora Whirlpool'}];
 async function load(series,master,confirm=false){
  const {rows:[{id}]}=await query('select public.begin_import($1,$2,$3,$4,$5,$6,$7) id',['inv_serie.dbf',master.length?'INV_INVENTARIO.DBF':null,'a'.repeat(64),master.length?'b'.repeat(64):null,series.length,master.length,JSON.stringify({leidos:series.length})]);
  for(const [kind,rows] of [['series',series],['master',master]])for(let o=0;o<rows.length;o+=400)await query('select public.stage_batch($1,$2,$3)',[id,kind,JSON.stringify(rows.slice(o,o+400))]);
  const preview=(await query('select public.preview_import($1) report',[id])).rows[0].report;
  const report=(await query('select public.finalize_import($1,$2) report',[id,confirm])).rows[0].report;
  return {preview,report};
 }
 const {report}=await load(src,master);
 console.log('First import:',report);
 assert.equal(report.unidades,series?2359:2);
 await db.exec('reset role');
 await db.exec(readFileSync('supabase/migrations/002_brands_filters.sql','utf8'));
 await asUser(admin);
 const brands=(await query('select count(*)::int n from public.brands')).rows[0].n;
 const assigned=(await query("select count(*)::int n from public.products where brand<>''")).rows[0].n;
 console.log('Brands:',brands,'classified models:',assigned);
 assert.ok(brands>50);assert.ok(assigned>0);
 assert.equal((await query("select brand from public.products where source_name ilike '%whirlpool%' and brand='Whirlpool' limit 1")).rows[0].brand,'Whirlpool');
 const brandId=(await query("select id from public.brands where name='Whirlpool'")).rows[0].id;
 await query('select public.save_brand($1,$2,$3,$4)',[brandId,'Whirlpool Prueba',['WHIRLPOOL'],true]);
 assert.ok((await query("select count(*)::int n from public.products where brand='Whirlpool Prueba'")).rows[0].n>0);
 await query('select public.save_brand($1,$2,$3,$4)',[brandId,'Whirlpool',['WHIRLPOOL'],true]);
 const newBrand=(await query("select public.save_brand(null,'Marca Prueba',array['MARCA PRUEBA'],true) id")).rows[0].id;
 await query('select public.save_brand($1,$2,$3,$4)',[newBrand,'Marca Prueba',['MARCA PRUEBA'],false]);
 assert.equal((await query('select active from public.brands where id=$1',[newBrand])).rows[0].active,false);
 await asUser(staff);
 await assert.rejects(query("select public.save_brand(null,'No autorizado',array[]::text[],true)"));
 await asUser(admin);

 const item=(await query("select * from public.inventory_list where store_code='01' and not conflict and price_cents>0 and name<>'' limit 1")).rows[0];
 assert.ok(item);assert.equal(item.review,'pending');
 // Branch access and private Storage.
 await asUser(staff);
 assert.equal((await query("select count(*)::int n from public.items where store_code<>'01'")).rows[0].n,0);
 await assert.rejects(query('update public.items set price_cents=1'));
 await assert.rejects(query('select public.begin_import($1,$2,$3,$4,$5,$6,$7)',['x',null,'a'.repeat(64),null,1,0,'{}']));
 await query('select public.edit_item($1,$2,$3,$4)',[item.id,'available','Buen estado','privado']);
 for(let i=0;i<5;i++){
  const path=item.id+'/33333333-3333-4333-8333-33333333333'+i+'.jpg';
  await query("insert into storage.objects(bucket_id,name) values('inventory-images',$1)",[path]);
  await query('select public.add_image($1,$2)',[item.id,path])
 }
 assert.equal((await query('select ready,photo_count from public.inventory_list where id=$1',[item.id])).rows[0].ready,true);
 await asUser(admin);
 // Legacy migration: another unit may have its own photo, but gallery is capped.
 if(!fixture){
  const second=(await query("select id from public.items where code=$1 and id<>$2 limit 1",[item.code,item.id])).rows[0];
  const extra=second.id+'/44444444-4444-4444-8444-444444444444.jpg';
  await query("insert into storage.objects(bucket_id,name) values('inventory-images',$1)",[extra]);
  await query('select public.add_image($1,$2)',[second.id,extra]);
 }
 await db.exec('reset role');
 const legacy=(await query('select count(*)::int n from public.images')).rows[0].n;
 await db.exec(readFileSync('supabase/migrations/003_model_gallery.sql','utf8'));
 await asUser(admin);
 const gallery=(await query('select * from public.model_images where code=$1 order by position',[item.code])).rows;
 assert.equal(gallery.length,5);
 assert.equal((await query('select count(*)::int n from storage.objects')).rows[0].n,legacy);
 assert.equal((await query('select count(*)::int n from public.images')).rows[0].n,legacy);
 assert.equal((await query('select photo_count from public.product_list where code=$1',[item.code])).rows[0].photo_count,5);
 assert.ok((await query('select photo_count,cover_path from public.inventory_list where code=$1',[item.code])).rows.every(r=>r.photo_count===5&&r.cover_path===gallery[0].path));
 const stats=(await query('select public.dashboard_stats() stats')).rows[0].stats;
 assert.ok(stats.photo_models<=stats.total);
 assert.ok(stats.photo_models_pending<stats.photo_models);
 await asUser(staff);
 assert.equal((await query('select count(*)::int n from public.model_images where code=$1',[item.code])).rows[0].n,5);
 assert.equal((await query('select count(*)::int n from storage.objects where name=$1',[gallery[0].path])).rows[0].n,1);
 assert.equal((await query('select count(*)::int n from public.images')).rows[0].n,0);
 await assert.rejects(query("select public.model_image_action($1,$2,'delete')",[item.code,gallery[0].id]));
 await assert.rejects(query('select public.add_image($1,$2)',[item.id,gallery[0].path]));
 await asUser(admin);
 const repeat=await load(src,master);assert.equal(repeat.report.nuevos,0);assert.equal(repeat.report.retirados,0);assert.equal(repeat.report.sin_cambios,report.unidades);
 if(!fixture){
  const added=[...master,{row_no:2,code:'LGNEW',name:'Secadora LG 25 libras'}];
  await load(src,added);
  assert.equal((await query("select brand from public.products where code='LGNEW'")).rows[0].brand,'LG');
  await query("select public.edit_product('LGNEW','Secadora LG','Secadoras','Samsung','Revisado')");
  await load(src,added);
  assert.equal((await query("select brand,description from public.products where code='LGNEW'")).rows[0].brand,'Samsung');
 }
 const changed=src.map(r=>r.code===item.code&&r.serial===item.serial&&r.company===item.company?{...r,price_cents:123456,store_code:'04'}:r);
 await load(changed,[]);
 const moved=(await query('select * from public.inventory_list where id=$1',[item.id])).rows[0];
 assert.equal(Number(moved.price_cents),123456);assert.equal(moved.store_code,'04');assert.equal(moved.photo_count,5);assert.equal(moved.notes,'privado');
 await asUser(staff);assert.equal((await query('select id from public.items where id=$1',[item.id])).rows.length,0);
 await asUser(admin);const removed=changed.filter(r=>!(r.code===item.code&&r.serial===item.serial&&r.company===item.company));
 const withdrawn=await load(removed,[],true);assert.ok(withdrawn.report.retirados>=1);
 const retired=(await query('select * from public.inventory_list where id=$1',[item.id])).rows[0];assert.equal(retired.present,false);assert.equal(retired.photo_count,5);assert.equal(retired.ready,false);
 // Next daily import: new serial inherits gallery (no duplicate files).
 const fresh={...src[0],row_no:999999,code:item.code,serial:'NUEVA-SERIE-V5',store_code:'02',price_cents:987654};
 const other={...fresh,row_no:1000000,code:'NUEVOMODELOV5',serial:'OTRA-SERIE-V5',store_code:'01'};
 await load([...removed,fresh,other],[],true);
 const newItem=(await query("select * from public.inventory_list where serial='NUEVA-SERIE-V5'")).rows[0];
 assert.equal(newItem.photo_count,5);assert.equal(newItem.cover_path,gallery[0].path);
 assert.equal(Number(newItem.price_cents),987654);assert.equal(newItem.store_code,'02');
 assert.equal((await query('select count(*)::int n from public.model_images where code=$1',[item.code])).rows[0].n,5);
 // New empty model gallery accepts only 5 photos; staff with a current unit can add.
 const newModel=(await query("select * from public.product_list where code='NUEVOMODELOV5'")).rows[0];
 assert.equal(newModel.photo_count,0);
 // A second branch inherits the same legacy gallery without seeing the first unit.
 const staff2='33333333-3333-4333-8333-333333333333';
 await db.exec('reset role');
 await query("insert into auth.users values ($1,'staff2@usa2.test')",[staff2]);
 await query("insert into public.profiles(id,email,full_name,role,store_code) values ($1,'staff2@usa2.test','Staff 2','store','02')",[staff2]);
 await asUser(staff2);
 assert.equal((await query('select count(*)::int n from public.model_images where code=$1',[item.code])).rows[0].n,5);
 assert.equal((await query('select count(*)::int n from storage.objects where name=$1',[gallery[0].path])).rows[0].n,1);
 assert.equal((await query('select count(*)::int n from public.items where id=$1',[item.id])).rows[0].n,0);
 assert.equal((await query("select public.can_upload_model('NUEVOMODELOV5') ok")).rows[0].ok,false);
 await assert.rejects(query("insert into storage.objects(bucket_id,name) values('inventory-images',$1)",['models/'+newModel.gallery_id+'/66666666-6666-4666-8666-666666666666.jpg']));
 await asUser(staff);
 for(let i=0;i<5;i++){
  const path='models/'+newModel.gallery_id+'/55555555-5555-4555-8555-55555555555'+i+'.jpg';
  await query("insert into storage.objects(bucket_id,name) values('inventory-images',$1)",[path]);
  await query("select public.add_model_image('NUEVOMODELOV5',$1)",[path]);
 }
 const excess='models/'+newModel.gallery_id+'/55555555-5555-4555-8555-555555555555.jpg';
 await query("insert into storage.objects(bucket_id,name) values('inventory-images',$1)",[excess]);
 await assert.rejects(query("select public.add_model_image('NUEVOMODELOV5',$1)",[excess]));
 await query('delete from storage.objects where name=$1',[excess]);
 const newGallery=(await query("select * from public.model_images where code='NUEVOMODELOV5' order by position")).rows;
 assert.equal(newGallery.length,5);
 await asUser(staff2);
 assert.equal((await query("select count(*)::int n from public.model_images where code='NUEVOMODELOV5'")).rows[0].n,0);
 assert.equal((await query('select count(*)::int n from storage.objects where name=$1',[newGallery[0].path])).rows[0].n,0);
 await asUser(staff);
 await query('delete from storage.objects where name=$1',[newGallery[0].path]);
 assert.equal((await query('select count(*)::int n from storage.objects where name=$1',[newGallery[0].path])).rows[0].n,1);
 await asUser(admin);
 await query("select public.model_image_action('NUEVOMODELOV5',$1,'cover')",[newGallery[4].id]);
 assert.equal((await query("select cover_path from public.product_list where code='NUEVOMODELOV5'")).rows[0].cover_path,newGallery[4].path);
 const path=(await query("select public.model_image_action('NUEVOMODELOV5',$1,'delete') path",[newGallery[0].id])).rows[0].path;
 assert.equal(path,newGallery[0].path);
 await query('delete from storage.objects where name=$1',[path]);
 assert.equal((await query("select photo_count from public.product_list where code='NUEVOMODELOV5'")).rows[0].photo_count,4);
 const previousPath=(await query("select public.model_image_action($1,$2,'delete') path",[item.code,gallery[0].id])).rows[0].path;
 assert.equal(previousPath,null); // legacy file stays archived
 assert.equal((await query('select count(*)::int n from storage.objects where name=$1',[gallery[0].path])).rows[0].n,1);
 await db.exec('reset role');await db.exec('set role anon');await assert.rejects(query('select * from public.model_images'));await assert.rejects(query('select * from public.items'));await assert.rejects(query('select * from public.brands'));
 console.log('PASS: schema, real import, RLS, shared model galleries, inherited images, storage cap, readiness, reimport, price/transfer, withdrawal, anonymous access denied.');
}finally{await db.close()}
