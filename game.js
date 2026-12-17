"use strict";

const byId = id => document.getElementById(id);
const input = byId("answer");
const stations = ["星見原","月ノ森","天ノ川","雲ノ峰","暁ヶ丘"];
const duration = 25000;
const normalize = text => text.normalize("NFKC").trim().toLowerCase()
  .replace(/[ァ-ヶ]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 96));

const kana = {};
for (const [prefix, row] of Object.entries({
  "":"あいうえお",k:"かきくけこ",g:"がぎぐげご",s:"さしすせそ",z:"ざじずぜぞ",
  t:"たちつてと",d:"だぢづでど",n:"なにぬねの",h:"はひふへほ",b:"ばびぶべぼ",
  p:"ぱぴぷぺぽ",m:"まみむめも",y:"や ゆ よ",r:"らりるれろ",w:"わ   を"
})) {
  [...row].forEach((ch,i) => {
    if(ch!==" ")kana[ch]=[prefix+"aiueo"[i]];
  });
}
Object.assign(kana, {
  "し":["shi","si"],"ち":["chi","ti"],"つ":["tsu","tu"],"ふ":["fu","hu"],
  "じ":["ji","zi"],"ぢ":["di","ji"],"づ":["du","zu"],"ん":["n","nn","n'"],
  "ー":["-"],"っ":["xtu","ltu","xtsu","ltsu"],"ゃ":["xya","lya"],"ゅ":["xyu","lyu"],"ょ":["xyo","lyo"],
  "ぁ":["xa","la"],"ぃ":["xi","li"],"ぅ":["xu","lu"],"ぇ":["xe","le"],"ぉ":["xo","lo"],
  "ふぁ":["fa"],"ふぃ":["fi"],"ふぇ":["fe"],"ふぉ":["fo"],"うぃ":["wi"],"うぇ":["we"],
  "てぃ":["thi"],"でぃ":["dhi"],"しぇ":["she","sye"],"じぇ":["je","zye"],"ちぇ":["che","tye"]
});
for(const ch of "きぎしじちぢにひびぴみり"){
  const prefixes = ({"し":["sh","sy"],"じ":["j","jy","zy"],"ち":["ch","ty","cy"],"ぢ":["dy","j"]})[ch] || [kana[ch][0][0]+"y"];
  [..."ゃゅょ"].forEach((small,i) => kana[ch+small]=prefixes.map(p=>p+"auo"[i]));
}

// Match kana and romanized syllables without collapsing distinct kana readings.
function matches(raw, reading){
  const text = normalize(raw);
  if(text===reading)return true;
  function next(i,j){
    if(i===reading.length)return j===text.length;
    if(j>=text.length)return false;
    const ch=reading[i];
    if(text[j]===ch && next(i+1,j+1))return true;
    if(ch==="っ" && /[bcdfghjklmpqrstvwxyz]/.test(text[j]) &&
       (text[j]===text[j+1] || text.startsWith("tch",j)) && next(i+1,j+1))return true;
    if(ch==="ん" && text[j]==="m" && /[bmp]/.test(text[j+1]||"") && next(i+1,j+1))return true;
    if(ch==="ー" && /[aeiou]/.test(text[j]) && text[j]===text[j-1] && next(i+1,j+1))return true;
    for(const len of [2,1]){
      if(i+len>reading.length)continue;
      for(const spelling of kana[reading.slice(i,i+len)]||[]){
        if(spelling==="n" && /^[aeiouy]$/.test(text[j+1]||""))continue;
        if(text.startsWith(spelling,j) && next(i+len,j+spelling.length))return true;
      }
    }
    return false;
  }
  return next(0,0);
}

