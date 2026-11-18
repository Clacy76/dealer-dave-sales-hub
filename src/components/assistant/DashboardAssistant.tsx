import {createContext,useContext,useState,type ReactNode} from 'react';
import {ExecutiveAssistant} from './ExecutiveAssistant';
const DashboardConversation=createContext<(()=>void)|null>(null);
export const useOpenDashboardConversation=()=>useContext(DashboardConversation);
/** Stable owner outside either dashboard skin; tenant key releases microphone on workspace change. */
export function DashboardAssistant({dealershipId,roles,children}:{dealershipId:string;roles:string[];children:ReactNode}) {
 const [openRequest,setOpenRequest]=useState(0);
 return <DashboardConversation.Provider value={()=>setOpenRequest(n=>n+1)}><ExecutiveAssistant key={dealershipId} dealershipId={dealershipId} roles={roles} openRequest={openRequest}/>{children}</DashboardConversation.Provider>;
}