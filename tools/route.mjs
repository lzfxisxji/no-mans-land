import { heightAt, slopeAt, WATER_LEVEL } from '../src/worldgen.js';
const R=800, G=12, n=Math.round(2*R/G)+1;
const idx=(i,j)=>j*n+i;
const px=(i)=>-R+i*G, pz=(j)=>-R+j*G;
function route(sx,sz,tx,tz, extra){
  const si=Math.round((sx+R)/G), sj=Math.round((sz+R)/G), ti=Math.round((tx+R)/G), tj=Math.round((tz+R)/G);
  const dist=new Float32Array(n*n).fill(1e9), prev=new Int32Array(n*n).fill(-1), done=new Uint8Array(n*n);
  const h=[]; for(let j=0;j<n;j++)for(let i=0;i<n;i++)h[idx(i,j)]=heightAt(px(i),pz(j));
  const sl=[]; for(let j=0;j<n;j++)for(let i=0;i<n;i++)sl[idx(i,j)]=slopeAt(px(i),pz(j));
  // binary heap
  const heap=[]; const push=(d,k)=>{heap.push([d,k]);let c=heap.length-1;while(c>0){const p=(c-1)>>1;if(heap[p][0]<=heap[c][0])break;[heap[p],heap[c]]=[heap[c],heap[p]];c=p;}};
  const pop=()=>{const top=heap[0];const last=heap.pop();if(heap.length){heap[0]=last;let c=0;for(;;){let l=2*c+1,r=l+1,m=c;if(l<heap.length&&heap[l][0]<heap[m][0])m=l;if(r<heap.length&&heap[r][0]<heap[m][0])m=r;if(m===c)break;[heap[m],heap[c]]=[heap[c],heap[m]];c=m;}}return top;};
  const s=idx(si,sj);dist[s]=0;push(0,s);
  while(heap.length){const [d,k]=pop();if(done[k])continue;done[k]=1;if(k===idx(ti,tj))break;
    const i=k%n,j=(k/n)|0;
    for(const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){
      const ni=i+di,nj=j+dj;if(ni<0||nj<0||ni>=n||nj>=n)continue;const nk=idx(ni,nj);if(done[nk])continue;
      const step=Math.hypot(di,dj)*G;
      const s0=Math.max(sl[k],sl[nk]);
      let cost=step*(1 + Math.pow(Math.max(0,s0-0.09)*12,2)*1.2);
      const hm=(h[k]+h[nk])/2;
      if(hm<WATER_LEVEL+0.15)cost+=step*40;
      if(extra){cost+=extra(px(ni),pz(nj),step);}
      if(d+cost<dist[nk]){dist[nk]=d+cost;prev[nk]=k;push(dist[nk],nk);}
    }
  }
  const path=[];let k=idx(ti,tj);while(k>=0){path.push([px(k%n),pz((k/n)|0)]);k=prev[k];}
  path.reverse();
  // simplify: keep every ~7 grid steps with RDP-lite, then smooth
  const pts=[];for(let i=0;i<path.length;i+=6)pts.push(path[i]);if(pts[pts.length-1]!==path[path.length-1])pts.push(path[path.length-1]);
  return pts;
}
const routes=[
 ['盐湖线', 10,105, 316,444, null],
 ['戈壁线', 10,100, 520,252, null],
 ['草原线', 5,95, 486,-414, null],
 ['峡谷线', -50,90, -536,34, null],
 ['雪峰线', -80,70, -572,-470, null],
];
for(const [name,sx,sz,tx,tz,ex] of routes){const pts=route(sx,sz,tx,tz,ex);console.log(name, JSON.stringify(pts.map(p=>[Math.round(p[0]),Math.round(p[1])])));}
