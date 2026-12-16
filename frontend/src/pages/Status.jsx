import { useEffect, useState } from "react";
import api from "../api/client";
import { Button, Card, Spinner, PageHeader } from "../components/ui";
const checks = [
  ["Express", ""],
  ["MySQL", "/database"],
  ["FastAPI", "/ai"],
];
export default function Status() {
  const [attempt, retry] = useState(0);
  const [results, set] = useState({});
  useEffect(() => {
    const controller = new AbortController();
    for (const [name, path] of checks) {
      api
        .get("/health" + path, { signal: controller.signal })
        .then(
          ({ data }) =>
            data.success === true &&
            data.data?.status === "ok" &&
            data.data.service === name,
        )
        .catch(() => false)
        .then((ok) => {
          if (!controller.signal.aborted)
            set((old) => ({ ...old, [name]: ok }));
        });
    }
    return () => controller.abort();
  }, [attempt]);
  return (
    <main className="max-w-xl mx-auto px-5 py-16">
      <a href="/">← EcoRoute AI</a>
      <PageHeader title="System status">
        Development checks through Express
      </PageHeader>
      <div className="grid gap-4" aria-live="polite">
        {checks.map(([name]) => (
          <Card key={name}>
            <div className="flex justify-between">
              {name}
              {results[name] === undefined ? (
                <Spinner />
              ) : results[name] ? (
                <strong className="text-primary">Connected</strong>
              ) : (
                <strong className="text-red-700">Disconnected</strong>
              )}
            </div>
          </Card>
        ))}
        <Button
          onClick={() => {
            set({});
            retry(attempt + 1);
          }}
        >
          Retry
        </Button>
      </div>
    </main>
  );
}
