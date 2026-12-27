/* Conway's Game of Life, for the part of the page that explains why any of this works.
   One display zooms out from a spaceship to the same spaceship, built from giant cells. The other is a logic gate. */
// A quadtree that remembers every block it has worked out (Bill Gosper's HashLife).
// Nodes 0 to 65535 are the 4 by 4 blocks themselves, one bit a cell. The rest hold four smaller blocks.
function Tree(size=1<<21){
  const LEAF=65536,MASK=size*2-1;
  const nw=new Int32Array(size),ne=new Int32Array(size),sw=new Int32Array(size),se=new Int32Array(size);
  const pop=new Int32Array(size),level=new Uint8Array(size),table=new Int32Array(size*2);
  const one=new Uint8Array(LEAF); // the middle 2 by 2 of a 4 by 4 block, one step later
  const memory=[]; // what each block turns into, for every speed used so far
  let used=LEAF,power=0,next,empty=[];
  for(let b=0;b<LEAF;b++){
    let n=0,r=0;
    for(let i=b;i;i&=i-1)n++;
    pop[b]=n; level[b]=2;
    for(let k=0;k<4;k++){
      const x=1+(k&1),y=1+(k>>1);
      let c=0;
      for(let v=-1;v<2;v++)for(let u=-1;u<2;u++)if(u||v)c+=b>>((y+v)*4+x+u)&1;
      if(c===3||c===2&&b>>(y*4+x)&1)r|=1<<k;
    }
    one[b]=r;
  }
  function join(a,b,c,d){
    let h=Math.imul(a,0x9E3779B1)^Math.imul(b,0x85EBCA77)^Math.imul(c,0xC2B2AE3D)^Math.imul(d,0x27D4EB2F);
    h=(h^h>>>15)&MASK;
    for(let i;(i=table[h]);h=h+1&MASK)if(nw[i]===a&&ne[i]===b&&sw[i]===c&&se[i]===d)return i;
    if(used>=size)throw new RangeError("full");
    const i=used++;
    nw[i]=a; ne[i]=b; sw[i]=c; se[i]=d; level[i]=level[a]+1; pop[i]=pop[a]+pop[b]+pop[c]+pop[d];
    return table[h]=i;
  }
  // 4 by 4 blocks straddling two or four others
  const across=(a,b)=>(a>>2&0x3333)|(b&0x3333)<<2;
  const down=(a,b)=>a>>>8|(b&255)<<8;
  const inner=(a,b,c,d)=>down(across(a,b),across(c,d));
  const four=(a,b,c,d)=>{ // four 2 by 2 blocks make a 4 by 4
    const q=v=>(v&3)|(v&12)<<2;
    return q(a)|q(b)<<2|q(c)<<8|q(d)<<10;
  };
  function centre(n){
    const a=nw[n],b=ne[n],c=sw[n],d=se[n];
    return level[n]===3?inner(a,b,c,d):join(se[a],sw[b],ne[c],nw[d]);
  }
  function small(n){ // 8 by 8: the middle 4 by 4, one or two steps later
    const a=nw[n],b=ne[n],c=sw[n],d=se[n];
    const t=across(a,b),l=down(a,c),m=inner(a,b,c,d),r=down(b,d),u=across(c,d);
    const A=one[a],B=one[t],C=one[b],D=one[l],M=one[m],F=one[r],G=one[c],H=one[u],I=one[d];
    // nine 2 by 2 results, in a 6 by 6 square
    if(power)return four(one[four(A,B,D,M)],one[four(B,C,M,F)],one[four(D,M,G,H)],one[four(M,F,H,I)]);
    return middle(A,B,C,D,M,F,G,H,I);
  }
  const middle=(A,B,C,D,M,F,G,H,I)=>{ // the middle 4 by 4 of that square
    const bit=(v,k,to)=>(v>>k&1)<<to;
    return bit(A,3,0)|bit(B,2,1)|bit(B,3,2)|bit(C,2,3)|bit(D,1,4)|bit(M,0,5)|bit(M,1,6)|bit(F,0,7)
      |bit(D,3,8)|bit(M,2,9)|bit(M,3,10)|bit(F,2,11)|bit(G,1,12)|bit(H,0,13)|bit(H,1,14)|bit(I,0,15);
  };
  function result(n){ // the middle of a block, 2**power steps later (or as far as its size allows)
    if(next[n])return next[n]-1; // 0 is not worked out yet
    if(!pop[n])return nw[n];
    if(level[n]===3)return (next[n]=small(n)+1)-1;
    const a=nw[n],b=ne[n],c=sw[n],d=se[n];
    const A=result(a),B=result(join(ne[a],nw[b],se[a],sw[b])),C=result(b);
    const D=result(join(sw[a],se[a],nw[c],ne[c])),M=result(join(se[a],sw[b],ne[c],nw[d])),F=result(join(sw[b],se[b],nw[d],ne[d]));
    const G=result(c),H=result(join(ne[c],nw[d],se[c],sw[d])),I=result(d);
    const last=power>=level[n]-2?result:centre;
    const r=join(last(join(A,B,D,M)),last(join(B,C,M,F)),last(join(D,M,G,H)),last(join(M,F,H,I)));
    next[n]=r+1;
    return r;
  }
  function nothing(l){
    empty[2]=0;
    for(let i=3;i<=l;i++)empty[i]??=join(empty[i-1],empty[i-1],empty[i-1],empty[i-1]);
    return empty[l];
  }
  function grow(n){
    const e=nothing(level[n]-1);
    return join(join(e,e,e,nw[n]),join(e,e,ne[n],e),join(e,sw[n],e,e),join(se[n],e,e,e));
  }
  return {nw,ne,sw,se,pop,level,join,nothing,grow,
    get full(){return used>size*.9},
    speed(p){power=p; next=memory[p]??=new Int32Array(size)},
    advance(n){ // same size back, 2**power steps later; the edges stay empty
      return result(grow(n));
    },
    // Forget everything but these trees
    keep(roots){
      const map=new Map(),old=[];
      const list=i=>{if(i<LEAF)return i; let k=map.get(i); if(k===undefined){k=[list(nw[i]),list(ne[i]),list(sw[i]),list(se[i])]; k=old.push(k)-1+LEAF; map.set(i,k)} return k};
      const tops=roots.map(list);
      table.fill(0); used=LEAF; empty=[];
      for(const m of memory)m?.fill(0);
      const now=[],at=i=>i<LEAF?i:now[i-LEAF];
      for(const k of old)now.push(join(at(k[0]),at(k[1]),at(k[2]),at(k[3])));
      return tops.map(at);
    }};
}
// Golly's file format: 8 by 8 blocks drawn with dots and stars, then bigger blocks made of earlier lines
function readBlocks(tree,text){
  const ids=[0];
  for(const line of text.split("\n")){
    if(!line||line[0]==="["||line[0]==="#")continue;
    if(/^[.*$]/.test(line)){
      const quarter=[0,0,0,0];
      let x=0,y=0;
      for(const c of line){
        if(c==="$"){x=0; y++; continue}
        if(c==="*")quarter[(y>>2)*2+(x>>2)]|=1<<(y&3)*4+(x&3);
        x++;
      }
      ids.push(tree.join(...quarter));
    }else{
      const [size,...parts]=line.trim().split(" ").map(Number);
      ids.push(tree.join(...parts.map(i=>i?ids[i]:tree.nothing(size-1))));
    }
  }
  return ids.at(-1);
}

