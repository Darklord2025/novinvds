import {parseVpsIdentity} from "../../supabase/functions/_shared/vps-identity";
import {validCartLines} from "../../supabase/functions/_shared/cart-lines";
import {Toaster as Sonner} from "@/components/ui/sonner";
import {usePanelCopy} from "@/components/user-panel/PanelPrimitives";
import {notice} from "@/components/ui/panel-notice";
import { useLanguage } from "./LanguageContext";
import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  ReactNode,
} from "react";
import { Link } from "react-router-dom";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

export type CartItem = {
  id: string;
  name: string;
  type: "vps" | "hosting" | "dedicated" | "domain" | "license" | "addon";
  price: number;
  period: string;
  quantity: number;
  specs?: string[];
  meta?: Record<string, any>;
};

export function cartGroup(row: CartItem) {
  return row.meta?.serverIdentity ? row.id.replace(/~copy-\d+$/, "") : row.id;
}

export function cartRows(items: CartItem[]) {
  const groups = new Map<string,CartItem>();
  for (const row of items) {
    const key = cartGroup(row);
    const group = groups.get(key);
    if (group && row.meta?.serverIdentity) group.quantity++;
    else groups.set(key,{...row});
  }
  return Array.from(groups.values());
}

type CartInput = Omit<CartItem,"quantity"> & {quantity?:number};
const cartStorage = () => location.pathname.startsWith("/__review/") ? "novin.review.cart.v1" : "novin.cart.v1";

function restoreCart():CartItem[] {
  try {
    const rows=JSON.parse(sessionStorage.getItem(cartStorage())||"[]");
    return validCartLines(rows,true) ? rows : [];
  } catch {return []}
}
interface CartContextValue {
  addItems: (items:CartInput[])=>void;
  items: CartItem[];
  reward: { code: string; percent: number; capToman: number } | null;
  setReward: (
    value: { code: string; percent: number; capToman: number } | null,
  ) => void;
  addItem: (item: Omit<CartItem, "quantity"> & { quantity?: number }) => void;
  removeItem: (id: string) => void;
  updateQuantity: (id: string, delta: number) => void;
  clear: () => void;
  total: number;
  count: number;
}

const CartContext = createContext<CartContextValue | null>(null);

