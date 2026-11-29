import { useCallback, useMemo, useState } from "react";
import { useLoad } from "../useLoad";
import fallback from "../maps/campus.json";
import { makeGraph, type Blueprint } from "../maps/campus";
import "./navigation.css";
import VehicleCamera from "./VehicleCamera";

interface Props {lotId: string; bay: string; checkpoint?: string | null; parked?: boolean; live?: boolean}

type Graph = ReturnType<typeof makeGraph>;
function maneuvers(path: string[], bay: string, points: Graph["points"]) {
  const steps: {node: string; text: string; arrow: string; heading: number}[] = [];
  let previousX = 0, previousY = 0;
  for (let i = 1; i < path.length; i++) {
    const from = points.get(path[i-1])!, to = points.get(path[i])!;
    if((from.floor??"Ground")!==(to.floor??"Ground")){
      steps.push({node:from.id,text:"Take the ramp to "+(to.floor??"Ground"),arrow:"?",heading:0});
      previousX=0;previousY=0;
      continue;
    }
    const length = Math.hypot(to.x-from.x,to.y-from.y);
    const dx = (to.x-from.x)/length, dy = (to.y-from.y)/length;
    if (dx === previousX && dy === previousY) continue;
    const turn = previousX*dy - previousY*dx;
    const action = turn > 0 ? "Turn right" : "Turn left";
    const destination = path[i] === bay ? " into bay " + bay : " toward " + bay;
    const straight = previousX === 0 && previousY === 0;
    const text = straight ? "Follow the marked lane toward " + bay : action + destination;
    steps.push({node:path[i-1], text, arrow:straight ? "↑" : turn > 0 ? "↱" : "↰", heading:Math.atan2(dy,dx)*180/Math.PI+90});
    previousX=dx; previousY=dy;
  }
  return steps;
}

function Guidance({start,bay,parked,checkpoint,graph}: {graph:Graph;start:string;bay:string;parked:boolean;checkpoint:boolean}) {
  const [index,setIndex]=useState(0);
  const [overview,setOverview]=useState(true);
  const {points,route,lanes,bays,bounds}=graph;
  const path=route(start,bay);
  const steps=maneuvers(path,bay,points);
  const step=steps[index];
  const [previewFloor,setPreviewFloor]=useState<string|null>(null);
  const floor=previewFloor??graph.floorOf(parked?bay:step?.node??start);
  const onFloor=(id:string)=>graph.floorOf(id)===floor;
  const marker=points.get(parked?bay:start)!;
  const focus=step?points.get(step.node)!:marker;
  const segments=path.slice(1).map((id,i)=>[path[i],id]).filter(([a,b])=>onFloor(a)&&onFloor(b));
  if(!path.length)return <p>No drivable route from {start} to {bay} using the configured ramps.</p>;
  const viewBox=overview||parked?bounds:`${focus.x-125} ${focus.y-85} 250 170`;
  return <section className="indoor-nav" aria-label="Indoor navigation">
    <header className="turn-banner"><span aria-hidden="true">{parked?"P":step?.arrow??"✓"}</span>
      <div><small>{parked?"Parking confirmed":index?"Step preview":"Directions to bay "+bay}</small>
      <h3>{parked?"Parked in "+bay:step?.text??"At bay "+bay}</h3></div></header>
    {graph.floors.length>1 && <div className="nav-tools" aria-label="Floor selector">{graph.floors.map(level=><button key={level} aria-pressed={floor===level} onClick={()=>{setOverview(true);setPreviewFloor(level)}}>{level}{graph.floorOf(bay)===level?" ? destination":""}</button>)}</div>}
    <svg viewBox={viewBox} role="img" aria-label={"Driving route from "+start+" to "+bay}>
      {lanes.filter(([a,b])=>onFloor(a)&&onFloor(b)).map(([a,b])=>{const p=points.get(a)!,q=points.get(b)!;return <line key={a+b} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke="#344854" strokeWidth="9" strokeLinecap="round"/>})}
      {!parked && segments.map(([a,b])=><line key={a+b} x1={points.get(a)!.x} y1={points.get(a)!.y} x2={points.get(b)!.x} y2={points.get(b)!.y} stroke="#66dce9" strokeWidth="5"/>)}
      {bays.filter(onFloor).map(id=>{const p=points.get(id)!;return <g key={id}><rect x={p.x-19} y={p.y-10} width="38" height="20" rx="5" fill={id===bay?"#ffdc86":"#314653"}/><text x={p.x} y={p.y+4} textAnchor="middle" fontSize="12" fill={id===bay?"#162630":"#e0eaf0"}>{id}</text></g>})}
      {Array.from(points.values()).filter(n=>onFloor(n.id)).filter(n=>n.kind==="entrance"||n.kind==="checkpoint").map(({id,x,y})=><text key={id} x={Number(x)+12} y={Number(y)-10} fill="#ccdee5" fontSize="12">{id}</text>)}
      {!parked && steps.filter(s=>onFloor(s.node)).map(s=>{const p=points.get(s.node)!;return <path key={s.node} transform={`translate(${p.x},${p.y}) rotate(${s.heading})`} d="M-4 3 L0 -4 L4 3" fill="none" stroke="#fff" strokeWidth="2"/>})}
      {!parked && onFloor(start) && <circle cx={marker.x} cy={marker.y} r="8" fill="#3181f5" stroke="white" strokeWidth="3"/>}
    </svg>
    <div className="nav-tools"><small>{parked?"Destination reached":checkpoint?"Last seen at "+start:"Entrance · "+start}</small>
      {!parked && step && <button onClick={()=>{setPreviewFloor(null);setOverview(!overview)}}>{overview?"Zoom to step":"Show whole route"}</button>}</div>
    {!parked && step && <><div className="nav-steps"><button disabled={!index} onClick={()=>{setPreviewFloor(null);setIndex(index-1)}}>Previous</button>
      <span>Step {index+1} of {steps.length}</span><button disabled={index===steps.length-1} onClick={()=>{setPreviewFloor(null);setIndex(index+1)}}>Next step</button></div>
      {steps[index+1] && <p>Then {steps[index+1].text.toLowerCase()}.</p>}</>}
  </section>;
}

