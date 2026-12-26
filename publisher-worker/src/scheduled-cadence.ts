// Keep every existing 15-minute production tick and adapter renewal. Run
// the hourly learning observation in the 45-minute tick, not in a separate
// invocation that can wake the same Neon compute. UTC scheduledTime is the
// platform's intended time, not the delayed invocation's wall clock.
export function publisherCronPlan(cron: string, scheduledTime?: number) {
  // A legacy 37-minute trigger still in flight is observation-only.
  if (cron === "37 * * * *") return { runTentacle: false, observeLearning: true };
  if (cron !== "*/15 * * * *") return { runTentacle: false, observeLearning: false };
  const time = typeof scheduledTime === "number" && Number.isFinite(scheduledTime)
    ? new Date(scheduledTime)
    : null;
  return { runTentacle: true, observeLearning: time?.getUTCMinutes() === 45 };
}
