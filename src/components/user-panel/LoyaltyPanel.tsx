import { useEffect, useRef, useState } from "react";
import { Award, ChevronLeft, Clock3, Crown, Gift, History, Medal, RefreshCw, Shield, ShoppingBag, Sparkles, Users } from "lucide-react";
import { usePanelData } from "@/contexts/PanelDataContext";
import { Button } from "@/components/ui/button";
import { panelDate } from "@/lib/panel-date";
import type { LoyaltySummary } from "@/lib/panel-model";
import { PanelHeading, usePanelCopy } from "./PanelPrimitives";
import "./loyalty-panel.css";

type Copy = { fa: string; en: string };
type Level = LoyaltySummary["level"];
type Reward = {
  id: string; title: Copy; body: Copy; points: number; kind: string;
  available: boolean; minRank?: number; endsAt?: string; validityDays?: number;
};
type Claim = { id: string; title: Copy; cost: number; state: string; created_at: string; expires_at?: string };
type Club = {
  balance: number; qualifying: number; qualifyingDays: number; level: Level; next: Level | null;
  tiers?: Level[];
  rules: { verifiedCount?: number; earned?: number; event: string; points: number; toman_per_unit?: number; max_points: number }[];
  history: { id: string; event: string; type: string; points: number; note?: string; at: string }[];
  rewards: Reward[]; claims: Claim[];
};

const tiers = [
  { id: "base", title: { fa: "پایه", en: "Base" }, Icon: Shield },
  { id: "silver", title: { fa: "نقره‌ای", en: "Silver" }, Icon: Medal },
  { id: "gold", title: { fa: "طلایی", en: "Gold" }, Icon: Award },
  { id: "platinum", title: { fa: "پلاتینیوم", en: "Platinum" }, Icon: Crown },
];
const ruleIcons = { purchase: ShoppingBag, renewal: RefreshCw, referral: Users };