const sound = (() => {
  let audio, enabled = true, beat = 0, nextBeat = 0;
  function unlock(){
    if(!enabled || !window.AudioContext)return;
    audio ??= new AudioContext();
    if(audio.state==="suspended")audio.resume();
  }
  function play(notes, spacing=.095, length=.32, gain=.065, type="sine"){
    if(!audio||!enabled)return;
    notes.forEach((frequency,i)=>{
      const at=audio.currentTime+i*spacing;
      const tone=audio.createOscillator(), volume=audio.createGain();
      tone.frequency.value=frequency;tone.type=type;
      volume.gain.setValueAtTime(.0001,at);
      volume.gain.exponentialRampToValueAtTime(gain,at+.012);
      volume.gain.exponentialRampToValueAtTime(.0001,at+length);
      tone.connect(volume).connect(audio.destination);
      tone.start(at);tone.stop(at+length+.02);
    });
  }
  const chords=[[50,57,62,65,69,72],[46,53,62,65,69,74],[48,55,60,64,67,72],[45,52,61,64,67,70]];
  const melody=[81,0,77,76,0,74, 77,0,0,81,0,0, 79,0,76,72,0,74, 73,0,0,76,0,0];
  const hz=note=>440*2**((note-69)/12);
  function rhythm(leg,urgent){
    if(!audio||!enabled||audio.state!=="running"||audio.currentTime<nextBeat)return;
    const chord=chords[Math.floor(beat/6)%4], step=beat%6;
    const interval=urgent?.125:.205-leg*.011;
    nextBeat=audio.currentTime+interval;
    play([hz(chord[[0,2,3,1,4,3][step]])],0,interval*2.2,step%3?.024:.046,"triangle");
    play([step%3?920:108],0,step%3?.028:.09,step%3?.011:.03);
    const note=melody[beat%24];
    if(!urgent&&beat%48>=24&&note)play([hz(note)],0,.48,.022);
    beat++;
  }
  byId("audio").onclick=()=>{
    enabled=!enabled;
    byId("speaker").setAttribute("href",enabled?"#loud":"#mute");
    byId("audio").setAttribute("aria-pressed",String(enabled));
    if(enabled){unlock();play([660,880])}
    else if(audio)audio.suspend();
  };
  return {unlock,play,rhythm,restart(){beat=0;nextBeat=0}};
})();

let best=0;
try { best=Number(localStorage.getItem("yako.best.v2"))||0 }
catch(error){console.warn("記録を読み込めませんでした",error)}
byId("best").textContent=best.toLocaleString("ja-JP");

function drawDeck(){
  const deck=[];
  for(const pool of questions){
    const remaining=pool.slice();
    const count=[3,3,3,3,2,1][pool[0].level];
    for(let i=0;i<count;i++){
      deck.push(remaining.splice(Math.floor(Math.random()*remaining.length),1)[0]);
    }
  }
  return deck;
}

