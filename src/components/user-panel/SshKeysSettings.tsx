import { useCallback, useEffect, useRef, useState } from "react";
import { usePanelData } from "@/contexts/PanelDataContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePanelCopy } from "./PanelPrimitives";
import type { DeviceDetails } from "../../../supabase/functions/_shared/device-operations";

type SavedKey = { id: string; label: string; description?: string; fingerprint: string; public_key: string };

export default function SshKeysSettings({device,onChange}:{device?:DeviceDetails;onChange?:()=>void}) {
  const { action, preview } = usePanelData();
  const { s } = usePanelCopy();
  const [keys, setKeys] = useState<SavedKey[]>([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [publicKey, setPublicKey] = useState("");
  const [confirmId, setConfirmId] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const actionRef = useRef(action);
  actionRef.current = action;
  const load = useCallback(async () => {
    const data = await actionRef.current("ssh-key-list-v1", {});
    setKeys(data.keys);
  }, []);
  useEffect(() => {
    void load().catch(() => setError(true));
  }, [load]);

  async function generate() {
    setBusy(true);
    setError(false);
    setMessage("");
    try {
      const { generateSshKey } = await import("@/lib/generate-ssh-key");
      const generated = await generateSshKey();
      const url = URL.createObjectURL(new Blob([generated.privateKey], { type: "application/octet-stream" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "novinvds_ed25519";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
      setPublicKey(generated.publicKey);
      setMessage(s("دانلود کلید خصوصی آغاز شد. برای ذخیرهٔ کلید عمومی، نام و دکمهٔ ذخیره را وارد کنید.", "Private key download started. Name and save the public key to keep it in your account."));
    } catch {
      setError(true);
      setMessage(s("ساخت کلید در این مرورگر ممکن نشد. کلید عمومی Ed25519 موجود را وارد کنید.", "This browser could not generate a key. You can import an existing Ed25519 public key."));
    } finally {
      setBusy(false);
    }
  }

  async function run(operation: () => Promise<unknown>) {
    setBusy(true);
    setError(false);
    setMessage("");
    try {
      await operation();
      onChange?.();
      await load();
    } catch (failure) {
      setError(true);
      setMessage((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return <section className="rounded-2xl border bg-card p-5 space-y-4">
    <h3 className="font-semibold">{s("کلیدهای SSH حساب", "Account SSH keys")}</h3>
    {device && <div className="space-y-1 rounded-xl border p-3 text-sm">
      <p>{s("کلید روی این ماشین","Key on this server")} · {device.sshKey
        ? device.sshKey.status==="applied"?s("اعمال در سیستم‌عامل تأیید شد","Verified in guest OS")
        : device.sshKey.status==="failed"?s("اعمال ناموفق","Failed")
        : s("تنظیم شده، اعمال در سیستم‌عامل تأیید نشده","Configured, guest application unverified")
        : s("وضعیت تأییدشده در دسترس نیست","Verified status unavailable")}</p>
      {device.sshKey && <p dir="ltr" className="break-all text-xs">{device.sshKey.fingerprint}</p>}
    </div>}
    <p className="text-sm text-muted-foreground">{s("فقط کلید عمومی Ed25519 را وارد کنید. کلید خصوصی تولیدشده در مرورگر دانلود می‌شود و بدون گذرواژه است.", "Import an Ed25519 public key only. A private key generated in your browser downloads without a passphrase.")}</p>
    <p className="text-sm text-muted-foreground">{s("هنگام پیش‌فاکتور VPS لینوکس، کلید را برای نصب در زمان ایجاد سرور انتخاب کنید.","Select a key in a Linux VPS proforma to apply it during provisioning.")}</p>
    <form className="space-y-3" onSubmit={(event) => {
      event.preventDefault();
      void run(async () => {
        await action("ssh-key-save-v1", {label:name,publicKey,description});
        setDescription("");
        setName("");
        setPublicKey("");
      });
    }}>
      <label className="block space-y-1 text-sm">{s("نام کلید", "Key name")}
        <Input required maxLength={60} disabled={busy} value={name} onChange={(event) => setName(event.target.value)} />
      </label>
      <label className="block space-y-1 text-sm">{s("توضیح کلید (اختیاری)", "Key description (optional)")}
        <Input maxLength={240} disabled={busy} value={description} onChange={(event) => setDescription(event.target.value)} />
      </label>
      <label className="block space-y-1 text-sm">{s("کلید عمومی", "Public key")}
        <Input required dir="ltr" maxLength={400} disabled={busy} placeholder="ssh-ed25519 …"
          value={publicKey} onChange={(event) => setPublicKey(event.target.value)} />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy}>{s("ذخیرهٔ کلید عمومی", "Save public key")}</Button>
        <Button type="button" variant="outline" disabled={busy} onClick={generate}>
          {s("ساخت کلید و دانلود کلید خصوصی", "Generate key and download private key")}
        </Button>
      </div>
    </form>
    {preview && <p className="text-sm text-muted-foreground">{s("کلیدهای عمومی آزمایشی فقط در همین مرورگر ذخیره می‌شوند.", "Preview public keys are saved in this browser only.")}</p>}
    {(message || error) && <p role={error ? "alert" : "status"} className="text-sm">
      {message || s("دریافت کلیدها ممکن نشد.", "Unable to retrieve keys.")}
    </p>}
    {!!keys.length && <ul className="divide-y">
      {keys.map((key) => <li key={key.id} className="flex flex-wrap justify-between items-center gap-2 py-3">
        <div className="min-w-0">
          <p className="font-medium break-words">{key.label} · Ed25519</p>
          {key.description && <p className="text-sm break-words">{key.description}</p>}
          <p dir="ltr" className="text-xs text-muted-foreground break-all">{key.fingerprint}</p>
        </div>
        {confirmId === key.id ? <div className="flex gap-2">
          <Button type="button" variant="destructive" size="sm" disabled={busy} onClick={() => void run(async () => {
            await action("ssh-key-delete-v1", {keyId:key.id});
            setConfirmId("");
          })}>{s("تأیید حذف از حساب","Confirm removal from account")}</Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmId("")}>{s("انصراف","Cancel")}</Button>
        </div> : <Button type="button" variant="outline" size="sm" disabled={busy}
          onClick={() => setConfirmId(key.id)}>{s("حذف", "Remove")}</Button>}
      </li>)}
    </ul>}
  </section>;
}
