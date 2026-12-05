export function fitBoard(width,height,rows,cols){
 width=Math.max(0,width);height=Math.max(0,height);
 const gap=1;
 const cell=Math.max(28,Math.min(52,(width-gap*(cols-1))/cols,(height-gap*(rows-1))/rows));
 return {cell,gap,cellWidth:cell,cellHeight:cell,width:cell*cols+gap*(cols-1),height:cell*rows+gap*(rows-1)};
}
