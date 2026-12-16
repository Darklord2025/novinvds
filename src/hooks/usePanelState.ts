import {sidebarItems} from "@/data/sidebarItems";
import { useRef, useState, useEffect, startTransition } from "react";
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

export const usePanelState = () => {
  const [params,setParams]=useSearchParams();
  const leaves=(items:typeof sidebarItems):string[]=>items.flatMap(i=>i.submenu?leaves(i.submenu):[i.id]);
  const [activeTab, setActiveTabState] = useState(() =>
    [...leaves(sidebarItems), ...servicePages,
      "order-domain",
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
    ].includes(new URLSearchParams(location.search).get("tab") || "")
      ? new URLSearchParams(location.search).get("tab")!
      : "dashboard",
  );
  const setActiveTab = (tab: string) =>
    startTransition(() => setActiveTabState(tab));
  const [selectedTicket, setSelectedTicket] = useState<string | null>(() => readTicketRoute(params).ticket);
  const [isNewTicket, setIsNewTicket] = useState(() => readTicketRoute(params).creating);
  const [selectedService, setSelectedService] = useState<string | null>(() =>
    servicePages.has(activeTab) ? params.get("service") : readTicketRoute(params).invoice);
  const previousSearch=useRef(params.toString());
  useEffect(()=>{
    const tab=params.get("tab");
    if(previousSearch.current!==params.toString()){
      previousSearch.current=params.toString();
      const service=params.get("service");
      if(tab && service && servicePages.has(tab) && tab.endsWith("-management") &&
        (tab!==activeTab || service!==selectedService)){
        setActiveTabState(tab);
        setSelectedService(service);
        setSelectedTicket(null);
        setIsNewTicket(false);
        return;
      }
      if((tab==="cart" || tab==="checkout" || tab==="order-services") && tab!==activeTab){
        setActiveTabState(tab);setSelectedService(null);setSelectedTicket(null);setIsNewTicket(false);return;
      }
    }
    if(location.pathname!=="/user-panel")return;
    const url=new URLSearchParams(location.search);
    const previous=url.get("tab");
    url.set("tab",activeTab);
    if(servicePages.has(activeTab) && selectedService)url.set("service",selectedService);
    else url.delete("service");
    if(previous!==activeTab || !servicePages.has(activeTab))url.delete("section");
    if(activeTab!=="wallet-topup")url.delete("funding");
    writeTicketRoute(url,isNewTicket,selectedTicket,selectedService);
    if(url.toString()!==location.search.slice(1))setParams(url,{replace:true});
  },[activeTab,selectedService,selectedTicket,isNewTicket,setParams,params]);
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
