import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export type OwnerState = "loading" | "owner" | "denied" | "signed-out";

export function useOwner(): OwnerState {
  const [state, setState] = useState<OwnerState>("loading");
  useEffect(() => {
    const check = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return setState("signed-out");
      const { data } = await supabase.from("user_roles").select("role").eq("user_id", user.id).eq("role", "admin").maybeSingle();
      setState(data ? "owner" : "denied");
    };
    void check();
    const { data: sub } = supabase.auth.onAuthStateChange(() => { setTimeout(() => void check(), 0); });
    return () => sub.subscription.unsubscribe();
  }, []);
  return state;
}
