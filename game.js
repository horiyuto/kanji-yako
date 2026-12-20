"use strict";

const byId = id => document.getElementById(id);
const input = byId("answer");
const iPhone = /iPhone|iPod/.test(navigator.userAgent) || navigator.platform==="iPhone" ||
  (navigator.platform==="MacIntel" && navigator.maxTouchPoints>1 && Math.min(screen.width,screen.height)<600);
let useFlick=iPhone;
byId("keyHelp").hidden=!iPhone;
const stations = ["星見原","月ノ森","天ノ川","雲ノ峰","暁ヶ丘"];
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

byId("audio").onclick=()=>{
  const enabled=sound.toggle();
  byId("speaker").setAttribute("href",enabled?"#loud":"#mute");
  byId("audio").setAttribute("aria-pressed",String(enabled));
};

const courses={
  easy:{name:"かんたん", pools:easyQuestions, duration:45000, key:"yako.best.easy.v1", record:byId("easyBest")},
  normal:{name:"ふつう", pools:normalQuestions, duration:35000, key:"yako.best.normal.v1", record:byId("normalBest")},
  hard:{name:"むずかしい", pools:questions, duration:25000, key:"yako.best.v2", record:byId("best")}
};
for(const mode of Object.values(courses)){
  mode.best=0;
  try { mode.best=Number(localStorage.getItem(mode.key))||0 }
  catch(error){console.warn("記録を読み込めませんでした",error)}
  mode.record.textContent=mode.best.toLocaleString("ja-JP");
}
let course;

function drawDeck(){
  const deck=[];
  for(const [level,pool] of course.pools.entries()){
    const remaining=pool.slice();
    // The last hard station draws two regular questions and one finale.
    const count=course===courses.hard?[3,3,3,3,2,1][level]:3;
    for(let i=0;i<count;i++){
      deck.push(remaining.splice(Math.floor(Math.random()*remaining.length),1)[0]);
    }
  }
  return deck;
}

let deck=[], historyLog=[], index, score, lives, combo, training, reviewMode;
const stamps=new Set();
let phase="home", pausedAt=0, deadline=0, lastSecond, animation, missedAttempt;
const current=()=>deck[index];
const stationOf=q=>Math.min(stations.length-1,q.level);
function focusInput(){
  if(!useFlick && document.activeElement!==input)input.focus({preventScroll:true});
}
function showInputMode(){
  byId("app").classList.toggle("flick",useFlick);
  byId("form").hidden=byId("hint").hidden=useFlick;
  byId("keypad").hidden=byId("reading").hidden=!useFlick;
  byId("mode").hidden=!iPhone;
  byId("modeLabel").textContent=useFlick?"端末キー":"かなキー";
}
flick.bind(byId("mode"),()=>{
  if(pausedAt || !["asking","feedback"].includes(phase))return;
  flick.cancel();
  if(useFlick){
    input.value=flick.value;
  }else{
    input.blur();
    flick.write(input.value);
  }
  useFlick=!useFlick;
  showInputMode();
  focusInput();
});

