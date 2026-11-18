import {createContext,useContext,useState,type ReactNode} from 'react';
import {ExecutiveAssistant} from './ExecutiveAssistant';
const DashboardConversation=createContext<(()=>void)|null>(null);
export const useOpenDashboardConversation=()=>useContext(DashboardConversation);
/** Stable owner outside either dashboard skin; tenant key releases microphone on workspace change. */
export function DashboardAssistant({dealershipId,roles,children}:{dealershipId:string;roles:string[];children:ReactNode}) {
 const [openRequest,setOpenRequest]=useState(0);
 return <DashboardConversation.Provider value={()=>setOpenRequest(n=>n+1)}><div className="mx-auto mb-6 w-full max-w-[1400px]"><ExecutiveAssistant key={dealershipId} dealershipId={dealershipId} roles={roles} openRequest={openRequest}/></div>{children}</DashboardConversation.Provider>;
}