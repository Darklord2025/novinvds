import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/button";
import { Languages } from "lucide-react";
export default function LanguageControl() {
  const { language, setLanguage } = useLanguage();
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={() => {
        const next = language === "fa" ? "en" : "fa";
        const url = new URL(location.href);
        if (url.searchParams.has("lang")) {
          url.searchParams.set("lang", next);
          history.replaceState(history.state, "", url);
        }
        setLanguage(next);
      }}
      aria-label={
        language === "fa" ? "Switch to English" : "تغییر زبان به فارسی"
      }
    >
      <Languages size={17} />
      <span>{language === "fa" ? "EN" : "فارسی"}</span>
    </Button>
  );
}
