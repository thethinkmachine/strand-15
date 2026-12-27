// The lab. Each program reads keys, numbers or text, and prints text or draws on the screen of docs/screen.md.
// docs/lab.md describes them.
(() => {
"use strict";
const $ = id => document.getElementById("lab-"+id);
const ids = Object.keys(LAB), channel = new MessageChannel();
const canvas = $("picture");
const keyNames = {
  mandel:{w:"↑",a:"←",s:"↓",d:"→",z:"Zoom in",x:"Zoom out"},
  sand:{"\n":["Pour","Stop"],a:"←",d:"→",1:"Sand",2:"Water",3:"Stone",0:"Off",".":"Tick"},
  life:{"\n":["Play","Stop"],0:"Step",6:"Ten steps",1:"Clear",2:"Scatter",3:"Glider",4:"Pulsar",5:"Spaceship"},
  tmdebug:{1:"Step",2:"Run 500",4:"Undo",5:"Flip",6:"Inspect"}
};
const prompts = {kernel:"Try ps or run 40", tapefs:"Try L or Rb",
  eliza:"Write a sentence",tmdebug:"3 2 sets a breakpoint in state 2"};
let id, item, word, cpu, tm=false, version=0, paused=false, pending=[], started=0, elapsed=0;
let screen, frames=[], output="", replay, timer, alternate=false, stage="", offset=0, turn=0, down=false;
const held=new Set();                                   // the arrows and Space that are down
function renderFrame(index) {
  const frame=frames[index];
  $("position").value=index;
  $("frame").textContent=(index+1)+" of "+frames.length;
  $("caption").textContent="";
  const picture=frame?.picture;
  canvas.hidden=!picture;
  $("terminal").hidden=!canvas.hidden;
  if(picture){
    Screen.paint(canvas,picture);
    canvas.style.cursor=screen.pointer?"crosshair":"";canvas.style.touchAction=screen.pointer?"none":"";
    describe(frame.text.trim().replaceAll("\n"," · "));
    return;
  }
  $("terminal").textContent=frame||"Running…";
  $("terminal").scrollTop=id==="loom"?0:$("terminal").scrollHeight;
}
function describe(text){
  $("caption").textContent=text;
  canvas.setAttribute("aria-label",[item.title,text].filter(Boolean).join(" · "));
}
function stopReplay(){clearInterval(replay);replay=null;$("replay").textContent="Replay"}
function movie(){
  if(replay){stopReplay();return;}
  let n=0;renderFrame(n);$("replay").textContent="Stop";
  replay=setInterval(()=>{
    renderFrame(++n);
    if(n>=frames.length-1)stopReplay();
  },frames.at(-1).pace||170);
}
// A program with a pace goes on by itself: it hears that nothing is pressed
function wait(){
  clearTimeout(timer);
  const on=item.live&&screen.pace>0&&cpu?.status==="waiting", flow=$("flow");
  if(flow)flow.textContent=keyNames[id]["\n"][+on];
  if(on)timer=setTimeout(()=>{if(paused||replay)wait();else send([[...held].reduce((a,b)=>a|b,0)])},screen.pace);
}
function parse(text){
  if(item.kind==="numbers"){
    if(!text.trim())return [];
    return text.trim().split(/\s+/).map(v=>{
      if(!/^-?\d+$/.test(v)||+v< -32768||+v>65535)throw Error("Use 16-bit integers separated by spaces.");
      return Number(v)&65535;
    });
  }
  return [...text].map(item.live?Screen.typed:c=>c.codePointAt(0));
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
  screen.add(text);
  if(screen.meant){ // shots that the reader took on the way
    output=[...text.matchAll(/([01]+);/g)].slice(-5000).map(m=>parseInt(m[1],2)).join(" ");
    if(!tm){cpu.output="";offset=0}
  }else{
    output+=text.replace(/([01]+);/g,(_,v)=>String.fromCharCode(parseInt(v,2)));
    if(output.includes("\b"))output=Output.rubbed(output);
    frames=output.split("\f");
  }
  $("timeline").hidden=frames.length<2;
  $("position").max=frames.length-1;
  renderFrame(frames.length-1);
  if($("show").value==="output")updateSource();
  if(!item.live&&screen.pace&&frames.length>1)movie();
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
  $("word").disabled=!word;
  $("pause").disabled=!active;
  $("pause").textContent=paused?"Resume":"Pause";
  $("execute").disabled=stage!=="compile"||cpu?.status!=="halted"||output.includes("ERROR ");
}
function fail(error){
  version++;pending=[];clearTimeout(timer);stopReplay();
  $("notice").textContent=error.message;
  $("word").disabled=!word;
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
    snapshot();status();wait();
  }catch(error){fail(error)}
};
function run(action="sample"){
  clearTimeout(timer);held.clear();stopReplay();version++;pending=[];paused=down=false;elapsed=offset=turn=0;
  const compiled=output;output=word="";cpu=null;
  stage=id!=="loom"?"sample":action==="sample"?"compile":action;
  $("notice").textContent=tm?"Full transition simulation. Long programs can take minutes or longer.":"";
  $("timeline").hidden=true;
  frames=[];renderFrame(0);
  screen=new Screen();
  screen.onshow=shot=>{frames.push(shot);if(frames.length>500)frames.shift()}; // It can play for hours
  try{
    let text=action==="self"?item.source:$("sample").value;
    if(item.live&&item.kind==="text"&&prompts[id]&&text&&!text.endsWith("\n"))text+="\n";
    word=assemble(action==="execute"?compiled:item.assembly).word(action==="execute"?[]:parse(text));
    cpu=tm?new Machine(word,item.live):new FastCPU(word,item.live);
    status();schedule();
  }catch(error){fail(error)}
}
function send(values){
  const busy=cpu?.status==="ready"||pending.length;
  if(!busy&&cpu?.status!=="waiting"||pending.length>12&&values[0]!==Screen.POINTER)return;
  if(values[0]||values.length>1)stopReplay();
  pending.push(...values);
  if(!busy&&!paused){turn=cpu.instructions;status();schedule()}
}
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
    const button=document.createElement("button"), name=keyNames[id][k];
    button.className=k==="\n"?"button":"button plain";button.textContent=k==="\n"?name[0]:name;
    if(k==="\n")button.id="lab-flow";
    button.onclick=()=>send([Screen.typed(k)]);$("keys").append(button);
  }
  updateSource();run();
}
// A mouse, for a program that wants to hear of one
function touch(e,pressed){
  const r=canvas.getBoundingClientRect(), at=(v,size)=>Math.max(0,Math.min(size-1,Math.floor(v*size)));
  send([Screen.POINTER,at((e.clientX-r.left)/r.width,canvas.width),at((e.clientY-r.top)/r.height,canvas.height),+pressed]);
}
canvas.onpointerdown=e=>{
  if(!item.live||!screen.pointer||!screen.sized||e.button||paused)return;
  down=true;canvas.setPointerCapture(e.pointerId);touch(e,true);
};
canvas.onpointermove=e=>{if(down&&!pending.length)touch(e,true)};
canvas.onpointerup=canvas.onpointercancel=e=>{if(down){down=false;touch(e,false)}};
$("line").onsubmit=e=>{
  e.preventDefault();
  if(cpu?.status!=="waiting"||pending.length)return;
  try{const data=parse($("command").value+"\n");if(data.length)send(data);$("command").value=""}catch(error){$("notice").textContent=error.message}
};
$("run").onclick=()=>run();
$("word").onclick=()=>downloadWord(id,word);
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
  const k=Screen.key(e.key);
  if(!k||!item.live||!item.keys||(k===16||k===32)&&e.target.tagName==="BUTTON")return;
  if(k<33&&!canvas.hidden||k>32&&item.keys.includes(e.key.toLowerCase())){
    e.preventDefault();
    if(k<32)held.add(k);
    if(!(e.repeat&&screen.pace)&&pending.length<3)send([k]);
  }
});
document.addEventListener("keyup",e=>held.delete(Screen.key(e.key)));
window.addEventListener("blur",()=>held.clear());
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
  if(screen?.pace&&item.live&&keyNames[id]?.["\n"])send([32]);
  if(replay)stopReplay();
},{rootMargin:"300px"}).observe(document.getElementById("lab"));
window.addEventListener("hashchange",route);
route();
})();
