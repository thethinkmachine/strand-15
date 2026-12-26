"use strict";
const $ = id => document.getElementById(id);
const fmt = n => n.toLocaleString("en");
const games = {
  maze: {
    title: "3D Maze", file: "maze3d.asm", size: [32,16], bits: 16,
    guide: "Follow the yellow arrow on the map. Use the arrow keys to turn and walk through the corridors.",
    keys: [["ArrowLeft",2,"← Left"],["ArrowUp",1,"↑ Forward"],["ArrowRight",3,"→ Right"]],
    benchmark: [21341,5062208]
  },
  sunrift: {
    title: "Sunrift", file: "sunrift.c", size: [25,15], bits: 20,
    guide: "Mine all three golden sunstones. The first is in your sights. Fly through the arch and build with the four materials below.",
    keys: Object.entries({w:"Forward",s:"Back",a:"Left",d:"Right",q:"Turn ↶",e:"Turn ↷",r:"Look up",f:"Look down",
      i:"Fly up",k:"Fly down",m:"Mine",p:"Place",1:"Shale",2:"Moss",3:"Cedar",4:"Coral"})
      .map(([key, title]) => [key, key.charCodeAt(0), key.toUpperCase()+" "+title])
      .sort((a,b) => Number(a[1]<60)-Number(b[1]<60)),
    benchmark: [280378,342718674]
  },
  snake: {
    title: "Snake", file: "snake.c", size: [16,12], bits: 16, delay: 320,
    guide: "Eat the pink fruit. Avoid the edges and your own tail. Each arrow takes one step, or press Play to keep moving.",
    keys: [["ArrowLeft",4,"← Left"],["ArrowUp",1,"↑ Up"],["ArrowDown",3,"↓ Down"],["ArrowRight",2,"→ Right"],[" ",0,"Step"]],
    benchmark: [4146,1262817]
  },
  life: {
    title: "Conway’s Life", file: "life.c", size: [16,12], bits: 16, delay: 250,
    guide: "Tap any cell to toggle it. Three neighbours bring a cell to life. Two or three keep it alive. Step through generations or press Play.",
    keys: [[" ",0,"Step"],["g",3,"Glider"],["c",1,"Clear"],["s",2,"Seed"]],
    benchmark: [7555,3243990]
  }
};
const sizes = [null,[25,15],[49,29],[105,61],[209,121]];
const sessions = new Map(), engines = {sunrift:"fast"};
const view = $("view"), ctx = view.getContext("2d");
const channel = new MessageChannel();
let current, version = 0, timer, showAssembly = false;
const palette = {
  ".":["#131826","#303a54"], ":":["#261e19","#584638"], "%":["#d6783e","#ffbe82"],
  "=":["#96522e","#ce8454"], "+":["#783c2a","#b0644a"], "-":["#542e26","#885240"]
};
const active = s => s.cpu.status === "ready";
const waiting = s => s.cpu.status === "waiting";
const outputEnd = s => s.tm ? s.cpu.head[TAPE.OUTPUT] : s.cpu.output.length;

function create(id, tm, scale, seed) {
  const game = games[id], source = ARCADE[game.file];
  const assembly = source?.assembly ?? STRAND.programs[game.file];
  const program = assemble(assembly);
  const [w,h] = id === "sunrift" ? sizes[scale] : game.size;
  const word = program.word(id === "sunrift" ? [36,seed,scale] : []);
  const cpu = tm ? new Machine(word,true) : new FastCPU(word,true);
  const expected = id === "maze" ? 529 : (w*h+(id === "sunrift" ? 9 : id === "life" ? 2 : 3))*(game.bits+1);
  return {id,tm,game,program,assembly,source:source?.source,scale,seed,cpu,w,h,expected,
    start:0,movesStart:0,costs:new Float64Array(UNITS.length),offset:0,elapsed:0,frame:0,paused:false,auto:false,queued:null,buffer:null,log:"",error:""};
}