// A board of giant cells that copies its own inside. Every lit giant cell is full of small
// spaceships, all flying left. The board is laid out like a window onto those ships, so that
// after 4 turns it shows what the window showed at the start, 2048 times larger.
const TILE=2048,WIDE=68,HIGH=30,TURN=35328;
const WINDOW=[1004,1500]; // where the window is inside a giant cell
const END=4.5*TURN-256;   // giant cells light up a little after their turn begins, so wait for them
function Giant(tree,source){ // source is Golly's file, 15 by 15 giant cells
  const {nw,ne,sw,se,nothing,join}=tree;
  const find=(n,l,x,y,to)=>{
    while(l>to){
      const h=2**--l,right=x>=h,low=y>=h;
      n=(low?right?se:sw:right?ne:nw)[n];
      if(right)x-=h;
      if(low)y-=h;
    }
    return n;
  };
  const taken=(i,j)=>find(source,15,i*TILE,j*TILE,11);
  const lit=taken(3,3),dark=taken(1,1);
  const ships=new Uint8Array(WIDE*HIGH).map((_,k)=>{
    const x=WINDOW[0]+k%WIDE,y=WINDOW[1]+Math.floor(k/WIDE);
    return find(lit,11,x&~3,y&~3,2)>>((y&3)*4+(x&3))&1;
  });
  const small=(i,j)=>i<0?0:ships[j*WIDE+i];
  const edge=(k,n)=>k===0?0:k===n-1?14:1;
  const tile=(i,j)=>{
    if(i>=WIDE||j>=HIGH)return nothing(11);
    const x=edge(i,WIDE),y=edge(j,HIGH);
    if(x!==1||y!==1)return taken(x,y);
    return small(i-2,j)?lit:dark; // two cells further back, which is how far a ship flies in 4 turns
  };
  const build=(l,i,j)=>{
    if(l===11)return tile(i,j);
    const h=2**(l-12);
    return join(build(l-1,i,j),build(l-1,i+h,j),build(l-1,i,j+h),build(l-1,i+h,j+h));
  };
  return {small,first:build(18,0,0),at:(root,i,j)=>find(root,18,i*TILE,j*TILE,11)};
}

