const hour = 3_600_000;
type Start = { visitor: string; time: number };

export function reserve(history: Start[], visitor: string, now: number) {
  const recent = history.filter(({ time }) => time > now - 24 * hour);
  if (recent.length >= 60)
    return "Daily dictation limit reached. You can still replay the example.";
  const personal = recent.filter(
    (start) => start.visitor === visitor && start.time > now - hour,
  );
  if (personal.length >= 3) {
    const minutes = Math.ceil((personal[0].time + hour - now) / 60_000);
    return `Three sessions per hour on this network. Try again in ${minutes} min.`;
  }
  return [...recent, { visitor, time: now }];
}
