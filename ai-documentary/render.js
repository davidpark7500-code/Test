// node render.js WORKDIR still OUTDIR | node render.js WORKDIR video OUT.mp4 START_FRAME END_FRAME
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),http=require('http'),{spawn}=require('child_process');
const [,,W,mode,out,a,b]=process.argv,FPS=24;
(async()=>{const srv=http.createServer((q,r)=>{const u=q.url.split('?')[0],f=u=='/'?path.join(__dirname,'render.html'):path.join(W,u);fs.readFile(f,(e,d)=>{r.writeHead(e?404:200);r.end(e?'':d)})}).listen(0);
const br=await chromium.launch(),p=await br.newPage();p.on('pageerror',e=>{console.error('PAGE',e.message);process.exitCode=1});await p.goto(`http://localhost:${srv.address().port}/`);const total=await p.evaluate(()=>init());
if(mode=='still'){fs.mkdirSync(out,{recursive:true});const T=JSON.parse(fs.readFileSync(W+'/timeline.json'));let i=0;for(const s of T.shots){const j=i++;if(a&&!a.split(',').includes(s.t)&&!a.split(',').includes(s.seg))continue;for(const q of (b||'0.8').split(','))fs.writeFileSync(`${out}/${String(j).padStart(3,0)}_${s.seg}_${s.t}_${q}.jpg`,Buffer.from(await p.evaluate(t=>frame(t,.85),s.t0+s.D*q),'base64'))}}
else{const ff=spawn('ffmpeg',['-v','error','-y','-f','image2pipe','-c:v','mjpeg','-r',FPS,'-i','-','-vf','scale=in_range=full:out_range=tv,format=yuv420p','-c:v','libx264','-threads','1','-preset','veryfast','-crf','17','-g','48',out],{stdio:['pipe','inherit','inherit']});
let d,last=-1;for(let f=+a;f<+b;f++){const k=Math.floor(f/2);if(k!=last){d=Buffer.from(await p.evaluate(t=>frame(t),k/12),'base64');last=k}/* drawn on twos */if(!ff.stdin.write(d))await new Promise(r=>ff.stdin.once('drain',r))}ff.stdin.end();await new Promise(r=>ff.on('close',r))}
await br.close();srv.close()})();
