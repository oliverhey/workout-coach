// Free "copy & paste" coach mode: the app writes the prompt, the user runs it in the Claude app
// (covered by a Claude subscription) and pastes the reply back. No API key needed.
import { state, planDays, dayById, topSet, effW, e1rm, fmtSet, normName, maxPain, fmtW, doneSessions, sessionToText, planToText, exerciseBestsText } from './store.js';
import { coachSystem, historyContext, planFromTool } from './ai.js';

const PLAN_SHAPE = `{"general_note": "one or two sentences of focus", "exercises": [{"name": "Exercise name", "note": "short cue or target, or empty", "sets": [{"weight": 80, "band": null, "reps": "8-10", "warmup": false}]}]}
For TRX & Bands sessions use "band" (e.g. "2 green / 1 blue") with "weight": null; for bodyweight sets both are null.`;

const intro = () => `${coachSystem()}\n\n(I'm pasting this from my training app. Please answer in the exact reply format at the end so the app can read it.)`;

export function reviewPrompt(session) {
  const day = dayById(session.dayId);
  return [
    intro(),
    historyContext(session.dayId, session.id),
    `## Plan that was prescribed for today\n${planToText(state.plans[session.dayId])}`,
    `## TODAY'S SESSION (review this one)\n${sessionToText(session)}`,
    `Review today's session, rate it, and prescribe my next ${day.name} session. Keep exercise names stable; only change exercises or order with a reason.${day.kind === 'travel' ? ' This is a TRX & Bands session: judge it on maintenance (strength held, effort, form, no pain), not on progression or hypertrophy. Skipped exercises were a time decision and must not lower the rating.' : day.kind === 'free' ? ' This is a flexible session: rate only what I actually did; skipped exercises were a time decision and must not lower the rating.' : ''}`,
    `## Reply format (important)
RATING: <number>/10   (write this line exactly like that, e.g. "RATING: 7.5/10", as the very first line)
HEADLINE: <one sentence verdict>

<the full review in Markdown: per exercise vs. target and vs. last time, what went well, what didn't, pain trends, a short comparison table, the key takeaway>

LOG SUMMARY: <two or three compact lines for my long-term log>

Finish with the next ${day.name} session as one JSON code block (\`\`\`json … \`\`\`) in exactly this shape (weight in kg, null if unknown; reps as text). Write your whole answer, including the JSON, directly in the chat message. Do not create a file, artifact or document. Put "rating" (the same number as on the RATING line) and "headline" as the first two keys of that JSON, so the JSON alone is complete.
${PLAN_SHAPE.replace('{"general_note"', '{"rating": 7.5, "headline": "one sentence verdict", "general_note"')}`,
  ].join('\n\n');
}

export function planChangePrompt(dayId, request) {
  const day = dayById(dayId);
  return [
    intro(),
    historyContext(dayId),
    `## Current plan for my next ${day.name} session\n${planToText(state.plans[dayId])}`,
    `## My request\n${request}`,
    `## Reply format (important)
First a short Markdown explanation of what you changed and why.
Then the complete updated next ${day.name} session as one JSON code block (\`\`\`json … \`\`\`) in exactly this shape. Write your whole answer, including the JSON, directly in the chat message. Do not create a file, artifact or document.
${PLAN_SHAPE}`,
  ].join('\n\n');
}

export function rebuildAllPrompt() {
  const days = planDays().filter(d => doneSessions().some(s => s.dayId === d.id));
  const blocks = days.map(d => historyContext(d.id).split('\n\n## Most recent other sessions')[0]);
  return [
    intro(),
    blocks.join('\n\n'),
    `## Long-term top sets per exercise\n${exerciseBestsText()}`,
    `Build my next session for each split day from my most recent sessions. Keep my exercise selection and order unless there is a clear reason to change it, and keep exercise names exactly as logged.`,
    `## Reply format (important)
A few lines of Markdown on the main priorities, then ONE JSON code block (\`\`\`json … \`\`\`) with all plans, keyed by day id. Write your whole answer, including the JSON, directly in the chat message. Do not create a file, artifact or document.
{"plans": {${days.map(d => `"${d.id}": <plan for ${d.name}>`).join(', ')}}}
where each plan has exactly this shape:
${PLAN_SHAPE}`,
  ].join('\n\n');
}