// Never blur to finish a composition: phones can dismiss the keyboard even if
// focus is restored immediately. Some IMEs resend the entire marked string.
let marked="", consumed="";
function retireComposition(){
  if(marked)consumed=marked;
  marked="";
}
function clearAnswer(){
  flick.cancel();
  flick.write("");
  retireComposition();
  input.value="";
}
function resetComposition(){marked=consumed=""}
input.addEventListener("compositionend",resetComposition);
input.addEventListener("blur",resetComposition);
function isReturn(event){
  return event.inputType==="insertLineBreak" || event.inputType==="insertParagraph" ||
    (event.inputType==="insertText" && /^[\r\n]+$/.test(event.data));
}
function resentCommit(event){
  return consumed!=="" && event.inputType==="insertText" &&
    (event.data===consumed || event.data===marked);
}
input.addEventListener("beforeinput",event=>{
  if(!event.cancelable)return;
  if(isReturn(event)){
    // Software keyboards can send a line break without an Enter keydown.
    event.preventDefault();
    byId("form").requestSubmit();
  }else if(resentCommit(event)){
    // The new part is already displayed. Stop a second insertion before
    // maxlength truncates the IME's history and makes it unrecognizable.
    event.preventDefault();
    resetComposition();
  }
});
input.addEventListener("input",event=>{
  // A keyboard may skip beforeinput or send a non-cancellable edit.
  if(input.value.includes("\n"))input.value=input.value.replace(/\n/g,"");
  if(isReturn(event)){byId("form").requestSubmit();return}
  const composing=event.isComposing || event.inputType==="insertCompositionText";
  const text=event.data??"";
  const commit=event.inputType==="insertFromComposition" || resentCommit(event);
  // A fresh composition may start with the same single kana as the last try.
  const continued=composing && (text!==consumed || marked!=="");
  if(consumed && (continued || commit) && text.startsWith(consumed)){
    // Rewriting the field can also cause subsequent updates to be appended
    // instead of replacing the marked range. Use just this update's new part.
    input.value=text.slice(consumed.length);
  }else consumed="";
  marked=composing?text:"";
  if(!composing)consumed="";
});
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
function displayTrack(leg){
  [...byId("track").children].forEach((node,i)=>{
    node.className=i<leg?"passed":i===leg?"current":"";
    node.classList.toggle("stamped",stamps.has(i));
  });
}
function begin(practice=false, missed=null){
  sound.start();
  byId("results").close();
  course=courses[document.querySelector('input[name="difficulty"]:checked').id];
  training=practice;
  reviewMode=!!missed;
  deck=missed||drawDeck();
  historyLog=[];
  stamps.clear();
  lives=3;index=score=combo=0;
  byId("home").hidden=byId("help").hidden=true;
  byId("play").hidden=byId("pause").hidden=false;
  byId("skip").textContent=practice?"答えを見る":"パス  −1♥";
  showInputMode();
  clearAnswer();
  showQuestion();
  focusInput();
  cancelAnimationFrame(animation);
  animation=requestAnimationFrame(tick);
}
function showQuestion(){
  const q=current(), leg=stationOf(q);
  const arrival=index===0 || leg!==stationOf(deck[index-1]);
  if(arrival){
    landscape.station(leg+1);
    sound.station(leg);
  }
  byId("station").textContent=reviewMode?"復習":`第${leg+1}駅　${stations[leg]}`;
  displayTrack(leg);
  const prefix=course===courses.hard?(q.level===5?"最終難問 ・ ":""):`${course.name}・`;
  byId("category").textContent=prefix+q.category;
  byId("count").textContent=`第 ${index+1} / ${deck.length} 問`;
  const word=byId("word");
  word.textContent=q.word;
  word.style.setProperty("--n",Math.max(3,[...q.word].length));
  word.className="";
  void word.offsetWidth;
  word.classList.add("arrive");
  byId("board").classList.remove("success");
  displayScore();
  missedAttempt=false;
  message(q.level===5?"いよいよ最終難問！":arrival&&!training?"3問を一発正解で駅印！":combo>=2?`${combo}問連続正解中！`:"なんと読む？");
  const {duration}=course;
  lastSecond=duration/1000;
  phase="asking";
  byId("decide").disabled=false;
  byId("skip").disabled=false;
  deadline=performance.now()+duration;
  updateClock(duration);
}
function updateClock(ms){
  const {duration}=course;
  const left=training?duration:Math.max(0,ms);
  const seconds=Math.ceil(left/1000);
  byId("clock").classList.toggle("danger",seconds<=5);
  byId("fill").style.transform=`scaleX(${left/duration})`;
  byId("time").textContent=training?"∞":`${seconds} 秒`;
  if(seconds<lastSecond && seconds>0 && seconds<=5)sound.play(seconds<=2?"last":"tick");
  lastSecond=seconds;
}
function tick(){
  if(pausedAt||phase==="home"||phase==="result")return;
  const remaining=deadline-performance.now();
  if(phase==="asking"&&!training){
    updateClock(remaining);
    if(remaining<=0)resolve(false,"時間切れ");
    else {
      const tension=Math.max(0,1-remaining/12000);
      sound.rhythm(tension);
      landscape.pace(tension);
    }
  }else if(phase==="feedback"&&remaining<=0){
    index++;
    if(lives===0||index===deck.length){finish();return}
    showQuestion();
  }
  animation=requestAnimationFrame(tick);
}
function resolve(ok,reason="",reading=current().readings[0]){
  const answeredAt=performance.now();
  phase="feedback";
  byId("decide").disabled=true;
  byId("skip").disabled=iPhone;
  sound.stopCues();
  landscape.pace(0);
  const q=current();
  historyLog.push({q,ok,missedAttempt,reading});
  if(ok){
    combo++;
    const timeBonus=training?0:Math.round(Math.max(0,deadline-answeredAt)/course.duration*150);
    const earned=100+q.level*20+timeBonus+Math.min(combo-1,10)*20;
    score+=earned;
    const leg=stationOf(q), next=deck[index+1];
    const stamped=!training && (!next||stationOf(next)!==leg) &&
      historyLog.every(a=>stationOf(a.q)!==leg || (a.ok&&!a.missedAttempt));
    if(stamped){
      stamps.add(leg);
      displayTrack(leg);
    }
    message(`○  ${reading}　+${earned}点${stamped?"　◆ 駅印":""}`);
    sound.success(combo,stamped);
    if(combo>=2)byId("category").textContent=`${combo}問連続正解！`;
    byId("board").classList.add("success");
    landscape.boost(combo);
  }else{
    combo=0;
    if(!training)lives--;
    message(`${reason}　${q.readings[0]}`);
    sound.play("failed");
  }
  displayScore();
  // The reading is shown in the status, so the field is left free for the next one.
  clearAnswer();
  deadline=performance.now()+(ok?900:2150);
}
byId("form").onsubmit=event=>{
  event.preventDefault();
  if(!useFlick)submitAnswer();
};
flick.bind(byId("decide"),submitAnswer);
function submitAnswer(){
  if(phase!=="asking"||pausedAt)return;
  focusInput();
  if(!training&&performance.now()>=deadline){resolve(false,"時間切れ");return}
  const text=useFlick?flick.value:input.value;
  if(!text.trim()){message("読みを入力してね");return}
  const reading=current().readings.find(r=>matches(text,r));
  if(reading){resolve(true,"",reading);return}
  if(/[\u3400-\u9fff]/u.test(text)){
    message("漢字に変換せず、かなで入力してね");
    if(useFlick){clearAnswer();return}
    retireComposition();
    input.select();return;
  }
  missedAttempt=true;
  if(!training && course!==courses.easy)deadline-=3000;
  combo=0;
  if(!training&&deadline<=performance.now()){updateClock(0);resolve(false,"時間切れ");return}
  clearAnswer();
  if(course===courses.easy){
    const hint=current().readings[0];
    message(`ヒント：${hint[0]}${"○".repeat(hint.length-1)}　${hint.length}文字`);
  }else message(training?"もう一度！":"もう一度！　−3秒");
  sound.play("wrong");
  const field=useFlick?byId("reading"):input;
  field.classList.remove("shake");
  void field.offsetWidth;
  field.classList.add("shake");
}
input.addEventListener("keydown",e=>{
  if(e.isComposing||e.keyCode===229)return;
  if(e.key==="Enter"){e.preventDefault();if(!e.repeat)byId("form").requestSubmit()}
});
byId("mode").onmousedown=event=>event.preventDefault();
for(const button of document.querySelectorAll("#form button, #skip, #audio")){
  // WebKit can still dispatch mousedown after a cancelled touch pointerdown.
  button.onpointerdown=button.onmousedown=e=>e.preventDefault();
}
function skipQuestion(){
  if(phase!=="asking"||pausedAt)return;
  focusInput();
  resolve(false,training?"答え":"パス");
}
if(iPhone)flick.bind(byId("skip"),skipQuestion);
else byId("skip").onclick=skipQuestion;
function finish(){
  phase="result";
  flick.cancel();
  sound.stop();
  input.blur();
  const correct=historyLog.filter(a=>a.ok).length;
  const cleared=lives>0;
  const record=!training&&score>course.best;
  let saved=true;
  if(record){
    course.best=score;
    course.record.textContent=score.toLocaleString("ja-JP");
    try { localStorage.setItem(course.key,String(score)) }
    catch(error){saved=false;console.warn("記録を保存できませんでした",error)}
  }
  if(cleared)landscape.station(6);
  sound.play(cleared?"finish":"halt");
  byId("resultCourse").textContent=course.name;
  byId("resultTitle").textContent=training?"練習終了":!cleared?"運行終了":correct===deck.length?"全問正解！":"終点到着！";
  const tally=byId("tally");
  tally.textContent=`${historyLog.length}問中 ${correct}問正解　`;
  const total=document.createElement("b");
  total.textContent=score.toLocaleString("ja-JP");
  tally.append(total," 点");
  if(record)tally.append(document.createElement("br"),saved?"最高記録を更新！":"最高記録を更新（この画面のみ）");
  byId("stamps").hidden=training;
  if(!training){
    byId("stampTitle").textContent=`駅印 ${stamps.size} / ${stations.length}`;
    byId("stampList").replaceChildren(...stations.map((station,leg)=>{
      const item=document.createElement("li"), seal=document.createElement("span");
      const earned=stamps.has(leg);
      seal.setAttribute("role","img");
      seal.setAttribute("aria-label",earned?"獲得済み":"未獲得");
      seal.textContent=earned?"◆":"◇";
      if(earned)item.className="stamped";
      item.append(seal,station);
      return item;
    }));
  }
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
  flick.cancel();
  pausedAt=performance.now();cancelAnimationFrame(animation);
  sound.pause();
  landscape.pause(true);
  input.blur();
  byId("break").showModal();
}
function resume(){
  if(!pausedAt||document.hidden)return;
  sound.start();
  deadline+=performance.now()-pausedAt;
  pausedAt=0;
  byId("break").close();
  landscape.pause(false);
  focusInput();
  animation=requestAnimationFrame(tick);
}
function home(){
  phase="home";pausedAt=0;
  byId("app").classList.remove("flick");
  byId("mode").hidden=true;
  sound.stop();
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
function leavePage(){
  if(phase==="asking"||phase==="feedback")pause();
  else sound.stop();
}
document.addEventListener("visibilitychange",()=>{if(document.hidden)leavePage()});
window.addEventListener("pagehide",leavePage);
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
