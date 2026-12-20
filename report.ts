/*
 * REPORT · what the client receives.
 * This renders a Findings object into a concise Markdown report.
 * The format is:
 *   1. Verdict (title) as a top‑level heading.
 *   2. A short summary paragraph.
 *   3. Key numbers as a bullet list (always shown, even if empty).
 *   4. Evidence links or references as a bullet list (always shown, even if empty).
 */
export type Findings = {
  title: string; // verdict, e.g. "Positive return" or "Negative return"
  summary: string; // one‑sentence explanation for the client
  numbers: string[]; // each entry already formatted, e.g. "Return: 12.3%"
  evidence: string[]; // URLs or descriptions of data sources used
  data?: unknown; // optional raw data for debugging, not rendered
};

/**
 * Render a Findings object into Markdown.
 * The output is easy to read and can be copied into chat or a report.
 * Numbers and evidence sections are always present so the client sees
 * a complete picture, even if the arrays are empty (they will show a placeholder).
 */
export function render(f: Findings): string {
  const lines: string[] = [];
  // Verdict as heading – make it stand out
  lines.push(`## ${f.title}`);
  lines.push("");
  // Summary paragraph
  lines.push(f.summary);
  lines.push("");
  // Numbers section – always rendered
  lines.push("**Key figures:**");
  lines.push("");
  if (f.numbers.length) {
    lines.push(...f.numbers.map(n => `- ${n}`));
  } else {
    lines.push("- No quantitative data available.");
  }
  lines.push("");
  // Evidence section – always rendered
  lines.push("**Evidence:**");
  lines.push("");
  if (f.evidence.length) {
    lines.push(...f.evidence.map(e => `- ${e}`));
  } else {
    lines.push("- No sources cited.");
  }
  return lines.join("\n");
}
