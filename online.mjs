import {uniqueScores} from './scores.mjs';
// Publishable key is intentionally public. No administrative secrets belong here.
const URL='https://nkgymrlieixnrulxgltc.supabase.co';
const KEY='sb_publishable_z6fRwCwYBW7PuPpXpQuJ_Q_o33VFv7X';
let identity,queue=[],busy=false;
export let sharedScores=[],sharedStatus='正在连接共同排行榜…';
function read(k,f){try{return JSON.parse(localStorage.getItem(k))??f;}catch{return f;}}
function save(){localStorage.setItem('minegrid.online.queue',JSON.stringify(queue));}
try{identity=read('minegrid.online.identity',null);if(!identity){identity={device:crypto.randomUUID(),secret:Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('')};localStorage.setItem('minegrid.online.identity',JSON.stringify(identity));}queue=read('minegrid.online.queue',[]);}catch{sharedStatus='浏览器无法保存联网身份；请允许本地存储';}
async function rpc(name,body){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);try{const r=await fetch(URL+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify(body),signal:controller.signal});if(!r.ok)throw Error(r.status===404?'setup':'network');const text=await r.text();return text?JSON.parse(text):null;}finally{clearTimeout(timer);}}
export function enqueue(score){if(!identity)return;queue.push({id:crypto.randomUUID(),p_device:identity.device,p_secret:identity.secret,p_name:score.name,p_level:score.level,p_ms:Math.round(score.ms),p_rescues:score.rescues});try{save();}catch{sharedStatus='本地存储已满，成绩无法加入待上传队列';}sync();}
export async function sync(){if(busy)return;busy=true;try{for(const entry of [...queue]){const {id,...body}=entry;await rpc('minegrid_submit',body);queue=queue.filter(x=>x.id!==id);save();}const rows=await rpc('minegrid_board',{});if(!Array.isArray(rows))throw Error('format');sharedScores=uniqueScores(rows);sharedStatus='共同排行榜 · 已联网 · 每30秒刷新';}catch(e){sharedStatus=e.message==='setup'?'共同排行榜尚未配置，请执行 setup.sql':'网络暂不可用 · 保留旧榜，成绩稍后补传';}finally{busy=false;dispatchEvent(new Event('minegrid-online'));}}
setInterval(sync,30000);addEventListener('online',sync);