export function reportPrompt(from, to, focus) {
  const sess = doneSessions().filter(s => s.date >= from && s.date <= to).reverse();
  return { count: sess.length, text: [
    intro(),
    `## All sessions from ${from} to ${to} (oldest first, ${sess.length} sessions)`,
    sess.map(s => sessionToText(s)).join('\n\n'),
    `## Long-term top sets per exercise\n${exerciseBestsText(60)}`,
    `Write a progress report for this period in Markdown. Cover: consistency (sessions per week per split day), strength progression of the key lifts with start→end numbers, body weight trend if logged, pain/injury trends and how they were managed, what worked, what stalled, and 3–5 concrete priorities for the next months toward my goal. Use tables where helpful. Write it directly in the chat message, not as a file, artifact or document.${focus ? `\nI especially want to know: ${focus}` : ''}`,
  ].join('\n\n') };
}

// ---------- quarterly review ----------
function quarterFacts(from, to) {
  const sess = doneSessions().filter(s => s.date >= from && s.date <= to).reverse();   // oldest first
  const days = Math.max(1, (new Date(to) - new Date(from)) / 86400000 + 1), weeks = days / 7;
  const lines = [`Period: ${from} to ${to} (${Math.round(days)} days, ${weeks.toFixed(1)} weeks), ${sess.length} sessions = ${(sess.length / weeks).toFixed(1)} per week.`];
  const byDay = {};
  for (const s of sess) { const n = dayById(s.dayId).name; byDay[n] = (byDay[n] || 0) + 1; }
  lines.push('Sessions by type: ' + Object.entries(byDay).map(([n, c]) => `${n} ${c}`).join(', '));
  // key lifts: exercises done 3+ times in the period
  const ex = new Map();
  for (const s of sess.filter(x => dayById(x.dayId).kind !== 'travel')) for (const e of s.exercises || []) {   // progression = gym only
    const t = topSet(e); if (!t) continue;
    const k = normName(e.name); const r = ex.get(k) || { name: e.name, list: [], pain: 0 };
    r.list.push({ date: s.date, txt: fmtSet(t, { pain: false }), e: e1rm(effW(t), t.r) });
    if ((maxPain(e) ?? 0) >= 3) r.pain++;
    ex.set(k, r);
  }
  const rows = [...ex.values()].filter(r => r.list.length >= 3).sort((a, b) => b.list.length - a.list.length).map(r => {
    const f = r.list[0], l = r.list[r.list.length - 1], best = r.list.reduce((a, x) => x.e > a.e ? x : a);
    const ch = f.e ? Math.round((l.e / f.e - 1) * 100) : 0;
    return `| ${r.name} | ${r.list.length} | ${f.txt} (${f.date}) | ${l.txt} (${l.date}) | ${best.txt} | ${ch >= 0 ? '+' : ''}${ch}% | ${r.pain} |`;
  });
  const trx = sess.filter(x => dayById(x.dayId).kind === 'travel');
  if (trx.length) lines.push(`TRX & Bands (maintenance, not judged on progression): ${trx.length} sessions, ${[...new Set(trx.map(x => x.date.slice(0, 7)))].length} months with TRX training.`);
  if (rows.length) lines.push('Gym exercises done 3+ times (computed by the app; est. 1RM change first→last):\n| Exercise | Sessions | First top set | Last top set | Best | Est. 1RM change | Sessions with pain ≥3 |\n|---|---:|---|---|---|---:|---:|\n' + rows.join('\n'));
  const bw = sess.filter(s => s.bodyweight);
  if (bw.length) lines.push(`Body weight: ${fmtW(bw[0].bodyweight)} kg (${bw[0].date}) → ${fmtW(bw[bw.length - 1].bodyweight)} kg (${bw[bw.length - 1].date}), ${bw.length} entries.`);
  return { sess, text: lines.join('\n\n') };
}

