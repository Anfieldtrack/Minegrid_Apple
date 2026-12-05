// One best result per normalized name and difficulty, across devices.
export function uniqueScores(rows){
 const best=new Map();
 for(const row of rows){
  const name=String(row.name??'').normalize('NFKC').trim().replace(/\s+/gu,' ');
  if(!name||!Number.isFinite(Number(row.ms)))continue;
  const entry={...row,name,level:Number(row.level),ms:Number(row.ms),rescues:Number(row.rescues)||0};
  const key=JSON.stringify([entry.level,name.toLocaleLowerCase('en-US')]),old=best.get(key);
  if(!old||entry.ms<old.ms||(entry.ms===old.ms&&entry.rescues<old.rescues))best.set(key,entry);
 }
 return [...best.values()].sort((a,b)=>a.ms-b.ms||a.rescues-b.rescues||a.name.localeCompare(b.name));
}
