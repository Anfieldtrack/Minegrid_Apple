import {fitBoard} from './fit.mjs';
import {sharedScores,sharedStatus,enqueue,sync} from './online.mjs';
import {Game,presets,recordScore} from './game.mjs';
const $=id=>document.getElementById(id),store={get(k,f){try{return JSON.parse(localStorage.getItem('minegrid.'+k))??f;}catch{return f;}},set(k,v){try{localStorage.setItem('minegrid.'+k,JSON.stringify(v));return true;}catch{return false;}}};
let game=new Game(),mode='normal',level=0,revision=0,probOn=false,prob=null,rescueMode=false,flagMode=false,hint=-1,worker=null,scheduled=0,busy=false,job=0,page=0,cellSize=36;
let username=store.get('name',''),scores=store.get('scores',[]),pendingScore=null,registered=false;
const old=store.get('game',null);if(old?.data && old.data.cells?.length===old.data.rows*old.data.cols){try{game=new Game(old.data.rows,old.data.cols,old.data.total);Object.assign(game,old.data);game.history=[];mode=old.mode==='race'?'race':'normal';level=old.level;registered=!!old.registered;}catch{}}
let messageTimer;
function message(text){$('message').textContent=text;$('message').hidden=false;clearTimeout(messageTimer);messageTimer=setTimeout(()=>$('message').hidden=true,6500);}
function persist(){store.set('game',{data:game.snapshot(),mode,level,registered});}
function syncControls(){$('playMode').value=mode;document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));$('difficulty').value=String(level);$('probability').disabled=mode==='race'||game.status!=='playing';$('probability').setAttribute('aria-pressed',String(probOn));$('rescue').disabled=game.disabled||game.status!=='playing';$('rescue').setAttribute('aria-pressed',String(rescueMode));$('undo').disabled=mode==='race'||game.status==='lost'||!game.history.length;$('demo').disabled=mode==='race';$('flagMode').setAttribute('aria-pressed',String(flagMode));$('profile').textContent=username?username+' · 用户':'设置姓名';$('difficulty').querySelector('[value=custom]').disabled=mode==='race';}
const colors=['','#72b8ff','#5cd3a3','#ff8c88','#b7a1ff','#f5bf69','#68d7dc','#e0e6f0','#aabed2'];
function render(){syncControls();fitDesktopBoard();document.body.classList.toggle('racing',mode==='race');$('mines').textContent=game.total-game.cells.filter(c=>c.flag).length;$('moves').textContent=game.moves;$('rescueState').textContent=game.disabled?'禁用':'可用';const board=$('board');board.style.gridTemplateColumns=`repeat(${game.cols},minmax(0,1fr))`;board.style.setProperty('--cell',cellSize+'px');
 if(board.children.length!==game.cells.length){board.replaceChildren(...game.cells.map((_,i)=>{const b=document.createElement('button');b.className='cell';b.dataset.index=i;b.type='button';return b;}));}
 for(let i=0;i<game.cells.length;i++){const c=game.cells[i],b=board.children[i],p=prob?.cells?.[i];let text='',cls='cell',color='',bg='';
   if(c.open){cls+=' open';if(c.mine){text='✹';cls+=' mine';}else{text=c.number?String(c.number):'';color=colors[c.number];}}
   else if(game.status==='lost'&&c.mine){text='✹';cls+=' mine';}
   else if(c.flag){text='⚑';cls+=' flag';}
   else if(probOn){cls+=' prob';if(p){text=p.mark==='safe'?'安全':p.mark==='mine'?'雷':p.p<.001?'<0.1%':p.p>.999?'>99.9%':(p.p*100).toFixed(1)+'%';bg=p.mark==='safe'?'#155e48':p.mark==='mine'?'#a92940':`rgb(${Math.round(156-91*p.p)},${Math.round(107-74*p.p)},${Math.round(65-45*p.p)})`;}else text=busy?'…':'—';}
   if(i===hint)cls+=' hint';b.className=cls;b.textContent=text;b.style.color=color;b.style.background=bg;b.setAttribute('aria-label',`${Math.floor(i/game.cols)+1}行${i%game.cols+1}列 ${c.open?(c.mine?'地雷':c.number+'个相邻雷'):c.flag?'已插旗':'未开格'}${probOn&&p?' 雷概率'+(p.p*100).toFixed(1)+'%':''}`);
 }
}
function stopJob(){clearTimeout(scheduled);worker?.terminate();worker=null;busy=false;}
function calculate(kind='probability',target=-1){stopJob();if(game.status!=='playing')return;busy=true;const id=++job,rev=revision;worker=new Worker(new URL('./worker.mjs',import.meta.url),{type:'module'});message(kind==='rescue'?'正在仲裁…':'正在后台计算概率…');render();
 worker.onmessage=({data})=>{if(data.id!==id||rev!==revision)return;stopJob();if(data.result.status==='error'){message('计算发生错误，请重新尝试。');render();return;}prob=data.result.status==='ready'?data.result:null;
  if(kind==='rescue'){
   const d=data.decision;if(!d){message('仲裁未完成，请重试。');render();return;}
   if(d.kind==='penalty'){game.disabled=true;hint=d.index;message('本未开连通块内遗漏确定格，本局救援已禁用。');}
   else if(d.kind==='hint'){hint=d.index;message(`其他区域有确定格：第 ${Math.floor(hint/game.cols)+1} 行、第 ${hint%game.cols+1} 列。保留资格。`);}
   else if(d.kind==='approve'||d.kind==='fallback'){game.rescue(target);afterMove(d.kind==='fallback'?'计算受限，已兜底安全开格。机会保留。':'仲裁通过，已安全开格。机会保留。');return;}
   else message('当前信息不一致，未执行救援。');persist();
  }else message(data.result.status==='ready'?`概率已更新，耗时 ${data.result.ms} ms。`:'本次精确计算超限，显示 —；仍可申请救援。');render();
 };
 worker.onerror=()=>{stopJob();message('计算线程无法启动，请重新打开应用。');render();};worker.postMessage({id,revision:rev,kind,target,board:game.view()});
}
function afterMove(text=''){revision++;stopJob();prob=null;hint=-1;persist();render();
 if(game.status==='won'){message(`通关成功！用时 ${(game.elapsed/1000).toFixed(2)} 秒，救援 ${game.rescues} 次。`);celebrate();if(mode==='race'&&!registered){pendingScore={level,ms:Math.max(1,game.elapsed),rescues:game.rescues};if(username)saveScore();else openName(true);}}
 else if(game.status==='lost')message('踩雷了，本局结束。爆炸后不能撤销。');
 else {if(text)message(text);if(probOn&&mode!=='race')scheduled=setTimeout(()=>calculate(),120);}
}
function start(config=presets[Number(level)]||presets[0]){stopJob();game=new Game(config.rows,config.cols,config.mines);revision++;registered=false;pendingScore=null;probOn=false;prob=null;hint=-1;rescueMode=false;flagMode=false;render();persist();message(mode==='race'?'竞速模式：首次开格开始计时，禁用概率与撤销，保留救援。':'首次点击安全。短按开格，长按插旗。');}
function tap(i,long=false){if(long||flagMode){if(game.flag(i))afterMove();else if(game.status==='ready')message('请先打开第一格。');return;}
 if(rescueMode){rescueMode=false;if(game.cells[i].open){message('请选择未开格申请救援。');render();return;}calculate('rescue',i);return;}if(game.reveal(i))afterMove();}
