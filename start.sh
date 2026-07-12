#!/usr/bin/env bash
# start.sh — one command to run everything
set -e

ROOT="$(cd "$(dirname "$0")" && pwd)"
BACKEND="$ROOT/backend"
FRONTEND="$ROOT/frontend"
VENV="$BACKEND/venv"

echo ""
echo "╔══════════════════════════════════════════╗"
echo "║  Mini Exception Inbox — Starting up...  ║"
echo "╚══════════════════════════════════════════╝"
echo ""

# ── 1. Seed the database ──────────────────────────────────────────────────
echo "▶ Seeding database from CSVs..."
cd "$BACKEND"
"$VENV/bin/python" seed.py
echo ""

# ── 2. Start FastAPI backend ──────────────────────────────────────────────
echo "▶ Starting FastAPI backend on http://localhost:8000 ..."
"$VENV/bin/uvicorn" main:app --host 0.0.0.0 --port 8000 --reload &
BACKEND_PID=$!
echo "  Backend PID: $BACKEND_PID"
sleep 2   # give uvicorn a moment to bind

# ── 3. Install frontend deps if needed ───────────────────────────────────
cd "$FRONTEND"
if [ ! -d node_modules ]; then
  echo "▶ Installing frontend dependencies..."
  npm install --silent
fi

# ── 4. Start Vite dev server ──────────────────────────────────────────────
echo ""
echo "▶ Starting React frontend on http://localhost:5173 ..."
echo ""
echo "  Open: http://localhost:5173"
echo "  API docs: http://localhost:8000/docs"
echo ""
echo "  Press Ctrl+C to stop both servers."
echo ""

cleanup() {
  echo ""
  echo "Stopping servers..."
  kill "$BACKEND_PID" 2>/dev/null || true
  exit 0
}
trap cleanup INT TERM

npm run dev -- --host 0.0.0.0 &
FRONTEND_PID=$!

wait "$BACKEND_PID" "$FRONTEND_PID"