let deck=[], historyLog=[], index, score, lives, combo, training, reviewMode;
let phase="home", pausedAt=0, deadline=0, lastSecond, animation, missedAttempt;
const current=()=>deck[index];
const focusInput=()=>input.focus({preventScroll:true});
function message(text){
  const span=document.createElement("span");
  span.textContent=text;
  byId("status").replaceChildren(span);
}
function displayScore(){
  byId("score").textContent=score.toLocaleString("ja-JP");
  const life=byId("life");
  life.textContent=training?"練習":"♥".repeat(lives);
  if(!training){
    const empty=document.createElement("i");
    empty.textContent="♥".repeat(3-lives);
    life.append(empty);
  }
  life.setAttribute("aria-label",training?"練習":`残りライフ ${lives}`);
}
function begin(practice=false, missed=null){
  sound.unlock();
  sound.restart();
  byId("results").close();
  training=practice;
  reviewMode=!!missed;
  deck=missed||drawDeck();
  historyLog=[];
  lives=3;index=score=combo=0;
  byId("home").hidden=byId("help").hidden=true;
  byId("play").hidden=byId("pause").hidden=false;
  byId("skip").textContent=practice?"答えを見る":"パス  −1♥";
  showQuestion();
  focusInput();
  cancelAnimationFrame(animation);
  animation=requestAnimationFrame(tick);
}
function showQuestion(){
  const q=current(), leg=Math.min(4,q.level);
  const arrival=index===0 || leg!==Math.min(4,deck[index-1].level);
  if(arrival){
    landscape.station(leg+1);
    sound.play([523,659,784,1047],.105,.55);
  }
  byId("station").textContent=reviewMode?"復習":`第${leg+1}駅　${stations[leg]}`;
  [...byId("track").children].forEach((node,i)=>node.className=i<leg?"passed":i===leg?"current":"");
  byId("category").textContent=(q.level===5?"最終難問 ・ ":"")+q.category;
  byId("count").textContent=`第 ${index+1} / ${deck.length} 問`;
  const word=byId("word");
  word.textContent=q.word;
  word.style.setProperty("--n",Math.max(3,[...q.word].length));
  word.className="";
  void word.offsetWidth;
  word.classList.add("arrive");
  byId("board").classList.remove("success");
  displayScore();
  input.value="";
  missedAttempt=false;
  message(q.level===5?"いよいよ最終難問！":combo>=2?`${combo}問連続正解中！`:"なんと読む？");
  lastSecond=16;
  phase="asking";
  deadline=performance.now()+duration;
  updateClock(duration);
}
function updateClock(ms){
  const left=training?duration:Math.max(0,ms);
  const seconds=Math.ceil(left/1000);
  byId("clock").classList.toggle("danger",seconds<=5);
  byId("fill").style.transform=`scaleX(${left/duration})`;
  byId("time").textContent=training?"∞":`${seconds} 秒`;
  if(seconds<lastSecond && seconds>0 && seconds<=5)sound.play([seconds<=2?1047:784],0,.12,.04);
  lastSecond=seconds;
}
function tick(){
  if(pausedAt||phase==="home"||phase==="result")return;
  const remaining=deadline-performance.now();
  if(phase==="asking"&&!training){
    sound.rhythm(current().level,remaining<=5000);
    updateClock(remaining);
    if(remaining<=0)resolve(false,"時間切れ");
  }else if(phase==="feedback"&&remaining<=0){
    index++;
    if(lives===0||index===deck.length){finish();return}
    showQuestion();
  }
  animation=requestAnimationFrame(tick);
}
function resolve(ok,reason="",reading=current().readings[0]){
  phase="feedback";
  const q=current();
  historyLog.push({q,ok,missedAttempt,reading});
  if(ok){
    combo++;
    const timeBonus=training?0:Math.round(Math.max(0,deadline-performance.now())/duration*150);
    const earned=100+q.level*20+timeBonus+Math.min(combo-1,10)*20;
    score+=earned;
    message(`○  ${reading}　+${earned}点`);
    sound.play([659,988,1319],.075,.34);
    byId("board").classList.add("success");
    landscape.boost();
  }else{
    combo=0;
    if(!training)lives--;
    message(`${reason}　${q.readings[0]}`);
    sound.play([330,247,165],.13,.38,.055,"triangle");
  }
  displayScore();
  input.value=reading;
  deadline=performance.now()+(ok?900:2150);
}
byId("form").onsubmit=event=>{
  event.preventDefault();
  if(phase!=="asking"||pausedAt)return;
  focusInput();
  if(!training&&performance.now()>=deadline){resolve(false,"時間切れ");return}
  if(!input.value.trim()){message("読みを入力してね");return}
  const reading=current().readings.find(r=>matches(input.value,r));
  if(reading){resolve(true,"",reading);return}
  if(/[\u3400-\u9fff]/u.test(input.value)){
    message("漢字に変換せず、かなで入力してね");
    input.select();return;
  }
  missedAttempt=true;
  if(!training)deadline-=3000;
  combo=0;
  if(!training&&deadline<=performance.now()){updateClock(0);resolve(false,"時間切れ");return}
  input.value="";
  message(training?"もう一度！":"もう一度！　−3秒");
  sound.play([196,147],.09,.2,.05,"triangle");
  input.classList.remove("shake");
  void input.offsetWidth;
  input.classList.add("shake");
};
input.addEventListener("keydown",e=>{
  if(e.isComposing||e.keyCode===229)return;
  if(e.key==="Enter"){e.preventDefault();if(!e.repeat)byId("form").requestSubmit()}
});
input.addEventListener("beforeinput",e=>{if(phase!=="asking")e.preventDefault()});
for(const button of document.querySelectorAll(".controls button"))button.onpointerdown=e=>e.preventDefault();
byId("skip").onclick=()=>{
  if(phase!=="asking"||pausedAt)return;
  focusInput();
  resolve(false,training?"答え":"パス");
};
function finish(){
  phase="result";
  input.blur();
  const correct=historyLog.filter(a=>a.ok).length;
  const cleared=lives>0;
  const record=!training&&score>best;
  let saved=true;
  if(record){
    best=score;
    byId("best").textContent=best.toLocaleString("ja-JP");
    try { localStorage.setItem("yako.best.v2",String(best)) }
    catch(error){saved=false;console.warn("記録を保存できませんでした",error)}
  }
  if(cleared)landscape.station(6);
  sound.play(cleared?[523,659,784,1047,988,1047,1319]:[392,330,294,262],.135,.65);
  byId("resultTitle").textContent=training?"練習終了":!cleared?"運行終了":correct===deck.length?"全問正解！":"終点到着！";
  const tally=byId("tally");
  tally.textContent=`${historyLog.length}問中 ${correct}問正解　`;
  const total=document.createElement("b");
  total.textContent=score.toLocaleString("ja-JP");
  tally.append(total," 点");
  if(record)tally.append(document.createElement("br"),saved?"最高記録を更新！":"最高記録を更新（この画面のみ）");
  const review=byId("review");
  review.replaceChildren();
  for(const {q,ok,missedAttempt,reading} of historyLog){
    const row=document.createElement("div"),mark=document.createElement("span"),word=document.createElement("b");
    mark.textContent=ok?(missedAttempt?"△":"○"):"×";
    if(!ok||missedAttempt)mark.className="miss";
    word.textContent=q.word;
    row.append(mark,word,reading);review.append(row);
  }
  review.scrollTop=0;
  byId("retry").hidden=!historyLog.some(a=>!a.ok||a.missedAttempt);
  byId("again").textContent=reviewMode?"もう一度復習":training?"もう一度練習":"もう一度挑戦";
  byId("results").showModal();
}
function pause(){
  if(pausedAt||!["asking","feedback"].includes(phase))return;
  pausedAt=performance.now();cancelAnimationFrame(animation);
  landscape.pause(true);
  input.blur();
  byId("break").showModal();
}
function resume(){
  if(!pausedAt)return;
  deadline+=performance.now()-pausedAt;
  pausedAt=0;
  byId("break").close();
  landscape.pause(false);
  focusInput();
  animation=requestAnimationFrame(tick);
}
function home(){
  phase="home";pausedAt=0;
  cancelAnimationFrame(animation);
  byId("break").close();byId("results").close();
  byId("home").hidden=byId("help").hidden=false;
  byId("play").hidden=byId("pause").hidden=true;
  landscape.station(0);landscape.pause(false);
}
byId("start").onclick=()=>begin();
byId("practice").onclick=()=>begin(true);
byId("again").onclick=()=>begin(training,reviewMode?deck:null);
byId("retry").onclick=()=>begin(true,historyLog.filter(a=>!a.ok||a.missedAttempt).map(a=>a.q));
byId("back").onclick=byId("quit").onclick=home;
byId("pause").onclick=pause;
byId("resume").onclick=resume;
byId("break").oncancel=e=>{e.preventDefault();resume()};
byId("results").oncancel=e=>{e.preventDefault();home()};
byId("help").onclick=()=>byId("guide").showModal();
byId("closeGuide").onclick=()=>byId("guide").close();
document.addEventListener("visibilitychange",()=>{if(document.hidden)pause()});
document.addEventListener("keydown",e=>{
  if(e.key==="Escape"&&!document.querySelector("dialog[open]")&&!e.isComposing){
    e.preventDefault();pause();
  }
});
// iOS Safari resizes only the visual viewport when the keyboard opens.
function fitScreen(){
  const viewport=window.visualViewport;
  if(!viewport||viewport.scale!==1)return;
  document.documentElement.style.setProperty("--height",`${viewport.height}px`);
}
window.visualViewport?.addEventListener("resize",fitScreen);
fitScreen();
