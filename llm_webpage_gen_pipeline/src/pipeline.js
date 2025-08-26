const fs = require('fs');
const path = require('path');
const axios = require('axios');
require('dotenv').config();

// List of LLMs to use
const LLMs = [
  { name: 'gpt', model: 'openai/gpt-5' },
  { name: 'gemini', model: 'google/gemini-2.5-pro' },
  { name: 'claude', model: 'anthropic/claude-sonnet-4' }
];

// OpenRouter API endpoint and key
const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';
const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;

// Load prompts for each page
function loadPrompts() {
  const promptsDir = path.join(__dirname, '../prompts');
  return fs.readdirSync(promptsDir)
    .filter(f => f.endsWith('.txt'))
    .map(f => ({
      page: path.basename(f, '.txt'),
      prompt: fs.readFileSync(path.join(promptsDir, f), 'utf-8')
    }));
}

// Send prompt to LLM via OpenRouter
async function generatePage(llm, prompt, page) {
  try {
    const res = await axios.post(OPENROUTER_API_URL, {
      model: llm.model,
      messages: [{ role: 'user', content: prompt }]
    }, {
      headers: {
        'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
        'Content-Type': 'application/json'
      }
    });
    if (!res.data || !res.data.choices || !res.data.choices[0] || !res.data.choices[0].message || !res.data.choices[0].message.content) {
      console.error(`Error: No valid response for ${llm.name} - ${page}`);
      return;
    }
    // Clean up extra lines before/after HTML (Gemini/Claude issue)
    let html = res.data.choices[0].message.content.trim();
    // Save as llm_sites/{llm}/{page}/index.html
    const pageDir = path.join(__dirname, `../llm_sites/${llm.name}/${page}`);
    if (!fs.existsSync(pageDir)) fs.mkdirSync(pageDir, { recursive: true });
    fs.writeFileSync(path.join(pageDir, 'index.html'), html);
  } catch (err) {
    console.error(`Error generating ${page} for ${llm.name}:`, err.message);
  }
}

// Main pipeline
async function runPipeline() {
  const prompts = loadPrompts();
  for (const llm of LLMs) {
    for (const { page, prompt } of prompts) {
      console.log(`Generating ${page} for ${llm.name}...`);
      await generatePage(llm, prompt, page);
    }
  }
  console.log('All pages generated. Ready for deployment.');
}

runPipeline();
