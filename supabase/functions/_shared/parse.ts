// Turns one Fillout submission into a CRM row (shared by fillout-sync and fillout-webhook).
export type Q = { id: string; name: string; type: string; value: unknown };
export type Sub = { submissionId: string; submissionTime: string; questions: Q[] };
type Guest = { name: string; title: string; phone: string; bio: unknown; headshot: unknown };

const text = (v: unknown) => (v == null ? "" : typeof v === "string" ? v.trim() : String(v));
const clean = (n: string) => n.replace(/Note:.*$/s, "").trim();
const placeholder = /^(n\/?a|none|nil|no|-+|\.+)$/i;

export function parse(qs: Q[]) {
  const row: Record<string, string> = {};
  const guests: Guest[] = [];
  let g: Guest | null = null;
  const titles: string[] = []; // "Designation/Title", "Designation/Title (1)"… in form order = guest 1, 2…
  const answers = qs
    .filter((q) => q.type !== "Captcha")
    .map((q) => ({ q: clean(q.name), type: q.type, value: q.value ?? null }));
  for (const q of qs) {
    const n = clean(q.name), v = q.value;
    const gm = n.match(/guest\s*(\d)\s*:?\s*(.*)$/i);
    if (gm) {
      const idx = +gm[1] - 1, part = gm[2].toLowerCase();
      if (/name/.test(part) && text(v) && !placeholder.test(text(v))) { g = guests[idx] = { name: text(v), title: "", phone: "", bio: null, headshot: null }; }
      else if (guests[idx]) { g = guests[idx]; if (/bio/.test(part)) g.bio = v ?? null; if (/headshot|photo/.test(part)) g.headshot = v ?? null; }
      continue;
    }
    if (/^designation|^title\b|job title/i.test(n)) { titles.push(text(v)); continue; }
    if (/^phone/i.test(n) && g && !g.phone && /\(\d\)/.test(n)) { g.phone = text(v); continue; }
    if (/^business name|company name|organi[sz]ation name/i.test(n) && !row.business_name) row.business_name = text(v);
    else if (/founder/i.test(n) && !row.founder_name) row.founder_name = text(v);
    else if (/e-?mail/i.test(n) && !row.email) row.email = text(v);
    else if (/^phone/i.test(n) && !row.phone) row.phone = text(v);
    else if (/website/i.test(n) && !row.website) row.website = text(v);
    else if (/province|state/i.test(n) && !row.province) row.province = text(v);
    else if (/employees/i.test(n) && !row.employees) row.employees = text(v);
  }
  guests.forEach((x, i) => { if (x && !x.title) x.title = titles[i] || ""; });
  return { ...row, guests: guests.filter(Boolean), answers };
}

export function toRow(s: Sub, form: { id: string; brand: string }) {
  return {
    id: s.submissionId, form_id: form.id, brand: form.brand, submitted_at: s.submissionTime,
    synced_at: new Date().toISOString(), ...parse(s.questions ?? []),
  };
}
