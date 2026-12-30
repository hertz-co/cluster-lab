const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
let pw;
try{pw=require('playwright')}catch{pw=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'))}
const base=path.resolve(__dirname,'..'),out=path.join(__dirname,'artifacts');
fs.mkdirSync(out,{recursive:true});
const url=require('node:url').pathToFileURL(path.join(base,'dist/index.html')).href;
async function browserMain(action,w=1440,h=900){
  const installed=['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(p=>fs.existsSync(p));
  const browser=await pw.chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||installed,args:['--disable-background-networking','--disable-component-update','--no-first-run','--lang=zh-CN']});
  try{
    const page=await browser.newPage({viewport:{width:w,height:h},locale:'zh-CN',acceptDownloads:true});
    const errors=[];
    page.setDefaultTimeout(6000);
    page.on('pageerror',e=>{errors.push(e.message);console.warn(e.stack)});
    page.on('console',m=>{if(m.type()!=='debug')console.log(m.text().slice(0,500))});
    const snap=async(name)=>{await page.waitForTimeout(270);await page.screenshot({path:path.join(out,name+'.png'),animations:'disabled'})};
    await action({page,snap,errors,url,out,browser});
    if(errors.length)throw Error(errors.join('\n'));
  }finally{await browser.close()}
}
module.exports={browserMain};
if(require.main===module)browserMain(async({page,snap})=>{
  if(process.argv[2]==='mesh'){
    const scripts=['geometry','machine'].map(x=>fs.readFileSync(path.join(base,'src',x+'.js'),'utf8')).join('\n');
    await page.setContent(`<style>body{margin:0;background:#f6f9fc}canvas{width:100vw;height:100vh}</style><canvas id="model"></canvas><script>${scripts}
    let t=performance.now();
    const n={parts:new Proxy({},{get:(_,key)=>!key.startsWith('ram')||[1,4,9,12,13,16,21,24].includes(+key.slice(3))}),sfp:[true,false],wires:{},ac:[false,false]};
    const g=makeMachine(n),el=document.querySelector('#model'),ctx=el.getContext('2d');el.width=innerWidth*2;el.height=innerHeight*2;
    console.log('mesh',g.f.length/4,'faces',Math.round(performance.now()-t),'ms');
    function draw(yaw,pitch){const start=performance.now();let p=projection(el.width,el.height,yaw,pitch,1,0,0);drawAssembly(ctx,g,p,el.width,el.height,false,-1);console.log('paint',Math.round(performance.now()-start),'ms')}
    draw(38,33);
    </script>`);
    await snap('mesh');await page.evaluate(()=>draw(-147,23));await snap('mesh-back');
    return;
  }
  await page.goto(url);await snap(process.argv[2]||'main');
},+process.argv[3]||1440,+process.argv[4]||900).catch(e=>{console.error(e);process.exitCode=1})
