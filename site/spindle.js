"use strict";
// Device adapter. Spindle emits all text, pixel colours, spans and 4x6 masks.
const $=id=>document.getElementById(id);
const palette=["231537","fff2d3","ffbc22","5ee1be","ea4058","2981da","ffa7b7","ead1b9",
  "3f3580","8850ab","e97987","ffaf62","54397d","64464b","769ba9","ffffff"].map(c=>"#"+c);
const screen15=$("display"),ctx=screen15.getContext("2d"),term=$("console");
const queue=new MessageChannel(),storageKey="strand15.spindle.disk.v1";
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
let tm=false,mode=1,disk=new Uint8Array(32768),checkpoint,ephemeral=false,paused=false;
let cpu,wasm,gen=0,phase=0,x,y,fg,mask,ink,terminal="",input=[],ready=false,spent=0,bootAgain;
let timers=false;
let sound,soundStart=0,wantNote=false,noteSlot=0,launchGuest=false,replaying=false;
let channel,packet,video=false,down=false,events=[],prevstamp=0;
let nested=false,system=BOOT.rom,stream="",index=0,built="",assembling=false;
$("listing").value=BOOT.source;
const int=n=>n.toLocaleString("en");
function readStorage(){
  try{return bytes(localStorage.getItem(storageKey)||"").length===32768?bytes(localStorage.getItem(storageKey)):new Uint8Array(32768)}
  catch{return new Uint8Array(32768)}
}
function deviceSave(){
  if(tm)disk.set(new Uint8Array(wasm.memory.buffer,wasm.save(),disk.length));
  else {
    disk.fill(0);
    for(const bit of cpu.cells)if(bit<disk.length*8)disk[bit>>3]|=1<<(bit&7);
  }
  if(!ephemeral){
    try{localStorage.setItem(storageKey,btoa(String.fromCharCode(...disk)))}
    catch{$("feedback").textContent="Browser storage unavailable. Export the tape before closing."}
  }
}
function graphics(on){
  video=on;term.hidden=on;screen15.hidden=!on;$("send").hidden=on;
  $("title").textContent=on?"STRAND/OS":mode===2?"Recovery":"STRAND/UX";
  $("guide").textContent=on?"Open Menu → More apps for Chess, Code Studio and the Mandelbrot explorer. Drag a title bar to move a window. Esc closes it. The Shell icon opens STRAND/UX.":
    "Click the screen to type or use the command field. Type help to explore, startx for the desktop, or try the examples below.";
  for(const [tag,v] of [["ux",!on],["os",on]])$(tag).classList.toggle("plain",!v);
}
function consume(v){
  if(wantNote){
    wantNote=false;
    if(v>0 && v<=8 && sound){
      const when=soundStart+noteSlot*.16;
      const osc=sound.createOscillator(),gain=sound.createGain();
      osc.type="triangle";osc.frequency.value=261.63*2**([0,2,4,5,7,9,11,12][v-1]/12);
      osc.connect(gain).connect(sound.destination);
      gain.gain.setValueAtTime(0,when);gain.gain.linearRampToValueAtTime(.09,when+.008);
      gain.gain.exponentialRampToValueAtTime(.001,when+.145);
      osc.start(when);osc.stop(when+.15);
    }
    noteSlot=(noteSlot+1)%16;return;
  }
  if(!phase && (v===65531||v===65532)){timers=v===65531;return}
  if(!phase && v===65528){launchGuest=true;return}
  if(!phase && v===65529){
    wantNote=true;
    if(!noteSlot && sound)soundStart=sound.currentTime+.04;
    return;
  }
  if(!phase && v===65530){
    if(!replaying){
      const d=new Date();
      input.unshift(d.getFullYear(),d.getMonth()+1,d.getHours(),d.getMinutes(),d.getSeconds());
    }
    return;
  }
  if(phase===0 && v===65525){
    assembling=true;built="";index=0;stream=$("listing").value.trimEnd();
    if(!stream.endsWith("!"))stream+="\n!";
    $("install").disabled=true;$("result").textContent="Assembling…";return;
  }
  if(assembling){
    if(v===65526 || v===65527){
      assembling=false;stream="";
      if(v===65527){$("result").textContent="Assembly failed.";return}
      try{
        if(built.length>=1000000 || !built.startsWith("^f#0000000000000000#"))throw Error("Invalid ROM size or header.");
        new FastCPU(built,true);
        $("install").disabled=false;
        $("result").textContent=built===BOOT.rom?"Verified. Every symbol matches the original kernel.":"Assembled a modified kernel. Boot only trusted code.";
      }catch(e){$("result").textContent=e.message}
    }else built+=String.fromCharCode(v);
    return;
  }
  if(phase===1){x=v&255;y=v>>8;phase=2;return}
  if(phase===2){ctx.fillStyle=palette[ink];ctx.fillRect(x,y,v&255,v>>8);phase=0;return}
  if(phase===3){x=v&255;y=v>>8;phase=0;return}
  if(phase===4){
    mask=(mask<<16)|v;ctx.fillStyle=palette[fg];
    for(let i=0;i<24;i++)if(mask&(1<<(23-i)))ctx.fillRect(x+i%4,y+(i>>2),1,1);
    x+=5;phase=0;return;
  }
  if(packet){
    if(v===0){channel?.postMessage(packet);packet=null}
    else packet.push(v);return;
  }
  if(v===65520){deviceSave();return}
  if(v===65521){bootAgain=true;return}
  if(v===65522){packet=[];return}
  if(v===65523){if(!video)graphics(true);return}
  if(v===65524){graphics(false);terminal="";return}
  if(v>=32768&&v<32784){phase=1;ink=v&15;return}
  if(v>=33024&&v<33040){phase=3;fg=v&15;return}
  if(v>=36864&&v<37120){phase=4;mask=v&255;return}
  if(v===8)terminal=terminal.slice(0,-1);
  else if(v===12)terminal="";
  else if(v<128)terminal+=String.fromCharCode(v);
}
function report(message){
  $("state").textContent=(nested?"Guest · ":system===BOOT.rom?"":"Custom · ")+message;
  if(message==="Ready"){$("position").max=events.length;$("position").value=events.length;$("eventnum").textContent=events.length}
  $("ops").textContent=int(tm?wasm.ops():cpu.instructions);
  $("steps").textContent=tm?int(wasm.ticks()):"—";
  $("elapsed").textContent=(spent/1000).toFixed(2)+" s";
  if(terminal.length>24000)terminal=terminal.slice(-20000);
  if(term.textContent!==terminal){term.textContent=terminal;term.scrollTop=term.scrollHeight}
  if($("inspect").open)monitor();
}
function monitor(){
  if(!tm){$("heads").textContent="PC "+cpu.pc+"   ACC "+cpu.acc+"   X "+cpu.x+"   Y "+cpu.y+"\nSelect the tape machine to see each head.";return}
  const labels="ROM ACC FLAGS OPERAND RAM COUNT X STACK INPUT OUTPUT PLACE SCRATCH Y CODE DATA".split(" ");
  const lines=labels.map((label,i)=>{
    const p=wasm.position(i),t=new Uint8Array(wasm.memory.buffer,wasm.track(i),i===4?8388608:1048576);
    const ch=n=>String.fromCharCode(t[n]||95);
    let text="";
    for(let j=-7;j<=7;j++)text+=j?ch(p+j):"["+ch(p)+"]";
    return label.padEnd(8)+text+" "+p;
  });
  $("heads").textContent="State "+wasm.control()+"\n"+lines.join("\n");
}
function request(){queue.port2.postMessage(gen)}
function fail(e){paused=true;ready=false;$("feedback").textContent=String(e.message||e);$("state").textContent="Stopped"}
queue.port1.onmessage=({data})=>{
  if(gen!==data || paused || ready)return;
  const ts=performance.now();
  try{
    let status=0;
    do{
      if(tm){
        status=wasm.step(300000);
        const trace=new Uint16Array(wasm.memory.buffer,wasm.buffer(),wasm.take());
        for(const v of trace)consume(v);
      }else{
        cpu.run(30000);
        const words=cpu.output.split(";");cpu.output="";
        for(const v of words)if(v)consume(parseInt(v,2));
        status=({ready:0,waiting:1,halted:2})[cpu.status]??3;
      }
      if(launchGuest){nested=true;ephemeral=true;boot(0);return}
      if(bootAgain){boot(mode);return}
      if(status===1 && (index<stream.length || input.length)){
        const extra=index<stream.length;
        const n=extra?stream.charCodeAt(index++):input.shift();
        if(tm)wasm.feed(n);else cpu.feed(n);
        if(!extra)events.push(n);status=0;
      }
      if(status)break;
    }while(performance.now()-ts<12);
    spent+=performance.now()-ts;
    if(status===3)throw Error("Machine stopped on a resource limit or invalid instruction.");
    ready=status===1;if(ready)replaying=false;
    if(status || performance.now()-prevstamp>90){report(ready?"Ready":status===2?"Halted":"Running");prevstamp=performance.now()}
    if(!status)request();
  }catch(e){fail(e)}
};
function boot(which){
  gen++;timers=false;launchGuest=replaying=wantNote=false;noteSlot=0;mode=which;input=[which];spent=phase=0;terminal="";events=[];checkpoint=disk.slice();
  ready=paused=bootAgain=down=false;packet=null;assembling=false;stream=nested?system:"";index=0;
  $("feedback").textContent="";$("pause").textContent="Pause";
  $("storage").textContent=ephemeral?"Temporary tape mounted. Export before leaving.":"Files save in this browser. Export a tape to keep a portable copy.";
  $("tm").classList.toggle("plain",!tm);$("fast").classList.toggle("plain",tm);
  ctx.fillStyle=palette[0];ctx.fillRect(0,0,160,120);
  graphics(which===1);
  try{
    if(tm){
      if(!wasm)wasm=new WebAssembly.Instance(new WebAssembly.Module(bytes(BOOT.wasm))).exports;
      wasm.init(+nested);
      const rom=new Uint8Array(wasm.memory.buffer,wasm.track(0),1048576);
      rom.fill(0);rom.set(new TextEncoder().encode(nested?BOOT.guest:system));
      new Uint8Array(wasm.memory.buffer,wasm.media(),disk.length).set(disk);
    }else{
      cpu=new FastCPU(nested?BOOT.guest:system,true);
      for(let i=0;i<disk.length;i++)if(disk[i])for(let b=0;b<8;b++)if(disk[i]&(1<<b))cpu.cells.add(i*8+b);
    }
    report("Booting");request();
  }catch(e){fail(e)}
}
function write(values){
  if(input.length>16384)return;
  input.push(...values);
  if(ready){ready=false;request()}
}
function type(text){write([...text].filter(c=>c==="\n" || (c>=" " && c<="~")).map(c=>c.charCodeAt(0)))}
const bezel=$("bezel");
function point(e){
  const r=screen15.getBoundingClientRect();
  return [Math.max(0,Math.min(159,Math.floor((e.clientX-r.left)*160/r.width))),
          Math.max(0,Math.min(119,Math.floor((e.clientY-r.top)*120/r.height)))];
}
screen15.onpointerdown=e=>{
  if(window.AudioContext && !sound)sound=new AudioContext();
  bezel.focus({preventScroll:true});screen15.setPointerCapture(e.pointerId);down=true;
  const [x,y]=point(e);write([32768+y*160+x]);
};
screen15.onpointermove=e=>{if(down && !input.length)write([263,...point(e)])};
screen15.onpointercancel=screen15.onpointerup=e=>{
  if(down){down=false;write([263,...point(e),262])}
};
bezel.onkeydown=e=>{
  const k=e.ctrlKey&&e.key==="c"?3:({Enter:10,Backspace:8,Escape:27,ArrowUp:256,Tab:9})[e.key];
  if(e.metaKey || e.altKey || (e.ctrlKey&&!k))return;
  if(k || e.key.length===1){e.preventDefault();write([k||e.key.charCodeAt(0)])}
};
bezel.onpaste=e=>{e.preventDefault();type(e.clipboardData.getData("text"))};
$("send").onsubmit=e=>{e.preventDefault();type($("entry").value+"\n");$("entry").value=""};
$("pause").onclick=()=>{paused=!paused;$("pause").textContent=paused?"Resume":"Pause";if(paused)report("Paused");else{if(ready)report("Ready");else request()}};
$("os").onclick=()=>boot(1);$("ux").onclick=()=>boot(0);
$("reset").onclick=()=>boot(mode);$("recovery").onclick=()=>{boot(2);scrollTo(0,0)};
$("fast").onclick=()=>{tm=false;boot(mode)};$("tm").onclick=()=>{tm=true;boot(mode)};
$("inspect").ontoggle=()=>{if(cpu||wasm)monitor()};
$("full").onclick=()=>bezel.requestFullscreen().then(()=>bezel.focus()).catch(fail);
$("save").onclick=()=>{
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([disk]));a.download="SPINDLE.TAP";a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),2000);
};
$("load").onclick=()=>$("file").click();
$("file").onchange=async e=>{
  const f=e.target.files[0];if(!f)return;
  if(f.size!==32768){$("feedback").textContent="Use a 32 KiB Spindle image.";return}
  disk=new Uint8Array(await f.arrayBuffer());ephemeral=true;boot(0);e.target.value="";
};
$("back").onclick=()=>{disk=checkpoint.slice();ephemeral=true;boot(mode)};
$("scratch").onclick=()=>{disk=new Uint8Array(32768);ephemeral=true;boot(0);scrollTo(0,0)};
$("restore").onclick=()=>{ephemeral=false;nested=false;system=BOOT.rom;disk=readStorage();boot(0);scrollTo(0,0)};
$("cable").onchange=e=>{
  channel?.close();channel=null;
  if(e.target.checked){
    channel=new BroadcastChannel("spindle-wire");
    channel.onmessage=({data})=>{if(Array.isArray(data)&&data.length<=255&&data.every(v=>Number.isInteger(v)&&v>=32&&v<127))write([261,...data,0])};
  }
};
$("make").onclick=()=>{nested=false;system=BOOT.rom;ephemeral=true;boot(2);type("rebuild\n")};
$("install").onclick=()=>{nested=false;system=built;ephemeral=true;boot(0)};
$("stock").onclick=()=>{system=BOOT.rom;nested=false;$("listing").value=BOOT.source;boot(0)};
$("guest").onclick=()=>{nested=true;ephemeral=true;boot(0)};
$("leave").onclick=()=>{nested=false;boot(0)};
$("position").oninput=()=>{$("eventnum").textContent=$("position").value};
$("rewind").onclick=()=>{
  const keys=events.slice(1,Math.max(1,+$("position").value));
  disk=checkpoint.slice();ephemeral=true;
  $("cable").checked=false;channel?.close();channel=null;
  boot(mode);replaying=true;write(keys);
};
for(const [title,script] of Object.entries({
  "Build an executable":"write demo 'int main(){return 6*7;}'\ncc demo answer\ndisasm answer\n./answer",
  "Race two processes":"write red 9[.-]\nwrite gold 7[.-]\nspawn red\nspawn gold\nps\nrun 50",
  "Plumb a pipeline":"mkdir lab\necho hello strand | upper > lab/note\ncat lab/note\ncat lab/note | wc",
  "Write assembly":"write square LDA 15 MUL 15\nas square test\nexec test",
  "Edit a file":"edit log\nA computer on fifteen tapes.\nAnother day, another boot.\n.\ncat log",
  "Explore the system":"uname\ntree /\nfree\nfsck"
})){
  const card=document.createElement("article"),heading=document.createElement("h3"),pre=document.createElement("pre"),run=document.createElement("button");
  heading.textContent=title;pre.textContent=script;run.className="button";run.textContent="Try in UX";
  run.onclick=()=>{ephemeral=true;disk=new Uint8Array(32768);nested=false;system=BOOT.rom;boot(0);type(script+"\n");scrollTo(0,0)};
  card.append(heading,pre,run);document.querySelector(".examples").append(card);
}
setInterval(()=>{if(timers && ready && !paused && !replaying && !input.length)write([260])},300);
disk=readStorage();boot(location.hash==="#ux"?0:1);
