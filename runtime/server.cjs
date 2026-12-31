'use strict';
// Companion server. Only the packaged page at the exact loopback origin may
// access this process. No shell API, file browser, uploads or port forwarding.
const {Rack}=require('./machine.cjs');
const http=require('node:http'),crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path');
const {execFile}=require('node:child_process');
const html=path.resolve(__dirname,'..','dist','index.html');
async function openLab({port=47821,test=false}={}){
  const key=crypto.randomBytes(32).toString('hex');
  const rack=new Rack(test);
  if(!rack.available())throw Error('运行环境不完整。双击「启动 Ubuntu 实验室.cmd」完成准备，或运行 node runtime/setup.cjs --check 查看缺少的组件。');
  let host,origin,stopping=false;
  const server=http.createServer({maxHeaderSize:8192,requestTimeout:8000},async(req,res)=>{
    const send=(code,x)=>{if(!res.writableEnded){res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(x))}};
    res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Frame-Options','DENY');res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Cross-Origin-Resource-Policy','same-origin');
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data: blob:; connect-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'none'");
    if(stopping||req.headers.host!==host||req.socket.remoteAddress!=='127.0.0.1')return send(403,{error:'Local access only'});
    try{
      if(req.method==='GET'&&['/','/index.html','/?ubuntu'].includes(req.url)){
        const page=fs.readFileSync(html,'utf8').replace('<head>','<head><meta name="clusterlab-serial" content="'+key+'">');
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(page);
      }
      if(req.method!=='POST'||req.url!=='/__lab')return send(404,{error:'Unknown resource'});
      if(req.headers.origin!==origin||req.headers['x-cluster-lab']!==key||req.headers['content-type']!=='application/json')return send(403,{error:'页面已过期，请刷新本地页面。'});
      const len=Number(req.headers['content-length']);
      if(!Number.isSafeInteger(len)||len<1||len>32000)return send(413,{error:'请求过长。'});
      let text='';req.setEncoding('utf8');
      for await(const chunk of req){text+=chunk;if(text.length>32000)throw Error('请求过长。')}
      const body=JSON.parse(text);
      if(!body||typeof body!=='object')throw Error('请求格式错误。');
      const {op,id}=body;
      // Delayed input and confirmations must never cross a stop/start boundary.
      if(['input','events','stop','eject'].includes(op)&&(!body.nonce||body.nonce!==rack.nodes.get(id)?.nonce)){
        return send(409,{error:'虚拟机会话已变更，已取消上一会话的操作。'});
      }
      switch(op){
        case 'network':rack.update(body.ports,body.wan);break;
        case 'start':await rack.start(id,body.mode);break;
        case 'screen':return send(200,rack.display(id,body.rev));
        case 'events':rack.event(id,body.events);break;
        case 'eject':rack.eject(id);break;
        case 'stop':rack.stop(id,body.force===true);break;
        case 'input':{
          if(typeof body.data!=='string'||!/^[A-Za-z0-9+/]*={0,2}$/.test(body.data))throw Error('无效串口数据。');
          rack.input(id,Buffer.from(body.data,'base64'));break;
        }
        case 'poll':return send(200,rack.status(id,body.pos,body.nonce));
        default:return send(400,{error:'未知操作。'});
      }
      send(200,{ok:true});
    }catch(e){send(400,{error:String(e.message).slice(0,1500)})}
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve)});
  host='127.0.0.1:'+server.address().port;origin='http://'+host;
  async function close(){
    if(stopping)return;
    stopping=true;server.close();server.closeIdleConnections();
    await rack.shutdown();server.closeAllConnections();
  }
  return {origin,close,rack};
}
module.exports={openLab};
if(require.main===module)openLab().then(({origin,close})=>{
  console.log('\nClusterLab  |  Ubuntu 24.04 LTS / Ubuntu Server USB\n\n  '+origin+'/?ubuntu\n\nKeep this window open. Shut down each guest with sudo poweroff.\nIf the browser does not open, copy the local URL above.\nPress Ctrl+C to stop the local lab.\n');
  const quit=async()=>{console.log('Shutting down Ubuntu guests. Please wait...');await close()};
  process.once('SIGINT',quit);process.once('SIGTERM',quit);process.once('SIGHUP',quit);
  if(process.platform==='win32'&&process.argv.includes('--open'))execFile('explorer.exe',[origin+'/?ubuntu'],{windowsHide:true},()=>{});
}).catch(e=>{console.error(e.code==='EADDRINUSE'?'Port 47821 is busy. Use the running ClusterLab window or close it first.':e.message);process.exitCode=1});

