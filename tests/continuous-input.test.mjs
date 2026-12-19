// Run with: npm test (needs Chrome or Edge; set CHROME_PATH to use another build)
import {test, before, after} from "node:test";
import assert from "node:assert/strict";
import {fileURLToPath, pathToFileURL} from "node:url";
import {launch, keyboard} from "./browser.mjs";

const url = pathToFileURL(fileURLToPath(new URL("../index.html", import.meta.url))).href;
let browser;
before(async () => { browser = await launch() });
after(async () => { await browser?.close() });

async function start(options){
  const page = await browser.newPage(url, options);
  await page.tap("#start");
  await page.waitFor("phase==='asking'");
  return {page, kb:keyboard(page)};
}
const reading = (page, offset = 0) => page.evaluate(`deck[index+${offset}].readings[0]`);
const field = page => page.evaluate("({value:byId('answer').value, focused:document.activeElement===byId('answer')})");
const nextQuestion = (page, number) => page.waitFor(`index===${number}&&phase==='asking'`);
const history = page => page.evaluate("historyLog.map(a=>({ok:a.ok, missed:a.missedAttempt}))");

test("スマホ: 未確定のまま決定をタップしても、次の読みをそのまま入力できる", async () => {
  const {page, kb} = await start({mobile:true});
  for(let number = 1; number <= 4; number++){
    await kb.compose(await reading(page));
    await page.tap("#form button");
    assert.equal(await page.evaluate("phase"), "feedback", `${number}問目が正解にならない`);
    assert.deepEqual(await field(page), {value:"", focused:true});
    await nextQuestion(page, number);
  }
  assert.deepEqual(await history(page), Array(4).fill({ok:true, missed:false}));
});

test("PC: かなを確定して Enter、ローマ字を直接入力して Enter で続けて答えられる", async () => {
  const {page, kb} = await start();
  await kb.compose(await reading(page));
  await kb.commit();
  await page.enter();
  await nextQuestion(page, 1);
  const romaji = await page.evaluate(`(${toRomaji})(deck[index].readings[0])`);
  await page.call("Input.insertText", {text:romaji});
  await page.enter();
  await nextQuestion(page, 2);
  assert.deepEqual(await history(page), Array(2).fill({ok:true, missed:false}));
  assert.deepEqual(await field(page), {value:"", focused:true});
});

test("間違えたあと、未確定だった誤答が次の入力に混ざらない", async () => {
  const {page, kb} = await start({mobile:true});
  await kb.compose("ああああ");
  await page.tap("#form button");
  assert.equal(await page.evaluate("phase"), "asking");
  assert.deepEqual(await field(page), {value:"", focused:true});
  await kb.compose(await reading(page));
  await page.tap("#form button");
  assert.equal(await page.evaluate("phase"), "feedback");
  assert.deepEqual(await history(page), [{ok:true, missed:true}]);
});

test("時間切れのとき入力途中だった文字が次の問題に残らない", async () => {
  const {page, kb} = await start({mobile:true});
  await kb.compose("あい");
  await page.evaluate("deadline=performance.now()");
  await page.waitFor("phase==='feedback'");
  assert.deepEqual(await field(page), {value:"", focused:true});
  await nextQuestion(page, 1);
  await kb.compose(await reading(page));
  await page.tap("#form button");
  assert.equal(await page.evaluate("phase"), "feedback");
  assert.deepEqual(await history(page), [{ok:false, missed:false}, {ok:true, missed:false}]);
});

test("正解表示中に打ち始めた読みは捨てずに次の問題へ持ち越す", async () => {
  const {page, kb} = await start({mobile:true});
  await kb.compose(await reading(page));
  await page.tap("#form button");
  const next = await reading(page, 1);
  await kb.compose(next.slice(0, 1));
  assert.equal(await page.evaluate("phase"), "feedback");
  await nextQuestion(page, 1);
  assert.equal((await field(page)).value, next.slice(0, 1));
  await kb.compose(next.slice(1));
  await page.tap("#form button");
  assert.equal(await page.evaluate("phase"), "feedback");
  assert.deepEqual(await history(page), Array(2).fill({ok:true, missed:false}));
});

test("漢字のまま決定したら確定させて選択し、かなで打ち直せる", async () => {
  const {page, kb} = await start({mobile:true});
  await kb.compose("漢字");
  await page.tap("#form button");
  assert.match(await page.evaluate("byId('status').textContent"), /かなで入力/);
  assert.deepEqual(await page.evaluate("({value:byId('answer').value, start:byId('answer').selectionStart, end:byId('answer').selectionEnd})"), {value:"漢字", start:0, end:2});
  await kb.compose(await reading(page));
  await page.tap("#form button");
  assert.equal(await page.evaluate("phase"), "feedback");
});

// Spell a reading with the romanization table the game accepts.
function toRomaji(reading){
  let out = "";
  for(let i = 0; i < reading.length;){
    const pair = kana[reading.slice(i, i + 2)];
    if(pair){ out += pair[0]; i += 2; continue }
    if(reading[i] === "っ"){ out += (kana[reading.slice(i + 1, i + 3)] || kana[reading[i + 1]])[0][0]; i++; continue }
    if(reading[i] === "ん"){ out += "nn"; i++; continue }
    out += (kana[reading[i]] || [reading[i]])[0];
    i++;
  }
  return out;
}
