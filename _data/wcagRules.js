// Every WCAG success criterion that a standard tests directly, with the standards
// that test it, for the table on /wcag/. Related (looser, hand-made) mappings are
// left out of the rules; `tested` lists the standards that are in, so the page can
// put the rest in a row of their own. Built from the `wcag` field in the data repo's audits.json.
import loadAudits from './audits.js';

export default async function () {
  const audits = await loadAudits();
  const rules = {};
  for (const topic of Object.values(audits)) {
    for (const attr of topic.attributes) {
      if (!attr.wcag || attr.wcag.related) continue;
      for (const { num, name, id } of attr.wcag.criteria) {
        rules[num] ??= {
          num, name, id,
          level: attr.wcag.level,
          version: attr.wcag.version,
          sortKey: num.split('.').map((part) => part.padStart(2, '0')).join(''),
          standards: [],
        };
        rules[num].standards.push({ key: attr.key, displayName: attr.displayName });
      }
    }
  }
  const sorted = Object.values(rules).sort((a, b) => a.sortKey.localeCompare(b.sortKey));
  const tested = sorted.flatMap((rule) => rule.standards.map((item) => item.key.toLowerCase()));
  return { rules: sorted, tested };
}
