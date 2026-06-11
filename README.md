# AI Flashcard Generator

An AI-powered tool that takes lesson content and generates flashcards, key concepts, and revision cards using Google Gemini AI.

## Setup Instructions

### 1. Install dependencies
```bash
npm install
```

### 2. Add your API key
Open `server.js` and replace `PASTE_YOUR_NEW_API_KEY_HERE` with your Gemini API key:
```js
const GEMINI_API_KEY = 'AIzaSy...your key here...';
```

### 3. Run the server
```bash
node server.js
```

### 4. Open in browser
Visit: http://localhost:3000

## Features
- Paste text or upload .txt / .md files
- Generate Flashcards (Q&A pairs, min 10)
- Generate Key Concepts (terms + definitions)
- Generate Revision Cards (bullet summaries)
- Generate All at once
- Copy each section individually
- Download as JSON or TXT

## Project Structure
```
ai-flashcard-generator/
├── server.js          ← Backend (Node.js + Express)
├── package.json
├── uploads/           ← Temp folder (auto-created)
└── public/
    └── index.html     ← Frontend
```
