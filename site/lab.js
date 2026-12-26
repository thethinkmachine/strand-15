// The lab. Each program reads keys, numbers or text and prints text. docs/lab.md describes them.
(() => {
"use strict";
const $ = id => document.getElementById("lab-"+id);
const ids = Object.keys(LAB), channel = new MessageChannel();
const canvas = $("picture"), ctx = canvas.getContext("2d");
const keyNames = {
  mandel:{w:"↑",a:"←",s:"↓",d:"→",z:"Zoom in",x:"Zoom out"},
  sand:{a:"←",d:"→",1:"Sand",2:"Water",3:"Stone",0:"Off",".":"Tick"},
  life:{0:"Step",6:"Ten steps",1:"Clear",2:"Scatter",3:"Glider",4:"Pulsar",5:"Spaceship"},
  tmdebug:{1:"Step",2:"Run 500",4:"Undo",5:"Flip",6:"Inspect"}
};
// programs that can go on by themselves: the button, the key it sends and how often
const flows = {sand:["Pour",".",150], life:["Play","0",60]};
const prompts = {kernel:"Try ps or run 40", tapefs:"Try L or Rb",
  eliza:"Write a sentence",tmdebug:"3 2 sets a breakpoint in state 2"};
let id, item, cpu, tm=false, version=0, paused=false, pending=[], started=0, elapsed=0;
let frames=[], output="", replay, auto, alternate=false, stage="", offset=0, turn=0;
const visual = ["mandel","sand","life","ecosystem","rlmaze"];
const grid = {sand:[32,12],ecosystem:[20,12],life:[32,24],rlmaze:[10,7],mandel:[64,32]};
const colors = {
  sand:{"#":"#887897",".":"#f7b618","~":"#4888f9","v":"#ff9db8"},
  ecosystem:{"#":"#443559",".":"#43a876","h":"#fff3d2","F":"#ff633e"},
  rlmaze:{"#":"#673954","S":"#fff","G":"#82ffc2"}
};
const art = {
  h:["0010100","0010100","0011110","1111101","0111110","0100100"],
  F:["1000100","1111100","1111101","0111111","0111110","0100100"]
};
function renderFrame(index) {
  const frame=frames[index]??"";
  $("position").value=index;
  $("frame").textContent=(index+1)+" of "+frames.length;
  $("caption").textContent="";
  canvas.hidden=!visual.includes(id);
  $("terminal").hidden=!canvas.hidden;
  if(canvas.hidden){
    $("terminal").textContent=frame||"Running…";
    $("terminal").scrollTop=id==="loom"?0:$("terminal").scrollHeight;
    return;
  }
  const [w,h]=grid[id], unit={mandel:12,life:20}[id]??40;
  canvas.width=w*unit;canvas.height=h*unit*(id==="mandel"?2:1);
  ctx.fillStyle="#131826";ctx.fillRect(0,0,canvas.width,canvas.height);
  if(!frame)return;
  if(id==="life"){ // numbers: a colour for each cell, the generation and how many are alive
    for(let i=0;i<w*h;i++){
      ctx.fillStyle=Output.colour(frame[i],65535);
      ctx.fillRect(i%w*unit,Math.floor(i/w)*unit,unit-2,unit-2);
    }
    describe("Generation "+frame[w*h]+" · "+frame[w*h+1]+" alive");
    return;
  }
  const lines=frame.split("\n");
  if(id==="mandel")ctx.scale(1,2); // Each row spans two complex-plane steps.
  ctx.textAlign="center";ctx.textBaseline="middle";
  ctx.font="bold 29px monospace";
  const ramp="  ..::--==++**oo00OO##%%@@";
  const start=id==="rlmaze"?1:0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const line=lines[start+y]||"";
    const ch=line[x]||" ", px=x*unit,py=y*unit;
    if(id==="mandel"){
      const k=ramp.indexOf(ch);
      ctx.fillStyle=ch==="@"?"#160c26":ch===" "?"#1c2662":"hsl("+(218+k*10)%360+" 86% "+(43+k)+"%)";
      ctx.fillRect(px,py,unit,unit);
    }else{
      ctx.fillStyle=colors[id][ch]||"#f7b618";
      if(id==="ecosystem"&&art[ch]){
        art[ch].forEach((row,j)=>[...row].forEach((v,i)=>{if(v==="1")ctx.fillRect(px+3+i*5,py+4+j*5,5,5)}));
      }else if(ch==="#" || (id==="sand"&&".~".includes(ch)))ctx.fillRect(px,py,38,38);
      else if(ch==="."&&id==="ecosystem")ctx.fillRect(px+10,py+12,19,19);
      else if(ch!==".")ctx.fillText(ch,px+20,py+21);
    }
  }
  const note = id==="rlmaze"?[lines[0],...lines.slice(8)]:lines.slice(h);
  describe(note.filter(Boolean).join(" · "));
}
function describe(text){
  $("caption").textContent=text;
  canvas.setAttribute("aria-label",item.title+" · "+text);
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
function stopAuto(){clearInterval(auto);auto=null;if($("flow"))$("flow").textContent=flows[id][0]}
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
  const show=$("show").value;
  $("listing").textContent=show==="output"?output:item[show];
  $("listing").scrollTop=0;
}
function snapshot(){
  const end=tm?cpu.head[TAPE.OUTPUT]:cpu.output.length;
  const text=tm?cpu.read(TAPE.OUTPUT,offset,end):cpu.output.slice(offset);
  offset=end;
  if(id==="life"){
    const words=text.slice(0,-1).split(";").map(v=>parseInt(v,2)), size=grid.life[0]*grid.life[1]+2;
    for(let i=0;i<words.length;i+=size)frames.push(words.slice(i,i+size));
    frames.splice(0,frames.length-500); // It can play for hours
    output=frames.at(-1).join(" ");
    if(!tm){cpu.output="";offset=0}
  }else{
    output+=text.replace(/([01]+);/g,(_,v)=>String.fromCharCode(parseInt(v,2)));
    frames=output.split("\f");
  }
  $("timeline").hidden=frames.length<2;
  $("position").max=frames.length-1;
  renderFrame(frames.length-1);
  if($("show").value==="output")updateSource();
  if((id==="ecosystem"||id==="rlmaze")&&frames.length>1)movie();
  if(stage==="self"){
    if(output!==item.assembly)throw Error("Compiler output differs from the bootstrap.");
    $("notice").textContent="It compiled itself. All "+comma(output.trimEnd().split("\n").length)+" lines match the compiler that is running.";
  }
  if(stage==="compile")$("notice").textContent="Compilation finished. Run the assembly to see what it does.";
}
function status(){
  const waiting=cpu?.status==="waiting"&&!pending.length;
  const active=cpu?.status==="ready"||pending.length;
  const time=elapsed<100?elapsed.toFixed(1)+" ms":(elapsed/1000).toFixed(2)+" s";
  $("stats").textContent=!cpu?"":(paused?"Paused after ":active?"Running: ":waiting?"Waiting for you after ":"Finished after ")+
    (tm?comma(cpu.steps)+" moves":comma(cpu.instructions)+" instructions")+(active&&!paused?"":" in "+time);
  $("pause").disabled=!active;
  $("pause").textContent=paused?"Resume":"Pause";
  $("execute").disabled=stage!=="compile"||cpu?.status!=="halted"||output.includes("ERROR ");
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
      if(cpu.instructions-turn>80000000||(tm?cpu.head[TAPE.OUTPUT]:cpu.output.length)-offset>8000000)
        throw Error("That is taking too long. Shorten the input or restart.");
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
  stopAuto();stopReplay();version++;pending=[];paused=false;elapsed=offset=turn=0;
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
  stopReplay();pending=values;turn=cpu.instructions;status();schedule();
}
function move(k){send(item.kind==="numbers"?[Number(k)]:[k.charCodeAt(0)])}
function select(name){
  id=name;
  item=LAB[id];alternate=false;tm=false;
  $("engine").value="fast";$("show").value="source";
  $("program").value=id;
  for(const b of $("list").querySelectorAll("button"))b.setAttribute("aria-pressed",b.dataset.program===id);
  $("bonus").open=false;
  for(const field of ["title","mission","guide","challenge"])$(field).textContent=item[field];
  $("sample").value=item.sample;
  $("file").textContent=id+(id==="loom"?".loom":".c");
  $("inputLabel").textContent=item.kind==="numbers"?"Input numbers":item.live&&item.keys?"Opening moves":"Input";
  $("run").textContent=id==="loom"?"Compile":"Run";
  $("line").hidden=!prompts[id];$("command").placeholder=prompts[id]||"";$("command").value="";
  $("compiler").hidden=id!=="loom";$("keys").replaceChildren();
  for(const k of item.keys){
    const button=document.createElement("button");
    button.className="button plain";button.textContent=keyNames[id][k];
    button.onclick=()=>move(k);$("keys").append(button);
  }
  if(flows[id]){
    const [label,key,wait]=flows[id], b=document.createElement("button");
    b.className="button";b.textContent=label;b.id="lab-flow";
    b.onclick=()=>{
      if(auto){stopAuto();return;}
      b.textContent="Stop";auto=setInterval(()=>move(key),wait);
    };
    $("keys").prepend(b);
  }
  canvas.style.cursor=id==="life"?"crosshair":"";
  canvas.style.touchAction=id==="life"?"none":"";
  updateSource();run();
}
// Draw on the Life board. Each cell the pointer enters is toggled once.
let stroke=null;
function touch(e){
  const [w,h]=grid.life, r=canvas.getBoundingClientRect();
  const x=Math.floor((e.clientX-r.left)*w/r.width), y=Math.floor((e.clientY-r.top)*h/r.height);
  // A fast pointer skips cells, so fill in the line from where it was.
  const [fromX,fromY]=stroke.at??[x,y], steps=Math.max(Math.abs(x-fromX),Math.abs(y-fromY),1), cells=[];
  stroke.at=[x,y];
  for(let i=0;i<=steps;i++){
    const u=Math.round(fromX+(x-fromX)*i/steps), v=Math.round(fromY+(y-fromY)*i/steps), cell=16+w*v+u;
    if(u<0||u>=w||v<0||v>=h||stroke.cells.has(cell))continue;
    stroke.cells.add(cell);cells.push(cell);
  }
  if(pending.length||cpu?.status==="ready")pending.push(...cells);
  else if(cells.length)send(cells);
}
canvas.onpointerdown=e=>{
  if(id!=="life"||e.button||paused)return;
  stroke={cells:new Set()};canvas.setPointerCapture(e.pointerId);touch(e);
};
canvas.onpointermove=e=>{if(stroke)touch(e)};
canvas.onpointerup=canvas.onpointercancel=()=>{stroke=null};
$("line").onsubmit=e=>{
  e.preventDefault();
  if(cpu?.status!=="waiting"||pending.length)return;
  try{const data=parse($("command").value+"\n");if(data.length)send(data);$("command").value=""}catch(error){$("notice").textContent=error.message}
};
$("run").onclick=()=>run();
$("pause").onclick=()=>{paused=!paused;version++;status();if(!paused)schedule()};
$("position").oninput=()=>{stopReplay();renderFrame(+$("position").value)};
$("replay").onclick=movie;
$("example").onclick=()=>{alternate=!alternate;$("sample").value=alternate?item.alt:item.sample;run()};
$("engine").onchange=()=>{tm=$("engine").value==="tm";run()};
$("execute").onclick=()=>run("execute");
$("self").onclick=()=>run("self");
$("show").onchange=updateSource;
// Keys only work inside the lab, so that they still scroll the rest of the page.
$("cabinet").addEventListener("keydown",e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||["INPUT","SELECT","TEXTAREA"].includes(e.target.tagName))return;
  const k=({ArrowUp:"w",ArrowDown:"s",ArrowLeft:"a",ArrowRight:"d"})[e.key]||e.key.toLowerCase();
  if(k.length===1&&item.keys.includes(k)){e.preventDefault();move(k)}
});
function open(name){
  history.replaceState(null,"","#"+name);
  select(name);
  $("cabinet").scrollIntoView({block:"nearest"});
}
for(const category of new Set(Object.values(LAB).map(v=>v.group))){
  const section=document.createElement("section"),title=document.createElement("h3"),row=document.createElement("div"),group=document.createElement("optgroup");
  title.textContent=group.label=category;
  row.className="actions";
  for(const name of ids.filter(k=>LAB[k].group===category)){
    const button=document.createElement("button");
    button.className="button plain";button.textContent=LAB[name].title;button.dataset.program=name;
    button.onclick=()=>open(name);
    row.append(button);
    group.append(new Option(LAB[name].title,name));
  }
  section.append(title,row);
  $("list").append(section);$("program").append(group);
}
$("program").onchange=()=>open($("program").value);
// #chess and the others open a program
function route(){
  const name=location.hash.slice(1);
  if(!Object.hasOwn(LAB,name))return;
  if(id!==name)select(name);
  document.getElementById("lab").scrollIntoView();
}
// The first program is quick, so its picture is ready before anyone gets here.
select(ids[0]);
new IntersectionObserver(entries=>{
  if(entries.at(-1).isIntersecting)return;
  stopAuto();
  if(replay)stopReplay();
},{rootMargin:"300px"}).observe(document.getElementById("lab"));
window.addEventListener("hashchange",route);
route();
})();
