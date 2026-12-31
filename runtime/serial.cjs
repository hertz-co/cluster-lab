'use strict';

// Absolute byte cursors survive wrapping. Appending a small tty packet must not
// copy the entire scrollback, and a poll needs at most one page of output.
class SerialHistory{
  constructor(capacity=480*1024){
    this.capacity=capacity;this.total=0;this.buffer=null;
  }
  get offset(){return Math.max(0,this.total-this.capacity)}
  append(bytes){
    if(!bytes.length)return;
    this.buffer??=Buffer.alloc(this.capacity);
    this.total+=bytes.length;
    const length=Math.min(this.capacity,bytes.length);
    const start=(this.total-length)%this.capacity;
    const first=Math.min(length,this.capacity-start);
    bytes.copy(this.buffer,start,bytes.length-length,bytes.length-length+first);
    if(first<length)bytes.copy(this.buffer,0,bytes.length-length+first);
  }
  read(pos=0,limit=65536){
    const start=Number.isSafeInteger(pos)&&pos>=this.offset&&pos<=this.total?pos:this.offset;
    const length=Math.min(this.total-start,limit),index=start%this.capacity;
    let bytes;
    if(!length)bytes=Buffer.alloc(0);
    else if(index+length<=this.capacity)bytes=this.buffer.subarray(index,index+length);
    else bytes=Buffer.concat([this.buffer.subarray(index),this.buffer.subarray(0,index+length-this.capacity)]);
    return {bytes,pos:start+length,more:start+length<this.total,dropped:pos<this.offset};
  }
}
module.exports={SerialHistory};
