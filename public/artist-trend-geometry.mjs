// Pure chart geometry for the last 12 UTC calendar months.
const WIDTH=1200, TOP=10, BOTTOM=170;
export function trendGeometry(model){
  const months=Array.isArray(model?.months)?model.months:[];
  const days=Array.isArray(model?.days)?model.days:[];
  if(months.length!==12||!days.length)return {line:'',area:''};
  const byKey=new Map(months.map((m,i)=>[m.key,i]));
  const max=Math.max(1,...days.map(d=>Number(d.plays)||0));
  const points=[];
  for(const item of days){
    const str=String(item.date||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(str))continue;
    const monthIndex=byKey.get(str.slice(0,7));if(monthIndex===undefined)continue;
    const [year,mon,day]=str.split('-').map(Number),length=new Date(Date.UTC(year,mon,0)).getUTCDate();
    const x=monthIndex*100+(day-1)*100/length;
    const y=BOTTOM-Math.max(0,Number(item.plays)||0)/max*(BOTTOM-TOP);
    points.push([x,y]);
  }
  if(!points.length)return {line:'',area:''};
  const fmt=([x,y])=>`${x.toFixed(2)} ${y.toFixed(2)}`;
  const line='M'+fmt(points[0])+' '+points.slice(1).map(p=>'L'+fmt(p)).join(' ');
  const area=line+` L${points.at(-1)[0].toFixed(2)} ${BOTTOM} L${points[0][0].toFixed(2)} ${BOTTOM} Z`;
  return {line,area};
}
