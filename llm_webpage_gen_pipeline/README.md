# LLM E-commerce Webpage Generation Pipeline

This Node.js project will:
- Accept detailed prompts for each e-commerce page/functionality.
- Send prompts to multiple LLMs via OpenRouter API.
- Save generated HTML/CSS/JS for each page in folders named after each LLM.
- Each folder will contain a complete, interconnected e-commerce site following HCI standards.
- Deploy each site to Netlify via API.

## Structure
- `/llm_sites/{llm_name}/` — Each LLM's generated site
- `/prompts/` — Store prompt templates
- `/src/` — Pipeline code
- `/deploy/` — Netlify deployment scripts

## Getting Started
1. Place your detailed prompts in `/prompts/`.
2. Run the pipeline to generate sites.
3. Deploy sites to Netlify.
