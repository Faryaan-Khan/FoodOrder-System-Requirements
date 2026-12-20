import axe from 'axe-core';

/** Runs axe on a container and returns readable violations (empty means none). */
export async function axeViolations(container: Element): Promise<string[]> {
  const results = await axe.run(container, {
    // jsdom can't compute colours or layout; contrast is checked in the browser review.
    rules: { 'color-contrast': { enabled: false } },
  });
  return results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`);
}
