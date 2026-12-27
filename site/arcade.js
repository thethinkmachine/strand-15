// The arcade. Each game is a program that takes a key and draws on the screen of docs/screen.md, and screen.js reads what it wrote.
// Three of them write a page of letters, and this page draws a road, a cave and a chessboard from it. docs/arcade.md has more.
(() => {
"use strict";
const AGAIN = "again";
const LEFT = ["ArrowLeft",1,"←","Left"], RIGHT = ["ArrowRight",2,"→","Right"];
const UP = title => ["ArrowUp",4,"↑",title], DOWN = title => ["ArrowDown",8,"↓",title], NEW = title => ["Enter",32,title];
// The games that move by themselves, for as long as a key is held down. The first key starts them.
const flight = { size: [40,30], play: true, hold: true };
const games = {
  city: {
    ...flight, title: "Grand Tape Auto VI", file: "city.c", size: [160,120], steps: 40,
    about: "Steal cars, lose the cops",
    guide: "Al and Ada want to be rich. Follow the pink pin, and do as you like on the way. E gets you in and out of cars and boats. Space shoots, or robs the shop or bank next to you on foot. Q changes to the other partner, and loses you a star. F slows everyone else down, until you press it again. A garage resprays your car, and then nobody is looking for you.",
    pad: [LEFT,UP("Up"),RIGHT,DOWN("Down")],
    keys: [[" ",16,"Shoot or rob"],["e",101,"Get in or out"],["q",113,"Change partner"],["f",102,"Focus"],NEW("New story")]
  },
  canyon: {
    ...flight, title: "Canyon Run", file: "canyon.c", steps: 72,
    about: "Fly low between the pillars",
    guide: "Hold the arrow keys to steer your glider. Dodge the pillars, go over and under the bridges, and fly through the yellow rings for speed, points and a repair. It gets faster, and four crashes end the run.",
    pad: [LEFT,UP("Climb"),RIGHT,DOWN("Dive")], keys: [NEW("New run")]
  },
  trench: {
    ...flight, title: "Star Trench", file: "trench.c", steps: 66,
    about: "Shoot the turrets, dodge the towers",
    guide: "Hold the arrow keys to steer and Space to fire. Red turrets are worth 10. A golden port ends each level, low on the floor: hit it for 50 and a full shield.",
    pad: [LEFT,UP("Climb"),RIGHT,DOWN("Dive")], keys: [[" ",16,"Fire"],NEW("New run")]
  },
  rally: {
    ...flight, title: "Night Rally", file: "rally.c", steps: 50,
    about: "Beat the clock on a dark road",
    guide: "The car speeds up by itself. Steer with the left and right arrows, hold up to go flat out and down to brake. Bends push you outwards, and grass slows you down. Each checkpoint, a white band across the road, gives you more time.",
    pad: [LEFT,UP("Faster"),RIGHT,DOWN("Brake")], keys: [NEW("New race")]
  },
  tunnel: {
    ...flight, title: "Tunnel Rush", file: "tunnel.c", steps: 96,
    about: "Spin round to find the gap",
    guide: "Your ship clings to the wall of a tunnel. Go round it with the left and right arrows, and be at the gap when a red gate arrives. Later gates have smaller gaps and score more.",
    pad: [LEFT,RIGHT], keys: [NEW("New run")]
  },
  marble: {
    ...flight, title: "Marble Drop", file: "marble.c", steps: 118,
    about: "Roll and jump over nothing",
    guide: "Steer with the left and right arrows and jump with up or Space. The tiles float over a long drop, and golden ones are worth 5. You have three marbles.",
    pad: [LEFT,UP("Jump"),RIGHT], keys: [[" ",16,"Jump"],NEW("New game")]
  },
  maze: {
    title: "3D Maze", file: "maze.c", size: [40,32],
    about: "Find the gems, then the way out",
    guide: "Walk into the three golden gems to collect them, then reach the exit. It turns from red to green when it opens. Every level is a new maze.",
    pad: [LEFT,UP("Walk forward"),RIGHT,DOWN("Walk back")],
    keys: [["n",110,"New maze"]]
  },
  sunrift: {
    title: "Sunrift", file: "sunrift.c", size: [25,15],
    about: "Fly, mine and build on an island",
    guide: "Mine all three golden sunstones. The first is in your sights. Fly through the arch, and build with four materials. Clicking mines and right-clicking places.",
    pad: [],
    keys: Object.entries({w:"Forward",s:"Back",a:"Left",d:"Right",q:"Turn left",e:"Turn right",r:"Look up",f:"Look down",
      i:"Fly up",k:"Fly down",m:"Mine",p:"Place",1:"Shale",2:"Moss",3:"Cedar",4:"Coral"})
      .map(([key, title]) => [key, key.charCodeAt(0), title])
      .sort((a,b) => Number(a[1]<60)-Number(b[1]<60))
  },
  snake: {
    title: "Snake", file: "snake.c", size: [256,192], play: true,
    about: "Eat, grow and mind the rocks",
    guide: "Press Play and steer to the pink fruit. Every fifth one raises the pace, drops a rock and leaves a green bonus worth three. Without Play, each arrow takes one step. Enter starts a new game.",
    pad: [LEFT,UP("Up"),RIGHT,DOWN("Down")], keys: [NEW("New game")]
  },
  race: {
    title: "Drift Circuit", file: "race.c", size: [33,13], board: road, play: true,
    about: "Hold the bends at full speed",
    guide: "Clear 96 segments with your hull in one piece. Steer with the left and right arrows, and look two bends ahead before you speed up. Play keeps the car rolling. Without it, each key is one turn. A perfect run takes 26.",
    pad: [LEFT,UP("Faster"),RIGHT,DOWN("Slower")], keys: [[" ",16,"Coast"],["n",AGAIN,"New race"]]
  },
  rogue: {
    title: "Lantern Deep", file: "rogue.c", size: [20,12], board: cave,
    about: "Three floors of goblins and gold",
    guide: "Find the stairs on each floor, the white arrow, and get out with as much gold as you can. Walk into a goblin to strike it first. Pink potions heal. Every step gives the goblins a turn.",
    pad: [LEFT,UP("Up"),RIGHT,DOWN("Down")], keys: [["n",AGAIN,"New game"]]
  },
  chess: {
    title: "Pocket chess", file: "chess.c", size: [8,8], board: chess, typed: true,
    about: "Play the machine, or a friend",
    guide: "Click a piece and then its square, or type a move like e2e4. Computer move plays for whoever is next. Castle with e1g1, and promote with e7e8q.",
    pad: [],
    keys: [["c",32,"Computer move"],["n",AGAIN,"New game"]]
  }
};
const UNIT = [40,58];                     // the size of a letter on a board, and the height of a row of road
const sizes = [null,[25,15],[49,29],[105,61],[209,121]];
const sessions = new Map(), engines = {sunrift:"fast",chess:"fast"};
const view = $("view"), ctx = view.getContext("2d");
const channel = new MessageChannel();
let current, version = 0, timer, film, near = false;
const active = s => s.cpu.status === "ready";
const waiting = s => s.cpu.status === "waiting";
const outputEnd = s => s.tm ? s.cpu.head[TAPE.OUTPUT] : s.cpu.output.length;

function create(id, tm, scale, seed) {
  const game = games[id], program = assemble(ARCADE[game.file].assembly);
  const [w,h] = id === "sunrift" ? sizes[scale] : game.size;
  const word = program.word(id === "sunrift" ? [36,seed,scale] : []);
  return {id,tm,game,program,word,scale,seed,w,h,cpu:tm ? new Machine(word,true) : new FastCPU(word,true),
    screen:new Screen(),read:0,keys:new Screen.Keyboard(),feed:[],frames:[],shown:0,began:0,
    start:0,movesStart:0,elapsed:0,paused:false,auto:false,over:false,log:"",error:""};
}

function cancel() {
  version++;
  stopFilm();
  clearTimeout(timer);
}
function select(id, engine, reset=false, scale, seed) {
  cancel();
  if (current) current.auto = false;
  engines[id] = engine;
  const key = id+"-"+engine, old = sessions.get(key);
  if (!old || reset) sessions.set(key, create(id,engine==="tm",scale ?? old?.scale ?? (engine==="tm"?1:3),seed ?? old?.seed ?? 0));
  const s = current = sessions.get(key);
  s.keys.clear();
  $("title").textContent = s.game.title;
  $("guide").textContent = s.game.guide;
  $("file").textContent = s.game.file;
  $("listing").textContent = ARCADE[s.game.file].source;
  $("listing").scrollTop = 0;
  for (const card of $("games").children) card.setAttribute("aria-pressed", card.dataset.game===id);
  $("engine").value = engine;
  $("resolution").value = s.scale;
  $("sizes").hidden = $("aim").hidden = id!=="sunrift";
  $("map").hidden = id!=="maze"&&id!=="city";
  $("map").setAttribute("aria-label", id==="city"?"Map of the city, with you, your partner, the police and the pin":"Map of the maze, with your position, the gems and the exit");
  $("play").hidden = !s.game.play;
  $("typed").hidden = !s.game.typed;
  $("typed-move").value = s.from = "";
  $("pause").hidden = $("progress").hidden = !(s.tm && id==="sunrift");
  const buttons = (list, big) => list.map(([key,value,title,label]) => {
    const button = document.createElement("button");
    button.className = big ? "button" : "button plain";
    button.textContent = big || key===" " ? title : (key.length>1?key:key.toUpperCase())+" "+title;
    if (label) button.setAttribute("aria-label", label);
    button.dataset.value = value;
    if (s.game.hold && value < 32) {
      button.onpointerdown = e => { button.setPointerCapture(e.pointerId); press(value); };
      button.onpointerup = button.onpointercancel = () => s.keys.release(value);
      button.onclick = e => { if (!e.detail) { press(value); s.keys.release(value); } };   // from the keyboard
    } else button.onclick = () => { press(value); current.keys.release(value); };
    return button;
  });
  $("pad").replaceChildren(...buttons(s.game.pad, true));
  $("pad").hidden = !s.game.pad.length;
  $("keys").replaceChildren(...buttons(s.game.keys, false));
  if (id==="sunrift") {
    const island = document.createElement("button");
    island.className = "button plain";
    island.textContent = "New island";
    island.onclick = () => select("sunrift",engines.sunrift,true,current.scale,(current.seed+1)%1000);
    $("keys").append(island);
  }
  shape(s,view);
  view.setAttribute("aria-label", s.game.title+". "+s.game.guide);
  view.style.cursor = id==="sunrift" ? "crosshair" : id==="chess" ? "pointer" : "default";
  $("map").getContext("2d").clearRect(0,0,480,480);
  timeline(s);
  if (s.frames.length) show(s,s.shown);
  refresh();
  if (active(s) && !s.paused) schedule();
}

// What the program has written since the last time
function listen(s) {
  const end=outputEnd(s);
  s.screen.add(s.tm?s.cpu.read(TAPE.OUTPUT,s.read,end):s.cpu.output.slice(s.read));
  s.read=end;
}

// The maps show more than the screen does. They are read from the program's own variables in RAM when a frame is done,
// before another key can alter them.
const peek = {
  maze: ram => ({cells:ram("map",256),me:["px","py","ang","gems"].map(name=>ram(name)[0])}),
  city: ram => ({cells:ram("map",256),me:["X","Y","target","who","both"].map(name=>ram(name)[0]),on:ram("on",11),x:ram("ex",11),y:ram("ey",11)}),
  sunrift: ram => ({held:ram("held")[0]})
};
function memory(s) {
  const words = s.tm ? s.cpu.content(TAPE.RAM).split(",").slice(1) : null;
  return (name,count=1) => {
    const at=Number(s.program.names.get("g_"+name));
    return Array.from({length:count},(_,i)=>words ? parseInt(words[at+i]||"0",2) : s.cpu.ram.get(at+i)??0);
  };
}
const maps = {
  maze(map, {cells,me:[x,y,angle,gems]}) {
    const colours=["#241238","#7a0719","#ffe04f",gems===3?"#4ee49b":"#ff6b6b"];
    for (let i=0;i<225;i++) {
      const u=i%15, v=Math.floor(i/15);
      map.fillStyle=colours[cells[16*v+u]]; map.fillRect(u*32,v*32,32,32);
    }
    map.save(); map.translate(x/128,y/128); map.rotate(angle*Math.PI/8);
    map.fillStyle="white"; map.beginPath(); map.moveTo(18,0); map.lineTo(-11,12); map.lineTo(-11,-12); map.fill(); map.restore();
  },
  city(map, {cells,me:[left,top,target,who,together],on,x,y}) {
    const colours=["#18a8c8","#ffe0a0","#3a7058","#54ac54",...Array(4).fill("#8a7f9c"),"#ff3090","#ff9030","#50ff90","#ffffff","#18a8c8","#8a7f9c"];
    const box=(colour,x,y,w,h=w)=>{ map.fillStyle=colour; map.fillRect(x,y,w,h); };
    // 30 dots a block, which is 32 steps
    cells.forEach((block,i)=>{
      const u=i%16*30, v=(i>>4)*30;
      if(block<3)return box(colours[block],u,v,30);
      box("#4d4a5c",u,v,30,block===12?10:30);
      if(block===12)box(colours[0],u,v+10,30,20); else box(colours[block],u+10,v+10,20);
    });
    const mark=(colour,x,y,size)=>{ box("#201830",x*30/32-size-3,y*30/32-size-3,2*size+6); box(colour,x*30/32-size,y*30/32-size,2*size); };
    mark("#ff3090",target%16*32+20,(target>>4)*32+20,9);
    if(!together)mark(who?"#20d0c0":"#ff50a0",x[9],y[9],6);
    for(const police of [4,5])if(on[police])mark("#4060ff",x[police],y[police],6);
    mark("white",left,top,8);
  }
};

function shape(s, canvas) {
  [canvas.width,canvas.height] = s.game.board ? [s.w*UNIT[0],s.h*(s.id==="race"?UNIT[1]:UNIT[0])] : [s.w,s.h];
  canvas.style.imageRendering = s.game.board ? "auto" : "";
}

// Boards of letters. Each function draws one page and returns the lines that are not on the board.
function road(ctx, lines) {
  const [u,v] = UNIT;
  const box = (colour,x,y,w=1,h=1) => { ctx.fillStyle=colour; ctx.fillRect(x*u,y*v,w*u,h*v); };
  box("#ffb27a",0,0,33);
  ctx.fillStyle = "#7d4a86";
  for (let at=lines[0].indexOf("^^"); at>=0; at=lines[0].indexOf("^^",at+2)) {
    ctx.beginPath(); ctx.moveTo((at-4)*u,v); ctx.lineTo((at+1)*u,4); ctx.lineTo((at+6)*u,v); ctx.fill();
  }
  let car;
  for (let y=1; y<13; y++) {
    const line=lines[y], from=line.indexOf("|"), to=line.lastIndexOf("|");
    box(y&1?"#2f8f5b":"#2a8453",0,y,33);
    box(y&1?"#4b4560":"#464059",from,y,to-from+1);
    for (let x=0; x<33; x++) {
      const c=line[x];
      if (c==="*") { box("#1c6340",x+.1,y+.15,.8,.7); box("#5cc07d",x+.25,y+.15,.5,.35); }
      else if (c==="|") box(y&1?"#fff3d2":"#e0364a",x+.2,y,.6);
      else if (c===":") box("#ffdf76",x+.4,y+.15,.2,.7);
      if (c==="^"||c==="X"&&line[x-1]!=="X") car ??= [c==="X"?x+1:x,y,c==="X"];
    }
  }
  if (car) {
    const [x,y,crashed]=car, body=crashed?"#8a8296":"#f7b618";
    box("#1a1024",x-1,y+.1,.6,.8); box("#1a1024",x+1.4,y+.1,.6,.8);
    box(body,x-.7,y-.15,2.4,1.05); box("#241238",x-.2,y+.05,1.4,.4);
    box(crashed?"#ff633e":"#c4122f",x-.6,y+.65,.5,.2); box(crashed?"#ff633e":"#c4122f",x+1.1,y+.65,.5,.2);
  }
  return lines.slice(13);
}
function cave(ctx, lines) {
  const u=UNIT[0], box=(colour,x,y,w,h)=>{ ctx.fillStyle=colour; ctx.fillRect(x*u,y*u,w*u,h*u); };
  const dot=(colour,x,y,r)=>{ ctx.fillStyle=colour; ctx.beginPath(); ctx.arc(x*u,y*u,r*u,0,7); ctx.fill(); };
  for (let y=0; y<12; y++) for (let x=0; x<20; x++) {
    const c=lines[y][x];
    if (c==="#") { box("#4d3568",x,y,1,1); box("#74559a",x,y,1,.68); continue; }
    box((x+y)&1?"#1d1a33":"#211e3a",x,y,1,1);
    if (c==="$") { dot("#c98a12",x+.5,y+.56,.24); dot("#ffdf76",x+.5,y+.5,.24); }
    else if (c==="!") { box("#fff3d2",x+.42,y+.16,.16,.2); dot("#ff9db8",x+.5,y+.58,.24); }
    else if (c===">") { ctx.fillStyle="white"; ctx.beginPath(); ctx.moveTo((x+.28)*u,(y+.2)*u); ctx.lineTo((x+.8)*u,(y+.5)*u); ctx.lineTo((x+.28)*u,(y+.8)*u); ctx.fill(); }
    else if (c==="g") { dot("#43c78b",x+.5,y+.54,.32); box("#43c78b",x+.1,y+.34,.8,.14); box("#1a1024",x+.34,y+.46,.1,.14); box("#1a1024",x+.56,y+.46,.1,.14); }
    else if (c==="@") { dot("#f7b61830",x+.5,y+.5,.5); box("#f7b618",x+.24,y+.42,.52,.46); dot("#fff3d2",x+.5,y+.3,.2); }
  }
  return lines.slice(12);
}
function chess(ctx, lines, from) {
  const u=UNIT[0];
  ctx.textAlign="center"; ctx.textBaseline="middle";
  for (let y=0; y<8; y++) for (let x=0; x<8; x++) {
    const c=lines[y][2+2*x], dark=(x+y)&1, square="abcdefgh"[x]+(8-y), kind="kqrbnp".indexOf(c.toLowerCase());
    ctx.fillStyle=square===from?"#ff9db8":lines[9].startsWith("Last")&&lines[9].slice(10).includes(square)?(dark?"#c99a2e":"#ffdf76"):dark?"#aa6e52":"#ffe4ad";
    ctx.fillRect(x*u,y*u,u,u);
    if (kind>=0) {
      const piece=String.fromCharCode(9818+kind)+"\ufe0e";
      ctx.font=u*.74+"px 'Segoe UI Symbol', 'DejaVu Sans', serif";
      ctx.lineWidth=3; ctx.strokeStyle="#241238"; ctx.strokeText(piece,(x+.5)*u,(y+.54)*u);
      ctx.fillStyle=c===c.toLowerCase()?"#241238":"white"; ctx.fillText(piece,(x+.5)*u,(y+.54)*u);
    }
    ctx.fillStyle="#241238"; ctx.font="bold "+u*.17+"px monospace";
    if (!x) ctx.fillText(8-y,(x+.1)*u,(y+.14)*u);
    if (y===7) ctx.fillText(square[0],(x+.9)*u,(y+.88)*u);
  }
  return lines.slice(9);
}

function paint(s, frame) {
  const last=s.shown===s.frames.length-1;
  if (s.game.board) {
    s.log=s.game.board(ctx,frame.text.split("\n"),s.from).filter(Boolean).join(" · ").replaceAll("  "," · ")+
      (s.cpu.status==="halted"&&last?" · Press N to play again":"");
    return;
  }
  Screen.paint(view,frame.picture);
  s.log=frame.text.trim().replace(/\n+| {2,}/g," · ")+(s.id==="sunrift"?" · Island "+s.seed:"");
  maps[s.id]?.($("map").getContext("2d"),frame);
  if (s.id==="sunrift")for (const button of $("keys").children) if (+button.dataset.value<60) button.setAttribute("aria-pressed",+button.dataset.value===48+frame.held);
}

// Every frame of a session is kept, up to a limit, to look back at. A new key goes on from the last one.
function keep(s, frame) {
  s.frames.push(frame);
  const most=Math.max(20,Math.min(400,Math.floor(3e7/(frame.picture?.pixels??frame.text).length)));
  if(s.frames.length>most)s.frames.shift();
  s.shown=s.frames.length-1;
  if(s===current){ timeline(s); show(s,s.shown); }
}
function timeline(s) {
  $("timeline").hidden=s.frames.length<2;
  $("position").max=Math.max(0,s.frames.length-1);
}
function show(s, i) {
  s.shown=i;
  $("position").value=i;
  $("frame").textContent=(i+1)+" of "+s.frames.length;
  paint(s,s.frames[i]);
  $("result").textContent=s.log;
}
function stopFilm(){ clearInterval(film); film=null; $("replay").textContent="Replay"; }

function refresh(){
  const s=current,cpu=s.cpu,drawing=active(s)&&!s.paused;
  const n=s.tm?cpu.steps-s.movesStart:cpu.instructions-s.start;
  const time=s.elapsed<100?s.elapsed.toFixed(1)+" ms":(s.elapsed/1000).toFixed(2)+" s";
  $("walked").textContent=s.error || (s.paused?"Paused after ":drawing?"Drawing: ":"This frame took ")+
    comma(n)+(s.tm?" moves":" instructions")+(drawing?"":" in "+time);
  if(s.game.hold&&s.auto&&s.gap){
    // Numbers that change with every frame can't be read. Only finished frames count.
    if(!drawing&&(!s.told||performance.now()-s.told>500)){
      s.told=performance.now();
      s.pace=Math.round(1000/s.gap)+" frames a second, "+comma(Math.round(n/1000)*1000)+(s.tm?" moves":" instructions")+" each";
    }
    if(s.pace)$("walked").textContent=s.pace;
  }
  if(s.tm&&s.id==="sunrift"){
    // The first frame grows on the tape, and so do the others: this many lines of w colours, with 7 numbers in front
    $("progress").value=Math.min(1,(outputEnd(s)-s.began)/((s.w+7)*s.h*21));
    if(drawing){ listen(s); const picture=s.screen.take(); if(picture)Screen.paint(view,picture); }
  }
  $("result").textContent=s.log;
  $("play").textContent=s.auto?"Stop":"Play";
  $("pause").disabled=!active(s);
  $("pause").textContent=s.paused?"Resume":"Pause";
}
function schedule(){ if(near)channel.port2.postMessage(version); }
channel.port1.onmessage=event=>{
  if(event.data!==version)return;
  const s=current,cpu=s.cpu;
  if(s.paused||!active(s))return;
  try{
    const start=performance.now();
    do {
      if(s.tm)cpu.run(50000);
      else cpu.run(20000);
      if(waiting(s)&&s.feed.length)cpu.feed(s.feed.shift());
    } while(active(s)&&performance.now()-start<12);
    s.elapsed+=performance.now()-start;
    if(active(s)){
      if(!s.updated||performance.now()-s.updated>65){refresh();s.updated=performance.now()}
      schedule();
      return;
    }
    if(!waiting(s)&&cpu.status!=="halted")throw Error("Machine "+cpu.status);
    listen(s);
    // Walking into a wall of the cave prints nothing
    if(s.screen.shown!==s.last){ s.last=s.screen.shown; keep(s,{...s.last,...peek[s.id]?.(memory(s))}); }
    if(!waiting(s)){ s.auto=false; s.keys.clear(); }
    // A game that has set its pace to 0 is over, and nothing goes on without a key
    const over=!!s.game.play&&waiting(s)&&!s.screen.pace;
    if(over&&!s.over){ s.auto=false; s.ended=performance.now(); }
    s.over=over;
    refresh();
    if(s.auto)timer=setTimeout(()=>send(s.keys.next()),Math.max(0,s.screen.pace-(performance.now()-s.sent)));
    else if(s.keys.queue.length)send(s.keys.next());
  }catch(error){
    s.error=error.message;s.auto=false;refresh();console.error(error);
  }
};
// A key, or a button that stands for one
function press(value){
  const s=current;
  if(value===AGAIN){select(s.id,engines[s.id],true);return;}
  if(s.error||s.paused||!active(s)&&!waiting(s))return;
  if(!s.auto&&s.over&&s.game.hold&&performance.now()-s.ended<700)return;   // that key was meant for the last run
  if(!s.auto&&(s.game.hold||s.over&&value===32)){ s.keys.press(value); begin(); return; }
  s.keys.press(value);                               // and it waits there while a frame is drawn
  if(!s.auto&&waiting(s))send(s.keys.next());
}
// From here on the game goes on by itself. One that is over starts again.
function begin(){
  const s=current;
  if(s.error)return;
  clearTimeout(timer);
  if(s.over&&outputEnd(s)>4e7){                      // a clean tape now and then
    select(s.id,engines[s.id],true);
    current.auto=true;
    return;
  }
  s.auto=true; s.gap=s.sent=s.told=0; s.pace="";
  if(s.over)s.keys.queue=[32];
  if(waiting(s))send(s.keys.next());
  refresh();
}
function send(value){
  const s=current;
  clearTimeout(timer);
  stopFilm();
  s.from="";
  const now=performance.now();
  if(s.auto&&s.sent&&now-s.sent<1000)s.gap=s.gap?s.gap*.9+(now-s.sent)*.1:now-s.sent;
  s.sent=now;
  const [first,...rest]=typeof value==="string"?[...value].map(c=>c.charCodeAt(0)):[value];
  s.feed=rest;
  if(!s.tm){ s.cpu.output=""; s.read=0; }
  s.began=outputEnd(s);
  s.start=s.cpu.instructions-(s.tm?1:0);
  s.movesStart=s.cpu.steps;
  s.elapsed=0;
  s.cpu.feed(first);
  refresh();schedule();
}

const element=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});
for(const [id,game] of Object.entries(games)){
  const card=element("button","");
  card.className="card";
  card.dataset.game=id;
  card.append(document.createElement("canvas"),element("b",game.title),element("span",game.about));
  card.onclick=()=>{ history.replaceState(null,"","#"+id); select(id,engines[id]??"tm"); view.focus({preventScroll:true}); $("screen").scrollIntoView({block:"nearest"}); };
  $("games").append(card);
}
const later=window.requestIdleCallback??(f=>setTimeout(f,200));
function thumbnails(){
  for(const card of $("games").children){
    // The pictures on the cards are the games' own first frames, from the fast engine
    const s=create(card.dataset.game,false,2,0), canvas=card.firstChild;
    s.cpu.run(1e7); listen(s);
    shape(s,canvas);
    if(s.id==="chess")canvas.style.objectPosition="top";
    if(s.game.board)s.game.board(canvas.getContext("2d"),s.screen.text.split("\n"));
    else Screen.paint(canvas,s.screen.picture);
    if(s.game.steps)later(()=>{
      // A view from further on says more about these than an empty start
      for(let i=0;i<s.game.steps;i++){ s.cpu.output=""; s.read=0; s.cpu.feed(0); s.cpu.run(1e7); listen(s); }
      Screen.paint(canvas,s.screen.picture);
    });
  }
}
$("engine").onchange=()=>select(current.id,$("engine").value);
$("word").onclick=()=>downloadWord(current.game.file,current.word);
$("again").onclick=()=>select(current.id,engines[current.id],true);
$("resolution").onchange=()=>select(current.id,engines[current.id],true,+$("resolution").value);
$("play").onclick=()=>{
  stopFilm();
  if(current.auto){ current.auto=false; clearTimeout(timer); }
  else if(current.cpu.status==="halted"){ select(current.id,engines[current.id],true); current.auto=true; }
  else begin();
  refresh();
  if(current.auto)view.focus({preventScroll:true});
};
$("pause").onclick=()=>{
  cancel();
  current.paused=!current.paused;
  if(!current.paused)schedule();
  refresh();
};
if(!document.fullscreenEnabled)$("full").hidden=true;
$("full").onclick=()=>document.fullscreenElement?document.exitFullscreen():$("cabinet").requestFullscreen();
document.onfullscreenchange=()=>$("full").textContent=document.fullscreenElement?"Exit full screen":"Full screen";
view.onclick=e=>{
  const s=current;
  if(s.id==="sunrift")press(109);
  if(s.id!=="chess"||!waiting(s))return;
  const r=view.getBoundingClientRect();
  const square="abcdefgh"[Math.min(7,Math.floor(8*(e.clientX-r.left)/r.width))]+(8-Math.min(7,Math.floor(8*(e.clientY-r.top)/r.height)));
  if(s.from&&s.from!==square){ send(s.from+square+" "); return; }        // 32 is Enter
  s.from=s.from?"":square;
  stopFilm(); show(s,s.frames.length-1);
};
$("position").oninput=()=>{ stopFilm(); show(current,+$("position").value); };
$("replay").onclick=()=>{
  if(film){ stopFilm(); return; }
  const s=current;
  if(s.auto){ s.auto=false; clearTimeout(timer); refresh(); }
  let i=0;
  show(s,i); $("replay").textContent="Stop";
  film=setInterval(()=>{ show(s,++i); if(i>=s.frames.length-1)stopFilm(); },170);
};
$("typed").onsubmit=e=>{
  e.preventDefault();
  const move=$("typed-move").value.trim();
  if(move&&waiting(current)){ send(move+" "); $("typed-move").value=""; }
};
view.oncontextmenu=e=>{if(current.id==="sunrift"){e.preventDefault();press(112)}};
// Keys only work inside the game, so that they still scroll the rest of the page.
$("cabinet").addEventListener("keydown",e=>{
  if(e.ctrlKey||e.altKey||e.metaKey||["SELECT","INPUT"].includes(e.target.tagName))return;
  if([" ","Enter"].includes(e.key)&&e.target.tagName==="BUTTON")return;
  const pressed=e.key.length===1?e.key.toLowerCase():e.key;
  const key=[...current.game.pad,...current.game.keys].find(([k])=>k===pressed);
  if(!key)return;
  e.preventDefault();
  if(e.repeat&&(current.auto||current.game.hold))return;
  press(key[1]);
});
document.addEventListener("keyup",e=>{
  const pressed=e.key.length===1?e.key.toLowerCase():e.key;
  const key=[...current.game.pad,...current.game.keys].find(([k])=>k===pressed);
  if(key)current.keys.release(key[1]);
});
window.addEventListener("blur",()=>current?.keys.clear());
// #snake and the others open a game
function route(){
  const id=location.hash.slice(1);
  if(!Object.hasOwn(games,id))return;
  if(current?.id!==id)select(id,engines[id]??"tm");
  $("arcade").scrollIntoView();
}
// Lay everything out now, so that links further down the page land in the right place. But draw
// nothing on the tapes until the arcade is near the screen, and play nothing once it is gone.
thumbnails();
select("city","tm");
new IntersectionObserver(entries=>{
  near=entries.at(-1).isIntersecting;
  if(near){ if(active(current)&&!current.paused){cancel();schedule()} }
  else if(current.auto){ current.auto=false; clearTimeout(timer); refresh(); }
},{rootMargin:"300px"}).observe($("arcade"));
window.addEventListener("hashchange",route);
route();
})();
