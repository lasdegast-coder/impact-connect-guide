// Sends a reply to the browser piece by piece, so the guide's message appears while it is being
// written. Each piece is one line of JSON ("server-sent events").

import { corsHeaders } from "./cors.ts";

export type Send = (event: Record<string, unknown>) => void;

type EdgeRuntime = { waitUntil(work: Promise<unknown>): void };

export function streamResponse(run: (send: Send) => Promise<void>): Response {
  const encoder = new TextEncoder();
  let open = true;
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const send: Send = (event) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        } catch {
          open = false; // the browser went away
        }
      };
      const work = run(send)
        .catch((error) => {
          console.error(`stream: ${error instanceof Error ? error.message : String(error)}`);
          send({ type: "error", code: "failed" });
        })
        .finally(() => {
          if (!open) return;
          open = false;
          try {
            controller.close();
          } catch {
            // already closed
          }
        });
      // When the student closes the tab halfway, the turn is still finished and saved.
      (globalThis as { EdgeRuntime?: EdgeRuntime }).EdgeRuntime?.waitUntil(work);
    },
    cancel() {
      open = false;
    },
  });
  return new Response(body, {
    headers: { ...corsHeaders, "Content-Type": "text/event-stream", "Cache-Control": "no-cache" },
  });
}
