'use strict';
// Minimal local viewer for a private QEMU reverse RFB connection. No network
// listener survives the initial connection. Only pixel rectangles and input
// events traverse this path. Clipboard, file transfer and extensions are off.
const {deflateSync,crc32}=require('node:zlib');
function pngPart(name,payload){
 const block=Buffer.alloc(payload.length+12);block.writeUInt32BE(payload.length);block.write(name,4,4,'ascii');payload.copy(block,8);
 block.writeUInt32BE(crc32(block.subarray(4,-4))>>>0,block.length-4);return block;
}
function makePNG(w,h,rgb){
 const header=Buffer.alloc(13);header.writeUInt32BE(w,0);header.writeUInt32BE(h,4);header[8]=8;header[9]=2;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),pngPart('IHDR',header),pngPart('IDAT',deflateSync(rgb,{level:2})),pngPart('IEND',Buffer.alloc(0))]);
}
class Display{
 constructor(s){
   this.sock=s;this.data=Buffer.alloc(0);this.stage='version';this.w=0;this.h=0;this.rev=0;this.png='';this.ready=false;this.error='';
   this.buffer=Buffer.alloc(0);this.pressed=new Set();this.lastRefresh=0;
   s.on('data',bytes=>{
     try{
       if(this.data.length+bytes.length>32*1024*1024)throw Error('Frame too large');
       this.data=this.data.length?Buffer.concat([this.data,bytes]):bytes;
       while(this.consume()){}
     }catch(e){this.error=e.message;s.destroy()}
   });
   s.on('close',()=>{this.ready=false});
 }
 send(bytes){if(this.sock.writable)this.sock.write(bytes)}
 resize(w,h){
   if(!w||!h||w*h>4194304||w>4096||h>4096)throw Error('Unsupported VGA dimensions');
   this.w=w;this.h=h;this.buffer=Buffer.alloc(h*(w*3+1));this.needsFull=true;
 }
 request(full=false){
   if(!this.ready||this.waiting)return;
   const buf=Buffer.alloc(10);buf[0]=3;buf[1]=(full||this.needsFull)?0:1;this.needsFull=false;
   buf.writeUInt16BE(this.w,6);buf.writeUInt16BE(this.h,8);
   this.send(buf);this.waiting=true;this.lastRefresh=Date.now();
 }
 finish(){
   this.stage='updates';this.waiting=false;
   if(this.changed){this.rev++;this.png='';this.changed=false}
   if(this.needsFull)this.request(true);
 }
 nextRect(){if(--this.rectCount<=0)this.finish();else this.stage='rect'}
 consume(){
   const d=this.data;
   const take=(n,stage)=>{this.data=d.subarray(n);if(stage)this.stage=stage};
   switch(this.stage){
    case 'version':
     if(d.length<12)return false;
     if(!d.subarray(0,12).toString().startsWith('RFB 003.008'))throw Error('Unexpected VGA protocol');
     this.send(Buffer.from('RFB 003.008\n'));take(12,'auth');break;
    case 'auth':{
     if(!d.length||d.length<1+d[0])return false;
     if(!d[0]||!d.subarray(1,d[0]+1).includes(1))throw Error('Unexpected local display settings');
     this.send(Buffer.from([1]));take(d[0]+1,'result');break;
    }
    case 'result':
     if(d.length<4)return false;
     if(d.readUInt32BE()!==0)throw Error('QEMU display not available');
     this.send(Buffer.from([1]));take(4,'init');break;
    case 'init':{
     if(d.length<24)return false;
     const size=d.readUInt32BE(20);if(size>65536)throw Error('Invalid VGA name');
     if(d.length<24+size)return false;
     this.resize(d.readUInt16BE(0),d.readUInt16BE(2));
     this.send(Buffer.from([0,0,0,0,32,24,0,1,0,255,0,255,0,255,0,8,16,0,0,0]));
     const enc=Buffer.alloc(12);enc[0]=2;enc.writeUInt16BE(2,2);enc.writeInt32BE(0,4);enc.writeInt32BE(-223,8);this.send(enc);
     this.ready=true;take(24+size,'updates');this.request(true);break;
    }
    case 'updates':{
     if(d.length<1)return false;
     if(d[0]===0){
       if(d.length<4)return false;
       this.rectCount=d.readUInt16BE(2);take(4,'rect');if(!this.rectCount)this.finish();
     }else if(d[0]===2)take(1);
     else if(d[0]===3){
       if(d.length<8)return false;let size=d.readUInt32BE(4);if(size>1048576)throw Error('Unsupported data');
       if(d.length<8+size)return false;take(8+size);
     }else throw Error('Unknown RFB message '+d[0]);break;
    }
    case 'rect':{
     if(d.length<12)return false;
     const x=d.readUInt16BE(0),y=d.readUInt16BE(2),w=d.readUInt16BE(4),h=d.readUInt16BE(6),type=d.readInt32BE(8);
     take(12);
     if(type===-223){this.resize(w,h);this.nextRect();break}
     if(type!==0||x+w>this.w||y+h>this.h||!w||!h)throw Error('Unsupported RFB rectangle');
     this.block={x,y,w,h};this.stage='raw';break;
    }
    case 'raw':{
     const b=this.block,count=Math.min(b.h,Math.floor(d.length/(b.w*4)));if(!count)return false;
     let i=0;
     for(let line=0;line<count;line++){
       let j=(b.y+line)*(3*this.w+1)+1+3*b.x;
       for(let col=0;col<b.w;col++,i+=4){this.buffer[j++]=d[i];this.buffer[j++]=d[i+1];this.buffer[j++]=d[i+2]}
     }
     b.y+=count;b.h-=count;this.changed=true;take(i);if(!b.h)this.nextRect();break;
    }
    default:return false;
   }
   return this.data.length>0;
 }
 screen(rev){
   if(this.ready&&Date.now()-this.lastRefresh>=45)this.request();
   let data='';
   if(this.ready&&this.rev&&this.rev!==rev){
     if(!this.png)this.png=makePNG(this.w,this.h,this.buffer).toString('base64');
     data=this.png;
   }
   return {rev:this.rev,w:this.w,h:this.h,ready:this.ready,error:this.error,data};
 }
 input(events){
   if(!this.ready||!Array.isArray(events)||events.length>128)throw Error('VGA is not ready');
   for(const e of events){
     if(e.k==='release'){
       for(const key of this.pressed)this.input([{k:'key',key,down:false}]);
       this.input([{k:'pointer',mask:0,x:this.lastX||0,y:this.lastY||0}]);
     }else if(e.k==='key'&&Number.isInteger(e.key)&&e.key>0&&e.key<=0x110ffff){
       if(this.pressed.size>=128&&!this.pressed.has(e.key))continue;
       const b=Buffer.alloc(8);b[0]=4;b[1]=e.down===true?1:0;b.writeUInt32BE(e.key,4);this.send(b);
       if(e.down===true)this.pressed.add(e.key);else this.pressed.delete(e.key);
     }else if(e.k==='pointer'&&Number.isInteger(e.mask)&&Number.isInteger(e.x)&&Number.isInteger(e.y)){
       const b=Buffer.alloc(6);b[0]=5;b[1]=e.mask&31;
       this.lastX=Math.min(this.w-1,Math.max(0,e.x));this.lastY=Math.min(this.h-1,Math.max(0,e.y));
       b.writeUInt16BE(this.lastX,2);b.writeUInt16BE(this.lastY,4);this.send(b);
     }else throw Error('Unsupported display input');
   }
 }
}
module.exports={Display,makePNG};

