// The patterns in the page's Life displays do what the page says they do.
const assert=require("assert"),fs=require("fs"),path=require("path"),zlib=require("zlib");
const site=path.join(__dirname,"..","site");
const {Tree,readBlocks,Gate,Giant,WIDE,HIGH,END}=require(path.join(site,"life.js"));
const LIFE=new Function(fs.readFileSync(path.join(site,"life-data.js"),"utf8")+";return LIFE")();

// The fast engine against the plain rule
const N=256,tree=Tree();
function block(g,l,x,y){
  if(l===2){let b=0; for(let i=0;i<16;i++)b|=g[(y+(i>>2))*N+x+(i&3)]<<i; return b}
  const h=1<<l-1;
  return tree.join(block(g,l-1,x,y),block(g,l-1,x+h,y),block(g,l-1,x,y+h),block(g,l-1,x+h,y+h));
}
let seed=1;
for(const power of [0,1,2,3,5]){
  let g=new Uint8Array(N*N);
  for(let y=96;y<160;y++)for(let x=96;x<160;x++)g[y*N+x]=(seed=seed*48271%2147483647)%5<2?1:0;
  tree.speed(power);
  const fast=tree.advance(tree.advance(block(g,8,0,0)));
  for(let k=0;k<2<<power;k++){
    const h=new Uint8Array(N*N);
    for(let y=1;y<N-1;y++)for(let x=1;x<N-1;x++){
      let n=0;
      for(let v=-1;v<2;v++)for(let u=-1;u<2;u++)if(u||v)n+=g[(y+v)*N+x+u];
      h[y*N+x]=n===3||n===2&&g[y*N+x]?1:0;
    }
    g=h;
  }
  assert.equal(fast,block(g,8,0,0),"2**"+power+" steps");
}

// The giant cells end where the small ones began: a window onto the ships inside one lit giant cell
const giant=Giant(tree,readBlocks(tree,zlib.gunzipSync(Buffer.from(LIFE.giant,"base64")).toString()));
const lit=(root,i,j)=>tree.pop[giant.at(root,i,j)]>45000?1:0;
const differ=root=>{
  let n=0;
  for(let j=1;j<HIGH-1;j++)for(let i=1;i<WIDE-1;i++)n+=lit(root,i,j)!==giant.small(i,j);
  return n;
};
let root=giant.first,done=0;
assert(differ(root)>0);
for(const [power,until] of [[3,512],[6,END]]){
  tree.speed(power);
  for(;done<until;done+=1<<power){
    if(tree.full)[root,giant.first]=tree.keep([root,giant.first]);
    root=tree.advance(root);
  }
}
assert.equal(done,END);
assert.equal(differ(root),0);

// The gate, for every setting in every order. Whatever came before, even a burst of quick
// flips, it settles into the same beat with nothing left over.
const gate=Gate(LIFE.gate),settled={};
const run=n=>{while(n--)gate.step()};
const set=(a,b)=>{gate.wanted[0]=!!a; gate.wanted[1]=!!b};
const start=gate.cells.join("");
for(const [a,b,burst] of [[0,0],[1,0],[1,1],[0,1],[1,0,1],[0,1],[1,1],[1,0],[0,0,1],[1,1],[0,0],[0,1,1],[0,0]]){
  if(burst)for(let k=1;k<12;k++){set(k&1,k&2); run(k*17)}
  set(a,b);
  run(930);
  run(30-gate.age%30);
  assert.equal(gate.output,!(a&&b),`${a} NAND ${b}`);
  const now=gate.cells.join("");
  assert.equal(now,settled[`${a}${b}`]??=now,`${a}${b}`);
}
assert.equal(settled["00"],start);
