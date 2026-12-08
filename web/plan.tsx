import {createContext,useContext} from 'react';
import {Badge,Icon,Panel} from './ui';

export const PlanContext=createContext({simulating:false,pro:false,enablePro:()=>{}});
export const usePlan=()=>useContext(PlanContext);

export function ProGate({title,description}:{title:string;description:string}){
 const {enablePro}=usePlan();
 return <Panel className="plan-gate"><span className="plan-gate-icon"><Icon name="shield" size={26}/></span><Badge tone="purple">INCLUDED WITH PRO</Badge><h2>{title}</h2><p>{description}</p><button className="button pro-button" onClick={enablePro}>Try Pro in this demo <Icon name="arrow" size={16}/></button><small>Switches this example workspace to Pro. No purchase or billing.</small></Panel>
}