export default function LoyaltyPanel() {
  const { action, preview } = usePanelData();
  const { s, fa, n, rawMoney } = usePanelCopy();
  const call = useRef(action);
  call.current = action;
  const keys = useRef<Record<string, string>>({});
  const claimInFlight = useRef(false);
  const [club, setClub] = useState<Club | null>(null);
  const [error, setError] = useState(false);
  const [attempt,retry]=useState(0);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  useEffect(() => {
    let active = true;
    setError(false);
    void call.current("loyalty-status", {})
      .then(result => { if (active) setClub(result.club); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [attempt]);

  const text = (copy: Copy) => fa ? copy.fa : copy.en;
  const events: Record<string, string> = {
    purchase: s("خرید تأییدشده", "Verified purchase"), renewal: s("تمدید تأییدشده", "Confirmed renewal"),
    referral: s("معرفی با خرید معتبر", "Referral with verified purchase"), tenure: s("سابقهٔ استفاده", "Service history"),
    profile: s("تکمیل حساب", "Profile completion"), survey: s("نظرسنجی معتبر", "Verified survey"),
    campaign: s("کمپین", "Campaign"), reward: s("پاداش", "Reward"),
  };
  const notes: Record<string, string> = {
    refund: s("بازگشت وجه", "Refund"), cancellation: s("لغو سفارش", "Cancellation"),
    fraud: s("تراکنش نامعتبر", "Invalid transaction"), correction: s("اصلاح حسابرسی", "Audit correction"),
    "reward-cancelled": s("لغو پاداش", "Reward cancelled"),
  };

  async function claimReward(reward: Reward) {
    if (preview || !reward.available || claimInFlight.current) return;
    claimInFlight.current = true;
    setBusy(reward.id);
    setMessage("");
    keys.current[reward.id] ||= crypto.randomUUID();
    try {
      await call.current("loyalty-claim", { rewardId: reward.id, key: keys.current[reward.id] });
      const fresh = await call.current("loyalty-status", {});
      setClub(fresh.club);
      delete keys.current[reward.id];
      setMessage(s("درخواست پاداش ثبت شد.", "Reward claim recorded."));
    } catch {
      setMessage(s("درخواست پاداش تأیید نشد. دوباره بررسی کنید.", "The reward claim could not be confirmed. Please retry."));
    } finally {
      claimInFlight.current = false;
      setBusy("");
    }
  }

  if (!club) return (
    <p className="p-4 text-sm text-muted-foreground" role={error ? "alert" : "status"}>
      {error ? s("دریافت وضعیت باشگاه ممکن نیست.", "The club could not be loaded.") : s("در حال دریافت وضعیت باشگاه…", "Loading club status…")}
      {error && <Button variant="outline" className="ms-2" onClick={()=>retry(value=>value+1)}>{s("تلاش دوباره","Try again")}</Button>}
    </p>
  );

  const visibleTiers = club.tiers?.length ? club.tiers : preview ? tiers.map((tier,rank)=>({...tier,rank,threshold:undefined})) : [club.level,...(club.next?[club.next]:[])];
  const currentTier = tiers.find(tier => tier.id === club.level.id);
  const LevelIcon = currentTier?.Icon ?? Award;
  const threshold = club.next?.threshold ?? 0;
  const percent = club.next ? Math.max(0, Math.min(100, club.qualifying / Math.max(1, threshold) * 100)) : 100;
  const remaining = Math.max(0, threshold - club.qualifying);
  const available = club.rewards.filter(reward => reward.available).length;
  const now = Date.now();
  const expiring = club.claims.filter(claim => {
    const expiry = Date.parse(claim.expires_at || "");
    return claim.state !== "cancelled" && expiry > now && expiry <= now + 14 * 86_400_000;
  }).length;

  return (
    <div className="nv-club space-y-6" dir={fa ? "rtl" : "ltr"}>
      <PanelHeading title={s("باشگاه مشتریان", "Customer club")} />
      <section className="nv-club-hero" aria-label={s("وضعیت عضویت", "Membership status")}>
        <div className={`nv-club-emblem nv-club-tier-${currentTier?.id ?? "base"}`} key={club.level.id} aria-hidden="true">
          <LevelIcon size={42} strokeWidth={1.5} />
        </div>
        <div className="nv-club-hero-copy min-w-0 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="nv-club-kicker">{s("عضویت نوین وی‌دی‌اس", "NOVIN VDS MEMBERSHIP")}</p>
              <h2 className="mt-2 text-2xl sm:text-3xl font-black">{text(club.level.title)}</h2>
            </div>
            <div>
              <p className="nv-club-balance" key={club.balance}><bdi>{n(club.balance)}</bdi></p>
              <p className="text-xs text-slate-300">{s("امتیاز قابل‌مصرف", "Spendable points")}</p>
            </div>
          </div>
          <div className="space-y-2">
            <p className="flex flex-wrap justify-between gap-2 text-sm">
              <span>{club.next ? s("تا سطح ", "To ") + text(club.next.title) : s("بالاترین سطح عضویت", "Highest membership tier")}</span>
              {club.next && <bdi className="text-cyan-100">{n(remaining)} {s("امتیاز باقی‌مانده", "points to go")}</bdi>}
            </p>
            <div className="nv-club-track" role="progressbar" aria-label={s("پیشرفت سطح", "Tier progress")}
              aria-valuemin={0} aria-valuemax={club.next ? threshold : 100}
              aria-valuenow={club.next ? Math.min(threshold, Math.max(0, club.qualifying)) : 100}>
              <span style={{ width: percent + "%" }} />
            </div>
            <p className="text-xs text-slate-300">{s("سطح بر پایهٔ امتیاز واجدشرایط ", "Tier is based on qualifying points over ")}{n(club.qualifyingDays)}{s(" روز اخیر است.", " days.")}</p>
          </div>
          {preview && <p className="text-xs text-cyan-200">{s("پیش‌نمایش باشگاه؛ دادهٔ حساب واقعی در این نما وجود ندارد.", "Club preview with sample data.")}</p>}
        </div>
      </section>

      <section aria-labelledby="club-tiers" className="space-y-3">
        <h2 id="club-tiers" className="text-lg font-bold">{s("سطوح عضویت", "Membership tiers")}</h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {visibleTiers.map(({ id, title, rank, threshold:required }) => {
            const Icon=tiers.find(tier=>tier.id===id)?.Icon??Award;
            const current = club.level.id === id;
            const next = club.next?.id === id ? club.next : null;
            return <div key={id} aria-current={current ? "step" : undefined} className={`nv-club-tier nv-club-tier-${id}`}>
              <span className="nv-club-tier-icon"><Icon size={21} aria-hidden="true" /></span>
              <h3 className="font-bold">{text(current ? club.level.title : next?.title ?? title)}</h3>
              <p className="text-xs text-muted-foreground">{current ? s("سطح فعلی", "Current tier")
                : next ? n(next.threshold) + s(" امتیاز واجدشرایط", " qualifying points")
                : club.level.rank > rank ? s("پشت سر گذاشته‌اید", "Reached") : s("سطح بالاتر", "Higher tier")}
                {!next && required!==undefined && <span className="block mt-1">{s("حداقل امتیاز واجدشرایط","Minimum qualifying points")} · {n(required)}</span>}</p>
            </div>;
          })}
        </div>
      </section>

      <div className="grid xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] gap-5 items-start">
        <section aria-labelledby="club-rewards" className="nv-club-section space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h2 id="club-rewards" className="flex items-center gap-2 text-lg font-bold"><Gift size={20} />{s("پاداش‌ها", "Rewards")}</h2>
            <span className="nv-club-tag">{n(available)} {s("قابل‌دریافت", "available")}</span>
          </div>
          <p className="text-sm text-muted-foreground">{s("سطح عضویت می‌تواند دسترسی به پاداش‌ها را باز کند. هزینه و شرایط هر پاداش جداگانه درج شده است.", "Membership tiers can unlock rewards. Each reward shows its cost and eligibility.")}</p>
          {club.rewards.length ? (
            <div className="grid sm:grid-cols-2 gap-3">
              {club.rewards.map(reward => {
                const required = typeof reward.minRank === "number" ? tiers[reward.minRank] : undefined;
                return <article className="nv-club-reward flex flex-col gap-2" key={reward.id}>
                  <div className="flex flex-wrap justify-between items-center gap-2">
                    <span className="nv-club-tier-icon"><Gift size={22} aria-hidden="true" /></span>
                    <span className="nv-club-tag">{n(reward.points)} {s("امتیاز", "points")}</span>
                  </div>
                  <h3 className="font-bold">{text(reward.title)}</h3>
                  <p className="text-sm text-muted-foreground break-words">{text(reward.body)}</p>
                  {required && <p className="text-xs text-muted-foreground">{s("حداقل سطح ", "Minimum tier ")}{text(required.title)}</p>}
                  {(reward.endsAt || reward.validityDays) && <p className="text-xs text-muted-foreground">
                    {reward.endsAt && s("عرضه تا ", "Offered until ") + panelDate(reward.endsAt, fa)}
                    {reward.endsAt && reward.validityDays ? " · " : ""}
                    {reward.validityDays && n(reward.validityDays) + s(" روز مهلت دریافت", " days to fulfil")}
                  </p>}
                  {reward.kind !== "access" ? <p className="text-xs text-muted-foreground mt-auto">{s("دریافت پس از اتصال و تأیید ارائه‌دهنده ممکن است.", "A verified provider connection is required to claim.")}</p>
                    : <Button size="sm" className="mt-auto self-start" variant={reward.available ? "default" : "outline"}
                        disabled={preview || !!busy || !reward.available} onClick={() => void claimReward(reward)}>
                        {busy === reward.id ? s("در حال ثبت…", "Submitting…") : reward.available ? s("دریافت پاداش", "Claim reward") : s("شرایط دریافت فراهم نیست", "Unavailable")}
                      </Button>}
                </article>;
              })}
            </div>
          ) : (
            <div className="nv-club-empty">
              <span className="nv-club-tier-icon"><Gift size={25} aria-hidden="true" /></span>
              <h3 className="font-bold">{s("هنوز پاداشی منتشر نشده", "No rewards have been published")}</h3>
              <p className="text-sm text-muted-foreground">{s("پاداش‌های فعال پس از انتشار در این بخش نمایش داده می‌شوند.", "Published rewards will appear here.")}</p>
            </div>
          )}
          {message && <p role="status" className="text-sm">{message}</p>}
        </section>

        <section aria-labelledby="club-earn" className="nv-club-section space-y-4">
          <h2 id="club-earn" className="flex items-center gap-2 text-lg font-bold"><Sparkles size={20} />{s("مأموریت‌ها و قوانین امتیاز", "Quests and earning rules")}</h2>
          <p className="text-xs text-muted-foreground leading-6">
            {s("فقط فعالیت‌های تأییدشده و برگشت‌نخورده در دورهٔ عضویت محاسبه می‌شوند. امتیاز باشگاه از موجودی و پورسانت جداست.",
              "Only verified, unreversed activities in the qualifying period count. Club points are separate from wallet funds and commissions.")}
          </p>
          {club.rules.length ? <ul className="divide-y">
            {club.rules.map(rule => {
              const Icon = ruleIcons[rule.event as keyof typeof ruleIcons] ?? Sparkles;
              return <li key={rule.event} className="flex items-start gap-3 py-3">
                <span className="nv-club-tier-icon shrink-0"><Icon size={18} aria-hidden="true" /></span>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold">{events[rule.event] || rule.event}</h3>
                  <p className="text-xs text-muted-foreground mt-1">
                    {n(rule.points)} {s("امتیاز", rule.points===1?"point":"points")}
                    {rule.toman_per_unit ? s(" به ازای هر ", " per ") + rawMoney(rule.toman_per_unit) : ""}
                    {" · "}{s("سقف هر رویداد ", "Per-event cap ")}{n(rule.max_points)}
                  </p>
                  {rule.verifiedCount!==undefined && rule.earned!==undefined && <p className="mt-2 text-sm font-medium">
                    {s("فعالیت تأییدشده","Verified activities")} · {n(rule.verifiedCount)}
                    {" · "}{s("امتیاز کسب‌شده","Points earned")} · {n(rule.earned)}
                  </p>}
                </div>
              </li>;
            })}
          </ul> : <p className="text-sm text-muted-foreground">{s("فعلاً قانون فعالی برای کسب امتیاز وجود ندارد.", "There are no active earning rules.")}</p>}
        </section>
      </div>

      <section aria-labelledby="club-history" className="nv-club-section space-y-4">
        <h2 id="club-history" className="flex items-center gap-2 text-lg font-bold"><History size={20} />{s("سوابق امتیاز و پاداش", "Points and reward history")}</h2>
        <div className="flex items-start gap-2 text-sm text-muted-foreground">
          <Clock3 size={17} className="shrink-0 mt-0.5" />
          <p>{s("موجودی قابل‌مصرف فعلاً تاریخ انقضا ندارد.", "Spendable points currently have no expiry.")}
            {expiring > 0 && " " + n(expiring) + s(" رسید پاداش تا ۱۴ روز آینده منقضی می‌شود.", " reward receipts expire within 14 days.")}</p>
        </div>
        {club.history.length ? <ul className="divide-y">
          {club.history.map(row => <li key={row.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-3 text-sm">
            <div><p className="font-semibold">{events[row.event] || row.event}</p>
              <p className="text-xs text-muted-foreground">{row.note && notes[row.note] ? notes[row.note] + " · " : ""}{panelDate(row.at, fa)}</p></div>
            <bdi className={row.points > 0 ? "nv-club-positive font-bold" : "font-bold"}>{row.points > 0 ? "+" : ""}{n(row.points)}</bdi>
          </li>)}
        </ul> : <div className="nv-club-empty"><History size={23} aria-hidden="true" />
          <p className="text-sm text-muted-foreground">{s("هنوز رویداد امتیازی ثبت نشده است.", "No points have been recorded yet.")}</p></div>}
        {club.claims.length > 0 && <div className="space-y-2">
          <h3 className="font-bold">{s("رسیدهای پاداش", "Reward receipts")}</h3>
          <ul className="divide-y">
            {club.claims.map(claim => <li key={claim.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
              <span><span className="flex items-center gap-1"><ChevronLeft size={14} className="ltr:rotate-180" aria-hidden="true" /><strong>{text(claim.title)}</strong></span>
                {claim.expires_at && <span className="text-xs text-muted-foreground">{s("اعتبار تا ", "Valid until ")}{panelDate(claim.expires_at, fa)}</span>}</span>
              <span>{n(claim.cost)} {s("امتیاز", "points")} · {claim.state === "fulfilled" ? s("تحویل شده", "Fulfilled")
                : claim.state === "cancelled" ? s("لغو شده", "Cancelled")
                  : claim.expires_at && Date.parse(claim.expires_at) <= now ? s("منقضی شده", "Expired")
                    : s("ثبت‌شده، در انتظار تحویل", "Claimed, awaiting fulfilment")}</span>
            </li>)}
          </ul>
        </div>}
      </section>
    </div>
  );
}
