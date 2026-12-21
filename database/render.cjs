// Local Mermaid sources only; no application access or remote rendering service.
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const crypto=require('node:crypto');
let chromium; try { ({chromium}=require('playwright')); } catch { ({chromium}=require('../../.cache/npm/_npx/e8e34d7a33c5edf0/node_modules/playwright')); }
const root=path.resolve(__dirname,'../..');
const interim=process.argv.includes('--interim');
const out=path.resolve(__dirname,'../docs/database');
let dist; try { dist=path.dirname(require.resolve('mermaid')); } catch { dist=path.join(root,'.cache/erd/node_modules/mermaid/dist'); }
const review=path.join(root,'artifacts/browser/database-design',interim?'interim':'');
const model=JSON.parse(fs.readFileSync(path.join(out,'model.json'),'utf8'));
const server=http.createServer((req,res)=>{
  if(req.url==='/') {res.setHeader('Content-Type','text/html');res.end('<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:20px;background:white"></body></html>');return;}
  const target=path.resolve(dist,'.'+decodeURIComponent(req.url.split('?')[0]));
  if(!target.startsWith(dist+path.sep)||!fs.existsSync(target)||!fs.statSync(target).isFile()){res.writeHead(404);res.end();return;}
  res.setHeader('Content-Type',target.endsWith('.mjs')||target.endsWith('.js')?'text/javascript':'application/octet-stream');
  fs.createReadStream(target).pipe(res);
});
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  let browser;
  try {
    fs.mkdirSync(review,{recursive:true});
    browser=await chromium.launch({channel:'msedge',headless:true});
    const context=await browser.newContext({viewport:{width:1600,height:1000}});
    await context.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
    const page=await context.newPage();
    await page.goto(origin);
    await page.evaluate(async()=>{
      window.mermaid=(await import('/mermaid.esm.min.mjs')).default;
      window.mermaid.initialize({startOnLoad:false,securityLevel:'strict',maxEdges:1000,maxTextSize:200000,theme:'base',themeVariables:{fontFamily:'Arial',fontSize:'16px',primaryColor:'#f2f5fc',primaryBorderColor:'#506581',primaryTextColor:'#142d4e',lineColor:'#506581'},er:{useMaxWidth:false,diagramPadding:30,minEntityWidth:180,entityPadding:14}});
    });
    const results=[];
    for(const d of model.diagrams){
      const source=fs.readFileSync(path.join(out,d.mermaid),'utf8');
      const result=await page.evaluate(async({source,id})=>{
        await window.mermaid.parse(source);
        const {svg}=await window.mermaid.render(id,source);
        document.body.innerHTML=svg;
        await document.fonts.ready;
        const el=document.querySelector('svg');
        const box=el.getBoundingClientRect();
        const invalid=[...el.querySelectorAll('text')].filter(t=>{const b=t.getBoundingClientRect();return b.width&&b.height&&(b.left<box.left-2||b.top<box.top-2||b.right>box.right+2||b.bottom>box.bottom+2);}).length;
        return {svg:el.outerHTML,width:box.width,height:box.height,textOutsideCanvas:invalid,textCount:el.querySelectorAll('text').length};
      },{source,id:'erd'+d.name.replaceAll('-','')});
      fs.writeFileSync(path.join(out,d.svg),result.svg+'\n');
      // shortcut: overview screenshots are scaled; use vector SVG or domain crops for field-level review.
      const scale=Math.min(1,2400/result.width,2400/result.height);
      await page.evaluate(scale=>{const el=document.querySelector('svg');el.style.width=el.viewBox.baseVal.width*scale+'px';el.style.height=el.viewBox.baseVal.height*scale+'px';},scale);
      await page.screenshot({path:path.join(review,d.name+'.png'),fullPage:true});
      const {svg,...metrics}=result;
      results.push({name:d.name,...metrics,sha256:crypto.createHash('sha256').update(result.svg+'\n').digest('hex')});
      console.log(d.name,Math.round(result.width)+'x'+Math.round(result.height));
    }
    fs.writeFileSync(path.join(out,'render-validation.json'),JSON.stringify({status:results.some(r=>r.textOutsideCanvas)?'failed':'passed',engine:'Mermaid 11.12.2 / Edge / Playwright',remoteRequestsAllowed:false,diagrams:results},null,2)+'\n');
    if(results.some(r=>r.textOutsideCanvas))throw Error('Text outside SVG canvas');
  } finally {if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{console.error(e);process.exitCode=1;});
