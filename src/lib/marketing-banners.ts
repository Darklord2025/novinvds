import { escapeMarkup } from "./affiliate";

export const bannerSizes = [
  "970x250", "970x90", "728x90", "468x60", "320x100", "320x50",
  "336x280", "300x250", "250x250", "200x200", "300x600", "160x600",
  "120x600", "1080x1080", "1080x1920", "1200x628",
] as const;
export type BannerCampaign = "cloud" | "dedicated" | "domain";

export function marketingBanner({
  size, campaign, fa, variant = "blue", animated = false, logoData = "",
}: {
  size: string; campaign: BannerCampaign; fa: boolean;
  variant?: string; animated?: boolean; logoData?: string;
}) {
  if (!bannerSizes.some(value => value === size)) throw Error("Unsupported banner size");
  const [w, h] = size.split("x").map(Number);
  const horizontal = w / h >= 3 || h <= 100;
  const tall = h / w > 1.7;
  const light = variant === "light";
  const [bg, end, accent, fg, muted] = light
    ? ["#e7f0f8", "#f8fafc", "#087e91", "#0a2747", "#3f5d77"]
    : variant === "dark"
      ? ["#061225", "#16344f", "#69e5ed", "#f1f5f9", "#b5c9d9"]
      : ["#0b2446", "#125775", "#86edf0", "#f8fafc", "#bfd9e6"];
  const copy = {
    cloud: {
      fa: ["فضا برای ایده‌های بزرگ", "منابع سرور، متناسب با مسیر رشد شما", "سرور مجازی و خدمات ابری", "انتخاب سرور"],
      en: ["Room for bigger ideas", "Server resources for your next chapter", "Virtual servers & cloud services", "Explore servers"],
    },
    dedicated: {
      fa: ["قدرتی که انتخاب می‌کنی", "سخت‌افزار را متناسب با پروژه بررسی کن", "سرور اختصاصی، انتخاب آگاهانه", "بررسی سرور"],
      en: ["Power for your next move", "Explore hardware for your workload", "Dedicated server reference profiles", "Explore hardware"],
    },
    domain: {
      fa: ["برندت را از اینجا آغاز کن", "یک نام برای تمام ایده‌های تو", "ثبت و انتقال دامنه", "انتخاب دامنه"],
      en: ["Your next chapter starts here", "One name for all your ideas", "Domain registration & transfers", "Find a domain"],
    },
  }[campaign][fa ? "fa" : "en"];
  const pad = horizontal ? Math.max(8, h * .13) : w * .075;
  const logoW = horizontal ? Math.min(w * .19, h * 2.15) : Math.min(w * (tall ? .65 : .48), 260);
  const logoY = horizontal ? (h - logoW * .29) / 2 : h * .065;
  const logoX = pad;
  const textLeft = horizontal ? w * .265 : pad;
  const textWidth = horizontal ? w * .44 : w - pad * 2;
  const textX = fa ? textLeft + textWidth : textLeft;
  const headline = horizontal ? Math.min(h * .265, w * .031) : Math.min(w * (tall ? .11 : .075), h * .1, 64);
  const bodyY = horizontal ? (h > 65 ? h * .47 : h * .58) : tall ? h * .27 : h * .38;
  const titleFont = horizontal ? Math.min(headline, textWidth / (copy[0].length * .58)) : headline;
  const title = (text: string, y: number, font: number, color: string, bold = false) => {
    const lines: string[] = [];
    let line = "";
    for (const word of text.split(" ")) {
      if (line && (line + " " + word).length * font * .58 > textWidth) {
        lines.push(line);
        line = word;
      } else line += (line ? " " : "") + word;
    }
    if (line) lines.push(line);
    return {
      height: lines.length * font * 1.38,
      svg: `<text x="${textX}" y="${y}" text-anchor="start" direction="${fa ? "rtl" : "ltr"}" unicode-bidi="embed" fill="${color}" font-family="Vazirmatn,Tahoma,Arial,sans-serif" font-weight="${bold ? 800 : 400}" font-size="${font}">${lines.map((value, i) => `<tspan x="${textX}" dy="${i ? font * 1.38 : 0}">${escapeMarkup(value)}</tspan>`).join("")}</text>`,
    };
  };
  const heading = title(copy[0], bodyY, titleFont, fg, true);
  const captionY = bodyY + heading.height + Math.max(5, headline * .22);
  const shortCaption = {
    cloud: fa ? "سرور مجازی و ابری" : "VPS & cloud",
    dedicated: fa ? "سرور اختصاصی" : "Dedicated servers",
    domain: fa ? "ثبت و انتقال دامنه" : "Domains",
  }[campaign];
  const captionText = horizontal ? (w < 500 ? shortCaption : copy[1]) : copy[2];
  const captionFont = horizontal
    ? Math.min(h * .145, 20, textWidth / (captionText.length * .58))
    : Math.max(9, Math.min(w * .035, 26));
  const caption = horizontal && h <= 65 ? "" : title(captionText, captionY, captionFont, muted).svg;
  const ctaW = horizontal ? Math.min(w * .22, 190) : w * .82;
  const ctaH = horizontal ? Math.min(h * .54, 56) : Math.min(h * .13, 66, w * .21);
  const ctaX = horizontal ? w - pad - ctaW : (w - ctaW) / 2;
  const ctaY = horizontal ? (h - ctaH) / 2 : h - ctaH - Math.max(h * .075, 12);
  const ctaText = horizontal && w < 500 ? (fa ? "مشاهده" : "Explore") : copy[3];
  const ctaFont = Math.min(24, ctaH * .37, ctaW * .84 / ((ctaText.length + 2) * .58));
  const artW = horizontal ? w * .18 : tall ? w * .75 : w * .47;
  const artH = horizontal ? h * .74 : tall ? h * .25 : h * .27;
  const artX = horizontal ? w * .045 : tall ? (w - artW) / 2 : w * .46;
  const artY = horizontal ? h * .14 : tall ? h * .52 : h * .54;
  const stroke = Math.max(1, Math.min(w, h) / 180);
  const rack = `<g transform="translate(${artX} ${artY})" opacity="${horizontal ? ".2" : tall ? ".92" : ".16"}">
    <path d="M${artW * .12} ${artH * .2}V${artH * .9}H${artW * .95}" stroke="${accent}" stroke-opacity=".4" fill="none"/>
    ${[0,1,2].map(i => `<g>
      <rect x="0" y="${i * artH * .32}" width="${artW * .85}" height="${artH * .25}" rx="${Math.max(2, stroke * 3)}" fill="${bg}" fill-opacity=".8" stroke="${muted}" stroke-opacity=".65" stroke-width="${stroke}"/>
      <rect class="nv-led nv-led-${i}" x="${artW * .07}" y="${(i * .32 + .08) * artH}" width="${artW * .035}" height="${artH * .09}" rx="1" fill="${accent}"/>
      <path d="M${artW * .23} ${(i * .32 + .12) * artH}h${artW * .18}m${artW * .07} 0h${artW * .18}" stroke="${muted}" stroke-width="${stroke * 2}"/>
    </g>`).join("")}
    <path class="nv-signal" d="M${artW * .85} ${artH * .13}H${artW * .98}V${artH * .9}H${artW * .45}" fill="none" stroke="${accent}" stroke-width="${stroke * 2}" stroke-dasharray="7 18"/>
  </g>`;
  const logo = logoData
    ? `<g><rect x="${logoX - 3}" y="${logoY - 3}" width="${logoW + 6}" height="${logoW * .29 + 6}" rx="5" fill="#ffffff" fill-opacity=".96"/><image x="${logoX}" y="${logoY}" width="${logoW}" height="${logoW * .29}" href="${escapeMarkup(logoData)}"/></g>`
    : `<text x="${logoX}" y="${logoY + logoW * .21}" fill="${fg}" font-family="Arial,sans-serif" font-size="${logoW / 7}" font-weight="900">NOVIN VDS</text>`;
  const animations = animated ? `
    .nv-light{animation:nv-light 1.5s ease-in-out 3}
    .nv-signal{animation:nv-signal 1.5s linear 3}
    .nv-led{animation:nv-led 1.5s ease-in-out 3}
    .nv-led-1{animation-delay:.12s}.nv-led-2{animation-delay:.24s}
    .nv-title{animation:nv-entry .55s ease-out both}
    @keyframes nv-light{0%,100%{transform:translateX(-${w * .28}px);opacity:0}25%,65%{opacity:.45}85%{transform:translateX(${w * .95}px);opacity:0}}
    @keyframes nv-signal{to{stroke-dashoffset:-50}}
    @keyframes nv-led{0%,100%{opacity:1}45%{opacity:.15}}
    @keyframes nv-entry{from{transform:translateY(5px);opacity:.5}}
    @media(prefers-reduced-motion:reduce){.nv-light,.nv-signal,.nv-led,.nv-title{animation:none}}
  ` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${escapeMarkup(copy[0])}">
    <defs>
      <linearGradient id="bg" x2="1" y2="1"><stop stop-color="${bg}"/><stop offset="1" stop-color="${end}"/></linearGradient>
      <linearGradient id="beam"><stop stop-color="${accent}" stop-opacity="0"/><stop offset=".5" stop-color="${accent}" stop-opacity=".38"/><stop offset="1" stop-color="${accent}" stop-opacity="0"/></linearGradient>
      <pattern id="grid" width="${Math.max(12, w * .05)}" height="${Math.max(12, w * .05)}" patternUnits="userSpaceOnUse"><path d="M0 0H${w * .05}V${w * .05}" fill="none" stroke="${muted}" stroke-opacity=".08"/></pattern>
    </defs>
    <style>${animations}</style>
    <rect width="100%" height="100%" fill="url(#bg)"/><rect width="100%" height="100%" fill="url(#grid)"/>
    <path d="M${w * .54} 0L${w} ${h * .54}V${h}L${w * .68} ${h}L${w * .34} 0Z" fill="${accent}" fill-opacity=".045"/>
    ${rack}
    <rect class="nv-light" x="0" y="0" width="${w * .23}" height="${h}" fill="url(#beam)" opacity="0"/>
    ${logo}
    <g class="nv-title">${heading.svg}${caption}</g>
    <g><rect x="${ctaX}" y="${ctaY}" width="${ctaW}" height="${ctaH}" rx="${Math.max(4, ctaH * .22)}" fill="${accent}"/>
      <text x="${ctaX + ctaW / 2}" y="${ctaY + ctaH * .62}" text-anchor="middle" direction="${fa ? "rtl" : "ltr"}" fill="${light ? "#fff" : "#08263e"}" font-family="Vazirmatn,Tahoma,Arial,sans-serif" font-size="${ctaFont}" font-weight="800">${escapeMarkup(ctaText)} ${fa ? "←" : "→"}</text>
    </g>
</svg>`;
}
export async function brandLogoData() {
  const response = await fetch("/brand/campaign-logo.webp");
  if (!response.ok) throw Error("Brand logo unavailable");
  const blob = await response.blob();
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export async function bannerPng(svg: string): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext("2d");
    if (!context) throw Error("Canvas unavailable");
    context.drawImage(image, 0, 0);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(blob => blob ? resolve(blob) : reject(Error("PNG unavailable")), "image/png"));
  } finally {
    URL.revokeObjectURL(url);
  }
}