export function quarterlyPrompt(from, to) {
  const { sess, text } = quarterFacts(from, to);
  const prev = state.reports.filter(r => r.kind === 'quarterly' && r.to <= from).sort((a, b) => b.to.localeCompare(a.to))[0];
  const plans = planDays().map(d => `### ${d.name}\n${planToText(state.plans[d.id])}`).join('\n\n');
  const user = [
    `# QUARTERLY REVIEW ${from} – ${to}`,
    `## The quarter in numbers\n${text}`,
    `## All sessions of the quarter (oldest first)\n${sess.map(s => sessionToText(s)).join('\n\n')}`,
    prev ? `## My previous quarterly review (${prev.from} – ${prev.to}) — check whether its focus areas were achieved\n${prev.markdown.slice(0, 5000)}` : '## Previous quarterly review\n(none — this is the first one)',
    `## Current plans going into the next quarter\n${plans}`,
    `## Long-term top sets per exercise\n${exerciseBestsText(60)}`,
    `Write my quarterly review in Markdown with exactly these sections:
1. **Verdict**: two or three sentences and an overall rating for the quarter (RATING: x/10).
2. **The quarter in numbers**: a compact table (sessions, sessions/week per type, key numbers).
3. **Progression**: table of the key lifts (start → end → change) and what it means for my goal (fat loss + hypertrophy).
4. **What went well**: 3–5 specific points.
5. **What didn't go well**: 3–5 honest, specific points (stalls, pain patterns, consistency gaps, imbalances).
${prev ? '6. **Last quarter\'s focus**: for each focus area of the previous review, achieved / partly / not, with the numbers.\n7.' : '6.'} **State of the program**: is the split, exercise selection and volume still right? Exercises to rotate or drop, deload needed?
${prev ? '8.' : '7.'} **Focus for the next 3 months**: exactly 3 priorities, each with a measurable target and date (e.g. "Bench 70×6 by mid-February"), plus the concrete plan changes to make now.
Base every claim on the data above; do not invent numbers. Progression and hypertrophy are judged on the gym days only. TRX & Bands sessions are maintenance between gym days and while travelling: assess only whether they kept strength and routine going (frequency, strength held, no pain) — never list them as stalls. Free sessions are flexible extras. Write it directly in the chat message, not as a file, artifact or document.`,
  ].join('\n\n');
  return { count: sess.length, system: coachSystem(), user, text: `${intro()}\n\n${user}` };
}

// ---------- parsing replies ----------
// The session rating: prefer a labelled rating ("RATING – 7/10", "Overall: 7 out of 10", "Bewertung 7/10");
// otherwise the first "x/10" that is NOT a pain score ("pain 3/10", "Schmerz 3/10").
export function extractRating(text) {
  const t = String(text || '').replace(/\\([.,/])/g, '$1');   // "7\.5" from markdown-escaped copies
  const NUM = '(\\d{1,2}(?:[.,]\\d{1,2})?)\\s*(?:\\/|out of|of|von)\\s*10\\b';
  const ok = v => (v >= 0 && v <= 10 ? v : null);
  // labels in order of trust; the text between label and number must not mention pain
  for (const label of ['rating', 'overall', 'score|grade|bewertung|gesamtnote']) {
    const re = new RegExp(`(?:${label})([^0-9\\n]{0,30}?)${NUM}`, 'gi'); let m;
    while ((m = re.exec(t))) { if (!/pain|schmerz|discomfort|under|below|above|threshold/i.test(m[1])) return ok(Number(m[2].replace(',', '.'))); }
  }
  const prose = t.replace(/```[\s\S]*?```/g, ' ');            // the plan JSON never holds the session rating
  const any = new RegExp(NUM, 'gi'); let x;
  while ((x = any.exec(prose))) {
    const before = prose.slice(Math.max(0, x.index - 25), x.index).toLowerCase();
    if (/pain|schmerz|discomfort|@\s*$/.test(before)) continue;
    if (/(under|below|above|over|max(imum)?|threshold|unter|über|<|>|≤|≥)\s*$/.test(before)) continue;   // limits, not ratings
    return ok(Number(x[1].replace(',', '.')));
  }
  return null;
}

function jsonBlocks(text) {
  const out = [];
  const re = /```(?:json)?\s*([\s\S]*?)```/gi; let m;
  while ((m = re.exec(text))) out.push({ raw: m[0], body: m[1] });
  if (!out.length) { // no fences: take the last balanced {...}
    const end = text.lastIndexOf('}');
    for (let i = text.indexOf('{'); i >= 0 && i < end; i = text.indexOf('{', i + 1)) {
      try { JSON.parse(text.slice(i, end + 1)); out.push({ raw: text.slice(i, end + 1), body: text.slice(i, end + 1) }); break; } catch (e) {}
    }
  }
  return out;
}

