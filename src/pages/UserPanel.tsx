import {AccountScope} from "@/components/user-panel/account-scope";
import AccountChallenge from "@/components/AccountChallenge";
import { useCallback, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import UserPanelLayout from "@/components/user-panel/UserPanelLayout";
import { useLanguage } from "@/contexts/LanguageContext";
import { Helmet } from "react-helmet-async";
export default function UserPanel() {
  const [verifiedAccount, setVerifiedAccount] = useState("");
  const reverify = useCallback(() => setVerifiedAccount(""), []);
  const [account, setAccount] = useState<string | null>(null);
  const { language } = useLanguage();
  useEffect(() => {
    let live = true, receivedAuthEvent = false;
    supabase.auth.getSession().then(({ data, error }) => {
      if (live && !receivedAuthEvent) setAccount(!error && data.session ? data.session.user.id : "");
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (live) {
        receivedAuthEvent = true;
        setAccount(session?.user.id ?? "");
        if (!session) setVerifiedAccount("");
      }
    });
    return () => {
      live = false;
      subscription.unsubscribe();
    };
  }, []);
  if (account === null)
    return (
      <p className="p-6" role="status">
        {language === "fa" ? "" : ""}
      </p>
    );
  if (!account)
    return (
      <Navigate
        to={
          "/auth?next=" +
          encodeURIComponent(location.pathname + location.search)
        }
        replace
      />
    );
  if (verifiedAccount !== account)
    return (
      <main className="min-h-screen grid place-items-center bg-background p-5">
        <AccountChallenge key={account} onVerified={() => setVerifiedAccount(account)} />
      </main>
    );
  return (
    <div dir={language === "fa" ? "rtl" : "ltr"}>
      <Helmet>
        <title>
          {language === "fa"
            ? "پنل کاربری | نوین وی‌دی‌اس"
            : "User panel | NovinVDS"}
        </title>
      </Helmet>
      <AccountScope.Provider value={account}><UserPanelLayout key={account} onReverify={reverify} /></AccountScope.Provider>
    </div>
  );
}