// A NAND gate. Four guns fire gliders and crossing gliders destroy each other. A switch is
// an eater, a small shape that swallows gliders, placed in front of a gun to silence it.
function Gate({width,height,cells,eaters,output}){
  let now=new Uint8Array(width*height),then=new Uint8Array(width*height),age=0,seen=-99;
  let x=0,y=0,count="";
  for(const c of cells){
    if(c>="0"&&c<="9"){count+=c; continue}
    let n=+count||1;
    count="";
    if(c==="$"){y+=n; x=0}
    else if(c==="b")x+=n;
    else while(n--)now[y*width+x++]=1;
  }
  const on=[false,false],wanted=[false,false];
  function flip(i){ // both eaters start in place, so both switches start off
    const us=eaters[i].map(p=>p[0]),vs=eaters[i].map(p=>p[1]);
    // an eater going back takes the place of the glider passing at that moment
    for(let v=Math.min(...vs)-1;v<=Math.max(...vs)+1;v++)now.fill(0,v*width+Math.min(...us)-1,v*width+Math.max(...us)+2);
    if(on[i])for(const [u,v] of eaters[i])now[v*width+u]=1;
    on[i]=!on[i];
  }
  return {width,height,wanted,on,
    get cells(){return now},
    get age(){return age},
    get output(){return age-seen<45},
    step(){
      // the guns repeat every 30 steps, and at the start of a beat a flip leaves no debris
      if(age%30===0)for(const i of [0,1])if(on[i]!==wanted[i])flip(i);
      for(let y=1;y<height-1;y++)for(let x=1,k=y*width+1;x<width-1;x++,k++){
        const n=now[k-width-1]+now[k-width]+now[k-width+1]+now[k-1]+now[k+1]+now[k+width-1]+now[k+width]+now[k+width+1];
        then[k]=n===3||n===2&&now[k]?1:0;
      }
      [now,then]=[then,now];
      age++;
      const [l,t,r,b]=output;
      for(let y=t;y<b;y++)for(let x=l;x<r;x++)if(now[y*width+x])seen=age;
    }};
}
if(typeof module!=="undefined")module.exports={Tree,readBlocks,Gate,Giant,WIDE,HIGH,END};

