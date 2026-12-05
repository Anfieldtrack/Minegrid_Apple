// Visible information only. Flags are not assumed to be mines.
export function solve(board, budgetMs=700) {
  const start=performance.now();let work=0,nodes=0;
  const tick=()=>{if(++work>2000000 || ((work&255)===0&&performance.now()-start>budgetMs))throw Error('limit');};
  try {
    if(budgetMs<=0)throw Error('limit');
    const {rows,cols,total,cells}=board, size=rows*cols;
    const ids=Array(size).fill(-1),pos=[];
    cells.forEach((c,i)=>{if(!c.open){ids[i]=pos.length;pos.push(i);}});
    const N=pos.length;if(total<0||total>N)return {status:'invalid'};
    const parent=Array.from({length:N},(_,i)=>i),find=x=>{while(parent[x]!==x){parent[x]=parent[parent[x]];x=parent[x];}return x;};
    const constraints=[];
    for(let i=0;i<size;i++)if(cells[i].open){
      const vs=[];const r=Math.floor(i/cols),c=i%cols;
      for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++){
        const nr=r+dr,nc=c+dc;if((dr||dc)&&nr>=0&&nr<rows&&nc>=0&&nc<cols&&ids[nr*cols+nc]>=0)vs.push(ids[nr*cols+nc]);
      }
      if(cells[i].number<0||cells[i].number>vs.length)return {status:'invalid'};
      if(vs.length){constraints.push({vs,target:cells[i].number});for(const v of vs)parent[find(v)]=find(vs[0]);}
    }
    const groups=new Map(),constrained=new Set(constraints.flatMap(c=>c.vs));
    for(const v of constrained){const root=find(v);if(!groups.has(root))groups.set(root,{vars:[],cons:[]});groups.get(root).vars.push(v);}
    for(const c of constraints)groups.get(find(c.vs[0])).cons.push(c);
    const components=[...groups.values()],free=Array.from({length:N},(_,i)=>i).filter(i=>!constrained.has(i));
    for(const comp of components){
      const k=comp.vars.length;if(k>80||k*(Math.min(k,total)+1)>150000)throw Error('limit');
      comp.vars.sort((a,b)=>comp.cons.filter(c=>c.vs.includes(b)).length-comp.cons.filter(c=>c.vs.includes(a)).length);
      const adj=comp.vars.map(v=>comp.cons.flatMap((c,j)=>c.vs.includes(v)?[j]:[]));
      const rest=comp.cons.map(c=>c.vs.length),sum=rest.map(()=>0),assigned=Array(k).fill(0);
      comp.ways=Array(Math.min(k,total)+1).fill(0n);comp.mineways=comp.vars.map(()=>comp.ways.map(()=>0n));
      function dfs(x,mines){
        tick();if(++nodes>1000000)throw Error('limit');if(mines>total)return;
        if(x===k){comp.ways[mines]++;for(let v=0;v<k;v++){tick();if(assigned[v])comp.mineways[v][mines]++;}return;}
        for(let b=0;b<=1;b++){
          let ok=true;for(const j of adj[x]){rest[j]--;sum[j]+=b;if(sum[j]>comp.cons[j].target||sum[j]+rest[j]<comp.cons[j].target)ok=false;}
          assigned[x]=b;if(ok)dfs(x+1,mines+b);
          for(const j of adj[x]){rest[j]++;sum[j]-=b;}
        }
      }
      dfs(0,0);if(comp.ways.every(x=>x===0n))return {status:'invalid'};
    }
    function merge(a,b){const out=Array(Math.min(total,a.length+b.length-2)+1).fill(0n);for(let i=0;i<a.length;i++)for(let j=0;j<b.length&&i+j<out.length;j++){tick();if(a[i]&&b[j])out[i+j]+=a[i]*b[j];}return out;}
    function combinations(n){const a=[1n];for(let k=1;k<=Math.min(n,total);k++){tick();a[k]=a[k-1]*BigInt(n-k+1)/BigInt(k);}return a;}
    const prefix=[[1n]],suffix=Array(components.length+1);suffix[components.length]=[1n];
    for(const c of components)prefix.push(merge(prefix.at(-1),c.ways));
    for(let i=components.length-1;i>=0;i--)suffix[i]=merge(components[i].ways,suffix[i+1]);
    const comb=combinations(free.length),all=merge(prefix.at(-1),comb),denom=all[total]||0n;if(!denom)return {status:'invalid'};
    const results=Array(size).fill(null);
    function save(v,num){results[pos[v]]={mark:num===0n?'safe':num===denom?'mine':'probability',p:Number(num*1000000000000n/denom)/1e12};}
    for(let c=0;c<components.length;c++){
      const outside=merge(merge(prefix[c],suffix[c+1]),comb),comp=components[c];
      for(let v=0;v<comp.vars.length;v++){let num=0n;for(let t=0;t<comp.ways.length;t++){tick();num+=comp.mineways[v][t]*(outside[total-t]||0n);}save(comp.vars[v],num);}
    }
    if(free.length){const choose=combinations(free.length-1);let num=0n;for(let j=0;j<prefix.at(-1).length;j++){tick();num+=prefix.at(-1)[j]*(choose[total-j-1]||0n);}for(const v of free)save(v,num);}
    return {status:'ready',cells:results,nodes,ms:Math.round(performance.now()-start)};
  } catch(e){if(e.message!=='limit')throw e;return {status:'limit',nodes,ms:Math.round(performance.now()-start)};}
}
export function arbitrate(board,result,target){
  if(result.status==='invalid')return {kind:'invalid'};
  if(result.status!=='ready')return {kind:'fallback'};
  const region=new Set([target]),q=[target];
  for(let h=0;h<q.length;h++){const i=q[h],r=Math.floor(i/board.cols),c=i%board.cols;
    for(const [nr,nc] of [[r-1,c],[r+1,c],[r,c-1],[r,c+1]])if(nr>=0&&nr<board.rows&&nc>=0&&nc<board.cols){const j=nr*board.cols+nc;if(!board.cells[j].open&&!region.has(j)){region.add(j);q.push(j);}}
  }
  let hint=-1;
  for(let i=0;i<result.cells.length;i++){const p=result.cells[i];if(!p||(p.mark!=='safe'&&!(p.mark==='mine'&&!board.cells[i].flag)))continue;if(region.has(i))return {kind:'penalty',index:i};hint=i;}
  return hint>=0?{kind:'hint',index:hint}:{kind:'approve'};
}
