import { useCallback, useEffect, useState } from "react";
import { api } from "./api";
import { useSession } from "./auth-client";
import type { Me } from "./types";

/** The signed-in user's plan and usage; null while loading or signed out. */
export function useMe() {
  const { data: session } = useSession();
  const userId = session?.user.id;
  const [me, setMe] = useState<Me | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    api<Me>("/me", { signal: controller.signal })
      .then(setMe)
      .catch(() => {
        if (!controller.signal.aborted) setMe(null);
      });
    return () => controller.abort();
  }, [userId, version]);

  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  return { me: userId ? me : null, refresh };
}
