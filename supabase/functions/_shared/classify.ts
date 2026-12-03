// Files a Fillout form under a brand and a type of form, from its name.
// Admins can re-file any form later in Settings.
const BRANDS: [RegExp, string][] = [
  [/she\s*&\s*success|she&success|business\s*woman/i, "She & Success"],
  [/black/i, "Black Business"],
  [/indigenous/i, "Indigenous"],
  [/start\s*-?up/i, "Startup Growth"],
  [/b2b/i, "B2B Market"],
  [/enable canada/i, "Enable Canada"],
  [/european/i, "European SME"],
  [/canadiansme/i, "CanadianSME"],
  [/ai business|smb ai|ai magazine/i, "AI Business"],
];
const TYPES: [RegExp, string][] = [
  [/podcast|business talks/i, "podcast"],
  [/email interview/i, "email_interview"],
  [/summit|show|exhibitor|keynote|workshop|demo details|media|webinar|expo|sponsor/i, "events"],
  [/award|nominat|of the year|excellence|entrepreneur|business of|rbc|ups small business/i, "awards"],
  [/article|story|journey|editorial|platform to tell/i, "article"],
  [/contact|inquiry|enquiry/i, "contact"],
];
// Internal or test forms: listed in Settings but not imported unless switched on
const INTERNAL = /meeting with|proposal|eblast|^my form|\(copy\)|^copy |test|uzma|content flow|advisor|benefits|community leader|partner registration|registration form$|old form/i;

export function classify(name: string) {
  const brand = BRANDS.find(([re]) => re.test(name))?.[1] ?? "CanadianSME";
  const category = TYPES.find(([re]) => re.test(name))?.[1] ?? "other";
  return { brand, category, active: !INTERNAL.test(name) };
}
