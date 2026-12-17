"use client";

import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { postGeneration, type PostResult } from "@/lib/client/post-generation";

export function useGenerationRequest() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [output, setOutput] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [error, setError] = useState<{ message: string; code?: string } | null>(null);
  const pending = useRef<{ key: string; body: string } | null>(null);

  const clearRequestError = useCallback(() => setError(null), []);

  const submit = useCallback(
    async (url: string, body: unknown): Promise<PostResult> => {
      const serialized = JSON.stringify(body);
      const key = pending.current?.body === serialized ? pending.current.key : crypto.randomUUID();
      pending.current = { key, body: serialized };
      setLoading(true);
      setError(null);
      const result = await postGeneration(url, body, key);
      setLoading(false);

      if (!result.ok) {
        const retrySameRequest = result.status === 0 || result.status === 409;
        if (!retrySameRequest) pending.current = null;
        if (Object.keys(result.fieldErrors).length === 0) {
          setError({ message: result.error, code: result.code });
        }
        return result;
      }

      pending.current = null;

      setOutput(result.data.output);
      setWarning(result.data.warning ?? null);
      router.refresh();
      return result;
    },
    [router],
  );

  return { loading, output, warning, error, clearRequestError, submit };
}
