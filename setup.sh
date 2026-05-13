#!/usr/bin/env bash
# ============================================================
# Screw & Sort Master — Setup Script (Debian/Ubuntu)
# Run once: chmod +x setup.sh && ./setup.sh
# ============================================================

set -e
CYAN='\033[0;36m' GREEN='\033[0;32m' RED='\033[0;31m' NC='\033[0m'

echo -e "${CYAN}🔩 Screw & Sort Master — Environment Setup${NC}"
echo "--------------------------------------------"

# 1. Install system-level pip + venv if missing
if ! python3 -m pip --version &>/dev/null 2>&1; then
    echo -e "${CYAN}Installing pip via apt...${NC}"
    sudo apt-get update -qq
    sudo apt-get install -y python3-pip python3-venv
fi

# 2. Create virtual environment
if [ ! -d ".venv" ]; then
    echo -e "${CYAN}Creating virtual environment (.venv)...${NC}"
    python3 -m venv .venv
fi

# 3. Activate and install requirements
echo -e "${CYAN}Installing Python dependencies...${NC}"
source .venv/bin/activate
pip install --upgrade pip --quiet
pip install -r requirements.txt --quiet

echo -e "${GREEN}✅  Setup complete!${NC}"
echo ""
echo -e "${CYAN}To run the game server:${NC}"
echo "  source .venv/bin/activate"
echo "  python main.py"
echo ""
echo -e "${CYAN}Then open in browser:${NC}  http://localhost:8000"
echo ""
echo -e "${CYAN}Set your OpenRouter API key:${NC}"
echo "  export OPENROUTER_API_KEY=sk-or-xxxxxxxxxxxxxxxx"
echo "  python main.py"
