# Cloud & Google Drive Sync Rules

1. **GitHub is the primary source of truth** for source code. Never commit `node_modules/`, `.venv/`, `.next/`, `dist/`, or `.env` / `.env.local` secret files.
2. **Auto-sync to GitHub & Google Drive after every coding task:**
   - Stage, commit, and push your changes to the current GitHub branch (`git add -A && git commit -m "..." && git push`).
   - Every push automatically triggers `.github/workflows/sync-to-gdrive.yml`, which mirrors the updated project files into `MyDrive/Antigravity_Live_Projects/<repo-name>/` via `rclone`.
   - If `git push` is unavailable in the current environment and the `gdrive` CLI is authenticated, package a clean source `.zip` (excluding `node_modules/`, `.venv/`, `.next/`, `.git/`, and `.env*` secrets) and upload it to Google Drive.
