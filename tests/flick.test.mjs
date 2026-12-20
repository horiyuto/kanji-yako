import {test, before, after} from "node:test";
import assert from "node:assert/strict";
import {launch} from "./browser.mjs";

const url = new URL("../index.html", import.meta.url).href;
const userAgent = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1";
let browser;
before(async () => { browser = await launch() });
after(async () => { await browser?.close() });

async function start(button = "#start", difficulty){
  const page = await browser.newPage(url, {mobile:true, userAgent});
  await page.evaluate(`window.focusCount=0; input.addEventListener("focus",()=>focusCount++)`);
  if(difficulty)await page.tap(difficulty);
  await page.tap(button);
  await page.waitFor("phase==='asking' && !byId('keypad').hidden");
  return page;
}

const directions = [[0,0],[-26,0],[0,-26],[26,0],[0,26]];
const keys = {};
for(const row of ["あいうえお","かきくけこ","さしすせそ","たちつてと","なにぬねの","はひふへほ","まみむめも","や ゆ よ","らりるれろ","わをんー"]){
  [...row].forEach((letter,i) => { if(letter!==" ")keys[letter]=[row[0],i,0] });
}
for(const row of ["あぁ","いぃ","うぅ","えぇ","おぉ","やゃ","ゆゅ","よょ","つっづ","はばぱ","ひびぴ","ふぶぷ","へべぺ","ほぼぽ"]){
  [...row].forEach((letter,i) => { keys[letter]=[...keys[row[0]].slice(0,2),i] });
}
for(const letter of "がぎぐげござじずぜぞだぢでど"){
  const base = letter.normalize("NFD")[0];
  keys[letter]=[...keys[base].slice(0,2),1];
}
const displayed = page => page.evaluate("byId('reading').textContent");
const reading = (page, offset=0) => page.evaluate(`deck[index+${offset}].readings[0]`);
async function type(page,text){
  for(const letter of text){
    const [base,dir,count] = keys[letter];
    const selector = `[data-kana^="${base}"]`;
    if(dir===0)await page.tap(selector);
    else{
      const {x,y} = await page.evaluate(`(()=>{
        const r=document.querySelector('${selector}').getBoundingClientRect();
        return {x:r.x+r.width/2,y:r.y+r.height/2};
      })()`);
      const [dx,dy] = directions[dir];
      await page.call("Input.dispatchTouchEvent", {type:"touchStart",touchPoints:[{x,y}]});
      await page.call("Input.dispatchTouchEvent", {type:"touchMove",touchPoints:[{x:x+dx,y:y+dy}]});
      await page.call("Input.dispatchTouchEvent", {type:"touchEnd",touchPoints:[]});
    }
    for(let i=0;i<count;i++)await page.tap("#modify");
  }
}

test("iPhone: ふつうで連続正解し、駅をまたいでも演出中の一文字目が残る", async () => {
  const page = await start();
  assert.equal(await page.evaluate("byId('time').textContent"), "35 秒");
  assert.deepEqual(await page.evaluate("deck.map(q=>normalQuestions.findIndex(pool=>pool.includes(q)))"),
    [0,0,0,1,1,1,2,2,2,3,3,3,4,4,4]);
  const top = await page.evaluate("byId('keypad').getBoundingClientRect().top");
  for(let i=0;i<4;i++){
    const answer = await reading(page);
    await type(page,answer.slice(i?1:0));
    assert.equal(await displayed(page), answer);
    await page.tap("#decide");
    assert.equal(await displayed(page), "");
    if(i===2)assert.match(await page.evaluate("byId('category').textContent"), /3問連続正解/);
    const first = (await reading(page,1))[0];
    await type(page,first);
    assert.equal(await page.evaluate("phase"), "feedback");
    await page.tap("#decide");
    await page.waitFor(`phase==='asking' && index===${i+1}`);
    assert.equal(await displayed(page), first);
    assert.equal(await page.evaluate("byId('keypad').getBoundingClientRect().top"), top);
  }
  assert.deepEqual(await page.evaluate("[focusCount,historyLog.filter(h=>h.ok).length]"), [0,4]);
});

test("ふつうの最高記録は旧通常と旧かんたんの記録を上書きしない", async () => {
  const page = await start("#start","#normal");
  const previous = await page.evaluate(`['yako.best.v2','yako.best.easy.v1'].map(k=>localStorage.getItem(k))`);
  await type(page,await reading(page));
  await page.tap("#decide");
  await page.waitFor("index===1 && phase==='asking'");
  for(let i=0;i<3;i++){
    await page.tap("#skip");
    await page.evaluate("deadline=performance.now()");
    await page.waitFor("phase!=='feedback'");
  }
  assert.equal(await page.evaluate("byId('resultCourse').textContent"), "ふつう");
  assert.equal(await page.evaluate("localStorage.getItem('yako.best.normal.v1')"),String(await page.evaluate("score")));
  assert.deepEqual(await page.evaluate(`['yako.best.v2','yako.best.easy.v1'].map(k=>localStorage.getItem(k))`), previous);
  await page.tap("#again");
  assert.equal(await page.evaluate("normalQuestions[0].includes(current())"),true);
});

