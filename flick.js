"use strict";

const flick = (() => {
  const pad=document.getElementById("keypad");
  const display=document.getElementById("reading");
  const choices=document.getElementById("choices");
  const variants=[
    "あぁ","いぃ","うぅゔ","えぇ","おぉ","やゃ","ゆゅ","よょ","わゎ",
    "かが","きぎ","くぐ","けげ","こご","さざ","しじ","すず","せぜ","そぞ",
    "ただ","ちぢ","つっづ","てで","とど","はばぱ","ひびぴ","ふぶぷ","へべぺ","ほぼぽ"
  ];
  let value="", gesture=null;

  function write(text){
    value=text;
    display.value=text;
    display.scrollLeft=display.scrollWidth;
  }
  function append(letter){
    if(letter && letter!==" " && value.length<44)write(value+letter);
  }
  function modify(){
    const last=value.at(-1);
    const group=variants.find(row=>row.includes(last));
    if(group)write(value.slice(0,-1)+group[(group.indexOf(last)+1)%group.length]);
  }

  // Each row is in tap / left / up / right / down order.
  function direction(event){
    const x=event.clientX-gesture.x, y=event.clientY-gesture.y;
    if(Math.hypot(x,y)<13)return 0;
    return Math.abs(x)>Math.abs(y) ? (x<0?1:3) : (y<0?2:4);
  }
  function highlight(index){
    [...choices.children].forEach((node,i)=>node.classList.toggle("selected",i===index));
  }
  function cancel(){
    if(!gesture)return;
    gesture.key.classList.remove("held");
    choices.hidden=true;
    gesture=null;
  }
  // The browser may suppress the click immediately following a quick flick.
  // Commit every key, including modifiers and submit, on pointerup instead.
  function bind(key,activate){
    const row=key.dataset.kana;
    key.onpointerdown=event=>{
      if(gesture || key.disabled || event.button!==0)return;
      event.preventDefault();
      key.setPointerCapture(event.pointerId);
      gesture={key,id:event.pointerId,x:event.clientX,y:event.clientY};
      key.classList.add("held");
      if(!row || row.length===1)return;
      choices.hidden=false;
      const half=choices.offsetWidth/2;
      choices.style.left=`${Math.max(half,key.offsetLeft+key.offsetWidth/2)}px`;
      choices.style.top=`${Math.max(pad.offsetTop+half,key.offsetTop+key.offsetHeight/2-28)}px`;
      [...choices.children].forEach((node,i)=>{node.textContent=(row[i]||"").trim()});
      highlight(0);
    };
    key.onpointermove=event=>{
      if(gesture?.id===event.pointerId && !choices.hidden)highlight(direction(event));
    };
    key.onpointerup=event=>{
      if(gesture?.id!==event.pointerId)return;
      const index=direction(event);
      cancel();
      if(key.disabled)return;
      if(row?.length>1)append(row[index]);
      else if(key.contains(document.elementFromPoint(event.clientX,event.clientY)))activate();
    };
    key.onpointercancel=key.onlostpointercapture=event=>{
      if(gesture?.id===event.pointerId)cancel();
    };
    // Keyboard/assistive activation has no pointerup; never double a touch.
    key.onclick=event=>{if(event.detail===0 && !event.pointerType)activate()};
  }
  for(const key of pad.querySelectorAll("[data-kana]")){
    bind(key,()=>append(key.dataset.kana[0]));
  }
  bind(document.getElementById("erase"),()=>write(value.slice(0,-1)));
  bind(document.getElementById("modify"),modify);
  return {get value(){return value},write,cancel,bind};
})();
