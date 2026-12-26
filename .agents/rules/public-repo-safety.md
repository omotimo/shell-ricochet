# Public Repository Safety Rules

This repository (`omotimo/shell-ricochet`) is public under the MIT license. Every developer and AI agent MUST follow these rules on every commit and push:

1. **No credentials or secrets**: Never commit API keys, tokens, passwords, private keys, `.env`, `.env.local`, or `.wrangler/`.
2. **No personal information or local paths**: Never commit personal or academic email addresses, real names, or machine-specific paths (`/Users/...`). Always verify `git config user.email` is `241403648+omotimo@users.noreply.github.com` before committing.
3. **No build artifacts or logs**: Keep `dist/`, `node_modules/`, and `*.log` out of git (respect `.gitignore`).
4. **License hygiene**: Do not copy GPL or proprietary third-party code/assets into this MIT-licensed repository.
5. **Automated enforcement**: Keep `.git/hooks/pre-commit` (`node scripts/check-public-safety.mjs --staged`) and CI `npm run safety` passing on every push.
