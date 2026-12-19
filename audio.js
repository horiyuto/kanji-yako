"use strict";

const sound = (() => {
  const themes = [
    { bpm:90, chords:[[50,57,65],[46,53,62]], motif:[81,0,77,76,0,74,0,0,77,0,0,74,0,69,0,0], arrival:[74,77,81,86] },
    { bpm:96, chords:[[43,50,58],[50,57,65]], motif:[79,0,0,74,70,0,74,0,69,0,0,72,77,0,0,0], arrival:[79,74,70,79] },
    { bpm:102, chords:[[48,55,64],[45,52,60]], motif:[76,79,84,0,0,79,76,0,81,0,84,88,0,84,0,0], arrival:[72,76,79,84,88] },
    { bpm:108, chords:[[40,47,55],[47,54,57]], motif:[83,79,0,76,0,79,83,0,81,0,78,0,75,78,81,0], arrival:[76,79,83,81,78] },
    { bpm:114, chords:[[41,48,57],[48,55,64]], motif:[77,81,84,0,81,0,77,0,79,84,88,0,86,84,79,0], arrival:[77,81,84,89] }
  ];
  const cues = {
    correct:[[76,83,88],.075,.29,.052],
    stamp:[[81,84,88,91],.083,.4,.055],
    wrong:[[55,50],.09,.22,.047,"triangle"],
    failed:[[64,59,52],.13,.37,.045,"triangle"],
    tick:[[79],0,.095,.037],
    last:[[84],0,.12,.044],
    finish:[[72,76,79,84,83,84,89],.135,.65,.062],
    halt:[[67,64,62,60],.15,.49,.055,"triangle"],
    unmute:[[76,81],.08,.24,.046]
  };
  const hz = note => 440 * 2 ** ((note - 69) / 12);
  const voices = new Set();
  let audio, noise, rails, resuming = false, enabled = true, leg = 0, beat = 0, nextBeat = 0;
  // The MP3 wraps a quarter second of the opposite end around each edge to
  // keep encoder padding outside the 32-bar loop, even on gapless decoders.
  const loopStart=.25, loopLength=96;
  let playing=false, loading=false, track, music, startedAt, offset=0;

  async function startMusic(){
    if(!playing || !enabled || !audio || document.hidden || music || loading)return;
    if(!track){
      loading=true;
      try {
        const response=await fetch("window-of-stars.mp3");
        if(!response.ok)throw new Error(`HTTP ${response.status}`);
        const buffer=await audio.decodeAudioData(await response.arrayBuffer());
        if(buffer.duration<loopStart+loopLength)throw new Error("曲の長さが足りません");
        track=buffer;
      }catch(error){
        console.warn("BGMを読み込めないため駅の伴奏を使います",error);
        return;
      }finally{loading=false}
      if(!playing || !enabled || document.hidden)return;
    }
    const source=audio.createBufferSource(), volume=audio.createGain();
    source.buffer=track;
    source.loop=true;
    source.loopStart=loopStart;
    source.loopEnd=loopStart+loopLength;
    source.connect(volume).connect(audio.destination);
    source.onended=()=>{source.disconnect();volume.disconnect()};
    const now=audio.currentTime;
    volume.gain.setValueAtTime(0,now);
    volume.gain.setTargetAtTime(.16,now,.12);
    startedAt=now-offset;
    source.start(now,loopStart+offset);
    music={source,volume};
  }
  function silence(){
    stopCues();
    if(!music)return;
    const now=audio.currentTime;
    offset=(now-startedAt)%loopLength;
    music.volume.gain.setTargetAtTime(0,now,.005);
    music.source.stop(now+.03);
    music=null;
  }
  function start(){playing=true;unlock()}
  function pause(){playing=false;silence()}
  function stop(){pause();offset=0}

  function unlock(){
    const Context = window.AudioContext || window.webkitAudioContext;
    if(!enabled || document.hidden || !Context)return;
    if(!audio){
      try { audio = new Context() }
      catch(error){console.warn("音声を初期化できませんでした",error);return}
      noise = audio.createBuffer(1,Math.ceil(audio.sampleRate*.09),audio.sampleRate);
      const samples = noise.getChannelData(0);
      for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
      rails = audio.createBiquadFilter();
      rails.type="bandpass";rails.frequency.value=1260;rails.Q.value=.85;
      rails.connect(audio.destination);
    }
    startMusic();
    if(audio.state==="running" || resuming)return;
    resuming=true;
    audio.resume().catch(error=>console.warn("音声を再開できませんでした",error))
      .finally(()=>{resuming=false});
  }
  function voice(source,at,length,gain,output=audio.destination){
    const volume=audio.createGain();
    volume.gain.setValueAtTime(.0001,at);
    volume.gain.exponentialRampToValueAtTime(gain,at+.008);
    volume.gain.exponentialRampToValueAtTime(.0001,at+length);
    source.connect(volume).connect(output);
    voices.add(source);
    source.onended=()=>{
      voices.delete(source);
      source.disconnect();volume.disconnect();
    };
    source.start(at);
    source.stop(at+length+.01);
  }
  function tone(note,at,length,gain,type="sine"){
    const oscillator=audio.createOscillator();
    oscillator.type=type;
    oscillator.frequency.value=hz(note);
    voice(oscillator,at,length,gain);
  }
  function clack(at,length,gain){
    const source=audio.createBufferSource();
    source.buffer=noise;
    voice(source,at,length,gain,rails);
  }
  function sequence(notes,spacing,length,gain,type){
    // Let the first gesture queue a chime while the device is unlocking.
    if(!enabled || document.hidden || !audio || (audio.state!=="running" && !resuming))return;
    const at=audio.currentTime+.012;
    notes.forEach((note,i)=>tone(note,at+i*spacing,length,gain,type));
  }
  function play(cue){sequence(...cues[cue])}
  function stopCues(){
    for(const source of voices)source.stop();
    voices.clear();
    nextBeat=0;
  }
  function station(nextLeg){
    stopCues();
    leg=nextLeg;beat=0;
    sequence(themes[leg].arrival,.106,.42,.056);
    if(audio)nextBeat=audio.currentTime+.49;
  }
  function rhythm(tension){
    if(!enabled || document.hidden || !audio || audio.state!=="running" || nextBeat>audio.currentTime+.035)return;
    const {bpm,chords,motif}=themes[leg];
    const interval=30/bpm*(1-tension*.43);
    const at=Math.max(audio.currentTime+.012,nextBeat);
    const step=beat%8, accent=step%4===0;
    nextBeat=at+interval;
    // The recording carries the regular wheel beat. Only layer the accelerating
    // rails near timeout, or use the original station arrangement if offline.
    const backing=music || loading;
    const level=backing?tension*.45:1;
    if(level){
      clack(at,accent?.074:.039,(accent?.096:.052)*level);
      if(accent || tension>.55)clack(at+(accent?.068:.049),.033,.035*level);
    }
    if(backing)return;
    if(step%2===0){
      const [root,fifth,upper]=chords[Math.floor(beat/8)%chords.length];
      tone([root,fifth,root+12,upper][step/2],at,interval*1.45,accent?.043:.027,"triangle");
    }
    const note=motif[beat%motif.length];
    if(note)tone(note,at,interval*1.65,.029+tension*.01);
    beat++;
  }
  function toggle(){
    enabled=!enabled;
    if(enabled){unlock();play("unmute")}
    else silence();
    return enabled;
  }
  return {start,play,stopCues,pause,stop,station,rhythm,toggle};
})();
