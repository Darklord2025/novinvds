import {sidebarItems} from "@/data/sidebarItems";
import { type RefObject, useRef, useState, useEffect, startTransition } from "react";
import { useSearchParams } from "react-router-dom";
import { readTicketRoute, writeTicketRoute } from "@/lib/panel-ticket-route";

const servicePages = new Set([
  "vps-management","hourly-management","cloud-management","dedicated-management","multilocation-management",
  "hosting-management","hosting-gateway","domain-management","license-management","ssl-management",
  "network-management","addon-management","support-management","service-renewal","invoice-detail","invoice-payment",
  "commission-transfer-ticket",
]);

export interface PanelState {
  activeTab: string;
  selectedService: string | null;
  searchQuery: string;
  selectedNotification: any;
  selectedAnnouncement: any;
  selectedTicket: string | null;
  isNewTicket: boolean;
  sessionTimeLeft: string;
}

export const usePanelState = (preview=false, ticketExit?: RefObject<((next:()=>void)=>void) | null>) => {
  const [params,setParams]=useSearchParams();
  const leaves=(items:typeof sidebarItems):string[]=>items.flatMap(i=>i.submenu?leaves(i.submenu):[i.id]);
  const knownTabs = [...leaves(sidebarItems), ...servicePages,
      "order-domain", "order-domain-transfer", "order-domain-pricing", "order-domain-existing", "order-panels",
      "order-vps",
      "order-dedicated",
      "order-hosting",
      "security",
      "cart", "checkout", "order-services", "order-licenses",
      "domains",
      "wallet",
      "wallet-topup",
      "financial-overview",
      "finance-bank",
      "transactions",
      "ticket-details",
      "knowledge-base",
      "downloads",
      "affiliate",
      "order-support",
      "order-dedicated-europe",
      "order-dedicated-usa",
      "order-dedicated-asia",
      "order-dedicated-gpu",
      "order-dedicated-storage",
      "order-vps-windows",
      "order-vps-storage",
      "order-vps-daily",
    ];
  const [activeTab, setActiveTabState] = useState(() =>
    knownTabs.includes(params.get("tab") || "")
      ? new URLSearchParams(location.search).get("tab")!
      : "dashboard",
  );
  // Commit a ticket ID and its tab together, before URL synchronization runs.
  const setActiveTab = (tab: string) => {
    if (tab === "ticket-details" || isNewTicket) setActiveTabState(tab);
    else startTransition(() => setActiveTabState(tab));
  };
  const [selectedTicket, setSelectedTicket] = useState<string | null>(() => readTicketRoute(params,preview).ticket);
  const [isNewTicket, setIsNewTicket] = useState(() => readTicketRoute(params,preview).creating);
  const [selectedService, setSelectedService] = useState<string | null>(() =>
    servicePages.has(activeTab) ? params.get("service") : readTicketRoute(params,preview).invoice);
  const formIndex=useRef(history.state?.idx);
  const previousSearch=useRef(params.toString());
  useEffect(()=>{
    const tab=params.get("tab");
    // Intercept same-document Back/Forward before replacing the mounted draft.
    // Leave previousSearch unchanged while BrowserRouter restores the form URL.
    const delta=history.state?.idx-formIndex.current;
    if (isNewTicket && ticketExit?.current && previousSearch.current!==params.toString()
        && Number.isInteger(delta) && delta!==0) {
      history.go(-delta);
      ticketExit.current(()=>history.go(delta));
      return;
    }
    formIndex.current=history.state?.idx;
    if(previousSearch.current!==params.toString()){
      previousSearch.current=params.toString();
      if(tab && knownTabs.includes(tab)){
        const route=readTicketRoute(params,preview);
        const service=servicePages.has(tab)?params.get("service"):route.invoice;
        if(tab!==activeTab || route.ticket!==selectedTicket || route.creating!==isNewTicket || (servicePages.has(tab)&&service!==selectedService)){
          setActiveTabState(tab);setSelectedService(service);setSelectedTicket(route.ticket);setIsNewTicket(route.creating);return;
        }
      }
    }
    // Only the mounted customer panel owns this query, including embedded review entries.
    if(activeTab==="ticket-details" && !selectedTicket){setActiveTabState("tickets");return}
    const url=new URLSearchParams(location.search);
    const previous=url.get("tab");
    url.set("tab",activeTab);
    if(servicePages.has(activeTab) && selectedService)url.set("service",selectedService);
    else url.delete("service");
    if(previous!==activeTab || !servicePages.has(activeTab))url.delete("section");
    if(activeTab!=="wallet-topup")url.delete("funding");
    writeTicketRoute(url,isNewTicket,selectedTicket,selectedService,preview);
    if(url.toString()!==location.search.slice(1))setParams(url,{replace:previous===activeTab || !previous});
  },[activeTab,selectedService,selectedTicket,isNewTicket,setParams,params,preview,ticketExit]);
  const [searchQuery, setSearchQuery] = useState("");

  // State for notifications and details
  const [selectedNotification, setSelectedNotification] = useState<any>(null);
  const [selectedAnnouncement, setSelectedAnnouncement] = useState<any>(null);

  const handleSidebarItemClick = (itemId: string) => {
    // Reset sub-states when changing main tab
    setSelectedNotification(null);
    setSelectedAnnouncement(null);
    setSelectedTicket(null);
    setIsNewTicket(false);
    setActiveTab(itemId);
  };

  return {
    activeTab,
    setActiveTab,
    selectedService,
    setSelectedService,
    searchQuery,
    setSearchQuery,
    selectedNotification,
    setSelectedNotification,
    selectedAnnouncement,
    setSelectedAnnouncement,
    selectedTicket,
    setSelectedTicket,
    isNewTicket,
    setIsNewTicket,
    handleSidebarItemClick,
  };
};
