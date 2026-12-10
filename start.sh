#!/usr/bin/env bash
# Start and host the whenFIRE.fyi application locally and on the local network.
#
# Usage:
#   ./start.sh                 # Build and host the production app (default, port 4173)
#   ./start.sh --dev           # Start the Vite dev server with live reload (port 5173)
#   ./start.sh --port 8080     # Use a custom port
#   ./start.sh --open          # Automatically open in your default browser
#   ./start.sh --no-build      # Host existing dist/ without rebuilding
#   ./start.sh --help          # Show all options

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

# Ensure common Node/Homebrew/nvm paths are available
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null 2>&1 && [ -s "${HOME}/.nvm/nvm.sh" ]; then
  # shellcheck disable=SC1091
  source "${HOME}/.nvm/nvm.sh"
fi

MODE="prod"
HOST="${HOST:-0.0.0.0}"
PORT="${PORT:-}"
SKIP_BUILD=false
OPEN_BROWSER=false

usage() {
  cat <<'EOF'
whenFIRE.fyi launcher

Usage:
  ./start.sh [options]

Options:
  --prod, prod         Build and host the production bundle (default)
  --dev, dev           Run the Vite development server with hot reload
  --host <address>     Bind address (default: 0.0.0.0 for local + LAN access)
  --port <number>      Port number (default: 4173 for prod, 5173 for dev)
  --no-build           Skip `npm run build` in prod mode if dist/ already exists
  --open               Open the app in your default browser once started
  -h, --help           Show this help message

Environment variables:
  HOST                 Override bind address (default: 0.0.0.0)
  PORT                 Override server port
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    prod|--prod)
      MODE="prod"
      shift
      ;;
    dev|--dev)
      MODE="dev"
      shift
      ;;
    --host)
      if [[ $# -lt 2 ]]; then
        echo "Error: --host requires an address argument." >&2
        exit 1
      fi
      HOST="$2"
      shift 2
      ;;
    --port)
      if [[ $# -lt 2 ]]; then
        echo "Error: --port requires a port number argument." >&2
        exit 1
      fi
      PORT="$2"
      shift 2
      ;;
    --no-build)
      SKIP_BUILD=true
      shift
      ;;
    --open)
      OPEN_BROWSER=true
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      echo "Run './start.sh --help' for usage." >&2
      exit 1
      ;;
  esac
done

if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  echo "Error: Node.js and npm are required to run whenFIRE.fyi." >&2
  echo "Install Node.js (v20+ recommended) from https://nodejs.org/ or via Homebrew: brew install node" >&2
  exit 1
fi

if [[ ! -d "$ROOT_DIR/node_modules" || ! -x "$ROOT_DIR/node_modules/.bin/vite" ]]; then
  echo "Installing dependencies..."
  npm install
fi

if [[ -z "$PORT" ]]; then
  if [[ "$MODE" == "dev" ]]; then
    PORT=5173
  else
    PORT=4173
  fi
fi

VITE_BIN="$ROOT_DIR/node_modules/.bin/vite"
VITE_ARGS=(--host "$HOST" --port "$PORT")
if [[ "$OPEN_BROWSER" == true ]]; then
  VITE_ARGS+=(--open)
fi

if [[ "$MODE" == "dev" ]]; then
  echo "Starting whenFIRE.fyi in development mode on http://${HOST}:${PORT} ..."
  exec "$VITE_BIN" "${VITE_ARGS[@]}"
else
  if [[ "$SKIP_BUILD" == false || ! -d "$ROOT_DIR/dist" ]]; then
    echo "Building whenFIRE.fyi for production..."
    npm run build
  fi
  echo "Hosting whenFIRE.fyi production build on http://${HOST}:${PORT} ..."
  exec "$VITE_BIN" preview "${VITE_ARGS[@]}"
fi
