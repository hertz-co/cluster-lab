// The browser bundle uses this narrow, synchronous gzip interface.
import {Gunzip,gzipSync as compress} from 'fflate';
import {Buffer} from 'buffer/';
export const constants={Z_DEFAULT_COMPRESSION:-1,Z_BEST_COMPRESSION:9,Z_BEST_SPEED:1,Z_NO_COMPRESSION:0};
export function gzipSync(bytes,opts={}){
  return Buffer.from(compress(bytes,{level:opts.level>=0?opts.level:6,mtime:0}));
}
export function gunzipSync(bytes,opts={}){
  const chunks=[];let total=0;const limit=Math.min(8*1024*1024,opts.maxOutputLength||Infinity);
  const inflate=new Gunzip(chunk=>{total+=chunk.length;if(total>limit)throw new RangeError('gzip output exceeds limit');chunks.push(chunk)});
  for(let off=0;off<bytes.length;off+=1024)inflate.push(bytes.subarray(off,off+1024),off+1024>=bytes.length);
  return Buffer.concat(chunks);
}

