// "Good morning" until noon, "Good afternoon" until six, then "Good
// evening", by this device's clock.
export function greetingAt(hour: number): string {
  if (hour < 12) return "Good morning";
  return hour < 18 ? "Good afternoon" : "Good evening";
}
