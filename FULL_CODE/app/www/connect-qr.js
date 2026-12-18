// Small offline QR encoder: Version 2, byte mode, error correction L, mask 0.
// Capacity 32 UTF-8 bytes. Only opaque household IDs, never medical details.
export function qrMatrix(text) {
  const bytes=new TextEncoder().encode(text);if(!bytes.length||bytes.length>32)throw Error('QR identifier must be 1–32 UTF-8 bytes.');
  const bits=[], put=(v,n)=>{for(let i=n-1;i>=0;i--)bits.push((v>>>i)&1);};
  put(4,4);put(bytes.length,8);for(const b of bytes)put(b,8);put(0,Math.min(4,272-bits.length));while(bits.length%8)bits.push(0);
  const data=[];for(let i=0;i<bits.length;i+=8)data.push(bits.slice(i,i+8).reduce((n,b)=>n*2+b,0));for(let i=0;data.length<34;i++)data.push(i%2?0x11:0xec);
  const mul=(a,b)=>{let n=0;while(b){if(b&1)n^=a;b>>>=1;a<<=1;if(a&256)a^=0x11d;}return n;};
  let g=[1],alpha=1;
  for(let i=0;i<10;i++){const next=Array(g.length+1).fill(0);g.forEach((x,j)=>{next[j]^=x;next[j+1]^=mul(x,alpha);});g=next;alpha=mul(alpha,2);}
  const rem=[...data,...Array(10).fill(0)];for(let i=0;i<data.length;i++){const f=rem[i];g.forEach((x,j)=>{rem[i+j]^=mul(x,f);});}
  const code=[...data,...rem.slice(34)], modules=Array.from({length:25},()=>Array(25).fill(false)), fixed=modules.map(r=>r.slice());
  const set=(x,y,black)=>{if(x>=0&&x<25&&y>=0&&y<25){modules[y][x]=black;fixed[y][x]=true;}};
  for(let i=0;i<25;i++){set(6,i,i%2===0);set(i,6,i%2===0);}
  for(const [cx,cy] of [[3,3],[21,3],[3,21]])for(let y=-4;y<=4;y++)for(let x=-4;x<=4;x++){const d=Math.max(Math.abs(x),Math.abs(y));set(cx+x,cy+y,d!==2&&d!==4);}
  for(let y=-2;y<=2;y++)for(let x=-2;x<=2;x++)set(18+x,18+y,Math.max(Math.abs(x),Math.abs(y))!==1);
  // Format bits for level L / mask 0, including BCH and format XOR.
  const format=0x77c4,b=i=>!!((format>>>i)&1);
  for(let i=0;i<6;i++)set(8,i,b(i));set(8,7,b(6));set(8,8,b(7));set(7,8,b(8));
  for(let i=9;i<15;i++)set(14-i,8,b(i));
  for(let i=0;i<8;i++)set(24-i,8,b(i));
  for(let i=8;i<15;i++)set(8,10+i,b(i));
  set(8,17,true);
  let j=0,up=true;
  for(let right=24;right>=1;right-=2){if(right===6)right=5;for(let row=0;row<25;row++){const y=up?24-row:row;for(let dx=0;dx<2;dx++){const x=right-dx;if(fixed[y][x])continue;const value=j<code.length*8?!!((code[j>>>3]>>>(7-j%8))&1):false;modules[y][x]=value!==((x+y)%2===0);j++;}}up=!up;}
  if(j!==359)throw Error('QR structure invalid');
  return modules;
}
export function drawQR(canvas,text,size=7){
  const matrix=qrMatrix(text),n=matrix.length+8;canvas.width=canvas.height=n*size;
  const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#000';
  matrix.forEach((row,y)=>row.forEach((v,x)=>{if(v)ctx.fillRect((x+4)*size,(y+4)*size,size,size);}));
}
