// Reads /content and refreshes the topic and lesson index in src/data/curriculum.json.
// Subjects are maintained by hand in that file. Run after adding or renaming lessons.
import { readdirSync, readFileSync, writeFileSync, statSync } from "node:fs";
import { join } from "node:path";

const root = "content";
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;

function fm(raw) {
  const m = raw.replace(/\r\n/g, "\n").match(/^---\n([\s\S]*?)\n---/);
  const d = {};
  if (m) for (const line of m[1].split("\n")) {
    const kv = line.match(/^([A-Za-z_]+):\s*(.*)$/);
    if (kv) d[kv[1]] = kv[2].trim().replace(/^["']|["']$/g, "");
  }
  return d;
}

// Warn (never fail) about a bad `youtube_query`: empty, over 80 characters, or containing a link.
const QUERY_MAX = 80;
let warnings = 0;
function checkQuery(where, value) {
  const problems = [];
  if (!value) problems.push("is empty (delete the line to use the automatic phrase)");
  else {
    if (value.length > QUERY_MAX) problems.push(`is ${value.length} characters (keep it under ${QUERY_MAX})`);
    if (/https?:\/\/|www\.|youtu\.?be|\.com\b/i.test(value)) problems.push("contains a URL (use plain words, no links)");
  }
  for (const p of problems) {
    warnings++;
    console.warn(`warning: ${where}: youtube_query ${p}`);
  }
}

const topics = new Map();
const lessons = [];
for (const subj of readdirSync(root)) {
  if (!statSync(join(root, subj)).isDirectory()) continue;
  for (const topic of readdirSync(join(root, subj))) {
    if (!statSync(join(root, subj, topic)).isDirectory()) continue;
    for (const file of readdirSync(join(root, subj, topic)).filter((f) => f.endsWith(".md"))) {
      const d = fm(readFileSync(join(root, subj, topic, file), "utf8"));
      const slug = file.replace(/\.md$/, "");
      if ("youtube_query" in d) checkQuery(`${subj}/${topic}/${file}`, d.youtube_query);
      const tid = `${subj}/${topic}`;
      if (!topics.has(tid)) topics.set(tid, { subj: d.subject || subj, title: d.topic || topic.replace(/-/g, " "), part: d.part || null });
      lessons.push({ id: `${tid}/${slug}`, tid, title: d.title || slug, sort: Number(d.order || 0) });
    }
  }
}

// `npm run check-content` only validates (no file is written).
if (process.argv.includes("--check")) {
  console.log(`Checked ${lessons.length} lessons: ${warnings} warning${warnings === 1 ? "" : "s"}`);
  process.exit(0);
}

const out = "src/data/curriculum.json";
const { subjects } = JSON.parse(readFileSync(out, "utf8"));
const subjectId = (slug) => subjects.find((s) => s.slug === slug)?.id;
let i = 0;
const topicRows = [...topics].map(([id, t]) => ({ id, subject_id: subjectId(t.subj), title: t.title, part: t.part, sort: i++ }));
const lessonRows = lessons.map((l) => ({ id: l.id, topic_id: l.tid, title: l.title, sort: l.sort }));
const rows = (a) => "[\n" + a.map((r) => "    " + JSON.stringify(r)).join(",\n") + "\n  ]";
writeFileSync(out, `{\n  "subjects": ${rows(subjects)},\n  "topics": ${rows(topicRows)},\n  "lessons": ${rows(lessonRows)}\n}\n`);
console.log(`Wrote ${out} (${topics.size} topics, ${lessons.length} lessons)`);