test("iPhone: 全出題文字、連打・小文字・濁点・削除、端末キーとの切替", async () => {
  const page = await start("#practice");
  const letters = await page.evaluate("[...new Set([...questions,...normalQuestions,...easyQuestions].flatMap(pool=>pool.flatMap(q=>q.readings)).join(''))].join('')");
  for(let i=0;i<letters.length;i+=20){
    const chunk = letters.slice(i,i+20);
    await type(page,chunk);
    assert.equal(await displayed(page), chunk);
    await page.tap("#decide");
    assert.equal(await displayed(page), "");
  }
  await type(page,"ああっぱづぃ");
  await page.tap("#erase");
  await page.tap("[data-kana=ん]");
  await page.tap("[data-kana=ー]");
  assert.equal(await displayed(page), "ああっぱづんー");
  assert.equal(await page.evaluate("focusCount"), 0);
  await page.tap("#mode");
  assert.deepEqual(await page.evaluate("[input.value,document.activeElement.id,byId('keypad').hidden]"), ["ああっぱづんー","answer",true]);
  await page.tap("#mode");
  assert.equal(await displayed(page), "ああっぱづんー");
  await page.tap("#decide");
  await type(page,await reading(page));
  await page.tap("#decide");
  assert.deepEqual(await page.evaluate("[training,historyLog[0].ok,historyLog[0].missedAttempt]"), [true,true,true]);
});

test("iPhone: 時間切れ・パス後も続けて入力し、再挑戦では空欄から始まる", async () => {
  const page = await start();
  await type(page,"あ");
  await page.evaluate("deadline=performance.now()");
  await page.waitFor("phase==='feedback'");
  assert.equal(await displayed(page), "");
  await type(page,"き");
  await page.waitFor("index===1 && phase==='asking'");
  assert.equal(await displayed(page), "き");
  for(let i=0;i<2;i++){
    await page.tap("#skip");
    assert.equal(await displayed(page), "");
    await type(page,"ゆ");
    await page.waitFor("phase!=='feedback'");
  }
  await page.tap("#again");
  await page.waitFor("index===0 && phase==='asking'");
  assert.equal(await displayed(page), "");
  await type(page,await reading(page));
  await page.tap("#decide");
  assert.deepEqual(await page.evaluate("[focusCount,historyLog[0].ok]"), [0,true]);
});

test("かんたん: ヒントのあとも時間を引かず、15問の記録・練習をむずかしいと分ける", async () => {
  const page = await start("#start", "#easy");
  assert.equal(await page.evaluate("byId('time').textContent"), "45 秒");
  assert.deepEqual(await page.evaluate("deck.map(q=>easyQuestions.findIndex(pool=>pool.includes(q)))"),
    [0,0,0,1,1,1,2,2,2,3,3,3,4,4,4]);
  assert.equal(await page.evaluate("new Set(deck.map(q=>q.word)).size"), 15);
  const hardBest = await page.evaluate("localStorage.getItem('yako.best.v2')");
  const first = await reading(page);
  const before = await page.evaluate("deadline");
  await type(page, "ああっ");
  await page.tap("#decide");
  assert.equal(await page.evaluate("deadline"), before);
  const hint = await page.evaluate("byId('status').textContent");
  assert.ok(hint.includes(first[0]) && hint.includes(`${first.length}文字`) && !hint.includes(first));
  for(let i=0;i<15;i++){
    const answer = await reading(page);
    await type(page, i===1 ? answer.slice(1) : answer);
    assert.equal(await displayed(page), answer);
    await page.tap("#decide");
    if(i===0)await type(page, (await reading(page,1))[0]);
    await page.evaluate("deadline=performance.now()");
    await page.waitFor(i===14 ? "phase==='result'" : `phase==='asking' && index===${i+1}`);
  }
  assert.deepEqual(await page.evaluate("[focusCount,historyLog.filter(a=>a.ok).length,[...stamps]]"), [0,15,[1,2,3,4]]);
  const score = await page.evaluate("score");
  assert.equal(await page.evaluate("localStorage.getItem('yako.best.easy.v1')"), String(score));
  assert.equal(await page.evaluate("localStorage.getItem('yako.best.v2')"), hardBest);

  await page.tap("#retry");
  assert.deepEqual(await page.evaluate("[deck.length,current().readings[0],byId('time').textContent]"), [1,first,"∞"]);
  await type(page, first);
  await page.tap("#decide");
  await page.waitFor("phase==='result'");
  await page.tap("#back");
  await page.tap("#practice");
  assert.deepEqual(await page.evaluate("[easyQuestions[0].includes(current()),byId('time').textContent]"), [true,"∞"]);
  await page.tap("#pause");
  await page.tap("#quit");
  await page.tap("#hard");
  await page.tap("#start");
  assert.equal(await page.evaluate("byId('time').textContent"), "25 秒");
  assert.deepEqual(await page.evaluate("deck.map(q=>questions.findIndex(pool=>pool.includes(q)))"),
    [0,0,0,1,1,1,2,2,2,3,3,3,4,4,5]);
});