function cancel() {
  version++;
  clearTimeout(timer);
}
function select(id, engine, reset=false, scale, seed) {
  cancel();
  if (current) current.auto = false;
  engines[id] = engine;
  const key = id+"-"+engine, old = sessions.get(key);
  if (!old || reset) sessions.set(key, create(id,engine==="tm",scale ?? old?.scale ?? (engine==="tm"?1:3),seed ?? old?.seed ?? 0));
  const s = current = sessions.get(key);
  s.queued = null;
  showAssembly = false;
  $("title").textContent = s.game.title;
  $("guide").textContent = s.game.guide;
  document.title = s.game.title+" · STRAND-15 Arcade";
  for (const link of document.querySelectorAll(".pick a")) {
    const chosen = link.hash === "#"+id;
    link.classList.toggle("plain",!chosen);
    if (chosen) link.setAttribute("aria-current","page"); else link.removeAttribute("aria-current");
  }
  for (const name of ["tm","fast"]) {
    $(name).classList.toggle("plain",name!==engine);
    $(name).setAttribute("aria-pressed",name===engine);
  }
  $("explanation").textContent = s.tm ? "All 15 tapes run one transition at a time. "+(id==="sunrift"?"Large frames can take minutes.":"") :
    "JavaScript executes STRAND-15 instructions directly. Tape moves aren’t simulated.";
  $("options").hidden = id!=="sunrift";
  $("resolution").value = s.scale;
  $("map").hidden = id!=="maze";
  $("auto").hidden = !s.game.delay;
  $("keys").replaceChildren();
  for (const [,value,title] of s.game.keys) {
    const button = document.createElement("button");
    button.className = "button plain";
    button.textContent = title;
    button.dataset.value = value;
    button.onclick = () => command(value);
    $("keys").append(button);
  }
  $("rateLabel").textContent = s.tm ? "Moves/s" : "Instructions/s";
  $("mode").textContent = s.tm ? "The 15 tapes" : "CPU registers";
  $("details").textContent = s.tm ? "The middle column marks the heads. Gold highlights the tapes touched by the last transition." :
    "The fast engine models the registers, RAM, stack, input, output, data tape and code loader. Select the 15-tape machine to inspect its heads.";
  $("tapes").hidden = $("cost").hidden = !s.tm;
  view.width = id==="maze" ? 960 : id==="sunrift" ? s.w : s.w*40;
  view.height = id==="maze" ? 960 : id==="sunrift" ? s.h : s.h*40;
  view.setAttribute("aria-label",s.game.title+" game display");
  view.style.cursor = id==="life"||id==="sunrift"?"crosshair":"default";
  $("aim").hidden = id!=="sunrift";
  $("result").textContent = s.log;
  $("map").getContext("2d").clearRect(0,0,480,480);
  if (s.buffer) paint(s,s.buffer);
  s.rows=0;
  source();
  refresh();
  if (active(s) && !s.paused) schedule();
}

function source() {
  const s = current;
  $("asm").hidden = !s.source;
  $("filename").textContent = showAssembly ? "Compiled assembly" : s.game.file;
  $("source").textContent = showAssembly || !s.source ? s.assembly : s.source;
  $("source").scrollTop = 0;
  $("asm").textContent = showAssembly ? "Show source" : "Show assembly";
}
function maze(s, raw) {
  ctx.font = '600 34px "Martian Mono", monospace';
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  [...raw].forEach((c,i) => {
    if (c==="/") return;
    const x=(i%33)*30, y=Math.floor(i/33)*60;
    const [bg,fg]=palette[c];
    ctx.fillStyle=bg; ctx.fillRect(x,y,30,60);
    ctx.fillStyle=fg; ctx.fillText(c,x+15,y+30);
  });
  // Snapshot RAM only at the input boundary, before another command can alter it.
  if (waiting(s)) {
    const words = s.tm ? s.cpu.content(TAPE.RAM).split(",").slice(1) : null;
    const read = (name,i=0) => {
      const addr=Number(s.program.names.get(name))+i;
      return words ? parseInt(words[addr]||"0",2) : s.cpu.ram.get(addr)??0;
    };
    s.map = Array.from({length:256},(_,i)=>read("map",i));
    s.player = [read("px"),read("py"),read("ang")];
  }
  const map=$("map").getContext("2d");
  s.map.forEach((wall,i)=>{
    map.fillStyle=wall?"#7a0719":"#241238"; map.fillRect(i%16*30,(i>>4)*30,30,30);
  });
  const [x,y,a]=s.player;
  map.save(); map.translate(x*30/4096,y*30/4096); map.rotate(a*Math.PI/8);
  map.fillStyle="#f7b618"; map.beginPath(); map.moveTo(21,0); map.lineTo(-11,11); map.lineTo(-11,-11); map.fill(); map.restore();
  s.log="32 × 16 characters · "+s.frame+" turns";
}

// The simulator writes one bit per cell. A row is displayable as soon
// as the final OUT delimiter passes the output head, even on a slow frame.
function preview(s) {
  const stride = (s.game.bits+1)*s.w;
  const rows = Math.min(s.h,Math.floor((outputEnd(s)-s.offset)/stride));
  if (rows <= s.rows) return;
  const raw = s.cpu.read(TAPE.OUTPUT,s.offset+s.rows*stride,s.offset+rows*stride);
  const pixels = raw.slice(0,-1).split(";");
  const part = ctx.createImageData(s.w,rows-s.rows);
  pixels.forEach((bits,i)=>part.data.set(rgb565(parseInt(bits,2)),4*i));
  ctx.putImageData(part,0,s.rows);
  s.rows=rows;
}
function rgb565(rgb) {
  return [(rgb>>11)*255/31, ((rgb>>5)&63)*255/63, (rgb&31)*255/31, 255];
}

