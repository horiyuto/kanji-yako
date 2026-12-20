// Minimal Chrome DevTools Protocol driver so the browser tests need no packages.
import {spawn} from "node:child_process";
import {existsSync, mkdtempSync, rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";

const candidates = [
  process.env.CHROME_PATH,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser"
];

export const browserPath = candidates.find(path => path && existsSync(path));

export async function launch(){
  if(!browserPath)throw new Error("Chrome または Edge が見つかりません。CHROME_PATH を指定してください。");
  const profile = mkdtempSync(join(tmpdir(), "kanji-yako-"));
  const child = spawn(browserPath, [
    "--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`,
    "--no-first-run", "--no-default-browser-check", "--mute-audio", "about:blank"
  ], {stdio:["ignore","ignore","pipe"]});
  const url = await new Promise((resolve, reject) => {
    let log = "";
    child.stderr.on("data", chunk => {
      log += chunk;
      const found = log.match(/DevTools listening on (ws:\/\/\S+)/);
      if(found)resolve(found[1]);
    });
    child.once("exit", code => reject(new Error(`ブラウザが終了しました (${code})\n${log}`)));
  });
  const socket = new WebSocket(url);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  let nextId = 0;
  const pending = new Map();
  socket.onmessage = ({data}) => {
    const message = JSON.parse(data);
    const waiter = pending.get(message.id);
    if(!waiter)return;
    pending.delete(message.id);
    if(message.error)waiter.reject(new Error(`${waiter.method}: ${message.error.message}`));
    else waiter.resolve(message.result);
  };
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, {resolve, reject, method});
    socket.send(JSON.stringify({id, method, params, sessionId}));
  });

  async function newPage(fileUrl, {mobile = false, userAgent} = {}){
    const {targetId} = await send("Target.createTarget", {url:"about:blank"});
    const {sessionId} = await send("Target.attachToTarget", {targetId, flatten:true});
    const call = (method, params) => send(method, params, sessionId);
    await call("Page.enable");
    await call("Runtime.enable");
    // Count every time the answer field loses focus; phone keyboards reset then.
    await call("Page.addScriptToEvaluateOnNewDocument", {source:`
      window.__blurs = 0;
      document.addEventListener("focusout", e => { if(e.target.id === "answer") window.__blurs++ }, true);
    `});
    if(userAgent)await call("Emulation.setUserAgentOverride", {userAgent});
    if(mobile){
      await call("Emulation.setDeviceMetricsOverride", {width:390, height:844, deviceScaleFactor:2, mobile:true});
      await call("Emulation.setTouchEmulationEnabled", {enabled:true, maxTouchPoints:5});
    }
    await call("Page.navigate", {url:fileUrl});
    const page = {
      call,
      async evaluate(expression){
        const {result, exceptionDetails} = await call("Runtime.evaluate", {expression, returnByValue:true, awaitPromise:true});
        if(exceptionDetails)throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
        return result.value;
      },
      async waitFor(expression, timeout = 5000){
        const end = Date.now() + timeout;
        while(Date.now() < end){
          if(await page.evaluate(expression))return;
          await new Promise(resolve => setTimeout(resolve, 25));
        }
        throw new Error(`待機がタイムアウトしました: ${expression}`);
      },
      async tap(selector){
        const box = await page.evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
        if(mobile){
          await call("Input.dispatchTouchEvent", {type:"touchStart", touchPoints:[box]});
          await call("Input.dispatchTouchEvent", {type:"touchEnd", touchPoints:[]});
        }else{
          for(const type of ["mousePressed","mouseReleased"]){
            await call("Input.dispatchMouseEvent", {type, ...box, button:"left", clickCount:1});
          }
        }
      },
      async enter(){
        const init = {key:"Enter", code:"Enter", windowsVirtualKeyCode:13, nativeVirtualKeyCode:13};
        await call("Input.dispatchKeyEvent", {type:"rawKeyDown", ...init});
        await call("Input.dispatchKeyEvent", {type:"char", ...init, text:"\r"});
        await call("Input.dispatchKeyEvent", {type:"keyUp", ...init});
      },
      async screenshot(){
        const {data} = await call("Page.captureScreenshot", {format:"png"});
        return Buffer.from(data, "base64");
      }
    };
    await page.waitFor("document.readyState==='complete'");
    return page;
  }

  async function close(){
    try { await send("Browser.close") } catch {}
    socket.close();
    if(child.exitCode === null)await new Promise(resolve => child.once("exit", resolve));
    rmSync(profile, {recursive:true, force:true, maxRetries:5, retryDelay:200});
  }

  return {newPage, close};
}

// Models a phone keyboard: it keeps its own copy of the text being composed and
// forgets it only when the text is committed or the field loses focus. A script
// rewriting the field's value does not reset it.
export function keyboard(page){
  let marked = "";
  let blurs = 0;
  async function sync(){
    const seen = await page.evaluate("window.__blurs");
    if(seen !== blurs){
      blurs = seen;
      marked = "";
    }
  }
  return {
    async compose(text){
      await sync();
      for(const ch of text){
        marked += ch;
        await page.call("Input.imeSetComposition", {text:marked, selectionStart:marked.length, selectionEnd:marked.length});
      }
    },
    async commit(){
      await sync();
      if(marked)await page.call("Input.insertText", {text:marked});
      marked = "";
    }
  };
}