function parseJson(body) {
  try { return JSON.parse(body); } catch (e) {}
  try { return JSON.parse(body.replace(/[“”]/g, '"').replace(/,\s*([}\]])/g, '$1')); } catch (e) { return null; }
}

function findPlanJson(text) {
  const blocks = jsonBlocks(text);
  for (let i = blocks.length - 1; i >= 0; i--) {
    const j = parseJson(blocks[i].body);
    if (j && (Array.isArray(j.exercises) || (j.next_session && Array.isArray(j.next_session.exercises)) || (j.plan && Array.isArray(j.plan.exercises)) || j.plans)) return { json: j, raw: blocks[i].raw };
  }
  return null;
}

const field = (text, name) => { const m = text.match(new RegExp(`^[*_#\\s]*${name}[*_\\s]*:[*_\\s]*(.+)$`, 'im')); return m ? m[1].replace(/[*_]+$/g, '').trim() : ''; };

export function parseReview(text, dayId, sessionId) {
  const t = String(text || '').trim();
  if (!t) throw new Error('The pasted reply is empty.');
  const found = findPlanJson(t);
  let rating = extractRating(t);
  let headline = field(t, 'HEADLINE');
  let summary = field(t, 'LOG SUMMARY');
  const j = found ? found.json : {};
  if (rating == null && j.rating != null && !isNaN(parseFloat(j.rating))) rating = parseFloat(j.rating);
  if (!headline && typeof j.headline === 'string') headline = j.headline;
  if (!summary && typeof (j.log_summary || j.summary) === 'string') summary = j.log_summary || j.summary;
  let markdown = t;
  if (found) markdown = markdown.replace(found.raw, '');
  markdown = markdown.split('\n').filter(l => !/^[*_#\s]*(RATING|HEADLINE|LOG SUMMARY)[*_\s]*:/i.test(l)).join('\n')
    .replace(/\n*(here is|here's)?[^\n]*next[^\n]*session[^\n]*(as|in)[^\n]*json[^\n]*:?\s*$/i, '').trim();
  if (!markdown && typeof (j.review_markdown || j.review) === 'string') markdown = j.review_markdown || j.review;
  if (!found && rating == null && markdown.length < 40) throw new Error('This doesn\'t look like Claude\'s review. Copy its whole answer (copy icon under the answer) and paste it here.');
  let plan = null;
  if (found) {
    const ns = found.json.next_session || found.json.plan || (found.json.plans ? found.json.plans[dayId] : found.json);
    if (ns && Array.isArray(ns.exercises)) plan = planFromTool(dayId, ns, sessionId, 'claude-app');
  }
  return { rating, headline, summary, markdown, plan };
}

export function parsePlanReply(text, dayId) {
  const t = String(text || '').trim();
  const found = findPlanJson(t);
  if (!found) throw new Error('No plan found in the reply. Make sure you pasted Claude\'s whole answer, including the JSON block at the end.');
  const ns = found.json.next_session || found.json.plan || (found.json.plans ? found.json.plans[dayId] : found.json);
  if (!ns || !Array.isArray(ns.exercises) || !ns.exercises.length) throw new Error('The plan in the reply has no exercises.');
  return { explanation: t.replace(found.raw, '').trim() || 'Updated plan.', plan: planFromTool(dayId, ns, null, 'claude-app') };
}

export function parseRebuild(text) {
  const found = findPlanJson(String(text || ''));
  if (!found || !found.json.plans) throw new Error('No plans found in the reply. Paste Claude\'s whole answer, including the JSON block.');
  const plans = {};
  for (const d of planDays()) {
    const ns = found.json.plans[d.id];
    if (ns && Array.isArray(ns.exercises) && ns.exercises.length) plans[d.id] = planFromTool(d.id, ns, null, 'claude-app');
  }
  if (!Object.keys(plans).length) throw new Error('The reply contained no usable plans.');
  return plans;
}
