"use strict";
// The computer that Spindle boots on: a screen, a keyboard, a mouse, a clock and a tape drive.
// The kernel draws with the commands of docs/screen.md, and screen.js reads them. This page knows no
// fonts or windows. What a screen does not have goes through commands of Spindle's own:
// 1000 save, 1001 restart, 1002 send a message, 1003 read a listing, 1004 a piece of the program made
// from it, 1005 whether that worked, 1006 start the inner machine, 1007 a note, 1008 the time.
(() => {
const $=id=>document.getElementById("os-"+id);
const TAPES="Program,ACC,Flags,Operand,RAM,Counter,X,Stack,Input,Output,Place,Scratch,Y,New code,Data".split(",");
const HOST=256,view=$("display"),term=$("console"),bezel=$("bezel");
const queue=new MessageChannel(),storageKey="strand15.spindle.disk.v1",SIZE=32768;
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
let tm=true,mode=1,disk=new Uint8Array(SIZE),checkpoint=disk,ephemeral=false,paused=false;
let cpu,wasm,gen=0,screen=new Screen(),drawn=0,ready=false,spent=0,bootAgain;
let near=false,posted=-1,loading,settled=0,timer;
let sound,soundStart=0,noteSlot=0,launchGuest=false,replaying=false;
let channel,video=false,down=false,events=[],prevstamp=0;
const held=new Set();                                   // the arrows that are down
let input=[],reading;                                   // what waits to be read, a list of numbers for each key or click
let nested=false,system,stream="",index=0,built="",assembling=false;
const int=n=>n.toLocaleString("en");
function readStorage(){
  try{
    const saved=bytes(localStorage.getItem(storageKey)||"");
    if(saved.length===SIZE)return saved;
  }catch{}
  return new Uint8Array(SIZE);
}
function deviceSave(){
  if(tm)disk.set(new Uint8Array(wasm.memory.buffer,wasm.save(),SIZE));
  else{
    disk.fill(0);
    for(const bit of cpu.cells)if(bit<SIZE*8)disk[bit>>3]|=1<<(bit&7);
  }
  if(ephemeral)return;
  try{localStorage.setItem(storageKey,btoa(String.fromCharCode(...disk)))}
  catch{$("feedback").textContent="This browser does not let the page save. Export the tape before you close it."}
}
function graphics(on){
  video=on;term.hidden=on;view.hidden=!on;$("send").hidden=on;
  $("desktop").setAttribute("aria-pressed",on);$("shell").setAttribute("aria-pressed",!on);
}
function note(v){
  if(!noteSlot && sound)soundStart=sound.currentTime+.04;
  if(v>0 && v<=8 && sound){
    const when=soundStart+noteSlot*.16;
    const osc=sound.createOscillator(),gain=sound.createGain();
    osc.type="triangle";osc.frequency.value=261.63*2**([0,2,4,5,7,9,11,12][v-1]/12);
    osc.connect(gain).connect(sound.destination);
    gain.gain.setValueAtTime(0,when);gain.gain.linearRampToValueAtTime(.09,when+.008);
    gain.gain.exponentialRampToValueAtTime(.001,when+.145);
    osc.start(when);osc.stop(when+.15);
  }
  noteSlot=(noteSlot+1)%16;
}
function assembled(ok){
  assembling=false;stream="";
  if(!ok){$("result").textContent="The assembler refused it.";return}
  try{
    if(built.length>=1000000 || !built.startsWith("^f#0000000000000000#"))throw Error("The new kernel is too long, or has no header.");
    new FastCPU(built,true);
    $("install").hidden=false;
    $("result").textContent=built===BOOT.rom?`Done. All ${int(built.length)} symbols match the kernel that made it.`:"Done. This kernel is not the original.";
  }catch(e){$("result").textContent=e.message}
}
// The commands that are Spindle's own
function device(command,numbers){
  switch(command){
    case 1000:deviceSave();return;
    case 1001:bootAgain=true;return;
    case 1002:channel?.postMessage(numbers);return;
    case 1003:
      assembling=true;built="";index=0;stream=$("listing").value.trimEnd();
      if(!stream.endsWith("!"))stream+="\n!";
      $("install").hidden=true;$("result").textContent="Assembling…";return;
    case 1004:built+=String.fromCharCode(...numbers);return;
    case 1005:assembled(numbers[0]===1);return;
    case 1006:launchGuest=true;return;
    case 1007:note(numbers[0]);return;
    case 1008:
      if(!replaying){
        const d=new Date();
        input.unshift([d.getFullYear(),d.getMonth()+1,d.getDate(),d.getHours(),d.getMinutes(),d.getSeconds()]);
      }
  }
}
// The desktop is 120 high. The shell is only text, with a line above it that this page has no use for.
function display(){
  const picture=screen.shows>drawn?screen.picture:null;
  drawn=screen.shows;
  if(picture){
    graphics(picture.h===view.height);
    if(video)Screen.paint(view,picture);
  }
  const text=screen.text.slice(-20000);
  if(term.textContent!==text){term.textContent=text;term.scrollTop=term.scrollHeight}
}

$("tapes").innerHTML=TAPES.map(name=>`<div class="tape"><span class="label">${name}</span><div class="cells"><span><span></span></span><b></b><span></span></div></div>`).join("");
const rows=[...$("tapes").children].map(row=>{
  const [left,head,right]=row.lastChild.children;
  return {row,left:left.firstChild,head,right,at:0};
});
function tapes(){
  rows.forEach((r,t)=>{
    const at=wasm.position(t),cells=new Uint8Array(wasm.memory.buffer,wasm.track(t),t===4?8388608:1048576);
    const read=(from,to)=>{let s="";for(let i=from;i<to;i++)s+=i<0?" ":String.fromCharCode(cells[i]||95);return s};
    r.left.textContent=read(at-26,at);r.head.textContent=read(at,at+1);r.right.textContent=read(at+1,at+27);
    r.row.classList.toggle("touched",at!==r.at);r.at=at;
  });
}
function report(message){
  $("state").textContent=(nested?"Inner machine: ":"")+message;
  if(message==="Ready"){
    $("position").max=events.length;   // before the value, which it limits
    $("position").value=$("eventnum").textContent=events.length;
    if(tm){$("last").textContent=int(wasm.ticks()-settled);settled=wasm.ticks()}
  }
  $("ops").textContent=int(tm?wasm.ops():cpu.instructions);
  $("steps").textContent=tm?int(wasm.ticks()):"—";
  if(!tm)$("last").textContent="—";
  $("rate").textContent=tm && spent?Math.round(wasm.ticks()/spent/1000)+" million":"—";
  display();
  if(tm)tapes();
}
// Nothing runs while the screen is far away
function request(){if(near && posted!==gen){posted=gen;queue.port2.postMessage(gen)}}
function fail(e){paused=true;ready=false;$("feedback").textContent=String(e.message||e);$("state").textContent="Stopped"}
queue.port1.onmessage=({data})=>{
  if(posted===data)posted=-1;
  if(gen!==data || paused || ready)return;
  const ts=performance.now();
  try{
    let status=0;
    do{
      if(tm){
        status=wasm.step(300000);
        for(const v of new Uint16Array(wasm.memory.buffer,wasm.buffer(),wasm.take()))screen.number(v);
      }else{
        cpu.run(30000);
        screen.add(cpu.output);cpu.output="";
        status=({ready:0,waiting:1,halted:2})[cpu.status]??3;
      }
      if(launchGuest){guest();return}
      if(bootAgain){boot(mode);return}
      if(status===1 && (index<stream.length || reading.length || input.length)){
        const extra=index<stream.length;
        if(!extra && !reading.length){events.push(input[0]);reading=[...input.shift()]}
        const n=extra?stream.charCodeAt(index++):reading.shift();
        if(tm)wasm.feed(n);else cpu.feed(n);
        status=0;
      }
      if(status)break;
    }while(performance.now()-ts<12);
    spent+=performance.now()-ts;
    if(status===3)throw Error("The machine stopped: an instruction it does not know, or no more room.");
    ready=status===1;if(ready){replaying=false;wait()}
    if(status || performance.now()-prevstamp>90){report(ready?"Ready":status===2?"Halted":"Running");prevstamp=performance.now()}
    if(!status)request();
  }catch(e){fail(e)}
};
function boot(which){
  gen++;launchGuest=replaying=false;noteSlot=0;mode=which;input=[[HOST+which]];reading=[];
  clearTimeout(timer);held.clear();screen=new Screen();screen.onown=device;
  spent=drawn=settled=0;events=[];checkpoint=disk.slice();
  ready=paused=bootAgain=down=assembling=false;stream=nested?system:"";index=0;
  $("feedback").textContent="";$("pause").textContent="Pause";
  $("storage").textContent=ephemeral?"This is a temporary tape. Export it if you want to keep it, or go back to your saved tape.":"Your files stay in this browser. Export the tape for a copy.";
  $("restore").disabled=!ephemeral;
  $("engine").value=tm?"tm":"fast";
  $("tapes").hidden=!tm;$("untaped").hidden=tm;
  $("leave").hidden=!nested;
  view.getContext("2d").clearRect(0,0,view.width,view.height);
  graphics(which===1);
  try{
    if(tm){
      wasm.init(+nested);
      const rom=new Uint8Array(wasm.memory.buffer,wasm.track(0),1048576);
      rom.fill(0);rom.set(new TextEncoder().encode(nested?BOOT.guest:system));
      new Uint8Array(wasm.memory.buffer,wasm.media(),SIZE).set(disk);
    }else{
      cpu=new FastCPU(nested?BOOT.guest:system,true);
      for(let i=0;i<SIZE;i++)if(disk[i])for(let b=0;b<8;b++)if(disk[i]&(1<<b))cpu.cells.add(i*8+b);
    }
    report("Booting");request();
  }catch(e){fail(e)}
}
function guest(){tm=false;nested=ephemeral=true;boot(0)}
function write(...presses){
  if(input.length>16384 && presses[0][0]!==Screen.POINTER)return;
  input.push(...presses);
  if(ready){ready=false;$("state").textContent="Running";request()}
}
function type(text){write(...[...text].filter(c=>c==="\n" || (c>=" " && c<="~")).map(c=>[Screen.typed(c)]))}
// A program with a pace goes on by itself: it is told which arrows are down, or that nothing is
function wait(){
  clearTimeout(timer);
  if(screen.pace)timer=setTimeout(()=>{
    if(!near || paused || document.hidden)wait();
    else if(ready && !input.length)write([[...held].reduce((a,b)=>a|b,0)]);
  },screen.pace);
}

// The keyboard and the mouse
function point(e){
  const r=view.getBoundingClientRect();
  return [Math.max(0,Math.min(159,Math.floor((e.clientX-r.left)*160/r.width))),
          Math.max(0,Math.min(119,Math.floor((e.clientY-r.top)*120/r.height)))];
}
view.onpointerdown=e=>{
  if(e.button)return;
  if(window.AudioContext && !sound)sound=new AudioContext();
  bezel.focus({preventScroll:true});view.setPointerCapture(e.pointerId);down=true;
  write([Screen.POINTER,...point(e),1]);
};
view.onpointermove=e=>{if(down && !input.length)write([Screen.POINTER,...point(e),1])};
view.onpointercancel=view.onpointerup=e=>{if(down){down=false;write([Screen.POINTER,...point(e),0])}};
bezel.onkeydown=e=>{
  if(e.key==="Tab" && (video || e.shiftKey))return;   // a way out for people without a mouse
  const k=e.ctrlKey&&e.key==="c"?Screen.key("Escape"):e.key.length===1?Screen.typed(e.key):Screen.key(e.key);
  if(e.metaKey || e.altKey || (e.ctrlKey&&e.key!=="c") || !k)return;
  e.preventDefault();
  if(k<16)held.add(k);
  if(e.repeat && screen.pace)return;                   // an arrow is asked for as often as the program wants, and the rest count once
  write([k]);
};
bezel.onkeyup=e=>held.delete(Screen.key(e.key));
bezel.onblur=()=>held.clear();
bezel.onpaste=e=>{e.preventDefault();type(e.clipboardData.getData("text"))};
$("send").onsubmit=e=>{e.preventDefault();type($("entry").value+"\n");$("entry").value=""};

// The buttons all need the kernel, which is loaded when the screen comes near
const show=()=>{bezel.focus({preventScroll:true});bezel.scrollIntoView({block:"nearest"})};
const on=(id,action)=>$(id).onclick=async()=>{try{await load();await action()}catch(e){fail(e)}};
function own(){nested=false;system=BOOT.rom}
function scratch(){own();ephemeral=true;disk=new Uint8Array(SIZE)}
on("desktop",()=>{boot(1);show()});
on("shell",()=>{boot(0);show()});
on("reset",()=>boot(mode));
on("recovery",()=>{boot(2);show()});
on("pause",()=>{
  paused=!paused;$("pause").textContent=paused?"Resume":"Pause";
  if(paused)$("state").textContent="Paused";
  else if(ready && !input.length)$("state").textContent="Ready";
  else{ready=false;request()}
});
$("engine").onchange=()=>{tm=$("engine").value==="tm";load().then(()=>boot(mode),fail)};
if(!document.fullscreenEnabled)$("full").hidden=true;
on("full",()=>bezel.requestFullscreen().then(()=>bezel.focus()));
on("save",()=>download("SPINDLE.TAP",disk));
on("word",()=>downloadWord("spindle",system));
on("load",()=>$("file").click());
$("file").onchange=async e=>{
  const f=e.target.files[0];if(!f)return;
  if(f.size!==SIZE){$("feedback").textContent="That is not a Spindle tape. They have 32,768 bytes.";return}
  disk=new Uint8Array(await f.arrayBuffer());ephemeral=true;boot(0);e.target.value="";show();
};
on("back",()=>{disk=checkpoint.slice();ephemeral=true;boot(mode);show()});
on("scratch",()=>{scratch();boot(0);show()});
on("restore",()=>{own();ephemeral=false;disk=readStorage();boot(0);show()});
$("cable").onchange=e=>{
  channel?.close();channel=null;
  if(e.target.checked){
    channel=new BroadcastChannel("spindle-wire");
    channel.onmessage=({data})=>{if(Array.isArray(data)&&data.length<=255&&data.every(v=>Number.isInteger(v)&&v>=32&&v<127))write([1000,data.length,...data])};
  }
};
on("make",()=>{own();tm=false;ephemeral=true;boot(2);type("rebuild\n");show()});
on("install",()=>{nested=false;system=built;ephemeral=true;boot(1);show()});
on("stock",()=>{own();$("listing").value=BOOT.source;boot(0);show()});
on("guest",()=>{guest();show()});
on("leave",()=>{nested=false;boot(1);show()});
$("position").oninput=()=>{$("eventnum").textContent=$("position").value};
on("rewind",()=>{
  const keys=events.slice(1,Math.max(1,+$("position").value));
  disk=checkpoint.slice();ephemeral=true;
  $("cable").checked=false;channel?.close();channel=null;
  boot(mode);replaying=true;write(...keys);show();
});
function add(to,title,action){
  const button=document.createElement("button");
  button.className="button plain";button.id="os-"+title.toLowerCase().replaceAll(" ","-");button.textContent=title;
  $(to).append(button);on(button.id.slice(3),action);
}
for(const [title,command] of Object.entries({"Play chess":"chess","Draw":"paint","Write code":"studio"}))
  add("apps",title,()=>{if(command==="chess")tm=false;boot(0);type(command+"\n");show()});
for(const [title,script] of Object.entries({
  "Compile C":"write demo 'int main(){return 6*7;}'\ncc demo answer\ndisasm answer\n./answer",
  "Race two processes":"write red 9[.-]\nwrite gold 7[.-]\nspawn red\nspawn gold\nps\nrun 50",
  "Pipe text":"mkdir lab\necho hello strand | upper > lab/note\ncat lab/note\ncat lab/note | wc",
  "Edit a file":"edit log\nA computer on fifteen tapes.\nAnother day, another boot.\n.\ncat log",
  "Look around":"uname\ntree /\nfree\nfsck"
}))add("scripts",title,()=>{scratch();boot(0);type(script+"\n");show()});

function load(){
  return loading??=(async()=>{
    $("state").textContent="Loading";
    if(typeof BOOT==="undefined")await new Promise((done,failed)=>{
      const script=document.createElement("script");
      script.src="spindle-data.js";script.onload=done;
      script.onerror=()=>{loading=null;failed(Error("Could not load the kernel. Press Restart to try again."))};
      document.head.append(script);
    });
    system=BOOT.rom;$("listing").value=BOOT.source;disk=readStorage();
    wasm=(await WebAssembly.instantiate(bytes(BOOT.wasm))).instance.exports;
  })();
}
new IntersectionObserver(entries=>{
  near=entries.at(-1).isIntersecting;
  if(!near)return;
  if(!gen)load().then(()=>{if(!gen)boot(1)},fail);
  else if(!paused && !ready)request();
},{rootMargin:"300px"}).observe(bezel);
})();