function paint(s, raw) {
  if (s.id==="maze") { maze(s,raw); return; }
  const words=raw.slice(0,-1).split(";").map(v=>parseInt(v,2));
  const count=s.w*s.h;
  const image=ctx.createImageData(s.w,s.h);
  for(let i=0;i<count;i++){
    const [r,g,b]=rgb565(words[i]);
    if(s.id==="sunrift") image.data.set([r,g,b,255],4*i);
    else {
      ctx.fillStyle="rgb("+r+","+g+","+b+")";
      ctx.fillRect(i%16*40,Math.floor(i/16)*40,38,38);
    }
  }
  if(s.id==="sunrift"){
    ctx.putImageData(image,0,0);
    const [x,y,z,yaw,,held,found,target,action]=words.slice(count);
    const names=["Air","Shale","Moss","Cedar","Coral","Sunstone"];
    const notice=["Aim at "+names[target],"Mined","Placed "+names[held],"No space or target","Blocked"][action];
    s.log=(found===3?"All sunstones found!":found+"/3 sunstones")+" · "+notice+" · "+["N","NE","E","SE","S","SW","W","NW"][yaw]+" "+[x,y,z].join(",")+" · Island "+s.seed;
    for (const button of $("keys").children) if (+button.dataset.value<60) button.setAttribute("aria-pressed",+button.dataset.value===48+held);
  }else if(s.id==="life") s.log="Generation "+words[count]+" · "+words[count+1]+" alive";
  else s.log="Score "+words[count]+" · "+(["Heading "+["","up","right","down","left"][words[count+2]],"Game over","Board full!"][words[count+1]]);
}

function inspect(s) {
  const cpu=s.cpu;
  if(s.tm){
    if($("inside").getBoundingClientRect().top<innerHeight){
      const total=cpu.steps-s.movesStart;
      for(const [i,bar] of [...$("units").children].entries()){
        bar.hidden=!s.costs[i];
        bar.children[1].value=total?s.costs[i]/total:0;
        bar.lastChild.textContent=fmt(s.costs[i]);
      }
      const touched=cpu.touched();
      STRAND.tapes.forEach(([name],i)=>{
        const h=cpu.head[i], line=$("tapes").children[i], cells=line.lastChild.children;
        line.classList.toggle("touched",touched.includes(i));
        cells[0].textContent=cpu.read(i,h-38,h);
        cells[1].textContent=cpu.read(i,h,h+1);
        cells[2].textContent=cpu.read(i,h+1,h+39);
      });
    }
    $("state").textContent=STRAND.states[cpu.state][0]+" · "+fmt(cpu.steps)+" moves overall";
  }else{
    $("state").textContent=["ACC  "+cpu.acc,"X    "+cpu.x,"Y    "+cpu.y,"PC   "+cpu.pc,"Carry  "+Number(cpu.carry),
      "Stack depth  "+cpu.stack.length,"Instructions  "+fmt(cpu.instructions)].join("\n");
  }
}
function refresh(){
  const s=current,cpu=s.cpu;
  const inst=cpu.instructions-(s.tm&&waiting(s)?1:0)-s.start;
  const moves=s.tm?cpu.steps-s.movesStart:0;
  const time=s.elapsed;
  $("instructions").textContent=fmt(inst);
  $("moves").textContent=s.tm?fmt(moves):"—";
  $("elapsed").textContent=time<1000?time.toFixed(1)+" ms":(time/1000).toFixed(2)+" s";
  $("rate").textContent=time?fmt(Math.round(1000*(s.tm?moves:inst)/time)):"—";
  $("phase").textContent=s.error || (s.paused?"Paused":active(s)?"Drawing":waiting(s)?"Frame complete":"Finished")+" · "+s.game.bits+" bits";
  $("progress").value=Math.min(1,(outputEnd(s)-s.offset)/s.expected);
  if(s.tm&&s.id==="sunrift"&&active(s))preview(s);
  $("loading").hidden=(!!s.buffer||s.rows>0)&&!s.error&&!s.paused;
  $("loading").textContent=s.error||(s.paused?"Paused":"Drawing…");
  $("result").textContent=s.log;
  $("auto").textContent=s.auto?"Stop":"Play";
  $("auto").disabled=s.paused||!!s.error||(!active(s)&&!waiting(s));
  $("pause").disabled=!!s.error||(!active(s)&&!s.paused);
  $("pause").textContent=s.paused?"Resume":"Pause";
  for (const button of $("keys").children) button.disabled=s.paused||!!s.error||(!waiting(s)&&!(s.auto&&s.id==="snake"));
  inspect(s);
}
function schedule(){ channel.port2.postMessage(version); }
channel.port1.onmessage=event=>{
  if(event.data!==version)return;
  const s=current,cpu=s.cpu;
  if(s.paused||!active(s))return;
  try{
    const start=performance.now();
    do {
      if(s.tm)cpu.run(50000,-1,s.costs);
      else cpu.run(20000);
    } while(active(s)&&performance.now()-start<12);
    s.elapsed+=performance.now()-start;
    if(active(s)){
      if(!s.updated||performance.now()-s.updated>65){refresh();s.updated=performance.now()}
      schedule();
      return;
    }
    if(!waiting(s)&&cpu.status!=="halted")throw Error("Machine "+cpu.status);
    const raw=s.tm?cpu.read(TAPE.OUTPUT,s.offset,outputEnd(s)):cpu.output.slice(s.offset);
    if(raw.length!==s.expected)throw Error("Unexpected frame length "+raw.length);
    s.buffer=raw;
    paint(s,raw);
    if(!waiting(s))s.auto=false;
    refresh();
    if(s.auto)timer=setTimeout(()=>command(s.queued??0),s.game.delay);
  }catch(error){
    s.error=error.message;s.auto=false;refresh();console.error(error);
  }
};
function command(value){
  const s=current;
  if(s.error||s.paused)return;
  if(!waiting(s)){
    if(s.auto&&s.id==="snake"&&active(s))s.queued=value;
    return;
  }
  clearTimeout(timer);
  s.queued=null;
  if(!s.tm)s.cpu.output="";
  s.rows=0;
  s.offset=outputEnd(s);
  s.start=s.cpu.instructions-(s.tm?1:0);
  s.movesStart=s.cpu.steps;
  s.costs.fill(0);
  s.elapsed=0;s.frame++;
  s.cpu.feed(value);
  refresh();schedule();
}

