import {solve,arbitrate} from './solver.mjs';
self.onmessage=({data})=>{try{const result=solve(data.board);self.postMessage({...data,board:undefined,result,decision:data.kind==='rescue'?arbitrate(data.board,result,data.target):null});}catch(e){self.postMessage({id:data.id,revision:data.revision,kind:data.kind,result:{status:'error'},error:String(e)});}};
