"use strict";
/* Small QR encoder (ISO/IEC 18004): byte mode, error level M, versions 1 to 6 (up to 106 bytes). Runs offline with no library. */
(function(){
const TOTAL=[0,26,44,70,100,134,172],ECC=[0,10,16,26,18,24,16],BLOCKS=[0,1,1,1,2,2,4],ALIGN=[0,0,18,22,26,30,34];
const EXP=new Uint8Array(512),LOG=new Uint8Array(256);for(let i=0,x=1;i<255;i++){EXP[i]=EXP[i+255]=x;LOG[x]=i;x<<=1;if(x&256)x^=0x11d}
const mul=(a,b)=>a&&b?EXP[LOG[a]+LOG[b]]:0;
function remainder(data,degree){
 let gen=[1];for(let i=0;i<degree;i++){const next=new Array(gen.length+1).fill(0);gen.forEach((c,j)=>{next[j]^=c;next[j+1]^=mul(c,EXP[i])});gen=next}
 const out=data.concat(new Array(degree).fill(0));for(let i=0;i<data.length;i++){const f=out[i];if(f)for(let j=0;j<gen.length;j++)out[i+j]^=mul(gen[j],f)}
 return out.slice(data.length);
}
const MASKS=[(r,c)=>(r+c)%2===0,r=>r%2===0,(r,c)=>c%3===0,(r,c)=>(r+c)%3===0,(r,c)=>(Math.floor(r/2)+Math.floor(c/3))%2===0,(r,c)=>r*c%2+r*c%3===0,(r,c)=>(r*c%2+r*c%3)%2===0,(r,c)=>((r+c)%2+r*c%3)%2===0];
function penalty(m){
 const n=m.length;let score=0,dark=0;
 for(const at of [(a,b)=>m[a][b],(a,b)=>m[b][a]])for(let a=0;a<n;a++){
  let run=1,line="";for(let b=0;b<n;b++){line+=at(a,b)?"1":"0";if(b&&at(a,b)===at(a,b-1)){run++;if(run===5)score+=3;else if(run>5)score++}else run=1}
  for(let b=0;b+11<=n;b++){const s=line.slice(b,b+11);if(s==="10111010000"||s==="00001011101")score+=40}
 }
 for(let r=0;r<n;r++)for(let c=0;c<n;c++){if(m[r][c])dark++;if(r&&c&&m[r][c]===m[r-1][c]&&m[r][c]===m[r][c-1]&&m[r][c]===m[r-1][c-1])score+=3}
 return score+Math.floor(Math.abs(dark*20-n*n*10)/(n*n))*10;
}
function matrix(text){
 const bytes=[...new TextEncoder().encode(text)],room=v=>TOTAL[v]-ECC[v]*BLOCKS[v];let version=1;while(version<=6&&bytes.length+2>room(version))version++;
 if(version>6)throw new RangeError("Too long for this QR encoder");
 let bits="0100"+bytes.length.toString(2).padStart(8,"0")+bytes.map(b=>b.toString(2).padStart(8,"0")).join("");const capacity=room(version)*8;
 bits+="0".repeat(Math.min(4,capacity-bits.length));bits+="0".repeat((8-bits.length%8)%8);const data=bits.match(/.{8}/g).map(b=>parseInt(b,2));for(let p=0xec;data.length<room(version);p^=0xec^0x11)data.push(p);
 const count=BLOCKS[version],small=Math.floor(data.length/count),long=data.length%count,parts=[];for(let i=0,at=0;i<count;i++){const size=small+(i>=count-long?1:0);parts.push(data.slice(at,at+size));at+=size}
 const checks=parts.map(p=>remainder(p,ECC[version])),words=[];
 for(let i=0;i<=small;i++)for(const p of parts)if(i<p.length)words.push(p[i]);for(let i=0;i<ECC[version];i++)for(const c of checks)words.push(c[i]);
 const n=17+4*version,grid=Array.from({length:n},()=>new Array(n).fill(false)),fixed=Array.from({length:n},()=>new Array(n).fill(false));
 const put=(r,c,v)=>{if(r>=0&&c>=0&&r<n&&c<n){grid[r][c]=!!v;fixed[r][c]=true}};
 for(let i=0;i<n;i++){put(6,i,i%2===0);put(i,6,i%2===0)}
 for(const [r,c] of [[3,3],[3,n-4],[n-4,3]])for(let y=-4;y<=4;y++)for(let x=-4;x<=4;x++){const d=Math.max(Math.abs(x),Math.abs(y));put(r+y,c+x,d!==2&&d!==4)}
 if(version>1){const a=ALIGN[version];for(let y=-2;y<=2;y++)for(let x=-2;x<=2;x++)put(a+y,a+x,Math.max(Math.abs(x),Math.abs(y))!==1)}
 const format=(target,mask)=>{ // level M is 00
  let value=mask,rest=value;for(let i=0;i<10;i++)rest=(rest<<1)^((rest>>9)*0x537);const code=((value<<10)|rest)^0x5412,bit=i=>(code>>i)&1,set=(r,c,v)=>{target[r][c]=!!v;fixed[r][c]=true};
  for(let i=0;i<=5;i++)set(i,8,bit(i));set(7,8,bit(6));set(8,8,bit(7));set(8,7,bit(8));for(let i=9;i<15;i++)set(8,14-i,bit(i));
  for(let i=0;i<8;i++)set(8,n-1-i,bit(i));for(let i=8;i<15;i++)set(n-15+i,8,bit(i));set(n-8,8,1);
 };
 format(grid,0);
 let index=0;for(let right=n-1;right>=1;right-=2){if(right===6)right=5;for(let v=0;v<n;v++)for(let j=0;j<2;j++){const c=right-j,up=((right+1)&2)===0,r=up?n-1-v:v;if(!fixed[r][c]&&index<words.length*8){grid[r][c]=!!((words[index>>3]>>(7-(index&7)))&1);index++}}}
 let best=null,low=Infinity;for(let mask=0;mask<8;mask++){const m=grid.map((row,r)=>row.map((v,c)=>fixed[r][c]?v:v!==MASKS[mask](r,c)));format(m,mask);const p=penalty(m);if(p<low){low=p;best=m}}
 return best;
}
function svg(text,label){
 const m=matrix(text),n=m.length+8,ns="http://www.w3.org/2000/svg",s=document.createElementNS(ns,"svg"),bg=document.createElementNS(ns,"rect"),path=document.createElementNS(ns,"path");
 s.setAttribute("viewBox","0 0 "+n+" "+n);s.setAttribute("role","img");s.setAttribute("aria-label",label);s.setAttribute("shape-rendering","crispEdges");bg.setAttribute("width",n);bg.setAttribute("height",n);bg.setAttribute("fill","#fff");
 path.setAttribute("fill","#000");path.setAttribute("d",m.flatMap((row,r)=>row.map((v,c)=>v?"M"+(c+4)+" "+(r+4)+"h1v1h-1z":"")).join(""));s.append(bg,path);return s;
}
globalThis.FlicktownQR={matrix,svg};
})();