export default function IndoorMap({lotId,bay,checkpoint,parked=false,live=false}:Props){
  const {data,error}=useLoad<{lotName:string; blueprint:Blueprint|null}>(`/api/parking/lots/${lotId}/blueprint`);
  const source=data?.blueprint ?? (data?.lotName==="Main Campus Lot"?fallback:null);
  const graph=useMemo(()=>source?makeGraph(source):null,[source]);
  const [reading,setReading]=useState<{id:string;anchor?:string|null;lot:string;source:string}|null>(null);
  const acceptMarker=useCallback((value:string)=>{
    const prefix="parking:"+lotId+":";
    if (!value.startsWith(prefix)) return;
    const id=value.slice(prefix.length);
    if (graph?.points.get(id)?.kind==="checkpoint") setReading({id,anchor:checkpoint,lot:lotId,source:"Vehicle camera"});
  },[lotId,graph,checkpoint]);
  if(!data&&!error)return <p>Loading floor plan?</p>;
  const local=live && !parked && reading?.lot===lotId && reading.anchor===checkpoint ? reading : null;
  const start=local?.id??checkpoint??graph?.entrance;
  if(error||!graph||!start||!graph.bays.includes(bay)||!graph.points.has(start))return <p>Indoor directions are unavailable for this location.</p>;
  return <><Guidance key={start+":"+bay} graph={graph} start={start} bay={bay} parked={parked} checkpoint={Boolean(checkpoint||local)}/>
    {live && !parked && <><p aria-live="polite">{local ? local.source+" ? "+local.id : checkpoint ? "CCTV checkpoint ? "+checkpoint : "Starting at the entrance"}</p>
      <VehicleCamera onMarker={acceptMarker}/>
      <details><summary>Try a simulated checkpoint</summary><label>Map position <select value={local?.source==="Simulation"?local.id:""} onChange={e=>setReading(e.target.value?{id:e.target.value,anchor:checkpoint,lot:lotId,source:"Simulation"}:null)}>
        <option value="">Use latest CCTV position</option>{Array.from(graph.points.values()).filter(n=>n.kind==="checkpoint").map(n=><option key={n.id} value={n.id}>{n.id} ? {graph.floorOf(n.id)}</option>)}</select></label></details></>}
  </>;
}