let gesture=null;
function cancelGesture(){if(gesture)clearTimeout(gesture.timer);gesture=null;}
document.addEventListener('visibilitychange',cancelGesture);
$('board').addEventListener('pointerdown',e=>{cancelGesture();if(!e.isPrimary||e.button!==0)return;const b=e.target.closest('[data-index]');if(!b)return;const g={id:e.pointerId,i:Number(b.dataset.index),x:e.clientX,y:e.clientY,start:performance.now(),long:false};g.timer=setTimeout(()=>{if(gesture===g){g.long=true;tap(g.i,true);try{navigator.vibrate?.(20);}catch{}}},450);gesture=g;});
$('board').addEventListener('pointermove',e=>{if(gesture&&Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)>10)cancelGesture();});
$('board').addEventListener('pointerup',e=>{const g=gesture;if(!g||g.id!==e.pointerId)return;cancelGesture();if(!g.long)tap(g.i,performance.now()-g.start>=450);});
$('board').addEventListener('pointercancel',cancelGesture);$('boardScroll').addEventListener('scroll',cancelGesture,{passive:true});$('board').addEventListener('contextmenu',e=>{e.preventDefault();});
$('board').addEventListener('click',e=>{if(e.detail===0){const b=e.target.closest('[data-index]');if(b)tap(Number(b.dataset.index));}});
$('new').onclick=()=>start({rows:game.rows,cols:game.cols,mines:game.total});
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;if(mode==='race'&&level==='custom')level=0;start();});
$('difficulty').onchange=e=>{if(e.target.value==='custom'){$('customDialog').showModal();return;}level=Number(e.target.value);start();};
$('customForm').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target),rows=Number(f.get('rows')),cols=Number(f.get('cols')),mines=Number(f.get('mines'));if(![rows,cols,mines].every(Number.isInteger)||rows<5||rows>60||cols<5||cols>40||mines<1||mines>=rows*cols){$('customError').textContent='请填写有效范围，至少留一个安全格。';return;}level='custom';$('customDialog').close();start({rows,cols,mines});};
$('cancelCustom').onclick=()=>{$('customDialog').close();syncControls();};
$('probability').onclick=()=>{if(mode==='race')return;probOn=!probOn;if(probOn)calculate();else{stopJob();render();message('概率显示已关闭。');}};
$('rescue').onclick=()=>{rescueMode=!rescueMode;message(rescueMode?'短按选择要仲裁的未开格。同一未开连通块有遗漏确定格会禁用救援。':'已退出救援选择。');render();};
$('flagMode').onclick=()=>{flagMode=!flagMode;rescueMode=false;render();message(flagMode?'插旗模式：短按即可插旗，再点按钮可关闭。':'已恢复短按开格、长按插旗。');};
$('undo').onclick=()=>{if(mode!=='race'&&game.undo())afterMove('已撤销；救援处罚不会撤销。');};
$('zoomIn').onclick=()=>{cellSize=Math.min(64,cellSize+4);render();};$('zoomOut').onclick=()=>{cellSize=Math.max(28,cellSize-4);render();};
function drawScores(){$('onlineStatus').textContent=sharedStatus;const list=sharedScores.filter(s=>s.level===Number($('rankLevel').value)).sort((a,b)=>a.ms-b.ms),pages=Math.max(1,Math.ceil(list.length/10));page=Math.max(0,Math.min(page,pages-1));$('scores').replaceChildren();list.slice(page*10,page*10+10).forEach((s,i)=>{const li=document.createElement('li'),n=document.createElement('b'),name=document.createElement('span'),value=document.createElement('span'),small=document.createElement('small');n.textContent=String(page*10+i+1);name.className='name';name.textContent=s.name;value.textContent=(s.ms/1000).toFixed(2)+'s';small.textContent='救援 '+s.rescues+' 次';value.append(small);li.append(n,name,value);$('scores').append(li);});if(!list.length){const li=document.createElement('li');li.className='empty-scores';li.textContent='无数据';$('scores').append(li);}$('page').textContent=`${page+1} / ${pages}`;$('prev').disabled=page===0;$('next').disabled=page===pages-1;}
$('rank').onclick=()=>{document.body.classList.add('cover-view');sync();$('leaderboard').scrollIntoView({behavior:'smooth'});};$('rankLevel').onchange=()=>{page=0;drawScores();};$('prev').onclick=()=>{page--;drawScores();};$('next').onclick=()=>{page++;drawScores();};
function openName(win=false){$('nameTitle').textContent=win?'竞速完成 · 登记姓名':'本机用户';$('playerName').value=username;$('nameDialog').showModal();setTimeout(()=>$('playerName').focus(),50);}
$('profile').onclick=()=>openName();$('nameForm').onsubmit=e=>{e.preventDefault();const name=$('playerName').value.trim();if(!name)return;username=name;store.set('name',name);$('nameDialog').close();if(pendingScore)saveScore();render();};$('cancelName').onclick=()=>{$('nameDialog').close();message(pendingScore?'成绩尚未登记，可点击“设置姓名”继续。':'已取消修改用户名。');};
function saveScore(){enqueue({...pendingScore,name:username});scores=recordScore(scores,{...pendingScore,name:username});store.set('scores',scores);pendingScore=null;registered=true;persist();$('rankLevel').value=String(level);drawScores();}
$('installHelp').onclick=()=>$('helpDialog').showModal();$('closeHelp').onclick=()=>$('helpDialog').close();
$('demo').onclick=()=>{if(mode==='race')return;start({rows:5,cols:5,mines:3});level='custom';game.status='playing';game.start=Date.now();[0,10,11].forEach(i=>game.cells[i].mine=true);game.cells.forEach((c,i)=>{c.number=game.neighbors(i).filter(j=>game.cells[j].mine).length;c.open=!c.mine&&i!==5;c.flag=i===10||i===11;});afterMove('二选一示例：左上两个未知格各 50%，可以申请救援。');};
function celebrate(){if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;const canvas=$('fireworks'),dpr=Math.min(devicePixelRatio||1,2),w=innerWidth,h=innerHeight;canvas.width=w*dpr;canvas.height=h*dpr;const ctx=canvas.getContext('2d');ctx.scale(dpr,dpr);const begin=performance.now();function frame(now){const t=(now-begin)/1000;ctx.clearRect(0,0,w,h);if(t>3)return;for(let burst=0;burst<5;burst++){const age=t-burst*.35;if(age<0||age>1.3)continue;ctx.fillStyle=['#ffcc70','#7aebf0','#ff667d'][burst%3];ctx.globalAlpha=1-age/1.3;for(let ray=0;ray<25;ray++){const a=ray*Math.PI*2/25,x=w*(.2+(burst%3)*.3)+Math.cos(a)*age*100,y=h*(.2+(burst%2)*.2)+Math.sin(a)*age*100+age*age*40;ctx.fillRect(x,y,3,3);}}requestAnimationFrame(frame);}requestAnimationFrame(frame);}
setInterval(()=>{$('time').textContent=((game.status==='playing'?Date.now()-game.start:game.elapsed)/1000).toFixed(1)+'s';},100);
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
drawScores();render();if(old)message('已恢复本机局面。短按开格，长按插旗。');
if(mode==='race'&&game.status==='won'&&!registered){pendingScore={level,ms:Math.max(1,game.elapsed),rescues:game.rescues};if(username)saveScore();else openName(true);}

