// Legacy endpoint intentionally disabled: STRYVEN no longer ships scheduled reminders.
Deno.serve((req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: {
      "Access-Control-Allow-Origin": "https://stryven.vercel.app",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
      "Vary": "Origin",
    }});
  }
  return new Response(JSON.stringify({
    error: "This legacy notification endpoint has been retired.",
    code: "FEATURE_RETIRED",
  }), {
    status: 410,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": "https://stryven.vercel.app",
      "Vary": "Origin",
    },
  });
});
