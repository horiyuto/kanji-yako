"use strict";

const landscape = (() => {
  const canvas = document.getElementById("land");
  const sky = document.createElement("canvas");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const tau = Math.PI * 2;
  let ctx, w, h, scale, rail, dpr, seed, stars, stage = 0;
  let elapsed = 0, previous = 0, speed = 1, tension = 0, burst = 0, power = 0, stopped = false, frameId;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  function rect(x,y,a,b,c) {
    ctx.fillStyle=c; ctx.fillRect(x,y,a,b);
  }
  function ellipse(x,y,rx,ry,c) {
    ctx.fillStyle=c; ctx.beginPath(); ctx.ellipse(x,y,rx,ry,0,0,tau); ctx.fill();
  }
  function line(x,y,x2,y2,c,size=1) {
    ctx.strokeStyle=c; ctx.lineWidth=size; ctx.beginPath();
    ctx.moveTo(x,y); ctx.lineTo(x2,y2); ctx.stroke();
  }
  function poly(c,...points) {
    ctx.fillStyle=c; ctx.beginPath();
    for (let i=0;i<points.length;i+=2) ctx.lineTo(points[i],points[i+1]);
    ctx.closePath(); ctx.fill();
  }
  function shade(y,end,...colors) {
    const g=ctx.createLinearGradient(0,y,0,end);
    colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c));
    return g;
  }
  function glow(x,y,r,c) {
    const g=ctx.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,c); g.addColorStop(1,"transparent");
    rect(x-r,y-r,2*r,2*r,g);
  }
  function sparkle(x,y,r,c) {
    poly(c,x,y-r,x+r*.14,y-r*.14,x+r*.7,y,x+r*.14,y+r*.14,x,y+r,x-r*.14,y+r*.14,x-r*.7,y,x-r*.14,y-r*.14);
  }
  function pine(x,y,s,c) {
    rect(x-s*.025,y-s,s*.05,s,c);
    for(let i=0;i<6;i++){
      const b=y-s*(.68-i*.12), a=s*(.08+i*.029);
      poly(c,x-a,b,x-a*.48,b-s*.11,x-a*.64,b-s*.1,x,b-s*.32,x+a*.88,b-s*.055,x+a*.55,b-s*.065,x+a,b,x,b-s*.04);
    }
  }
  function temple(x,y,s) {
    ctx.save();ctx.translate(x,y);ctx.scale(s,s);
    const dark="#101d3d";
    line(0,-154,0,-89,dark,2);
    for(let i=0;i<7;i++)ellipse(0,-121-i*3.2,5-i*.45,1.2,dark);
    ellipse(0,-146,2,3,dark);
    for(let i=4;i>=0;i--){
      const a=53-4.9*i,b=-i*21;
      rect(-a*.51,b-17,a*1.02,22,dark);
      for(let j=-2;j<=2;j++)rect(j*a*.18-2,b-12,4,6,rand()>.25?"#ffbe63":"#984c42");
      ctx.beginPath();ctx.moveTo(-a,b-26);ctx.quadraticCurveTo(-a*.65,b-16,0,b-36);
      ctx.quadraticCurveTo(a*.65,b-16,a,b-26);ctx.lineTo(a*.81,b-17);
      ctx.lineTo(0,b-13);ctx.lineTo(-a*.81,b-17);ctx.fillStyle=dark;ctx.fill();
      line(-a*.85,b-18,a*.85,b-18,"#b47757",1.1);
    }
    ctx.restore();
  }
  function paintSky(){
    ctx=sky.getContext("2d");ctx.setTransform(dpr,0,0,dpr,0,0);
    seed=8521;stars=[];
    const horizon=["#509cb8","#509cb8","#5589b3","#917ea8","#cd7e8c","#ffa969","#ffda92"][stage];
    const upperSky=["#0e2050","#0e2050","#152253","#282354","#39274e","#5d3356","#824654"][stage];
    const lowerSky=["#184982","#184982","#253d73","#493760","#684060","#975365","#bd6a65"][stage];
    const lake=h*.551, compact=w<h*.75, square=!compact && w<=h*1.5;
    const mx=w*(compact ? .825 : square ? .891 : .827);
    const my=h*(compact ? .175 : .231),mr=Math.min(w*(square ? .063 : .091),h*.094);
    rect(0,0,w,h,shade(0,lake,"#030a20",upperSky,lowerSky,horizon));
    glow(mx,my,mr*4.8,"#ffed9866");
    for(let i=0;i<w*h/710;i++){
      const x=rand()*w,y=rand()*lake,r=.18+rand()**3*1.3;
      ctx.globalAlpha=.23+rand()*.68;ellipse(x,y,r,r,"#fff5d6");
      if(i%21===0)stars.push([x,y,2+rand()*4]);
    }
    ctx.globalAlpha=1;
    for(let i=0;i<3;i++){
      const x=w*[.16,.62,.28][i],y=h*[.22,.093,.4][i],length=Math.min(w*.1,135);
      const g=ctx.createLinearGradient(x,y,x+length,y-length*.44);
      g.addColorStop(0,"#fff4be");g.addColorStop(1,"#bfe6ff00");
      line(x,y,x+length,y-length*.44,g,1.3);sparkle(x,y,3,"#fff4bf");
    }
    glow(mx,my,mr*1.8,"#fff6b488");
    ellipse(mx,my,mr,mr,shade(my-mr,my+mr,"#fffbd7","#ffe198","#f4b166"));
    ctx.save();ctx.clip();
    for(let i=0;i<360;i++){
      const x=mx+(rand()*2-1)*mr,y=my+(rand()*2-1)*mr,r=rand()**3*mr*.147;
      ellipse(x,y,r,r*.77,rand()>.5?"#d07d390e":"#fff6ca28");
    }
    ctx.restore();
    for(let i=0;i<3;i++){
      ctx.strokeStyle="#ffe19e38";ctx.lineWidth=.8;ctx.beginPath();
      ctx.arc(mx,my,mr*(1.09+i*.23),0,tau);ctx.stroke();
    }
    // Thin bands of backlit cloud over the hills.
    for(let i=0;i<34;i++){
      const x=rand()*w,y=h*(.29+rand()*.22),a=w*(.02+rand()*.16);
      const c=i%4?"#b1d5fa26":"#ffdaa445";
      ellipse(x,y,a,h*.0017,c);
      for(let j=0;j<7;j++)ellipse(x+(rand()-.5)*a,y-rand()*h*.005,a*rand()*.42,h*.0025,c);
    }
    for(let k=0;k<3;k++){
      const base=[.487,.524,.563][k],c=["#305787","#1b3a65","#112747"][k];
      let y=lake,noise=0;
      for(let x=0;x<w;x+=2){
        noise=noise*.92+(rand()-.5)*3;
        const v=x/w,dist=Math.abs(v-.54);
        const ridge=Math.sin(v*18+k*5)*.015+Math.sin(v*44+k*3)*.008+Math.cos(v*85)*.002;
        y=h*(base-dist*.149+ridge)+noise;
        rect(x,y,2.1,lake-y+1,c);
        if(k>0&&rand()<.48)pine(x,y+3,(.005+rand()*.023)*h,c);
      }
    }
    temple(w*(compact?.095:.135),h*.506,Math.min(h*.00117,w*.00135));
    rect(0,lake,w,h-lake,shade(lake,h*.8,stage<3?"#35719b":lowerSky,"#102549","#07132b"));
    for(let i=0;i<520;i++){
      const x=rand()*w,y=lake+rand()*.22*h;
      rect(x,y,rand()*.043*w,.4+rand()*1.25,Math.abs(mx-x)<mr*1.2?"#ffde9888":"#8ed3f555");
    }
    for(let x=-15;x<w;){
      const a=(6+rand()*24)*scale,y=lake-h*(.007+rand()*.023);
      rect(x,y,a,lake-y,"#0a1b36");
      poly("#0b1a32",x-a*.18,y,x+a*.5,y-a*.28,x+a*1.15,y);
      for(let j=2;j<a-1;j+=4){
        if(rand()<.49)continue;
        rect(x+j,y+2,2,3,"#ffc671");glow(x+j,y+3,7,"#ffae4555");
        for(let k=0;k<6;k++)rect(x+j+rand()*4,lake+rand()*23,rand()*4,1,"#fdbc6099");
      }
      x+=a+rand()*3;
    }
    for(let i=0;i<68;i++){
      const x=(i%2?w:0)+(i%2?-1:1)*rand()**2*w*.21;
      const f=Math.abs(x/w-.5)*2;
      pine(x,rail+8,h*(.05+rand()*.235*f**6),"#081831");
    }
    const fog=ctx.createRadialGradient(w*.5,h*.29,0,w*.5,h*.29,w*.34);
    fog.addColorStop(0,"#0615368c");fog.addColorStop(1,"#06153600");
    rect(0,0,w,lake,fog);
    // Printed grain is static, not regenerated each frame.
    for(let i=0;i<w*h*.065;i++)rect(rand()*w,rand()*h,1,1,rand()>.5?"#ffedce0d":"#040a221b");
  }
  const black="#060e20", brass="#e5a752",iron="#283753";
  function wheel(x,y,r,angle){
    ellipse(x,y,r,r,black);ellipse(x,y,r*.88,r*.88,"#7e5941");ellipse(x,y,r*.76,r*.76,"#10172a");
    for(let j=0;j<8;j++){
      const a=angle+j*tau/8;line(x,y,x+Math.sin(a)*r*.8,y+Math.cos(a)*r*.8,"#94513c",1.65);
    }
    ellipse(x,y,r*.24,r*.24,brass);
  }
  function windowLight(x,y,a,b){
    rect(x-2,y-2,a+4,b+4,"#321d29");
    rect(x,y,a,b,shade(y,y+b,"#ffad4b","#ffeb9f","#ffbc66"));
    rect(x,y+4,a,1.5,"#713329");rect(x+a*.66,y,1,b,"#9f4a2d");
    glow(x+a*.5,y+b*.5,a*1.35,"#ffae3533");
  }
  function train(front,t){
    ctx.save();ctx.translate(front,rail);ctx.scale(scale,scale);
    const turn=t/116;
    const beam=ctx.createLinearGradient(-7,-40,205,-40);
    beam.addColorStop(0,"#fff4b9cd");beam.addColorStop(1,"#ffd07200");
    poly(beam,-8,-47,216,-87,216,1,-8,-40);
    for(let a=-268;a>-front/scale-219;a-=202){
      rect(a-202,-30,203,8,black);
      rect(a-195,-66,190,48,shade(-66,-18,"#722937","#b8412e","#5e1c29"));
      rect(a-194,-62,189,3,brass);rect(a-194,-34,189,3,"#ffcc75");
      rect(a-194,-22,189,1,brass);
      poly(black,a-201,-64,a-195,-71,a-11,-71,a,-64);
      line(a-197,-70,a-8,-70,"#657085",2);
      for(let j=0;j<9;j++)windowLight(a-185+j*20,-56,13,18);
      for(const j of [24,46,151,173])wheel(a-j,-9,9,turn);
      rect(a-192,-18,183,5,black);
    }
    rect(-271,-52,83,37,black);rect(-268,-48,76,29,"#402132");
    rect(-262,-43,64,19,"#a76441");rect(-260,-41,60,15,"#222038");
    sparkle(-230,-34,7,brass);
    for(let j=0;j<4;j++)wheel(-258+j*18,-9,9,turn);
    for(let j=0;j<15;j++)ellipse(-264+j*4.7,-51,5,3+Math.sin(j)*3,black);
    rect(-186,-76,58,57,"#1c273d");
    rect(-183,-73,52,47,"#8e2e28");
    rect(-193,-82,71,8,black);rect(-191,-82,66,2,"#c68d51");
    windowLight(-178,-68,16,23);windowLight(-154,-68,14,23);
    for(const x of [-112,-77]){
      ellipse(x,-62,11,11,black);rect(x-11,-62,22,11,black);rect(x-11,-65,22,2,brass);
    }
    poly(black,-47,-56,-54,-88,-24,-88,-30,-56);
    rect(-56,-90,34,7,black);rect(-55,-88,32,3,brass);rect(-49,-69,20,3,brass);
    rect(-133,-60,114,34,shade(-60,-26,iron,"#10192b",black));
    for(const x of [-131,-101,-66,-30,-21])rect(x,-60,3,31,brass);
    rect(-132,-55,111,2,"#929198");rect(-188,-32,179,5,"#aa3c27");
    rect(-185,-34,177,2,"#edb05f");rect(-193,-27,183,8,black);
    for(let i=0;i<3;i++)wheel(-153+i*41,-19,19,turn);
    wheel(-41,-10,10,turn);wheel(-18,-10,10,turn);
    const ox=Math.cos(turn)*9,oy=Math.sin(turn)*9;
    line(-153+ox,-19+oy,-71+ox,-19+oy,"#dad1ad",4);
    line(-112+ox,-19+oy,-45,-21,"#ae967c",3);
    poly(black,-9,-24,8,-3,-8,-4);line(-8,-22,6,-5,"#bc5537",3);
    rect(-26,-49,17,11,brass);
    ellipse(-9,-44,5,7,"#fffcd2");glow(-8,-44,32,"#ffe196c9");
    ctx.restore();
  }
  function express(front,flare){
    ctx.save();
    ctx.translate(front,rail);ctx.scale(scale,scale);
    const age=1-burst, reach=145+power*48;
    // Puffs start at the chimney and curl back along the roof of the train.
    for(let i=0;i<12+power*4;i++){
      const u=age*1.8-i*.033;
      if(u<=0||u>=1)continue;
      const plume=power>=3 && i%3===1;
      const x=-39+(plume?72*u:-(reach*u*u))+Math.sin(i*4)*u*36;
      const y=-90-(plume?77:39)*(1-Math.exp(-9*u))+Math.cos(i*1.8+age*12)*u*22;
      const r=5+Math.sin(u*Math.PI)*(8+power*3);
      ctx.globalAlpha=flare*(1-u*u)*.92;
      ellipse(x,y,r*1.34,r,"#a6cee7");
      ellipse(x+2,y-r*.27,r*1.18,r*.85,"#fff9e4");
    }
    for(let i=0;i<power*5;i++){
      const u=(age*1.48+i*.61)%1;
      ctx.globalAlpha=flare*(1-u);
      sparkle(-39+u*(124*Math.cos(i*2.7)-38),-88-96*u,4+i%5,"#ffdd78");
    }
    ctx.globalAlpha=flare;
    glow(-9,-44,62+power*7,"#ffcd52cc");
    sparkle(-9,-44,15+power,"#fffde5");
    // The cylinders vent near the wheels, with gold streaks along the rails.
    for(let i=0;i<8+power*4;i++){
      const u=(age*1.35+i*.381)%1;
      const x=-48-u*(246+power*37), y=-5-(i%5)*3;
      ctx.globalAlpha=flare*(1-u);
      if(i%3===0)ellipse(x,y,24+32*u,4+10*u,"#e3f7ffb5");
      else line(x,y,x-42-66*u,y,"#ffb447",1.6);
      sparkle(x,y-(i%7)*8*u,3+i%6,"#fff1a2");
    }
    ctx.restore();
  }
  function frame(now){
    const dt=Math.min((now-previous)/1000,.08);previous=now;
    if(!stopped&&!motion.matches){
      speed+=(1+1.6*tension-speed)*dt*2;elapsed+=dt*speed;burst=Math.max(0,burst-dt/1.32);
    }
    const flare=motion.matches?0:Math.min(1,(1-burst)*8,burst*1.9);
    const t=elapsed,front=w*(w<h?.81:.71)+scale*(Math.sin(t*.65)*9+flare*(12+power*4));
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.drawImage(sky,0,0,w,h);
    for(const [x,y,r] of stars)sparkle(x,y,r*(.73+.27*Math.sin(t*2+x)),"#fff8d1");
    const step=165*scale, offset=(t*72*scale)%step;
    ctx.fillStyle=black;
    for(let x=-offset;x<w;x+=step){
      ctx.beginPath();ctx.moveTo(x,rail);ctx.lineTo(x+step+.5,rail);ctx.lineTo(x+step+.5,h);
      ctx.lineTo(x+step*.91,h);ctx.lineTo(x+step*.91,rail+step*.52);
      ctx.arc(x+step*.5,rail+step*.52,step*.41,0,Math.PI,true);
      ctx.lineTo(x+step*.09,h);ctx.lineTo(x,h);ctx.fill();
      for(let j=0;j<12;j++)rect(x+j*step/12,rail-11*scale,1.6*scale,11*scale,black);
    }
    rect(0,rail-11*scale,w,2*scale,black);
    rect(0,rail,w,10*scale,black);rect(0,rail,w,1.5*scale,"#ad8655");
    rect(0,rail+6*scale,w,1,"#304264");
    for(let i=0;i<51;i++){
      const f=((i/51+t*.227)%1),x=front-scale*(40+f*510),y=rail-scale*(92+56*(1-Math.exp(-5*f))+8*Math.sin(f*13+t));
      ctx.globalAlpha=(1-f)*.23;
      ellipse(x,y,scale*(7+42*f),scale*(6+20*f+5*Math.sin(i)),"#c6d7ea");
    }
    ctx.globalAlpha=1;train(front,t*260);
    if(flare>0)express(front,flare);
    const heat=motion.matches?0:tension;
    for(let i=0;i<49;i++){
      const f=(t*.35+i*.617)%1;
      ctx.globalAlpha=(1-f)*(.72+heat*.26);
      ellipse(front-scale*(40+f*540),rail-scale*(92+f*88*Math.sin(i*6.81)+28*f),1+f+heat,1,"#ffc15e");
    }
    ctx.globalAlpha=1;
    rect(0,rail,w,h-rail,shade(rail,h*.91,"#040b1c00","#050e24df","#050b1b"));
    if(flare>0){
      for(let i=0;i<48;i++){
        const a=i*2.4,r=(1-burst)*(.2+i%8*.045);
        ctx.globalAlpha=flare;
        sparkle(w*(.5+Math.cos(a)*r),h*(.29+Math.sin(a)*r),3+i%6,"#ffdf85");
      }
      ctx.globalAlpha=1;
    }
    if(!stopped&&!motion.matches)frameId=requestAnimationFrame(frame);
  }
  function resize(){
    w=canvas.clientWidth;h=canvas.clientHeight;dpr=Math.min(devicePixelRatio,2);
    scale=Math.min(h*.00126,w*.00202,1.85);
    rail=h*(h<550&&!canvas.parentElement.classList.contains("flick") ? (stage ? .708 : .655) : .625);
    sky.width=Math.round(w*dpr);sky.height=Math.round(h*dpr);
    // Setting the same size would blank the train for a frame at each station.
    if(canvas.width!==sky.width)canvas.width=sky.width;
    if(canvas.height!==sky.height)canvas.height=sky.height;
    paintSky();ctx=canvas.getContext("2d");
    if(motion.matches||stopped)frame(performance.now());
  }
  new ResizeObserver(resize).observe(canvas);
  resize();
  motion.addEventListener("change",()=>{
    cancelAnimationFrame(frameId);
    if(!stopped)frame(performance.now());
  });
  if(!motion.matches)frameId=requestAnimationFrame(frame);
  return {
    station(n){
      // Let the last steam trail settle across a station change.
      if(n===0 || n===6 || stage===0 || stage===6){speed=1;burst=0}
      stage=n;tension=0;resize();
    },
    pace(value){tension=value},
    boost(combo){
      if(motion.matches)return;
      power=Math.min(combo,6);
      speed=3+power*.85;burst=1;
    },
    pause(value){
      if(stopped===value)return;
      stopped=value;
      cancelAnimationFrame(frameId);
      if(!value&&!motion.matches)frameId=requestAnimationFrame(frame);
    }
  };
})();
