import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";

// Sends a set-password link only to the allow-listed owner email. Public signup is disabled.
export const sendOwnerSetupLink = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ email: z.string().trim().email().max(255) }).parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const email = data.email.toLowerCase();
    const { data: owner } = await supabaseAdmin.from("owner_emails").select("email").eq("email", email).maybeSingle();
    if (!owner) return { ok: true };
    const origin = getRequestHeader("origin") ?? "";
    const redirectTo = `${origin}/owner-login`;
    const invite = await supabaseAdmin.auth.admin.inviteUserByEmail(email, { redirectTo });
    if (invite.error) {
      const reset = await supabaseAdmin.auth.resetPasswordForEmail(email, { redirectTo });
      if (reset.error) console.error("Owner setup link failed", reset.error.code);
    }
    return { ok: true };
  });
