import {copyReferral} from "./copyReferral";
import { useEffect, useState } from "react";
import { zipFiles } from "@/lib/zip-store";
import { Download, Copy, Palette } from "lucide-react";
import {
  bannerPng,
  bannerSizes,
  marketingBanner,
  brandLogoData,
  type BannerCampaign,
} from "@/lib/marketing-banners";
import { escapeMarkup } from "@/lib/affiliate";
import { downloadText } from "@/lib/report-export";
import { usePanelCopy } from "./PanelPrimitives";
import { Button } from "@/components/ui/button";
export default function MarketingBanners({ url, path, onPath }: { url: string; path?:string; onPath?:(path:string)=>void }) {
  const { fa, s, n } = usePanelCopy();
  const [localCampaign, setLocalCampaign] = useState<BannerCampaign>("cloud"),
    [variant, setVariant] = useState("blue"),
    [animated, setAnimated] = useState(false),
    [reducedMotion, setReducedMotion] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches),
    [replay, setReplay] = useState(0),
    [size, setSize] = useState("728x90"),
    [logo, setLogo] = useState(""),
    [message, setMessage] = useState("");
  const campaign:BannerCampaign = path === "/hosting" ? "hosting" : path === "/dedicated" ? "dedicated" : path === "/domain" ? "domain" : path ? "cloud" : localCampaign;
  function setCampaign(next:BannerCampaign) {
    setMessage("");
    setLocalCampaign(next);
    onPath?.(next==="cloud"?"/vps":"/"+next);
  }
  useEffect(() => {
    void brandLogoData()
      .then(setLogo)
      .catch(() =>
        setMessage(s("لوگو دریافت نشد.", "Unable to load brand logo.")),
      );
  }, []);
  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const changed = () => setReducedMotion(preference.matches);
    preference.addEventListener("change", changed);
    return () => preference.removeEventListener("change", changed);
  }, []);
  const options = { campaign, fa, variant, animated, logoData: logo };
  const selected = marketingBanner({ ...options, size });
  const previewOptions = { ...options, animated: animated && !reducedMotion };
  const previewSvg = marketingBanner({ ...previewOptions, size });
  async function exportAll() {
    const archive = zipFiles(
      bannerSizes.map((dimensions) => ({
        name: `novinvds-${campaign}-${fa ? "fa" : "en"}-${dimensions}-${animated ? "animated" : "static"}.svg`,
        text: marketingBanner({ ...options, size: dimensions }),
      })),
    );
    const blob = new Blob([archive.buffer as ArrayBuffer], {
      type: "application/zip",
    });
    const object = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = object;
    a.download = `novinvds-${campaign}-${fa ? "fa" : "en"}-banners.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(object), 1000);
  }
  return (
    <section className="space-y-5">
      <h2 className="font-bold flex gap-2">
        <Palette className="text-violet-500" />
        {s("استودیوی بنر تبلیغاتی", "Campaign banner studio")}
      </h2>
      <div className="flex flex-wrap gap-3">
        <select
          className="border p-3 rounded-xl bg-card"
          aria-label={s("موضوع بنر", "Banner campaign")}
          value={campaign}
          onChange={(e) => setCampaign(e.target.value as BannerCampaign)}
        >
          {[
            ["cloud", "سرور مجازی", "Virtual servers"],
            ["dedicated", "سرور اختصاصی", "Dedicated servers"],
            ["hosting","میزبانی وب","Web hosting"],
            ["domain", "دامنه و برند", "Domains & branding"],
          ].map(([id, f, en]) => (
            <option key={id} value={id}>
              {s(f, en)}
            </option>
          ))}
        </select>
        <select
          className="border p-3 rounded-xl bg-card"
          aria-label={s("تم بنر", "Banner theme")}
          value={variant}
          onChange={(e) => setVariant(e.target.value)}
        >
          {[
            ["blue", "سرمه‌ای و فیروزه‌ای", "Navy & turquoise"],
            ["dark", "تیره و نئونی", "Dark & neon"],
            ["light", "روشن", "Light"],
          ].map(([id, f, en]) => (
            <option key={id} value={id}>
              {s(f, en)}
            </option>
          ))}
        </select>
        <select
          className="border p-3 rounded-xl bg-card"
          aria-label={s("اندازه بنر", "Banner size")}
          value={size}
          onChange={(e) => setSize(e.target.value)}
        >
          {bannerSizes.map((v) => (
            <option key={v} value={v}>
              {n(v.replace("x", " × "))}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={animated}
            onChange={(e) => setAnimated(e.target.checked)}
          />
          {s("نسخه متحرک", "Animated version")}
        </label>
      </div>
      <div className="rounded-2xl bg-muted p-3 overflow-auto">
        <img
          src={
            "data:image/svg+xml;charset=utf-8," + encodeURIComponent(previewSvg)
          }
          key={previewSvg + replay}
          alt={s("پیش‌نمایش بنر تبلیغاتی", "Campaign banner preview")}
          style={{
            width: Number(size.split("x")[0]),
            maxWidth: "100%",
            maxHeight: 600,
            objectFit: "contain",
          }}
        />
      </div>
      <div className="flex flex-wrap gap-3">
        <Button variant="outline" disabled={!animated || reducedMotion} onClick={() => setReplay(value => value + 1)}>
          {s("بازپخش حرکت", "Replay animation")}
        </Button>
        <Button
          variant="outline"
          disabled={!logo}
          onClick={async () => {
            try {
              const blob = await bannerPng(marketingBanner({ ...options, size, animated: false })),
                url = URL.createObjectURL(blob),
                a = document.createElement("a");
              a.href = url;
              a.download =
                "novinvds-" +
                campaign +
                "-" +
                size +
                "-" +
                (fa ? "fa" : "en") +
                ".png";
              a.click();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
              setMessage(s("نسخه ثابت PNG ساخته شد.", "Static PNG generated."));
            } catch {
              setMessage(s("ساخت PNG ممکن نشد.", "Unable to generate PNG."));
            }
          }}
        >
          {s("دانلود PNG ثابت", "Download static PNG")}
        </Button>
        <Button
          disabled={!logo}
          onClick={() =>
            downloadText(
              `novinvds-${campaign}-${size}-${fa ? "fa" : "en"}.svg`,
              selected,
              "image/svg+xml;charset=utf-8",
            )
          }
        >
          <Download size={16} />
          {s("دانلود بنر", "Download banner")}
        </Button>
        <Button
          variant="outline"
          disabled={!logo}
          onClick={async () => {
            try {
              await exportAll();
              setMessage(
                s(
                  "بسته همه اندازه‌ها ساخته شد.",
                  "All-size banner package generated.",
                ),
              );
            } catch {
              setMessage(
                s("ساخت بسته ممکن نشد.", "Unable to build the package."),
              );
            }
          }}
        >
          <Download size={16} />
          {s("دانلود همه اندازه‌ها — ZIP", "Download all sizes — ZIP")}
        </Button>
        <Button
          variant="outline"
          disabled={!url || !logo}
          onClick={async () => {
            await copyReferral(
              '<a href="' +
                escapeMarkup(url) +
                '" rel="sponsored noopener" target="_blank"><img src="data:image/svg+xml;charset=utf-8,' +
                encodeURIComponent(selected) +
                '" alt="NovinVDS"/></a>', s("کد بنر کپی شد","Banner code copied"),fa);
          }}
        >
          <Copy size={16} />
          {s("کپی کد بنر با لینک معرفی", "Copy banner with referral link")}
        </Button>
      </div>
      <div className="grid sm:grid-cols-3 gap-4">
        {(["cloud", "dedicated", "hosting", "domain"] as BannerCampaign[]).map((c) => (
          <button
            key={c}
            onClick={() => setCampaign(c)}
            aria-pressed={campaign === c}
            className="rounded-xl overflow-hidden border transition-colors hover:border-cyan-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-600"
          >
            <img
              src={
                "data:image/svg+xml;charset=utf-8," +
                encodeURIComponent(
                  marketingBanner({ ...previewOptions, campaign: c, size: "300x250" }),
                )
              }
              alt={s("طرح تبلیغاتی ", "Campaign design ") + c}
              className="w-full"
            />
          </button>
        ))}
      </div>

      <p role="status" className="text-sm">
        {message}
      </p>
    </section>
  );
}