addEventListener('minegrid-online',drawScores);sync();

let homePreset=0;
document.querySelectorAll('[data-preset]').forEach(b=>b.onclick=()=>{homePreset=Number(b.dataset.preset);document.querySelectorAll('[data-preset]').forEach(c=>c.setAttribute('aria-pressed',String(c===b)));});
function launchDesktop(race){mode=race?'race':'normal';level=homePreset;start();document.body.classList.remove('cover-view');fitDesktopBoard();}
$('startPractice').onclick=()=>launchDesktop(false);$('startRace').onclick=()=>launchDesktop(true);
$('continueGame').onclick=()=>{document.body.classList.remove('cover-view');fitDesktopBoard();};
$('homeButton').onclick=()=>{document.body.classList.add('cover-view');sync();};
$('fullScreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{message('在 Safari 中打开，点击分享按钮，选择“添加到主屏幕”。');}};
function fitDesktopBoard(){
 if(document.body.classList.contains('cover-view'))return;
 const box=$('boardScroll'),board=$('board'),style=getComputedStyle(box);
 const width=box.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
 const height=box.clientHeight-parseFloat(style.paddingTop)-parseFloat(style.paddingBottom);
 const fit=fitBoard(width,height,game.rows,game.cols);cellSize=fit.cell;
 board.style.width=fit.width+'px';board.style.height=fit.height+'px';
 board.style.setProperty('--cell',fit.cell+'px');board.style.setProperty('--gap',fit.gap+'px');
 board.style.setProperty('--stroke',Math.min(1,fit.cell/10)+'px');
 board.style.gridTemplateRows=`repeat(${game.rows},minmax(0,1fr))`;
 board.style.gridTemplateColumns=`repeat(${game.cols},minmax(0,1fr))`;
}
new ResizeObserver(fitDesktopBoard).observe($('boardScroll'));
document.addEventListener('fullscreenchange',fitDesktopBoard);
addEventListener('resize',fitDesktopBoard);

$('zoomOut').hidden=true;$('zoomIn').hidden=true;document.querySelector('.below span').textContent='自动适配窗口 · 完整棋盘';

// Keep the existing controls and event handlers; only change their placement.
const toolbar=$('playControls'),more=$('moreMenu');
for(const id of ['difficulty','new','probability','rescue','undo','rank'])toolbar.insertBefore($(id),more);
$('difficulty').setAttribute('aria-label','棋盘难度');
$('new').textContent='重开';$('rescue').textContent='救援';
for(const id of ['flagMode','demo','installHelp'])$('morePanel').append($(id));
const rescueInfo=document.createElement('div');rescueInfo.append('救援资格：',$('rescueState'));$('morePanel').append(rescueInfo);
for(const [id,label] of [['mines','雷 '],['time',''],['moves','步 ']]){const span=document.createElement('span');span.append(label,$(id));$('compactStats').append(span);}
$('playMode').onchange=()=>document.querySelector('[data-mode="'+$('playMode').value+'"]').click();
$('morePanel').addEventListener('click',e=>{if(e.target.closest('button'))more.open=false;});
document.addEventListener('pointerdown',e=>{if(!more.contains(e.target))more.open=false;});
$('message').hidden=true;
fitDesktopBoard();

$('fullScreen').textContent='安装';$('fullScreen').onclick=()=>$('helpDialog').showModal();
