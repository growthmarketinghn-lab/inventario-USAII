import {parseFiles} from './dbf';
self.onmessage=async(e:MessageEvent<{series:ArrayBuffer,master?:ArrayBuffer}>)=>{
 try{const result=await parseFiles(e.data.series,e.data.master);self.postMessage({ok:true,result})}
 catch(err){self.postMessage({ok:false,error:err instanceof Error?err.message:String(err)})}
};
