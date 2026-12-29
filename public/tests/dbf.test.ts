import {test} from 'node:test';
import assert from 'node:assert/strict';
import {priceCents,parseSeries,parseMaster} from '../lib/dbf.ts';
function dbf(fields:{name:string;size:number}[],rows:string[][]){
 const start=32+fields.length*32+1,record=1+fields.reduce((n,f)=>n+f.size,0),buf=new Uint8Array(start+record*rows.length+1),v=new DataView(buf.buffer);buf[0]=0x30;buf[1]=26;buf[2]=12;buf[3]=28;v.setUint32(4,rows.length,true);v.setUint16(8,start,true);v.setUint16(10,record,true);buf[29]=3;const e=new TextEncoder();
 fields.forEach((f,i)=>{buf.set(e.encode(f.name),32+i*32);buf[32+i*32+11]=67;buf[32+i*32+16]=f.size});buf[start-1]=13;
 rows.forEach((r,i)=>{let pos=start+i*record;buf[pos++]=32;fields.forEach((f,j)=>{buf.set(e.encode((r[j]??'').padEnd(f.size)),pos);pos+=f.size})});return buf.buffer;
}
test('precios en centavos sin coma flotante',()=>{assert.equal(priceCents('8595.00'),859500);assert.equal(priceCents('1234.56'),123456);assert.equal(priceCents('0'),null);assert.equal(priceCents('-1'),null);assert.equal(priceCents('1.999'),null);assert.equal(priceCents(''),null)});
test('filtra bodegas, sucursal 03 y salidas',()=>{const names=['EMPRESA','CODIGO','SERIE','SERIE2','SUCURSAL','PRECIO','ESTADO','RESTA_TIPO','ANULADO'];const f=names.map(name=>({name,size:12}));const result=parseSeries(dbf(f,[['01','LA1','00001','','01','5600','0','',''],['01','LA1','00002','','08','7800','0','',''],['01','LA1','00003','','03','7800','0','',''],['01','LA1','00004','','04','7800','0','FACTURA',''],['01','LA1','00005','','07','7800','0','','T']]));assert.equal(result.series.length,1);assert.equal(result.series[0].serial,'00001');assert.equal(result.meta.otras_ubicaciones,2);assert.equal(result.meta.con_salida_o_anulado,2);assert.equal(result.meta.fecha_dbf,'2026-12-28')});
test('el maestro rechaza códigos duplicados',()=>{assert.throws(()=>parseMaster(dbf([{name:'CODIGO',size:12},{name:'NOMBRE',size:30}],[['LA1','Lavadora'],['LA1','Lavadora 2']])),/duplicado/)});
test('rechaza encabezado inválido',()=>assert.throws(()=>parseSeries(new ArrayBuffer(10)),/no reconocido/));
