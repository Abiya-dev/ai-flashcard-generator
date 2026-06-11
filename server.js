const express  = require('express');
const multer   = require('multer');
const cors     = require('cors');
const fs       = require('fs');
const path     = require('path');
const pdfParse = require('pdf-parse');
const mammoth  = require('mammoth');
 
const app    = express();
const upload = multer({ dest: 'uploads/' });
 
require('dotenv').config();
const GROQ_API_KEY = process.env.GROQ_API_KEY;
const GROQ_URL     = 'https://api.groq.com/openai/v1/chat/completions';
 
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
 
// ── Helper: calculate scale targets from content length ──────
function getScaleHints(text) {
  const words = text.trim().split(/\s+/).length;
  // Flashcards: 1 per ~40 words, min 10, max 40
  const flashcards = Math.min(40, Math.max(10, Math.floor(words / 40)));
  // Key concepts: 1 per ~60 words, min 6, max 20
  const concepts   = Math.min(20, Math.max(6,  Math.floor(words / 60)));
  // Revision points: 1 per ~50 words, min 6, max 25
  const revision   = Math.min(25, Math.max(6,  Math.floor(words / 50)));
  return { flashcards, concepts, revision, words };
}
 
// ── Helper: call Groq ────────────────────────────────────────
async function callGroq(prompt) {
  const res = await fetch(GROQ_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${GROQ_API_KEY}`
    },
    body: JSON.stringify({
      model: 'llama-3.3-70b-versatile',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.4,
      max_tokens: Math.min(8000, Math.max(3000, Math.floor(prompt.length / 2)))
    })
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error?.message || 'Groq API error');
  }
  const data  = await res.json();
  const raw   = data.choices[0].message.content;
  const clean = raw.replace(/```json|```/g, '').trim();
  return JSON.parse(clean);
}
 
// ── Helper: extract text from uploaded file ──────────────────
async function getText(req) {
  if (req.file) {
    const ext = path.extname(req.file.originalname).toLowerCase();
 
    if (ext === '.pdf') {
      const buffer = fs.readFileSync(req.file.path);
      const parsed = await pdfParse(buffer);
      return parsed.text;
    }
 
    if (ext === '.docx') {
      const result = await mammoth.extractRawText({ path: req.file.path });
      return result.value;
    }
 
    // .txt / .md — plain read
    return fs.readFileSync(req.file.path, 'utf-8');
  }
 
  if (req.body.text && req.body.text.trim().length > 10) return req.body.text;
  throw new Error('No content provided.');
}
 
function cleanup(req) {
  if (req.file && fs.existsSync(req.file.path)) {
    fs.unlinkSync(req.file.path);
  }
}
 
// ── FLASHCARDS ───────────────────────────────────────────────
app.post('/api/flashcards', upload.single('file'), async (req, res) => {
  try {
    const text  = await getText(req);
    const scale = getScaleHints(text);
    const data  = await callGroq(`
You are a study assistant. Generate flashcards from the lesson content below.
The content is ${scale.words} words long.
Return ONLY valid JSON, no markdown, no explanation:
{
  "flashcards": [
    {"question": "...", "answer": "..."}
  ]
}
Rules:
- Generate EXACTLY ${scale.flashcards} flashcards — scale with the content: short content = ${Math.max(10, scale.flashcards - 2)}, rich content = ${scale.flashcards}
- Each question must be on the FRONT of the card — clear, specific, and self-contained
- Each answer must be on the BACK — concise (1-3 sentences max)
- Format as Q / A pairs
- Spread questions evenly across ALL topics in the content, not just the beginning
 
Lesson content:
${text}`);
    cleanup(req);
    res.json(data);
  } catch (e) {
    cleanup(req);
    res.status(500).json({ error: e.message });
  }
});
 
// ── KEY CONCEPTS ─────────────────────────────────────────────
app.post('/api/concepts', upload.single('file'), async (req, res) => {
  try {
    const text  = await getText(req);
    const scale = getScaleHints(text);
    const data  = await callGroq(`
You are a study assistant. Extract key concepts from the lesson content below.
The content is ${scale.words} words long.
Return ONLY valid JSON, no markdown, no explanation:
{
  "key_concepts": [
    {"term": "...", "definition": "..."}
  ]
}
Rules:
- Extract EXACTLY ${scale.concepts} key terms — more terms for longer, richer content
- Definitions should be clear and student-friendly (1-2 sentences)
- Cover vocabulary and ideas spread across the ENTIRE content, not just the start
- Order from most fundamental to most specific
 
Lesson content:
${text}`);
    cleanup(req);
    res.json(data);
  } catch (e) {
    cleanup(req);
    res.status(500).json({ error: e.message });
  }
});
 
// ── REVISION CARDS ───────────────────────────────────────────
app.post('/api/revision', upload.single('file'), async (req, res) => {
  try {
    const text  = await getText(req);
    const scale = getScaleHints(text);
    const data  = await callGroq(`
You are a study assistant. Generate revision cards from the lesson content below.
The content is ${scale.words} words long.
Return ONLY valid JSON, no markdown, no explanation:
{
  "revision_cards": [
    {"point": "..."}
  ]
}
Rules:
- Generate EXACTLY ${scale.revision} revision points — scale up for longer content
- Each point is a short, scannable summary (1-2 sentences)
- Cover ALL major ideas spread across the entire content
- Write as if summarising for a student reviewing the night before an exam
 
Lesson content:
${text}`);
    cleanup(req);
    res.json(data);
  } catch (e) {
    cleanup(req);
    res.status(500).json({ error: e.message });
  }
});
 
// ── GENERATE ALL ─────────────────────────────────────────────
app.post('/api/generate-all', upload.single('file'), async (req, res) => {
  try {
    const text  = await getText(req);
    const scale = getScaleHints(text);
    const data  = await callGroq(`
You are a study assistant. Analyze the lesson content below and generate all study materials.
The content is ${scale.words} words long.
Return ONLY valid JSON, no markdown, no explanation:
{
  "flashcards": [{"question": "...", "answer": "..."}],
  "key_concepts": [{"term": "...", "definition": "..."}],
  "revision_cards": [{"point": "..."}]
}
Rules:
- Flashcards: EXACTLY ${scale.flashcards} cards — Q on the front, A on the back (Q / A pairs). Spread across ALL topics.
- Key concepts: EXACTLY ${scale.concepts} terms with clear 1-2 sentence definitions. Most important first.
- Revision points: EXACTLY ${scale.revision} short scannable summaries covering the entire content.
- More content = more output. Do NOT stop early.
 
Lesson content:
${text}`);
    cleanup(req);
    res.json(data);
  } catch (e) {
    cleanup(req);
    res.status(500).json({ error: e.message });
  }
});
 
const PORT = 3000;
app.listen(PORT, () => {
  console.log(`\n✅ Server running at http://localhost:${PORT}\n`);
});