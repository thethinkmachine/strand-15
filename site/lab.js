"use strict";
const $ = id => document.getElementById(id);
const ids = Object.keys(LAB), channel = new MessageChannel();
const canvas = $("picture"), ctx = canvas.getContext("2d");
const fmt = n => n.toLocaleString("en");
const keyNames = {
  mandel:{w:"↑",a:"←",s:"↓",d:"→",z:"Zoom in",x:"Zoom out"},
  sand:{a:"←",d:"→",1:"Sand",2:"Water",3:"Stone",0:"Off",".":"Tick"},
  race:{a:"←",d:"→",w:"Faster",s:"Slower",".":"Coast"},
  rogue:{a:"←",d:"→",w:"↑",s:"↓"},
  tmdebug:{1:"Step",2:"Run 500",4:"Undo",5:"Flip",6:"Inspect"}
};
const prompts = {chess:"Move, e.g. g1f3 or ?", kernel:"Try ps or run 40", tapefs:"Try L or Rb",
  eliza:"Write a sentence",tmdebug:"3 2 sets a breakpoint in state 2"};
let id, item, cpu, tm=false, version=0, paused=false, pending=[], started=0, elapsed=0;
let frames=[], output="", replay, auto, alternate=false, listing="source", stage="", selected="", offset=0;
const visual = ["mandel","sand","ecosystem","chess","rogue","rlmaze"];
const grid = {sand:[32,12],ecosystem:[20,12],rogue:[20,12],rlmaze:[10,7],chess:[8,8],mandel:[64,32]};
const colors = {
  sand:{"#":"#887897",".":"#f7b618","~":"#4888f9","v":"#ff9db8"},
  ecosystem:{"#":"#443559",".":"#43a876","h":"#fff3d2","F":"#ff633e"},
  rogue:{"#":"#675183","@":"#f7b618","g":"#66d6a0","!":"#ff9db8","$":"#ffdf76",">":"white"},
  rlmaze:{"#":"#673954","S":"#fff","G":"#82ffc2"}
};
const art = {
  h:["0010100","0010100","0011110","1111101","0111110","0100100"],
  F:["1000100","1111100","1111101","0111111","0111110","0100100"]
};
function renderFrame(index) {
  const frame=frames[index]??"", lines=frame.split("\n");
  $("position").value=index;
  $("frame").textContent=(index+1)+" of "+frames.length;
  $("caption").textContent="";
  canvas.hidden=!visual.includes(id)||!frame;
  $("terminal").hidden=!canvas.hidden;
  if(canvas.hidden){
    $("terminal").classList.toggle("grid",id==="race");
    $("terminal").textContent=frame||"Running…";
    $("terminal").scrollTop=id==="loom"?0:$("terminal").scrollHeight;
    return;
  }
  const [w,h]=grid[id], unit=id==="chess"?88:id==="mandel"?12:40;
  canvas.width=w*unit;canvas.height=h*unit*(id==="mandel"?2:1);
  ctx.fillStyle="#17102a";ctx.fillRect(0,0,canvas.width,canvas.height);
  if(id==="mandel")ctx.scale(1,2); // Each row spans two complex-plane steps.
  ctx.textAlign="center";ctx.textBaseline="middle";
  ctx.font="bold 29px monospace";
  const ramp="  ..::--==++**oo00OO##%%@@";
  const start=id==="rlmaze"?1:0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const line=lines[start+y]||"";
    const ch=line[id==="chess"?2+2*x:x]||" ", px=x*unit,py=y*unit;
    if(id==="mandel"){
      const k=ramp.indexOf(ch);
      ctx.fillStyle=ch==="@"?"#160c26":ch===" "?"#1c2662":"hsl("+(218+k*10)%360+" 86% "+(43+k)+"%)";
      ctx.fillRect(px,py,unit,unit);
    }else if(id==="chess"){
      const dark=(x+y)&1, square="abcdefgh"[x]+(8-y);
      ctx.fillStyle=square===selected?"#ff9db8":dark?"#aa6e52":"#ffe4ad";
      ctx.fillRect(px,py,unit,unit);
      const kind="kqrbnp".indexOf(ch.toLowerCase());
      if(kind>=0){
        ctx.font="64px DejaVu Sans, serif";
        const symbol=String.fromCharCode(9818+kind);
        ctx.lineWidth=3;ctx.strokeStyle="#241238";ctx.strokeText(symbol,px+44,py+46);
        ctx.fillStyle=ch===ch.toLowerCase()?"#241238":"white";ctx.fillText(symbol,px+44,py+46);
      }
      ctx.fillStyle="#241238";ctx.font="bold 15px monospace";
      if(!x)ctx.fillText(8-y,px+8,py+12);
      if(y===7)ctx.fillText(square[0],px+78,py+77);
    }else{
      ctx.fillStyle=colors[id][ch]||"#f7b618";
      if(id==="ecosystem"&&art[ch]){
        art[ch].forEach((row,j)=>[...row].forEach((v,i)=>{if(v==="1")ctx.fillRect(px+3+i*5,py+4+j*5,5,5)}));
      }else if(ch==="#" || (id==="sand"&&".~".includes(ch)))ctx.fillRect(px,py,38,38);
      else if(ch==="."&&id==="ecosystem")ctx.fillRect(px+10,py+12,19,19);
      else if(ch!==".")ctx.fillText(ch,px+20,py+21);
    }
  }
  const note = id==="rlmaze"?[lines[0],...lines.slice(8)]:lines.slice(id==="chess"?9:h);
  $("caption").textContent=note.filter(Boolean).join(" · ");
  canvas.setAttribute("aria-label",item.title+" · "+$("caption").textContent);
}
function stopReplay(){clearInterval(replay);replay=null;$("replay").textContent="Replay"}
function movie(){
  if(replay){stopReplay();return;}
  let n=0;renderFrame(n);$("replay").textContent="Stop";
  replay=setInterval(()=>{
    renderFrame(++n);
    if(n>=frames.length-1)stopReplay();
  },id==="ecosystem"?350:170);
}
function stopAuto(){clearInterval(auto);auto=null;if($("flow"))$("flow").textContent="Pour"}
function parse(text){
  if(item.kind==="numbers"){
    if(!text.trim())return [];
    return text.trim().split(/\s+/).map(v=>{
      if(!/^-?\d+$/.test(v)||+v< -32768||+v>65535)throw Error("Use 16-bit integers separated by spaces.");
      return Number(v)&65535;
    });
  }
  return [...text].map(c=>c.codePointAt(0));
}
function updateSource(){
  $("listing").textContent=listing==="output"?output:item[listing];
  $("toggle").textContent=listing==="assembly"?"Show source":"Show assembly";
  $("raw").textContent=listing==="output"?"Show source":"Show raw output";
  $("listing").scrollTop=0;
}
function snapshot(){
  const end=tm?cpu.head[TAPE.OUTPUT]:cpu.output.length;
  const text=tm?cpu.read(TAPE.OUTPUT,offset,end):cpu.output.slice(offset);
  offset=end;
  output+=text.replace(/([01]+);/g,(_,v)=>String.fromCharCode(parseInt(v,2)));
  frames=output.split("\f");
  $("timeline").hidden=frames.length<2;
  $("position").max=frames.length-1;
  renderFrame(frames.length-1);
  if(listing==="output")updateSource();
  if((id==="ecosystem"||id==="rlmaze")&&frames.length>1)movie();
  if(stage==="self"){
    if(output!==item.assembly)throw Error("Compiler output differs from the bootstrap.");
    $("notice").textContent="Self-host verified. All "+output.trimEnd().split("\n").length+" lines match the bootstrap.";
  }
  if(stage==="compile")$("notice").textContent="Compilation finished. Run the assembly to see what it does.";
}
function status(){
  const waiting=cpu?.status==="waiting"&&!pending.length;
  const active=cpu?.status==="ready"||pending.length;
  $("stats").textContent=cpu?[(paused?"Paused":waiting?"Ready for input":active?"Running":"Halted"),
    fmt(cpu.instructions)+" instructions",tm?fmt(cpu.steps)+" TM moves":"CPU mode",(elapsed/1000).toFixed(2)+" s"].join(" · "):"";
  $("pause").disabled=!active;
  $("pause").textContent=paused?"Resume":"Pause";
  $("execute").disabled=stage!=="compile"||cpu?.status!=="halted"||output.includes("ERROR ");
  for(const b of document.querySelectorAll("#keys button:not(#flow),#line button,#command"))b.disabled=!waiting;
}
function fail(error){
  version++;pending=[];stopAuto();stopReplay();
  $("notice").textContent=error.message;
  $("pause").disabled=true;
  $("execute").disabled=true;
}
function schedule(){channel.port2.postMessage(version)}
channel.port1.onmessage=e=>{
  if(e.data!==version||paused||!cpu)return;
  try{
    const begin=performance.now();
    do{
      if(cpu.status==="waiting"&&pending.length)cpu.feed(pending.shift());
      if(cpu.status!=="ready")break;
      cpu.run(tm?40000:20000);
      if(cpu.instructions>80000000||(!tm&&cpu.output.length>8000000)||(tm&&cpu.head[TAPE.OUTPUT]>8000000))
        throw Error("Session limit reached. Shorten the input or restart.");
    }while(performance.now()-begin<12);
    elapsed+=performance.now()-begin;
    if(cpu.status==="ready"||(cpu.status==="waiting"&&pending.length)){
      if(performance.now()-started>100){status();started=performance.now()}
      schedule();return;
    }
    if(!["waiting","halted"].includes(cpu.status))throw Error("Stopped: "+cpu.status);
    pending=[];
    snapshot();status();
  }catch(error){fail(error)}
};
function run(action="sample"){
  stopAuto();stopReplay();version++;pending=[];paused=false;elapsed=offset=0;selected="";
  const compiled=output;output="";cpu=null;
  stage=id!=="loom"?"sample":action==="sample"?"compile":action;
  $("notice").textContent=tm?"Full transition simulation. Long programs can take minutes or longer.":"";
  $("timeline").hidden=true;
  frames=[];renderFrame(0);
  try{
    let text=action==="self"?item.source:$("sample").value;
    if(item.live&&item.kind==="text"&&prompts[id]&&text&&!text.endsWith("\n"))text+="\n";
    const word=assemble(action==="execute"?compiled:item.assembly).word(action==="execute"?[]:parse(text));
    cpu=tm?new Machine(word,item.live):new FastCPU(word,item.live);
    status();schedule();
  }catch(error){fail(error)}
}
function send(values){
  if(cpu?.status!=="waiting"||pending.length)return;
  selected="";stopReplay();pending=values;status();schedule();
}
function move(k){send(item.kind==="numbers"?[Number(k)]:[k.charCodeAt(0)])}
function chooseEngine(useTM){
  tm=useTM;
  for(const tag of ["fast","tm"]){
    const on=tm===(tag==="tm");
    $(tag).classList.toggle("plain",!on);
    $(tag).setAttribute("aria-pressed",on);
  }
  run();
}
function change(){
  const name=location.hash.slice(1);
  if(!Object.hasOwn(LAB,name)&&id)return;
  id=Object.hasOwn(LAB,name)?name:"mandel";
  item=LAB[id];alternate=false;listing="source";
  document.title=item.title+" · STRAND-15";
  $("program").value=id;
  $("group").textContent=item.group.toUpperCase()+"   "+(ids.indexOf(id)+1)+" OF "+ids.length;
  $("bonus").open=false;
  for(const field of ["title","mission","guide","challenge","sample"]){
    if(field==="sample")$(field).value=item.sample;else $(field).textContent=item[field];
  }
  $("file").textContent=id+(id==="loom"?".loom":".c");
  $("inputLabel").textContent=item.kind==="numbers"?"Input words":item.live&&item.keys?"Opening moves":"Program input";
  $("run").textContent=id==="loom"?"Compile":"Run";
  $("line").hidden=!prompts[id];$("command").placeholder=prompts[id]||"";$("command").value="";
  $("compiler").hidden=id!=="loom";$("keys").replaceChildren();
  for(const k of item.keys){
    const button=document.createElement("button");
    button.className="button plain";button.textContent=keyNames[id][k];
    button.onclick=()=>move(k);$("keys").append(button);
  }
  if(id==="sand"||id==="chess"){
    const b=document.createElement("button");b.className="button";b.textContent=id==="sand"?"Pour":"Computer move";
    if(id==="sand")b.id="flow";
    b.onclick=()=>{
      if(id==="chess"){send([63,10]);return;}
      if(auto){stopAuto();return;}
      b.textContent="Stop";auto=setInterval(()=>move("."),150);
    };
    $("keys").append(b);
  }
  updateSource();chooseEngine(false);
  scrollTo(0,0);
}
canvas.onclick=e=>{
  if(id!=="chess"||cpu?.status!=="waiting")return;
  const r=canvas.getBoundingClientRect();
  const square="abcdefgh"[Math.floor(8*(e.clientX-r.left)/r.width)]+(8-Math.floor(8*(e.clientY-r.top)/r.height));
  if(selected){send(parse(selected+square+"\n"));return;}
  selected=square;renderFrame(frames.length-1);$("caption").textContent+=" · From "+square;
};
$("line").onsubmit=e=>{
  e.preventDefault();
  try{const data=parse($("command").value+"\n");if(data.length)send(data);$("command").value=""}catch(error){$("notice").textContent=error.message}
};
$("run").onclick=()=>run();
$("pause").onclick=()=>{paused=!paused;version++;status();if(!paused)schedule()};
$("position").oninput=()=>{stopReplay();renderFrame(+$("position").value)};
$("replay").onclick=movie;
$("example").onclick=()=>{alternate=!alternate;$("sample").value=alternate?item.alt:item.sample;run()};
$("fast").onclick=()=>chooseEngine(false);
$("tm").onclick=()=>chooseEngine(true);
$("execute").onclick=()=>run("execute");
$("self").onclick=()=>run("self");
$("toggle").onclick=()=>{listing=listing==="assembly"?"source":"assembly";updateSource()};
$("raw").onclick=()=>{listing=listing==="output"?"source":"output";updateSource()};
$("program").onchange=()=>{location.hash=$("program").value;$("program").blur()};
$("prev").onclick=()=>location.hash=ids[(ids.indexOf(id)+ids.length-1)%ids.length];
$("next").onclick=()=>location.hash=ids[(ids.indexOf(id)+1)%ids.length];
document.addEventListener("keydown",e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||["INPUT","SELECT","TEXTAREA"].includes(e.target.tagName))return;
  if($("play").getBoundingClientRect().bottom<80)return;
  const k=({ArrowUp:"w",ArrowDown:"s",ArrowLeft:"a",ArrowRight:"d"})[e.key]||e.key.toLowerCase();
  if(k.length===1&&item.keys.includes(k)){e.preventDefault();move(k)}
});
for(const category of new Set(Object.values(LAB).map(v=>v.group))){
  const section=document.createElement("section"), title=document.createElement("h3"),group=document.createElement("optgroup");
  title.textContent=group.label=category;section.append(title);
  for(const key of ids.filter(k=>LAB[k].group===category)){
    const a=document.createElement("a");a.href="#"+key;a.textContent=LAB[key].title;section.append(a);
    a.onclick=()=>{if(id===key)scrollTo(0,0)};
    group.append(new Option(LAB[key].title,key));
  }
  $("list").append(section);$("program").append(group);
}
$("surprise").onclick=()=>{
  const others=ids.filter(k=>k!==id);
  location.hash=others[Math.floor(Math.random()*others.length)];
};
window.onhashchange=change;
change();
