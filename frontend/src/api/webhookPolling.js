export function startWebhookPolling(
  fetchEvents,
  publish,
  { interval = 15_000, schedule = setTimeout, cancel = clearTimeout } = {},
) {
  const controller = new AbortController();
  let timer;
  let stopped = false;

  function stop() {
    stopped = true;
    if (timer !== undefined) cancel(timer);
    controller.abort();
  }

  async function tick() {
    try {
      const events = await fetchEvents(controller.signal);
      if (stopped) return;
      if (!Array.isArray(events)) throw new TypeError("Unexpected webhook feed response");
      publish({ kind: "loaded", events });
    } catch (error) {
      if (stopped) return;
      if (error?.response?.status === 401) {
        stop();
        publish({ kind: "signed-out" });
        return;
      }
      publish({ kind: "error" });
    }
    if (!stopped) timer = schedule(tick, interval);
  }

  void tick();
  return stop;
}