for(const unit of UNITS){
  const line=document.createElement("div");
  line.innerHTML='<span></span><progress max="1"></progress><span></span>';
  line.firstChild.textContent=unit;
  line.children[1].setAttribute("aria-label",unit);
  $("units").append(line);
}
for(const [name] of STRAND.tapes){
  const line=document.createElement("div");
  line.className="tape";
  line.innerHTML='<span class="label"></span><div class="cells"><span></span><b></b><span></span></div>';
  line.firstChild.textContent=name;
  $("tapes").append(line);
}
for(const game of Object.values(games)){
  const row=$("numbers").insertRow();
  for(const value of [game.title,game.size.join(" × "),game.bits,...game.benchmark.map(fmt)])row.insertCell().textContent=value;
}
$("asm").onclick=()=>{showAssembly=!showAssembly;source()};
$("fast").onclick=()=>{if(current.tm)select(current.id,"fast")};
$("tm").onclick=()=>{if(!current.tm)select(current.id,"tm")};
$("reset").onclick=()=>select(current.id,engines[current.id],true);
$("resolution").onchange=()=>select(current.id,engines[current.id],true,+$("resolution").value);
$("island").onclick=()=>select(current.id,engines[current.id],true,current.scale,(current.seed+1)%1000);
$("auto").onclick=()=>{
  current.auto=!current.auto;
  clearTimeout(timer);
  if(current.auto&&waiting(current))command(0);
  refresh();
};
$("pause").onclick=()=>{
  cancel();
  current.paused=!current.paused;
  if(!current.paused)schedule();
  refresh();
};
if(!document.fullscreenEnabled)$("full").hidden=true;
$("full").onclick=()=>document.fullscreenElement?document.exitFullscreen():$("play").requestFullscreen();
document.onfullscreenchange=()=>$("full").textContent=document.fullscreenElement?"Exit full screen":"Full screen";
view.onclick=e=>{
  if(current.id==="sunrift")command(109);
  if(current.id==="life"){
    const rect=view.getBoundingClientRect();
    const x=Math.floor((e.clientX-rect.left)*16/rect.width), y=Math.floor((e.clientY-rect.top)*12/rect.height);
    if(x>=0&&x<16&&y>=0&&y<12)command(16+16*y+x);
  }
};
view.oncontextmenu=e=>{if(current.id==="sunrift"){e.preventDefault();command(112)}};
document.addEventListener("keydown",e=>{
  if(e.ctrlKey||e.altKey||e.metaKey||e.target.tagName==="SELECT"||$("play").getBoundingClientRect().bottom<80)return;
  if(e.key===" "&&e.target.closest("button,a"))return;
  const key=current.game.keys.find(([k])=>k===(e.key.length===1?e.key.toLowerCase():e.key));
  if(key){e.preventDefault();command(key[1])}
});
new IntersectionObserver(()=>inspect(current)).observe($("inside"));
function route(){
  const id=location.hash.slice(1);
  if(Object.hasOwn(games,id)){
    if(current?.id!==id)select(id,engines[id]??"tm");
  }else if(!current)select("maze","tm");
}
window.onhashchange=route;
route();
