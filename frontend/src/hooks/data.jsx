import { useState, useEffect } from "react";
import api from "../api/client";
import { Skeleton, ErrorState, Button } from "../components/ui";
export function message(e) {
  const code = e.response?.status;
  if (!code)
    return "Cannot reach the service. Check your connection and try again.";
  if (code === 409 && e.response.data?.error === "Record already exists")
    return "Email or employee code already registered.";
  if (code >= 500) return "Service unavailable. Please retry later.";
  return e.response.data?.error || "Request failed. Please retry.";
}
export function Load({ url, children }) {
  const [state, set] = useState({});
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    api
      .get(url, { signal: c.signal })
      .then((r) => {
        if (!c.signal.aborted) set({ url, data: r.data.data });
      })
      .catch((e) => {
        if (!c.signal.aborted) set({ url, error: message(e) });
      });
    return () => c.abort();
  }, [url, attempt]);
  if (state.url !== url)
    return (
      <div role="status" aria-label="Loading" className="grid gap-4">
        <Skeleton />
        <Skeleton />
        <Skeleton />
      </div>
    );
  if (state.error)
    return (
      <ErrorState>
        {state.error}
        <Button
          onClick={() => {
            set({});
            retry(attempt + 1);
          }}
        >
          Retry
        </Button>
      </ErrorState>
    );
  return children(state.data);
}