if(typeof document!=="undefined")(()=>{
  const $=id=>document.getElementById(id),box=$("why");
  const calm=matchMedia("(prefers-reduced-motion: reduce)").matches;
  const seen={zoom:false,gate:false};
  let playing=!calm,ready=false,loud=false;

  // ---- cells made of cells
  // The view is 36 cells wide at the start and 36 giant cells wide at the end. Zoom and time both
  // grow evenly, and one turn takes about a second at either end, so the end runs into the start.
  const LENGTH=45,VIEW=36,GROWTH=Math.log(TURN),PACE=END*GROWTH/LENGTH/(TURN-1);
  const LAG=.2;                          // of a turn, before giant cells light up
  const BUDGET=12;                       // milliseconds of work in a frame
  const SEEN=[38,15],HOME=[38,14];       // the middle of the window, and the lit giant cell it is in
  const HALF=2**17,start=[],still=[];    // still: the point that never moves on the screen
  for(const k of [0,1]){
    start[k]=HOME[k]*TILE+WINDOW[k]+SEEN[k]-HALF;
    still[k]=(TILE*start[k]-(SEEN[k]*TILE-HALF))/(TILE-1);
  }
  let tree,giant,root,done=0,power=0,clock=0,rounds=0,boards;
  const zoom=$("zoom-life"),zc=zoom.getContext("2d");
  if(innerWidth<720){zoom.width=768; zoom.height=432}
  const sheet=document.createElement("canvas"),sc=sheet.getContext("2d");
  let picture;
  function drawZoom(){
    const W=zoom.width,H=zoom.height,part=clock/LENGTH,grown=TILE**part;
    const s=grown*VIEW/W,depth=Math.max(0,Math.log2(s)),k=Math.floor(depth),between=depth-k;
    const block=1<<k; // cells to a pixel of the sheet. One canvas pixel is s cells
    const left=still[0]+grown*(start[0]-still[0])-W*s/2,top=still[1]+grown*(start[1]-still[1])-H*s/2;
    const x0=Math.floor(left/block),y0=Math.floor(top/block);
    const w=Math.ceil(W*s/block)+2,h=Math.ceil(H*s/block)+2;
    if(sheet.width<w||sheet.height<h){sheet.width=Math.max(w,W*2+2); sheet.height=Math.max(h,H*2+2)}
    if(!picture||picture.width!==w||picture.height!==h)picture=sc.createImageData(w,h);
    const data=new Uint32Array(picture.data.buffer),{nw,ne,sw,se,pop}=tree;
    data.fill(0xff000000);
    // A pixel is lit if any cell in it is. The dark pixels beside it, in the same block of four,
    // light up as the next size comes closer, so sizes change without a jump.
    const near=0xff000000|Math.round(between*255)*0x010101;
    const dot=(x,y,on)=>{if(x>=0&&y>=0&&x<w&&y<h)data[y*w+x]=on?0xffffffff:near};
    const quad=(x,y,a,b,c,d)=>{dot(x,y,a); dot(x+1,y,b); dot(x,y+1,c); dot(x+1,y+1,d)};
    (function walk(n,l,x,y){ // x and y count sheet pixels
      if(!pop[n])return;
      const size=2**(l-k),half=size/2;
      if(x>=w||y>=h||x+size<=0||y+size<=0)return;
      if(l===2){
        for(let i=0;i<4;i++){
          const b=n>>[0,2,8,10][i]&0x33,u=x+(i&1)*half,v=y+(i>>1)*half;
          if(k===1)dot(u,v,b); // reached only by way of a lit block
          else if(b)quad(u,v,b&1,b&2,b&16,b&32);
        }
      }else if(l===k+1)quad(x,y,pop[nw[n]],pop[ne[n]],pop[sw[n]],pop[se[n]]);
      else{walk(nw[n],l-1,x,y); walk(ne[n],l-1,x+half,y); walk(sw[n],l-1,x,y+half); walk(se[n],l-1,x+half,y+half)}
    })(root,18,-HALF/block-x0,-HALF/block-y0);
    sc.putImageData(picture,0,0);
    zc.fillStyle="#000"; zc.fillRect(0,0,W,H);
    zc.imageSmoothingEnabled=s>.3;
    zc.drawImage(sheet,0,0,w,h,(x0*block-left)/s,(y0*block-top)/s,w*block/s,h*block/s);
    // Last of all, giant cells become plain cells: the seams between them fade
    const fade=Math.max(0,Math.min(1,(part-.95)/.045));
    if(!fade)return;
    zc.globalAlpha=fade*fade*(3-2*fade);
    zc.fillRect(0,0,W,H);
    zc.fillStyle="#fff";
    const side=TILE/s,board=boards[Math.max(0,Math.min(4,Math.floor(done/TURN-LAG)))];
    for(const [i,j] of board)zc.fillRect((i*TILE-HALF-left)/s,(j*TILE-HALF-top)/s,side,side);
    zc.globalAlpha=1;
  }
  function plain(){ // the giant board as plain cells, for turns 0 to 4
    let now=new Set();
    for(let j=1;j<HIGH-1;j++)for(let i=1;i<WIDE-1;i++)if(giant.small(i-2,j))now.add(j*99+i);
    const list=[];
    for(let turn=0;turn<5;turn++){
      list.push([...now].map(k=>[k%99,Math.floor(k/99)]));
      const count=new Map();
      for(const k of now)for(const d of [-100,-99,-98,-1,1,98,99,100])count.set(k+d,(count.get(k+d)??0)+1);
      now=new Set([...count].filter(([k,n])=>n===3||n===2&&now.has(k)).map(([k])=>k));
    }
    return list;
  }
  function rewind(){root=giant.first; done=0; power=0}
  function moveZoom(dt){
    const rate=PACE*TURN**(clock/LENGTH),end=performance.now()+BUDGET;
    const due=Math.min(END,PACE*LENGTH/GROWTH*(TURN**((clock+dt)/LENGTH)-1));
    const best=Math.min(8,Math.max(0,Math.floor(Math.log2(rate/30))));
    const last=clock+dt>=LENGTH;
    let late=false;
    while(done+(1<<power)<=due||last&&done<END){
      if(late=performance.now()>end)break;
      if(best>power&&done%(2<<power)===0)power++; // every speed divides END
      tree.speed(power);
      if(tree.full)[root,giant.first]=tree.keep([root,giant.first]);
      root=tree.advance(root);
      done+=1<<power;
    }
    if(!late)clock+=dt; // a slow device takes longer, but misses nothing
    if(clock>=LENGTH){clock-=LENGTH; rounds++; rewind()}
    const across=VIEW*TILE**(clock/LENGTH);
    $("zoom-note").textContent=`${Math.round(across).toLocaleString("en")} cells across. ${Math.round(rate).toLocaleString("en")} steps a second.`;
    if(loud)sing();
  }

  // A tone that climbs forever: each voice rises, fades out at the top and returns at the bottom
  let sound,voices;
  function sing(){
    const up=(rounds+clock/LENGTH)*5; // five octaves a round
    voices.forEach(([tone,level],i)=>{
      const place=(i+up)%voices.length,shape=Math.sin(Math.PI*place/voices.length)**2;
      if(place<.1)level.gain.value=0;
      tone.frequency.value=32*2**place;
      level.gain.setTargetAtTime(shape*.05,sound.currentTime,.05);
    });
  }
  function hush(){sound?.[loud&&playing&&box.open&&seen.zoom?"resume":"suspend"]()}
  $("zoom-sound").onclick=()=>{
    loud=!loud;
    $("zoom-sound").setAttribute("aria-pressed",loud);
    if(!sound){
      sound=new AudioContext();
      voices=Array.from({length:8},()=>{
        const tone=sound.createOscillator(),level=sound.createGain();
        level.gain.value=0;
        tone.connect(level).connect(sound.destination);
        tone.start();
        return [tone,level];
      });
    }
    hush();
  };

  // ---- the gate
  const gc=$("gate-life").getContext("2d");
  let gate,due=0,image;
  function drawGate(){
    const {width,height,cells}=gate,c=$("gate-life");
    if(!image){c.width=width; c.height=height; image=gc.createImageData(width,height)}
    const data=new Uint32Array(image.data.buffer);
    for(let k=0;k<cells.length;k++)data[k]=cells[k]?0xffcdf0ff:0xff000000;
    gc.putImageData(image,0,0);
    const text=gate.output?"on":"off";
    if($("gate-out").textContent!==text)$("gate-out").textContent=text;
    $("gate-lamp").classList.toggle("lit",gate.output);
  }
  function moveGate(dt){
    due=Math.min(due+dt*90,8);
    while(due>=1){gate.step(); due--}
  }
  for(const [i,id] of ["gate-a","gate-b"].entries())$(id).onclick=()=>{
    if(!ready)return;
    gate.wanted[i]=!gate.wanted[i];
    $(id).setAttribute("aria-pressed",gate.wanted[i]);
    $(id).textContent=`${"AB"[i]} is ${gate.wanted[i]?"on":"off"}`;
    if(!playing)play(true);
  };

  let last=0,frame=0;
  function tick(now){
    frame=0;
    const dt=Math.min(.1,(now-last)/1000);
    last=now;
    if(seen.zoom){if(playing)moveZoom(dt); drawZoom()}
    if(seen.gate){if(playing)moveGate(dt); drawGate()}
    if(playing)wake();
  }
  function wake(){
    if(!frame&&ready&&box.open&&(seen.zoom||seen.gate))frame=requestAnimationFrame(tick);
  }
  function play(yes){
    playing=yes;
    $("zoom-play").textContent=yes?"Pause":"Play";
    last=performance.now();
    hush();
    wake();
  }
  play(playing);
  $("zoom-play").onclick=()=>play(!playing);
  const watch=new IntersectionObserver(entries=>{
    for(const e of entries)seen[e.target===zoom?"zoom":"gate"]=e.isIntersecting;
    last=performance.now();
    hush();
    wake();
  });
  let asked=false;
  box.addEventListener("toggle",()=>{
    last=performance.now();
    hush();
    wake();
    if(asked||!box.open)return;
    asked=true;
    const script=document.createElement("script"); // the patterns, only for those who look
    script.src="life-data.js";
    script.onload=async()=>{
      const zipped=Uint8Array.from(atob(LIFE.giant),c=>c.charCodeAt(0));
      const text=await new Response(new Blob([zipped]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
      gate=Gate(LIFE.gate);
      tree=Tree();
      giant=Giant(tree,readBlocks(tree,text));
      boards=plain();
      rewind();
      ready=true;
      $("zoom-note").textContent=playing?"":"Press Play to zoom out.";
      watch.observe(zoom);
      watch.observe($("gate-life"));
    };
    script.onerror=()=>{asked=false; $("zoom-note").textContent="The patterns did not load. Close this and open it again to retry."};
    document.head.append(script);
  });
})();
