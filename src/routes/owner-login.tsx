import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { sendOwnerSetupLink } from "@/lib/owner.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/owner-login")({
  head: () => ({ meta: [{ title: "Owner Login — Bharat Furniture" }, { name: "robots", content: "noindex" }] }),
  component: OwnerLogin,
});

function OwnerLogin() {
  const navigate = useNavigate();
  const sendLink = useServerFn(sendOwnerSetupLink);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [settingPassword, setSettingPassword] = useState(false);

  useEffect(() => {
    if (/type=(invite|recovery)/.test(window.location.hash)) setSettingPassword(true);
    const { data: sub } = supabase.auth.onAuthStateChange((event) => { if (event === "PASSWORD_RECOVERY") setSettingPassword(true); });
    return () => sub.subscription.unsubscribe();
  }, []);

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) { toast.error("Email or password is incorrect."); return; }
    navigate({ to: "/owner" });
  };
  const savePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) { toast.error("Use at least 8 characters."); return; }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) { toast.error("Password could not be saved. Request a new link."); return; }
    toast.success("Password saved");
    navigate({ to: "/owner" });
  };
  const requestLink = async () => {
    if (!email) { toast.error("Enter the owner email first."); return; }
    setBusy(true);
    try { await sendLink({ data: { email } }); toast.success("If this is the owner email, a link has been sent. Check your inbox."); }
    catch { toast.error("The link could not be sent. Try again later."); }
    setBusy(false);
  };

  return (
    <div className="container-page flex justify-center py-16">
      <div className="w-full max-w-sm rounded-lg border border-border bg-card p-6">
        <h1 className="text-3xl text-primary">{settingPassword ? "Set your password" : "Owner Login"}</h1>
        {settingPassword ? (
          <form onSubmit={savePassword} className="mt-6 space-y-4">
            <div><Label htmlFor="np">New password</Label><Input id="np" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" /></div>
            <Button type="submit" className="w-full" disabled={busy}>Save password</Button>
          </form>
        ) : (
          <form onSubmit={signIn} className="mt-6 space-y-4">
            <div><Label htmlFor="em">Email</Label><Input id="em" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required /></div>
            <div><Label htmlFor="pw">Password</Label><Input id="pw" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required /></div>
            <Button type="submit" className="w-full" disabled={busy}>Sign in</Button>
            <button type="button" onClick={requestLink} disabled={busy} className="w-full text-sm font-semibold text-accent hover:underline">First time or forgot password? Email me a link</button>
          </form>
        )}
      </div>
    </div>
  );
}
