"""
Screw & Sort Master - FastAPI Backend
Handles: AI Game Master (OpenRouter), Difficulty Adjustment, Monetization
"""

from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import httpx
import os
import random
from typing import Optional

app = FastAPI(title="Screw & Sort Master API", version="1.0.0")

# CORS for frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Serve static files (CSS, JS, images)
app.mount("/static", StaticFiles(directory="."), name="static")

# --- CONFIG ---
OPENROUTER_API_KEY = os.getenv("OPENROUTER_API_KEY", "sk-or-your-key-here")
OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"
OPENROUTER_MODEL = os.getenv("OPENROUTER_MODEL", "openai/gpt-3.5-turbo")

# --- MODELS ---
class GameState(BaseModel):
    score: int = 0
    level: int = 1
    accuracy: float = 1.0
    combo: int = 1
    near_misses: int = 0

class AdjustmentResponse(BaseModel):
    gravity_multiplier: float
    rotation_speed: float
    spawn_interval_ms: int
    comment: str

class PurchaseRequest(BaseModel):
    amount: float
    currency: str = "ETH"
    wallet_address: Optional[str] = None

# --- FALLBACK COMMENTS (tiered by combo + performance) ---
FALLBACK_COMMENTS = {
    # Combo ≥ 10 or accuracy ≥ 80 %
    "great": [
        "🔥 INARRÊTABLE ! La machine te craint !",
        "💎 LÉGENDAIRE ! Pure perfection !",
        "⚡ VITESSE ABSOLUE ! Garde la cadence !",
        "🌪️ TOURBILLON de précision ! Incroyable !",
        "🎯 DANS LE MILLE à chaque fois ! Tu es un dieu !",
        "👑 Combo de feu ! Continue comme ça !",
        "🚀 Performance de maître ! Rien ne t'arrête !",
    ],
    # Combo 3–9 or accuracy 50–79 %
    "normal": [
        "👊 Pas mal… mais peux-tu faire mieux ?",
        "⚙️ Les vis sont nerveuses. Bien.",
        "🔩 Trie plus vite ! L'horloge tourne !",
        "💥 Presque — pousse à travers le chaos !",
        "🕹️ Concentre-toi. DOMINE !",
        "🎯 Bonne dynamique — hausse le niveau !",
        "⚡ Le Game Master t'observe… impressionne-le !",
    ],
    # Combo 1–2 or accuracy < 50 %
    "struggling": [
        "😤 Le chaos gagne… bats-toi !",
        "🌀 Les vis se moquent de toi. ARRÊTE-LES !",
        "💪 Tu peux y arriver ! Trouve le rythme !",
        "😱 Near miss ? Transforme ça en PUISSANCE !",
        "🔥 Convertis la panique en ÉNERGIE !",
        "🎯 Respire. Vise. TRIE !",
    ],
    # Combo ≥ 5 (special mid-game burst)
    "combo_burst": [
        "🔥 ×{combo} COMBO — tu chauffes sérieusement !",
        "⚡ SÉRIE EN FEU ! ×{combo} et on monte !",
        "💥 ×{combo} — le Game Master est IMPRESSIONNÉ !",
        "👑 Enchaînement parfait ! ×{combo} — continue !",
    ],
}


# --- ROUTES ---

@app.get("/")
async def root():
    """Serve the main game page"""
    return FileResponse("index.html")


@app.post("/api/ai-comment")
async def get_ai_comment(state: GameState):
    """
    Get AI Game Master commentary via OpenRouter.
    Falls back to curated comments if API is unavailable.
    """
    # Determine performance tier for fallback selection
    if state.accuracy >= 0.8 and state.combo >= 5:
        tier = "great"
    elif state.combo >= 5:
        tier = "combo_burst"
    elif state.accuracy >= 0.5:
        tier = "normal"
    else:
        tier = "struggling"

    # Build a combo-reactive prompt so the AI responds to where the player is
    if state.combo >= 10:
        combo_context = f"They are on a BLAZING ×{state.combo} combo streak — celebrate and push them harder!"
    elif state.combo >= 5:
        combo_context = f"They just hit a ×{state.combo} combo — acknowledge it with excitement!"
    elif state.combo <= 1:
        combo_context = "Their combo just reset — motivate them to rebuild it!"
    else:
        combo_context = f"Current combo is ×{state.combo}."

    prompt = (
        f"Tu es un Game Master hyper-dramatique et intense pour 'Screw & Sort Master', "
        f"un jeu de tri de vis 3D ultra-addictif. "
        f"Stats du joueur : Score={state.score}, Niveau={state.level}, "
        f"Précision={state.accuracy:.0%}, Combo=×{state.combo}, "
        f"Near-misses={state.near_misses}. "
        f"{combo_context} "
        f"Donne UN commentaire court, percutant et émotionnellement chargé (max 12 mots). "
        f"Utilise des emojis. Mélange adrénaline et défi. PAS de ponctuation à la fin."
    )

    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            response = await client.post(
                OPENROUTER_URL,
                headers={
                    "Authorization": f"Bearer {OPENROUTER_API_KEY}",
                    "Content-Type": "application/json",
                    "HTTP-Referer": "http://localhost:8000",
                    "X-Title": "Screw & Sort Master",
                },
                json={
                    "model": OPENROUTER_MODEL,
                    "messages": [{"role": "user", "content": prompt}],
                    "max_tokens": 40,
                    "temperature": 0.9,
                },
            )
            data = response.json()
            comment = data["choices"][0]["message"]["content"].strip()
            return {"comment": comment, "source": "ai"}

    except Exception:
        raw = random.choice(FALLBACK_COMMENTS[tier])
        # Interpolate combo placeholder if present
        comment = raw.format(combo=state.combo) if "{combo}" in raw else raw
        return {"comment": comment, "source": "fallback"}


