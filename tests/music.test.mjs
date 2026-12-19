import {test, before, after} from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {launch, keyboard} from "./browser.mjs";

const types={html:"text/html; charset=utf-8", js:"text/javascript", mp3:"audio/mpeg"};
const server=createServer(async (req,res)=>{
  const path=new URL(req.url,"http://localhost").pathname;
  if(!/^\/[\w-]+\.(html|js|mp3)$/.test(path))return res.writeHead(404).end();
  try {
    const bytes=await readFile(new URL(".."+path,import.meta.url));
    res.writeHead(200,{"Content-Type":types[path.split(".").pop()]}).end(bytes);
  }catch(error){
    res.writeHead(error.code==="ENOENT"?404:500).end();
  }
});
let browser;
before(async ()=>{
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  browser=await launch();
});
after(async ()=>{
  server.close();
  await browser?.close();
});

async function open(){
  const page=await browser.newPage(`http://127.0.0.1:${server.address().port}/index.html`,{mobile:true});
  await page.evaluate(`{
    window.loops=[];
    const connect=AudioBufferSourceNode.prototype.connect;
    AudioBufferSourceNode.prototype.connect=function(output){
      if(this.loop){
        const meter=this.context.createAnalyser();
        output.connect(meter);
        const entry={meter,ended:false};
        loops.push(entry);
        this.addEventListener("ended",()=>{entry.ended=true});
      }
      return connect.apply(this,arguments);
    };
    window.audible=()=>loops.filter(({meter,ended})=>{
      const pcm=new Float32Array(meter.fftSize);
      meter.getFloatTimeDomainData(pcm);
      return !ended && pcm.some(sample=>Math.abs(sample)>.001);
    }).length;
  }`);
  return page;
}

test("回答・駅の切替で曲が途切れず、消音・休憩・復習のあとも一曲だけ流れる",async ()=>{
  const page=await open(), kb=keyboard(page);
  await page.tap("#start");
  await page.waitFor("audible()===1");
  for(let i=1;i<=3;i++){
    await kb.compose(await page.evaluate("current().readings[0]"));
    await page.tap("#form button");
    await page.waitFor(`phase==='asking' && index===${i}`);
  }
  assert.deepEqual(await page.evaluate("[loops.length,audible(),document.activeElement.id]"),[1,1,"answer"]);
  await page.tap("#audio");
  await page.waitFor("loops[0].ended");
  await page.tap("#audio");
  await page.waitFor("audible()===1");
  await page.tap("#pause");
  await page.waitFor("loops[1].ended");
  await page.tap("#resume");
  await page.waitFor("audible()===1");
  for(let i=0;i<3;i++){
    await page.tap("#skip");
    await page.waitFor("phase==='feedback'");
    await page.evaluate("deadline=performance.now()");
    await page.waitFor("phase!=='feedback'");
  }
  await page.waitFor("phase==='result' && loops.every(entry=>entry.ended)");
  await page.tap("#retry");
  await page.waitFor("audible()===1");
  assert.deepEqual(await page.evaluate("[training,reviewMode,loops.length,document.activeElement.id]"),[true,true,4,"answer"]);
  await page.tap("#pause");
  await page.tap("#quit");
  await page.waitFor("phase==='home' && loops.every(entry=>entry.ended)");
});

test("読込中に休憩しても勝手に鳴らず、読込失敗後も練習できる",async ()=>{
  const page=await open();
  await page.evaluate(`{
    const request=fetch;
    window.fetch=url=>new Promise(resolve=>{window.release=()=>resolve(request(url))});
    const decode=AudioContext.prototype.decodeAudioData;
    AudioContext.prototype.decodeAudioData=async function(bytes){
      const buffer=await decode.call(this,bytes);
      window.decoded=true;
      return buffer;
    };
  }`);
  await page.tap("#practice");
  await page.tap("#pause");
  await page.evaluate("release()");
  await page.waitFor("window.decoded");
  assert.equal(await page.evaluate("loops.length"),0);
  await page.tap("#resume");
  await page.waitFor("audible()===1");
  await page.tap("#pause");
  await page.tap("#quit");

  const offline=await open();
  await offline.evaluate("window.fetch=async ()=>new Response(null,{status:404})");
  await offline.tap("#practice");
  await keyboard(offline).compose(await offline.evaluate("current().readings[0]"));
  await offline.tap("#form button");
  await offline.waitFor("phase==='asking' && index===1");
  assert.deepEqual(await offline.evaluate("[historyLog[0].ok,training,loops.length,document.activeElement.id]"),[true,true,0,"answer"]);
});
