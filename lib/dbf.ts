export const STORES:Record<string,string>={'01':'Guamilito','02':'El Benque','04':'El Progreso','05':'Terminal','06':'Puerto Cortés','07':'Calpules'};
export type SeriesRow={row_no:number;company:string;code:string;serial:string;serial2:string;store_code:string;price_cents:number|null;source_state:string;source_exit:string;source_annul:string}
export type MasterRow={row_no:number;code:string;name:string};
export type Metadata={leidos:number;otras_ubicaciones:number;con_salida_o_anulado:number;fecha_dbf:string;fecha_maestro?:string;eliminados_dbf:number}
export type ParseResult={series:SeriesRow[];master:MasterRow[];meta:Metadata;digest:string;masterDigest:string|null}
const decoder = (cp:number) => new TextDecoder(cp===0x01?'ibm437':cp===0x02?'ibm850':'windows-1252');
function trim(s:string){return s.replace(/^[\s\0]+|[\s\0]+$/g,'')}
function header(input:ArrayBuffer){
 const b=new Uint8Array(input),v=new DataView(input);
 if(b.length<33||![0x03,0x30,0x31,0x32,0x83,0xf5].includes(b[0]))throw Error('Archivo DBF no reconocido.');
 const count=v.getUint32(4,true),start=v.getUint16(8,true),size=v.getUint16(10,true);
 if(count<1||start<33||size<2||start+size*count>b.length)throw Error('Archivo vacío, truncado o inválido.');
 if(count>2_000_000)throw Error('El DBF supera el máximo de dos millones de registros.');
 const fields=new Map<string,{offset:number,length:number}>();
 const ascii=new TextDecoder('ascii');let offset=1,pos=32;
 while(pos<start&&b[pos]!==13){
  if(pos+32>start)throw Error('Encabezado DBF incorrecto.');
  const name=ascii.decode(b.subarray(pos,pos+11)).split('\0')[0].toUpperCase(),length=b[pos+16];
  if(!name||!length)throw Error('Campo DBF inválido.');
  fields.set(name,{offset,length});offset+=length;pos+=32;
 }
 if(b[pos]!==13||offset!==size)throw Error('Longitud del registro DBF inconsistente.');
 let date='';if(b[2]>=1&&b[2]<=12&&b[3]>=1&&b[3]<=31)date=`${(b[1]<70?2000+b[1]:1900+b[1])}-${String(b[2]).padStart(2,'0')}-${String(b[3]).padStart(2,'0')}`;
 // El archivo proporcionado por USA II utiliza CP1252. Rechazar otros códigos
 // desconocidos evita alterar nombres o números de serie silenciosamente.
 if(![0x03,0x57,0x00].includes(b[29]))throw Error('Página de códigos DBF no admitida: '+b[29]+'. Solicita exportación CP1252.');
 return {b,count,start,size,fields,date,decode:decoder(b[29])}
}
function iterate(input:ArrayBuffer,required:string[],visit:(r:Record<string,string>,row:number)=>void){
 const h=header(input),f=required.map(k=>{const field=h.fields.get(k);if(!field)throw Error('Falta campo '+k);return {k,...field}});
 let read=0,deleted=0;
 for(let row=0;row<h.count;row++){const start=h.start+row*h.size,flag=h.b[start];if(flag===42){deleted++;continue}if(flag!==32)throw Error('Marca de registro inválida en fila '+(row+1));read++;
 const obj:Record<string,string>={};for(const {k,offset,length} of f)obj[k]=trim(h.decode.decode(h.b.subarray(start+offset,start+offset+length)));visit(obj,row+1)}
 return {read,deleted,date:h.date}
}
export function priceCents(s:string):number|null{
 if(!/^\d{1,10}(\.\d{0,2})?$/.test(s))return null;
 const [a,b='']=s.split('.');const cents=Number(a)*100+Number(b.padEnd(2,'0'));
 return Number.isSafeInteger(cents)&&cents>0&&cents<=9999999999?cents:null
}
export function parseSeries(input:ArrayBuffer){
 const series:SeriesRow[]=[];let other=0,exits=0;
 const info=iterate(input,['EMPRESA','CODIGO','SERIE','SERIE2','SUCURSAL','PRECIO','ESTADO','RESTA_TIPO','ANULADO'],(r,row_no)=>{
  const store=r.SUCURSAL.padStart(2,'0');
  if(!(store in STORES)){other++;return}
  if(r.RESTA_TIPO||['T','Y','1'].includes(r.ANULADO.toUpperCase())){exits++;return}
  series.push({row_no,company:r.EMPRESA.toUpperCase(),code:r.CODIGO.toUpperCase(),serial:r.SERIE.toUpperCase(),serial2:r.SERIE2,store_code:store,price_cents:priceCents(r.PRECIO),source_state:r.ESTADO,source_exit:r.RESTA_TIPO,source_annul:r.ANULADO})
 });
 if(!series.length)throw Error('El archivo no contiene candidatos de las sucursales habilitadas.');
 return {series,meta:{leidos:info.read,otras_ubicaciones:other,con_salida_o_anulado:exits,fecha_dbf:info.date,eliminados_dbf:info.deleted}}
}
export function parseMaster(input:ArrayBuffer){
 const master:MasterRow[]=[];const seen=new Set<string>();
 const info=iterate(input,['CODIGO','NOMBRE'],(r,row_no)=>{const code=r.CODIGO.toUpperCase();if(!code)return;if(seen.has(code))throw Error('Código duplicado en maestro: '+code);seen.add(code);master.push({row_no,code,name:r.NOMBRE})});
 if(!master.length)throw Error('El catálogo maestro no contiene modelos.');
 return {master,date:info.date};
}
export async function digest(input:ArrayBuffer){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',input))].map(i=>i.toString(16).padStart(2,'0')).join('')}
export async function parseFiles(series: ArrayBuffer,master?:ArrayBuffer):Promise<ParseResult>{
 const s=parseSeries(series),m=master?parseMaster(master):null;
 return {series:s.series,master:m?.master||[],meta:{...s.meta,...(m?{fecha_maestro:m.date}:{})},digest:await digest(series),masterDigest:master?await digest(master):null}
}