@app.post("/api/adjust-difficulty", response_model=AdjustmentResponse)
async def adjust_difficulty(state: GameState):
    """
    Adaptive difficulty engine — adjusts gravity, rotation speed, and spawn rate
    based on player skill score to keep the game in the 'flow' zone.
    """
    # Weighted skill score (accuracy 40%, combo 30%, score 30%)
    combo_norm = min(state.combo, 15) / 15
    score_norm = min(state.score, 2000) / 2000
    skill = state.accuracy * 0.4 + combo_norm * 0.3 + score_norm * 0.3

    if skill > 0.82:
        # Elite — brutally hard
        return AdjustmentResponse(
            gravity_multiplier=1.8,
            rotation_speed=0.018,
            spawn_interval_ms=600,
            comment="🔥 ELITE MODE! Pure chaos unleashed!",
        )
    elif skill > 0.65:
        # Advanced
        return AdjustmentResponse(
            gravity_multiplier=1.4,
            rotation_speed=0.013,
            spawn_interval_ms=900,
            comment="⚡ Cranking up the heat! Stay sharp!",
        )
    elif skill > 0.45:
        # Intermediate
        return AdjustmentResponse(
            gravity_multiplier=1.0,
            rotation_speed=0.008,
            spawn_interval_ms=1300,
            comment="💫 Finding your groove! Keep pushing!",
        )
    else:
        # Beginner — gentle learning curve
        return AdjustmentResponse(
            gravity_multiplier=0.7,
            rotation_speed=0.005,
            spawn_interval_ms=2000,
            comment="🌱 Building momentum… you're learning fast!",
        )


@app.post("/api/energy/watch-ad")
async def watch_ad():
    """
    Rewarded ad endpoint. In production, verify ad completion token from ad network.
    Returns energy reward.
    """
    energy_reward = 5
    return {
        "status": "success",
        "energy_gained": energy_reward,
        "message": f"⚡ +{energy_reward} Energy! Ad watched. Back to battle!",
    }


@app.post("/api/energy/purchase")
async def purchase_energy(req: PurchaseRequest):
    """
    Crypto payment endpoint for ETH/USDT energy purchases.
    In production: integrate with Web3 or payment processor.
    """
    supported = ["ETH", "USDT", "MATIC"]
    if req.currency not in supported:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported currency. Use: {', '.join(supported)}",
        )
    if req.amount <= 0:
        raise HTTPException(status_code=400, detail="Amount must be positive")

    # Pricing: 0.001 ETH = 10 energy
    energy_per_unit = {"ETH": 10_000, "USDT": 10, "MATIC": 50}
    energy_granted = int(req.amount * energy_per_unit[req.currency])

    return {
        "status": "pending_confirmation",
        "currency": req.currency,
        "amount": req.amount,
        "energy_to_grant": energy_granted,
        "wallet": req.wallet_address,
        "message": f"Processing {req.amount} {req.currency}… confirming on-chain.",
        "note": "Energy granted after 1 block confirmation.",
    }


@app.get("/api/leaderboard")
async def get_leaderboard(limit: int = 10):
    """
    Global leaderboard. In production: connect to Redis or PostgreSQL.
    """
    mock_board = [
        {"rank": 1, "name": "ScrewGod_X",    "score": 128_750, "level": 42},
        {"rank": 2, "name": "BoltSorter99",  "score": 98_320,  "level": 35},
        {"rank": 3, "name": "NutKing_Pro",   "score": 87_540,  "level": 30},
        {"rank": 4, "name": "TorqueZilla",   "score": 76_200,  "level": 27},
        {"rank": 5, "name": "FastenerQueen", "score": 65_800,  "level": 22},
        {"rank": 6, "name": "HexBoss",       "score": 54_300,  "level": 19},
        {"rank": 7, "name": "ChromeNut7",    "score": 43_900,  "level": 16},
        {"rank": 8, "name": "DrillMaster",   "score": 32_400,  "level": 12},
        {"rank": 9, "name": "WrenchWizard",  "score": 21_700,  "level": 9},
        {"rank": 10, "name": "NewPlayer001", "score": 10_500,  "level": 5},
    ]
    return {"leaderboard": mock_board[:limit], "total_players": 4_821}


@app.post("/api/score/submit")
async def submit_score(state: GameState, player_name: str = "Anonymous"):
    """Submit a score to the leaderboard after a game session."""
    return {
        "status": "submitted",
        "player": player_name,
        "score": state.score,
        "rank": random.randint(1, 100),  # Mock — replace with DB query
        "message": "Score recorded! Check the leaderboard.",
    }


@app.get("/api/health")
async def health():
    return {"status": "ok", "game": "Screw & Sort Master", "version": "1.0.0"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000, reload=True)
