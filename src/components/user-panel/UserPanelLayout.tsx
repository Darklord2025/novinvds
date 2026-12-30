import {TicketExitContext, type TicketExitGuard} from "./useTicketExit";
import {useCart} from "@/contexts/CartContext";
import { canPayInvoice } from "@/lib/billing";
import {PanelBackHost} from "./BackButton";
import { PanelDataProvider, usePanelData } from "@/contexts/PanelDataContext";
import { usePanelSession } from "@/hooks/usePanelSession";
import { usePanelCopy } from "./PanelPrimitives";
import { useNavigate } from "react-router-dom";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

import React, { useState } from "react";
import Sidebar from "./Sidebar";
import Header from "./Header";
import PanelSearch from "./PanelSearch";
import PanelContent, { preloadPanelViews } from "./PanelContent";
import PanelFooter from "./PanelFooter";
import { usePanelState } from "@/hooks/usePanelState";
import { createNavigationHandlers } from "@/services/panelNavigationService";
import { sidebarItems } from "@/data/sidebarItems";
import { TooltipProvider } from "@/components/ui/tooltip";

type UserPanelLayoutProps = { onReverify?: () => void };

export const UserPanelLayout: React.FC<UserPanelLayoutProps> = ({ onReverify }) => {
  const [searchOpen,setSearchOpen]=useState(false);
  const navigate = useNavigate();
  const { s, n } = usePanelCopy();
  const { error, preview, data } = usePanelData();
  const unpaidCount = new Set(data.invoices.filter(invoice => canPayInvoice(invoice.status)).map(invoice => invoice.id)).size;
  const {clear}=useCart();
  const signOut = React.useCallback(async (scope: "global" | "local") => {
    const { supabase } = await import("@/integrations/supabase/client");
    clear();
    await supabase.auth.signOut({ scope });
    navigate("/auth", { replace: true });
  }, [navigate,clear]);
  const expire = React.useCallback(async () => { if (!preview) await signOut("local"); }, [signOut, preview]);
  const session = usePanelSession(expire, preview, onReverify);
  const ticketExit = React.useRef<TicketExitGuard | null>(null);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  const {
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
  } = usePanelState(preview,ticketExit);

  React.useEffect(() => {
    void preloadPanelViews();
  }, []);
  React.useLayoutEffect(() => {
    document
      .getElementById("panel-main")
      ?.scrollTo({ top: 0, behavior: "instant" });
  }, [activeTab,isNewTicket]);
  const navigationHandlers = createNavigationHandlers(
    setActiveTab,
    setSelectedService,
    setIsNewTicket,
    setSelectedTicket,
    setSelectedNotification,
    setSelectedAnnouncement,
    (id) =>
      data.services.find((v) => v.id === id)?.kind ||
      (data.domains.some((v) => v.id === id) ? "domain" : undefined),
  );

  const menu=data.financeReview ? sidebarItems.map(item=>item.id==="financial" && item.submenu
    ? {...item,submenu:[...item.submenu,{id:"finance-bank",label:"بررسی پرداخت‌ها",en:"Payment review",icon:"credit-card"}]} : item) : sidebarItems;

  function selectTab(id: string) {
    if (ticketExit.current) ticketExit.current(() => handleSidebarItemClick(id));
    else handleSidebarItemClick(id);
  }

  const handleMobileSidebarClick = (itemId: string) => {
    selectTab(itemId);
    setIsMobileSidebarOpen(false);
  };

  const toggleMobileSidebar = () => {
    setIsMobileSidebarOpen(!isMobileSidebarOpen);
  };

  if (session.ending) return preview ? <main className="h-dvh grid place-items-center p-5">
    <section className="rounded-xl border bg-card p-6 space-y-4">
      <h1 className="font-bold">{s("نشست آزمایشی پایان یافت","Preview session expired")}</h1>
      <Button onClick={() => window.location.reload()}>{s("شروع نشست آزمایشی جدید","Start a new preview session")}</Button>
    </section>
  </main> : null;

  return (
    <TicketExitContext.Provider value={ticketExit}>
    <TooltipProvider>
      <div className="panel-shell flex h-dvh overflow-hidden bg-background w-full"
        onKeyDownCapture={e=>{delete e.currentTarget.dataset.pointerSelect}}
        onPointerDownCapture={e=>{
          // A picker can retain :focus-visible after the previous keyboard interaction.
          if(e.target instanceof HTMLSelectElement) e.currentTarget.dataset.pointerSelect="";
          else delete e.currentTarget.dataset.pointerSelect;
          const target=e.target;
          if(target instanceof HTMLSelectElement && !target.disabled && target.getBoundingClientRect().bottom>window.innerHeight-260)
            target.scrollIntoView({block:"center",behavior:"instant"});
        }}>
        {/* Desktop Sidebar */}
        <Sidebar
          unpaidCount={unpaidCount}
          items={menu}
          activeTab={activeTab}
          onItemClick={selectTab}
          className="hidden md:flex"
          isMobile={false}
        />

        {/* Mobile Sidebar */}
        <Sidebar
          unpaidCount={unpaidCount}
          items={menu}
          activeTab={activeTab}
          onItemClick={handleMobileSidebarClick}
          isMobile={true}
          isOpen={isMobileSidebarOpen}
          onClose={() => setIsMobileSidebarOpen(false)}
        />

        <div className="flex flex-col flex-1 min-w-0 min-h-0">
          <PanelSearch navigation={navigationHandlers} menu={menu} activeTab={activeTab} open={searchOpen} setOpen={setSearchOpen}/>
          <Header
            onSearch={()=>setSearchOpen(true)}
            sessionTimeLeft={session.time}
            activeTab={activeTab}
            onNavigate={selectTab}
            onToggleMobileSidebar={toggleMobileSidebar}
          />

          <main
            id="panel-main"
            className="bg-background p-3 md:p-4 lg:p-6 min-w-0 min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-gutter:stable]"
          >
            <div className="container mx-auto max-w-full px-2 md:px-0">
              {error && (
                <p
                  role="alert"
                  className="mb-4 rounded-xl bg-amber-500/10 p-3 text-sm"
                >
                  {error}
                </p>
              )}
              <PanelBackHost enabled={isNewTicket||!["order-domain-pricing","order-licenses","order-modules","order-panels","order-support","order-domain","order-domain-existing","order-domain-transfer","ticket-details","dashboard","servers","dedicated","hosting","domains","cart","order-services","financial","financial-overview","transactions","invoices","wallet","wallet-usage","service-calculator","tickets","affiliate","profile","knowledge-base","downloads","notifications","important-announcements","announcements","loyalty"].includes(activeTab)} onFallback={()=>navigationHandlers.handleSidebarClick(activeTab.includes("ticket")?"tickets":activeTab.startsWith("order-")?"order-services":activeTab.includes("domain")?"domains":activeTab.includes("wallet")?"wallet":"servers")}>
              <React.Suspense key={/ticket|support|chat/.test(activeTab)?activeTab:"regular"}
                fallback={<div className="min-h-64" aria-busy="true" />}
              >
                <div key={activeTab} className={/ticket|support|chat/.test(activeTab)?"panel-support-static":"panel-content-motion"}>
                <PanelContent
                  activeTab={activeTab}
                  selectedService={selectedService}
                  selectedNotification={selectedNotification}
                  selectedAnnouncement={selectedAnnouncement}
                  selectedTicket={selectedTicket}
                  isNewTicket={isNewTicket}
                  navigationHandlers={navigationHandlers}
                />
                </div>
              </React.Suspense>
              </PanelBackHost>
            </div>
          </main>

          <PanelFooter onNavigate={selectTab} />
          <Dialog open={session.prompt}>
            <DialogContent
              onPointerDownOutside={(e) => e.preventDefault()}
              onEscapeKeyDown={(e) => e.preventDefault()}
              className="[&>button]:hidden"
            >
              <DialogTitle>
                {s("تمدید نشست کاربری", "Extend your session")}
              </DialogTitle>
              <DialogDescription>
                {s(
                  "برای ادامه، نشست را تمدید کنید. در صورت عدم پاسخ به‌صورت خودکار خارج می‌شوید.",
                  "Extend your session to continue. You will be signed out automatically if you do not respond.",
                )}{" "}
                ({n(session.grace)})
              </DialogDescription>
              {session.requestFailed && (
                <p role="alert" className="text-sm text-destructive">
                  {s("برقراری ارتباط برای تمدید نشست ممکن نشد.", "Could not connect to extend the session.")}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <Button disabled={session.busy || session.grace === 0} onClick={session.extend}>
                  {s("تمدید نشست", "Extend session")}
                </Button>
                <Button variant="outline" onClick={() => preview ? window.location.reload() : void signOut("global")}>
                  {s("خروج", "Sign out")}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>
    </TooltipProvider>
    </TicketExitContext.Provider>
  );
};

export default function UserPanel({ onReverify }: UserPanelLayoutProps) {
  return (
    <PanelDataProvider>
      <UserPanelLayout onReverify={onReverify} />
    </PanelDataProvider>
  );
}