export const CartProvider: React.FC<{ children: ReactNode }> = ({
  children,
}) => {
  const { language } = useLanguage();
  const {orderMoney:money,orderNote,n}=usePanelCopy();
  const [added,setAdded]=useState<CartInput[]>([]);
  const [addedName, setAddedName] = useState("");
  const pending = React.useRef(false);
  function dismiss() {
    pending.current = false;
    setAddedName("");
  }
  const [items, setItems] = useState<CartItem[]>(restoreCart);
  React.useEffect(()=>{
    try {
      if(items.length) sessionStorage.setItem(cartStorage(),JSON.stringify(items));
      else sessionStorage.removeItem(cartStorage());
    } catch { /* Continue with the in-memory cart when browser storage is blocked. */ }
  },[items]);
  const [reward, setReward] = useState<{
    code: string;
    percent: number;
    capToman: number;
  } | null>(null);

  const addItems = useCallback((entries: CartInput[]) => {
      if (pending.current) return;
      const invalid = () => notice("cart-error","error",language==="fa",language==="fa"?"اطلاعات یا تعداد اقلام سبد معتبر نیست.":"Invalid cart item or quantity.");
      if (!entries.length || entries.some(item=>!validCartLines([{...item,quantity:item.quantity??1}],true))) return invalid();
      const next = entries.reduce<CartItem[]>((prev,item) => {
        const hostname = item.meta?.serverIdentity?.hostname;
        if (typeof hostname === "string") {
          const id = item.id + "-host-" + hostname;
          return [
            ...prev.filter(row=>row.meta?.serverIdentity?.hostname!==hostname).map(row=>
              cartGroup(row)===id ? {...row,id:item.id+"-host-"+row.meta?.serverIdentity.hostname} : row),
            { ...item, id, quantity: 1 },
          ];
        }
        const existing = prev.find(p => (p.id === item.id || p.id.startsWith(item.id + "~")) &&
          p.price === item.price && p.period === item.period &&
          JSON.stringify(p.specs) === JSON.stringify(item.specs) && JSON.stringify(p.meta) === JSON.stringify(item.meta));
        if (existing) {
          return prev.map((p) =>
            p.id === existing.id
              ? { ...p, quantity: p.quantity + (item.quantity || 1) }
              : p,
          );
        }
        const id = prev.some(p => p.id === item.id) ? item.id + "~" + crypto.randomUUID() : item.id;
        return [...prev, { ...item, id, quantity: item.quantity || 1 }];
      },items);
      if (!validCartLines(next,true)) return invalid();
      pending.current = true;
      setItems(next);
      setAdded(entries);
      setAddedName(entries.map(item=>item.name).join(" · "));
    },[language,items]);
  React.useEffect(() => {
    if (addedName) notice("cart-added","success",language==="fa",
      language==="fa"?"سرویس به سبد خرید اضافه شد.":"Service added to your cart.");
  }, [addedName,language]);
  const addItem=useCallback((item:CartInput)=>addItems([item]),[addItems]);

  const removeItem = useCallback((id: string) => {
    setItems(prev=>{
      const target=prev.find(row=>row.id===id);
      return target ? prev.filter(row=>cartGroup(row)!==cartGroup(target)) : prev;
    });
    notice("cart-removed","info",language==="fa",language==="fa"?"کالا از سبد حذف شد":"Item removed");
  }, [language]);

  const updateQuantity = useCallback((id: string, delta: number) => {
    const base = items.find(row=>row.id===id);
    if (!base) return;
    let next: CartItem[];
    if (base.meta?.serverIdentity) {
      const group = items.filter(row=>cartGroup(row)===cartGroup(base));
      if (delta===-1 && group.length>1) next=items.filter(row=>row!==group[group.length-1]);
      else if (delta===1) {
        const original=base.meta.serverIdentity;
        const [label,...rest]=original.hostname.split(".");
        let serial=2, hostname:string;
        do {
          const suffix="-"+serial++;
          hostname=[label.slice(0,63-suffix.length).replace(/-+$/,"")+suffix,...rest].join(".");
        } while(items.some(row=>row.meta?.serverIdentity?.hostname?.toLowerCase()===hostname ||
          row.id===cartGroup(base)+"~copy-"+(serial-1)));
        try {
          const serverIdentity=parseVpsIdentity({...original,hostname,
            displayName:original.displayName.slice(0,74)+" "+(serial-1)});
          next=[...items,{...base,id:cartGroup(base)+"~copy-"+(serial-1),meta:{...base.meta,serverIdentity}}];
        } catch { next=[]; }
      } else return;
    } else next = items.map(row => row.id === id
      ? {...row, quantity: row.quantity + delta} : row);
    if (!validCartLines(next,true)) {
      notice("cart-quantity","warning",language==="fa",language==="fa"?"تعداد انتخابی معتبر نیست.":"Invalid quantity.");
      return;
    }
    setItems(next);
    notice("cart-quantity","info",language==="fa",language==="fa"?"تعداد به‌روز شد.":"Quantity updated.");
  }, [items,language]);

  const clear = useCallback(() => {
    setItems([]);
    setReward(null);
  }, []);

  React.useEffect(() => {
    if (location.pathname.startsWith("/__review/")) return;
    let disposed = false;
    let unsubscribe: (()=>void) | undefined;
    const ownerKey = cartStorage()+".owner";
    void import("@/integrations/supabase/client").then(({supabase})=>{
      if(disposed) return;
      const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{
        const id=session?.user.id;
        try {
          const prior=sessionStorage.getItem(ownerKey);
          if(event==="SIGNED_OUT" || (prior && prior!==id)) {
            clear();
            dismiss();
            sessionStorage.removeItem(cartStorage());
          }
          if(id) sessionStorage.setItem(ownerKey,id);
          else sessionStorage.removeItem(ownerKey);
        } catch { if(event==="SIGNED_OUT") clear(); }
      });
      unsubscribe=()=>subscription.unsubscribe();
    }).catch(()=>{ /* Anonymous shopping remains available offline. */ });
    return ()=>{disposed=true;unsubscribe?.()};
  },[clear]);

  const total = items.reduce((s, i) => s + i.price * i.quantity, 0);
  const count = items.reduce((s, i) => s + i.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        reward,
        setReward,
        items,
        addItem, addItems,
        removeItem,
        updateQuantity,
        clear,
        total,
        count,
      }}
    >
      <Sonner/>
      {children}
      {addedName && <Dialog open onOpenChange={open => { if (!open) dismiss(); }}>
        <DialogContent className="w-[calc(100%-2rem)] max-h-[85dvh] overflow-y-auto rounded-2xl [&>button]:right-auto [&>button]:end-4" dir={language === "fa" ? "rtl" : "ltr"}>
          <DialogTitle className="pe-8 leading-7">{language === "fa" ? "سرویس به سبد خرید اضافه شد." : "Service added to your cart."}</DialogTitle>
          <DialogDescription>{language==="fa"?"سرویس انتخابی شما با موفقیت به سبد خرید اضافه شد.":"Your selection was added to the cart."}</DialogDescription>
          <p className="break-words text-sm" dir="auto">{language==="fa"?addedName.replace(/\d/g,d=>"۰۱۲۳۴۵۶۷۸۹"[Number(d)]):addedName}</p>
          {added.map((line,i)=><div key={i} className="text-sm break-words">
            <bdi>{line.specs?.join(" · ")}</bdi>
            <p>{line.period} · {n(line.quantity??1)} × {money(line.price)}</p>
            {orderNote && <small>{orderNote}</small>}
          </div>)}
          <div className="flex flex-wrap gap-2">
            <Button asChild>
              <Link to={window.location.pathname.startsWith("/__review/") ? window.location.pathname + "?mode=panel&tab=cart&lang=" + language : "/user-panel?tab=cart"} onClick={dismiss}>
                {language === "fa" ? "رفتن به سبد خرید" : "View cart"}
              </Link>
            </Button>
            <Button variant="outline" asChild><Link to={window.location.pathname.startsWith("/__review/") ? window.location.pathname+"?mode=panel&tab=order-services&lang="+language : "/user-panel?tab=order-services"} onClick={dismiss}>{language === "fa" ? "ادامه خرید" : "Continue shopping"}</Link></Button>
          </div>
        </DialogContent>
      </Dialog>}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
};
