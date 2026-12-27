// The arcade. Each game is a program that takes a key and prints a frame, as pixels or as a board of letters.
// docs/arcade.md has the formats.
(() => {
"use strict";
const AGAIN = "again";
// The keys of the games that move by themselves are added together, for as long as they are held down.
const LEFT = ["ArrowLeft",1,"←","Left"], RIGHT = ["ArrowRight",2,"→","Right"];
const UP = title => ["ArrowUp",4,"↑",title], DOWN = title => ["ArrowDown",8,"↓",title];
const flight = { size: [40,30], bits: 16, words: 6, play: true, hold: true, again: 32 };
const games = {
  city: {
    ...flight, title: "Grand Tape Auto VI", file: "city.c", size: [160,120], chip: true, steps: 40,
    about: "Steal cars, lose the cops",
    guide: "Al and Ada want to be rich. Follow the pink pin, and do as you like on the way. E gets you in and out of cars and boats. Space shoots, or robs the shop or bank next to you on foot. Q changes to the other partner, and loses you a star. F slows everyone else down. A garage resprays your car, and then nobody is looking for you.",
    pad: [LEFT,UP("Up"),RIGHT,DOWN("Down")],
    keys: [[" ",16,"Shoot or rob"],["e",64,"Get in or out"],["q",128,"Change partner"],["f",256,"Focus"],["n",32,"New story"]],
    events: ["","Job done!","You took it. The owner saw you","Crunch!","The police rammed you","Shots fired at you","An alligator bit you","Hey! That was a pedestrian","Bang!",
      "HALTED. Off to the hospital, which is not free","REJECTED. The police kept a quarter of your money","You split up","Give me the money…","You robbed it! Now run",
      "A new colour. Nobody is looking for you","That was the big one. Tape City is yours","Delivered! +$250","Together again"],
    jobs: ["Get into the red car (E)","Pick up your partner at the pin","Rob a 24H shop, like the one at the pin: stop there, get out (E) and hold Space","Lose the police: respray your car at the garage, or hide",
      "Wade into the swamp and take the airboat (E). Mind the alligators","Take the boat round to the beach in the east","Rob the bank on the island","Get to the VI hotel with no stars","The story is over, but the city never halts. Deliver to the pin"]
  },
  canyon: {
    ...flight, title: "Canyon Run", file: "canyon.c", columns: true, steps: 72,
    about: "Fly low between the pillars",
    guide: "Hold the arrow keys to steer your glider. Dodge the pillars, go over and under the bridges, and fly through the yellow rings for speed, points and a repair. It gets faster, and four crashes end the run.",
    pad: [LEFT,UP("Climb"),RIGHT,DOWN("Dive")], keys: [["n",32,"New run"]],
    events: ["","Through the ring! +10","Crash!"]
  },
  trench: {
    ...flight, title: "Star Trench", file: "trench.c", columns: true, steps: 66,
    about: "Shoot the turrets, dodge the towers",
    guide: "Hold the arrow keys to steer and Space to fire. Red turrets are worth 10. A golden port ends each level, low on the floor: hit it for 50 and a full shield.",
    pad: [LEFT,UP("Climb"),RIGHT,DOWN("Dive")], keys: [[" ",16,"Fire"],["n",32,"New run"]],
    events: ["","Hit! +10","Crash!","The port is gone! +50"]
  },
  rally: {
    ...flight, title: "Night Rally", file: "rally.c", words: 7, steps: 50,
    about: "Beat the clock on a dark road",
    guide: "The car speeds up by itself. Steer with the left and right arrows, hold up to go flat out and down to brake. Bends push you outwards, and grass slows you down. Each checkpoint, a white band across the road, gives you more time.",
    pad: [LEFT,UP("Faster"),RIGHT,DOWN("Brake")], keys: [["n",32,"New race"]],
    events: ["","Checkpoint! More time","Crash!"]
  },
  tunnel: {
    ...flight, title: "Tunnel Rush", file: "tunnel.c", steps: 96,
    about: "Spin round to find the gap",
    guide: "Your ship clings to the wall of a tunnel. Go round it with the left and right arrows, and be at the gap when a red gate arrives. Later gates have smaller gaps and score more.",
    pad: [LEFT,RIGHT], keys: [["n",32,"New run"]],
    events: ["","Through!","Crash!"]
  },
  marble: {
    ...flight, title: "Marble Drop", file: "marble.c", steps: 118,
    about: "Roll and jump over nothing",
    guide: "Steer with the left and right arrows and jump with up or Space. The tiles float over a long drop, and golden ones are worth 5. You have three marbles.",
    pad: [LEFT,UP("Jump"),RIGHT], keys: [[" ",16,"Jump"],["n",32,"New game"]],
    events: ["","Gold! +5","There it goes…"]
  },
  maze: {
    title: "3D Maze", file: "maze.c", size: [40,32], columns: true, bits: 16, words: 6,
    about: "Find the gems, then the way out",
    guide: "Walk into the three golden gems to collect them, then reach the exit. It turns from red to green when it opens. Every level is a new maze.",
    pad: [["ArrowLeft",2,"←","Turn left"],["ArrowUp",1,"↑","Walk forward"],["ArrowRight",3,"→","Turn right"],["ArrowDown",4,"↓","Walk back"]],
    keys: [["n",5,"New maze"]]
  },
  sunrift: {
    title: "Sunrift", file: "sunrift.c", size: [25,15], bits: 20, words: 9,
    about: "Fly, mine and build on an island",
    guide: "Mine all three golden sunstones. The first is in your sights. Fly through the arch, and build with four materials. Clicking mines and right-clicking places.",
    pad: [],
    keys: Object.entries({w:"Forward",s:"Back",a:"Left",d:"Right",q:"Turn left",e:"Turn right",r:"Look up",f:"Look down",
      i:"Fly up",k:"Fly down",m:"Mine",p:"Place",1:"Shale",2:"Moss",3:"Cedar",4:"Coral"})
      .map(([key, title]) => [key, key.charCodeAt(0), title])
      .sort((a,b) => Number(a[1]<60)-Number(b[1]<60))
  },
  snake: {
    title: "Snake", file: "snake.c", size: [256,192], screen: true, play: true,
    about: "Eat, grow and mind the rocks",
    guide: "Press Play and steer to the pink fruit. Every fifth one raises the pace, drops a rock and leaves a green bonus worth three. Without Play, each arrow takes one step. Enter starts a new game.",
    pad: [LEFT,UP("Up"),RIGHT,DOWN("Down")], keys: [["Enter",32,"New game"]]
  },
  race: {
    title: "Drift Circuit", file: "race.c", size: [33,13], board: road, play: true, idle: 46, delay: 420,
    about: "Hold the bends at full speed",
    guide: "Clear 96 segments with your hull in one piece. Steer with the left and right arrows, and look two bends ahead before you speed up. Play keeps the car rolling. Without it, each key is one turn. A perfect run takes 26.",
    pad: [["ArrowLeft",97,"←","Left"],["ArrowUp",119,"↑","Faster"],["ArrowRight",100,"→","Right"],["ArrowDown",115,"↓","Slower"]],
    keys: [[" ",46,"Coast"],["n",AGAIN,"New race"]]
  },
  rogue: {
    title: "Lantern Deep", file: "rogue.c", size: [20,12], screen: true, board: cave,
    about: "Three floors of goblins and gold",
    guide: "Find the stairs on each floor, the white arrow, and get out with as much gold as you can. Walk into a goblin to strike it first. Pink potions heal. Every step gives the goblins a turn.",
    pad: [LEFT,UP("Up"),RIGHT,DOWN("Down")], keys: [["n",AGAIN,"New game"]]
  },
  chess: {
    title: "Pocket chess", file: "chess.c", size: [8,8], board: chess, typed: true,
    about: "Play the machine, or a friend",
    guide: "Click a piece and then its square, or type a move like e2e4. Computer move plays for whoever is next. Castle with e1g1, and promote with e7e8q.",
    pad: [],
    keys: [["c","?\n","Computer move"],["n",AGAIN,"New game"]]
  }
};
const UNIT = [40,58];                     // the size of a letter on a board, and the height of a row of road
const sizes = [null,[25,15],[49,29],[105,61],[209,121]];
const sessions = new Map(), engines = {sunrift:"fast",chess:"fast"};
const view = $("view"), ctx = view.getContext("2d");
const channel = new MessageChannel();
let current, version = 0, timer, film, near = false;
const held = new Set();                   // the keys that are down
let tapped = 0;                           // and those that were, since the last frame
const active = s => s.cpu.status === "ready";
const waiting = s => s.cpu.status === "waiting";
const outputEnd = s => s.tm ? s.cpu.head[TAPE.OUTPUT] : s.cpu.output.length;

function create(id, tm, scale, seed) {
  const game = games[id], program = assemble(ARCADE[game.file].assembly);
  const [w,h] = id === "sunrift" ? sizes[scale] : game.size;
  const word = program.word(id === "sunrift" ? [36,seed,scale] : id === "maze" ? [seed] : []);
  const cpu = tm ? new Machine(word,true) : new FastCPU(word,true);
  const expected = game.board||game.chip||game.screen ? 0 : (w*h+game.words)*(game.bits+1);
  return {id,tm,game,program,scale,seed,cpu,w,h,expected,rows:0,
    start:0,movesStart:0,offset:0,elapsed:0,paused:false,auto:false,queue:[],feed:[],screen:new Screen(),keys:new Screen.Keyboard(),frames:[],shown:0,log:"",error:""};
}

function cancel() {
  version++;
  stopFilm();
  clearTimeout(timer);
}
function select(id, engine, reset=false, scale, seed) {
  cancel();
  held.clear(); tapped = 0;
  if (current) current.auto = false;
  engines[id] = engine;
  const key = id+"-"+engine, old = sessions.get(key);
  if (!old || reset) sessions.set(key, create(id,engine==="tm",scale ?? old?.scale ?? (engine==="tm"?1:3),seed ?? old?.seed ?? 0));
  const s = current = sessions.get(key);
  s.queue.length = 0;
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
    button.textContent = big || key===" " ? title : key.toUpperCase()+" "+title;
    if (label) button.setAttribute("aria-label", label);
    button.dataset.value = value;
    if (s.game.hold && value !== 32) {
      button.onpointerdown = e => { button.setPointerCapture(e.pointerId); press(value); };
      button.onpointerup = button.onpointercancel = () => held.delete(value);
      button.onclick = e => { if (!e.detail) { press(value); held.delete(value); } };   // from the keyboard
    } else button.onclick = () => { command(value); current.keys.release(value); };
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
  s.rows=0;
  refresh();
  if (active(s) && !s.paused) schedule();
}

// The walls, gems and exit are in RAM. Read them when a frame is done, before another key can alter them.
function walls(s) {
  const words = s.tm ? s.cpu.content(TAPE.RAM).split(",").slice(1) : null;
  const at = Number(s.program.names.get("g_map"));
  return Array.from({length:256},(_,i)=>words ? parseInt(words[at+i]||"0",2) : s.cpu.ram.get(at+i)??0);
}
function maze(s, cells, [x,y,angle,gems,event,level]) {
  const map=$("map").getContext("2d");
  const colours=["#241238","#7a0719","#ffe04f",gems===3?"#4ee49b":"#ff6b6b"];
  for (let i=0;i<225;i++) {
    const u=i%15, v=Math.floor(i/15);
    map.fillStyle=colours[cells[16*v+u]]; map.fillRect(u*32,v*32,32,32);
  }
  map.save(); map.translate(x/128,y/128); map.rotate(angle*Math.PI/8);
  map.fillStyle="white"; map.beginPath(); map.moveTo(18,0); map.lineTo(-11,12); map.lineTo(-11,-12); map.fill(); map.restore();
  const notice=[gems===3?"The exit is open":"","Blocked","Took a gem","Locked: find every gem","Escaped! Press any key for the next maze"][event];
  s.log="Level "+level+" · "+gems+"/3 gems"+(notice?" · "+notice:"");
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
const letters = raw => raw.replace(/([01]+);/g,(_,v)=>String.fromCharCode(parseInt(v,2)));
// A message without a board, such as "Illegal move", goes under the board that was there.
function page(s, raw) {
  const text=letters(raw).split("\f").at(-1), rows=s.game.board===chess?9:s.h, last=s.frames.at(-1);
  if (!last||text.split("\n").length>rows) return text;
  return last.raw.split("\n").slice(0,rows).join("\n")+"\n"+text;
}

// The city is made for a picture chip, like the ones in the consoles of the eighties. The program sends its
// pictures as rectangles, once, and a palette for each time of day. After that, a frame is only where the
// view is, which blocks are in it, and a list of what moves.
function upload(s, raw) {
  const words=raw.slice(0,-1).split(";").map(v=>parseInt(v,2));
  let at=1;
  if(words[0]===1){
    s.pictures=Array.from({length:words[at++]},(_,n)=>{
      const size=n<16?64:16, cells=new Uint8Array(size*size);
      for(let count=words[at++]; count; count--){
        const place=words[at++], shape=words[at++], colour=place>>12|shape>>12<<4;
        const x=place&63, y=place>>6&63, w=(shape&63)+1, h=(shape>>6&63)+1;
        for(let v=y;v<y+h;v++)cells.fill(colour,v*size+x,v*size+x+w);
      }
      return cells;
    });
    s.city=words.slice(at,at+=256);
  }
  if(words[0]){
    s.palette=new Uint8ClampedArray(4*128);
    for(let i=1;i<=66;i++)s.palette.set(rgb565(words[at++]),4*i);
  }
  return {raw, words:words.slice(at), palette:s.palette};
}
function compose(s, {words,palette}, ctx) {
  const image=ctx.createImageData(s.w,s.h), [left,top]=words, blocks=words.slice(2,14);
  const dot=(x,y,colour)=>{ for(let i=0;i<4;i++)image.data[4*(y*s.w+x)+i]=palette[4*colour+i]; };
  for(let y=0;y<s.h;y++)for(let x=0;x<s.w;x++){
    const u=x+left%64, v=y+top%64;
    dot(x,y,s.pictures[blocks[(v>>6)*4+(u>>6)]][v%64*64+u%64]);
  }
  let at=14;
  for(;words[at];at+=3){
    // x and y are those of the middle, and 64 too high
    const x=words[at]-72, y=words[at+1]-72, what=words[at+2], cells=s.pictures[16+what%32];
    for(let v=0;v<16;v++)for(let u=0;u<16;u++){
      const colour=cells[(what&64?15-v:v)*16+(what&32?15-u:u)];
      if(colour&&x+u>=0&&x+u<s.w&&y+v>=0&&y+v<s.h)dot(x+u,y+v,colour===127?what>>7:colour);
    }
  }
  ctx.putImageData(image,0,0);
  return words.slice(at+1);
}
function town(s, [money,stars,health,focus,job,event,x,y,target,who,together,followers,vehicle,time,px,py,...police]) {
  const map=$("map").getContext("2d");
  const colours=["#18a8c8","#ffe0a0","#3a7058","#54ac54",...Array(4).fill("#8a7f9c"),"#ff3090","#ff9030","#50ff90","#ffffff","#18a8c8","#8a7f9c"];
  const box=(colour,x,y,w,h=w)=>{ map.fillStyle=colour; map.fillRect(x,y,w,h); };
  // 30 dots a block, which is 32 steps
  s.city.forEach((block,i)=>{
    const u=i%16*30, v=(i>>4)*30;
    if(block<3)return box(colours[block],u,v,30);
    box("#4d4a5c",u,v,30,block===12?10:30);
    if(block===12)box(colours[0],u,v+10,30,20); else box(colours[block],u+10,v+10,20);
  });
  const mark=(colour,x,y,size)=>{ box("#201830",x*30/32-size-3,y*30/32-size-3,2*size+6); box(colour,x*30/32-size,y*30/32-size,2*size); };
  mark("#ff3090",target%16*32+20,(target>>4)*32+20,9);
  if(!together)mark(who?"#20d0c0":"#ff50a0",px,py,6);
  for(let i=0;i<4;i+=2)if(police[i])mark("#4060ff",police[i],police[i+1],6);
  mark("white",x,y,8);
  s.log=s.game.jobs[job]+(event?" · "+s.game.events[event]:"")+" · $"+comma(10*money)+" · "+(stars?stars+(stars>1?" stars":" star")+" · ":"")+
    "Health "+health+" · Focus "+focus+" · "+(who?"Ada":"Al")+(together?" and "+(who?"Al":"Ada"):"")+" · "+comma(followers)+" followers";
}

function picture(s, words, ctx) {
  const count=s.w*s.h, image=ctx.createImageData(s.w,s.h);
  for(let i=0;i<count;i++){
    const colour=rgb565(words[i]);
    // Some games send their pictures by column
    image.data.set(colour,4*(s.game.columns?Math.floor(i/s.h)+i%s.h*s.w:i));
  }
  ctx.putImageData(image,0,0);
}

function paint(s, frame) {
  const {raw,cells}=frame;
  if (s.game.screen&&!s.game.board) {
    // docs/screen.md. A program that sets its pace to 0 is waiting for a key, and nothing goes on without one.
    Screen.paint(view,frame.picture);
    s.log=frame.text.trim().replace(/\n+| {2,}/g," · ");
    if(s.shown===s.frames.length-1&&(s.over=!frame.pace))s.auto=false;
    return;
  }
  if (s.game.chip) { town(s,compose(s,frame,ctx)); return; }
  if (s.game.board) {
    s.log=s.game.board(ctx,(raw??frame.text).split("\n"),s.from).filter(Boolean).join(" · ").replaceAll("  "," · ")+
      (s.cpu.status==="halted"&&s.shown===s.frames.length-1?" · Press N to play again":"");
    return;
  }
  const words=raw.slice(0,-1).split(";").map(v=>parseInt(v,2)), count=s.w*s.h;
  picture(s,words,ctx);
  if(s.id==="maze"){
    maze(s,cells,words.slice(count));
  }else if(s.id==="sunrift"){
    const [x,y,z,yaw,,held,found,target,action]=words.slice(count);
    const names=["Air","Shale","Moss","Cedar","Coral","Sunstone"];
    const notice=["Aim at "+names[target],"Mined","Placed "+names[held],"No space or target","Blocked"][action];
    s.log=(found===3?"All sunstones found!":found+"/3 sunstones")+" · "+notice+" · "+["N","NE","E","SE","S","SW","W","NW"][yaw]+" "+[x,y,z].join(",")+" · Island "+s.seed;
    for (const button of $("keys").children) if (+button.dataset.value<60) button.setAttribute("aria-pressed",+button.dataset.value===48+held);
  }else{
    const [score,best,left,level,event,over,speed]=words.slice(count);
    if(s.shown===s.frames.length-1&&over&&!s.over){ s.over=true; s.ended=performance.now(); s.auto=false; }
    s.log="Score "+score+" · Best "+best+" · "+(s.id==="rally"?"Time "+left+" · "+4*speed+" km/h":(s.id==="marble"?"Marbles ":"Shield ")+left)+
      " · Level "+level+(over?" · Game over. Press N or Play":event?" · "+s.game.events[event]:"");
  }
}

// Every frame of a session is kept, up to a limit, to look back at. A new key goes on from the last one.
function keep(s, frame) {
  s.frames.push(frame);
  const most=Math.max(20,Math.min(400,Math.floor(3e7/(frame.picture?.pixels??frame.raw??frame.text).length)));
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
    $("progress").value=Math.min(1,(outputEnd(s)-s.offset)/s.expected);
    if(active(s))preview(s);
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
    const raw=s.tm?cpu.read(TAPE.OUTPUT,s.offset,outputEnd(s)):cpu.output.slice(s.offset);
    if(s.expected&&raw.length!==s.expected)throw Error("Unexpected frame length "+raw.length);
    // Walking into a wall of the cave prints nothing
    if(raw&&s.game.screen){ s.screen.add(raw); keep(s,s.screen.shown); }
    else if(raw)keep(s,s.game.board?{raw:page(s,raw)}:s.game.chip?upload(s,raw):{raw,cells:s.id==="maze"?walls(s):null});
    if(!waiting(s)){s.auto=false;s.queue.length=0;}
    refresh();
    if(s.auto&&s.game.hold){
      // 20 frames a second at most
      timer=setTimeout(()=>{ const keys=[...held].reduce((a,b)=>a|b,tapped); tapped=0; send(s.queue.shift()??keys); },Math.max(0,50-(performance.now()-s.sent)));
    }
    else if(s.auto&&s.game.screen)timer=setTimeout(()=>send(s.keys.next()),Math.max(0,s.screen.pace-(performance.now()-s.sent)));
    else if(s.auto)timer=setTimeout(()=>send(s.queue.shift()??s.game.idle??0),s.game.delay);
    else if(s.queue.length)send(s.queue.shift());
  }catch(error){
    s.error=error.message;s.auto=false;refresh();console.error(error);
  }
};
function command(value){
  const s=current;
  if(value===AGAIN){select(s.id,engines[s.id],true);return;}
  if(s.error||s.paused||!active(s)&&!waiting(s))return;
  if(s.game.hold){ begin(true); return; }
  if(s.game.screen&&s.auto){ s.keys.press(value); return; }
  if(s.game.screen&&s.over&&value===32)s.auto=true;
  // Keys pressed while a frame is drawn wait for it
  if(waiting(s))send(value);
  else if(s.queue.length<2)s.queue.push(value);
}
// The games that move by themselves start at the first key
function press(value){
  const s=current;
  if(s.over&&performance.now()-s.ended<700)return;   // that key was meant for the last run
  held.add(value); tapped|=value;
  if(!s.auto)begin(s.over);
}
function begin(again){
  const s=current;
  if(s.error)return;
  clearTimeout(timer);
  if(again&&outputEnd(s)>4e7){                       // a clean tape now and then
    select(s.id,engines[s.id],true);
    current.auto=true;
    return;
  }
  s.auto=true; s.gap=s.sent=s.told=0; s.pace="";
  if(again){ s.over=false; tapped=0; if(waiting(s))send(s.game.again); else s.queue=[s.game.again]; }
  else if(waiting(s))send(0);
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
  if(!s.tm)s.cpu.output="";
  s.rows=0;
  s.offset=outputEnd(s);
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
// The pictures on the cards are the games' own first frames, from the fast engine.
function draw(s, canvas) {
  const to=canvas.getContext("2d");
  if(s.game.chip)compose(s,upload(s,s.cpu.output),to);
  else if(s.game.screen)Screen.paint(canvas,new Screen().add(s.cpu.output).picture);
  else picture(s,s.cpu.output.split(";",s.w*s.h).map(v=>parseInt(v,2)),to);
}
const later=window.requestIdleCallback??(f=>setTimeout(f,200));
function thumbnails(){
  for(const card of $("games").children){
    const s=create(card.dataset.game,false,2,0), canvas=card.firstChild;
    s.cpu.run(1e7);
    shape(s,canvas);
    if(s.id==="chess")canvas.style.objectPosition="top";
    if(s.game.board)s.game.board(canvas.getContext("2d"),(s.game.screen?new Screen().add(s.cpu.output).text:letters(s.cpu.output)).split("\n"));
    else draw(s,canvas);
    if(s.game.steps)later(()=>{
      // A view from further on says more about these than an empty start
      for(let i=0;i<s.game.steps;i++){ s.cpu.output=""; s.cpu.feed(0); s.cpu.run(1e7); }
      draw(s,canvas);
    });
  }
}
$("engine").onchange=()=>select(current.id,$("engine").value);
$("again").onclick=()=>select(current.id,engines[current.id],true);
$("resolution").onchange=()=>select(current.id,engines[current.id],true,+$("resolution").value);
$("play").onclick=()=>{
  if(current.game.hold&&!current.auto){ begin(current.over); view.focus({preventScroll:true}); return; }
  current.auto=!current.auto;
  clearTimeout(timer);
  stopFilm();
  current.queue.length=0;
  if(current.auto&&current.cpu.status==="halted"){select(current.id,engines[current.id],true);current.auto=true;}
  else if(current.auto&&waiting(current))send(current.over?32:current.game.idle??0);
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
  if(s.id==="sunrift")command(109);
  if(s.id!=="chess"||!waiting(s))return;
  const r=view.getBoundingClientRect();
  const square="abcdefgh"[Math.min(7,Math.floor(8*(e.clientX-r.left)/r.width))]+(8-Math.min(7,Math.floor(8*(e.clientY-r.top)/r.height)));
  if(s.from&&s.from!==square){ command(s.from+square+"\n"); return; }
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
  if(move&&waiting(current)){ command(move+"\n"); $("typed-move").value=""; }
};
view.oncontextmenu=e=>{if(current.id==="sunrift"){e.preventDefault();command(112)}};
// Keys only work inside the game, so that they still scroll the rest of the page.
$("cabinet").addEventListener("keydown",e=>{
  if(e.ctrlKey||e.altKey||e.metaKey||["SELECT","INPUT"].includes(e.target.tagName))return;
  if([" ","Enter"].includes(e.key)&&e.target.tagName==="BUTTON")return;
  const pressed=e.key.length===1?e.key.toLowerCase():e.key;
  const key=[...current.game.pad,...current.game.keys].find(([k])=>k===pressed);
  if(!key)return;
  e.preventDefault();
  if(e.repeat&&current.game.screen&&current.auto)return;
  if(!current.game.hold||key[1]===32)command(key[1]);
  else if(!e.repeat)press(key[1]);
});
document.addEventListener("keyup",e=>{
  const pressed=e.key.length===1?e.key.toLowerCase():e.key;
  const key=[...current.game.pad,...current.game.keys].find(([k])=>k===pressed);
  if(key){ held.delete(key[1]); current.keys.release(key[1]); }
});
window.addEventListener("blur",()=>{ held.clear(); current?.keys.clear(); });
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
