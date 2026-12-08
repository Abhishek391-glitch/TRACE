"""
TRACE — Quantitative Evaluation: Similarity-Only Ranking vs. Information-Gain Clue Reranking.
Runs on a small labelled synthetic dataset of 6 multi-candidate lost/found disambiguation cases
(each with 3 competing lookalike candidates where the owner initially submits an ambiguous report).
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))

from app.services.gemini_service import generate_text_embedding
from app.services.matching_engine import score_candidate
from app.services.deduction_engine import calculate_deduction_plan, extract_clue_evidence


def _attrs(d: dict[str, str], confirmed: bool = True) -> dict[str, dict]:
    return {
        k: {
            "attribute_name": k,
            "value": v,
            "reliability": 0.9 if confirmed else 0.75,
            "confirmed_by_user": confirmed,
            "visibility": "public",
        }
        for k, v in d.items()
    }


def _embs(text: str) -> dict[str, tuple[str, list[float]]]:
    vec, model = generate_text_embedding(text)
    return {"text": (model, vec)}


EVAL_CASES = [
    {
        "name": "Black Earbuds Case (Cafeteria vs Library vs Carabiner)",
        "lost": {
            "report_type": "lost",
            "title": "Black Earbuds Case",
            "category": "Electronics & Audio",
            "description": "Black wireless earbuds case lost near Cafeteria",
            "campus_zone": "Central Campus & Dining",
            "latitude": 17.4449,
            "longitude": 78.3498,
            "event_time": "2026-12-07T09:45:00+00:00",
            "attrs": {"category": "Electronics & Audio", "brand": "SoundCore", "colour": "Black"},
        },
        "true_id": "cand-1",
        "clue_answers": {
            "scratches": "light scuff on top right lid corner",
            "attached_accessories": "no carabiner clip",
            "surface_condition": "matte finish",
        },
        "candidates": [
            {
                "id": "cand-1",
                "title": "Matte Black Earbuds Case",
                "description": "SoundCore matte black earbuds case, light scuff on top right lid corner, no carabiner",
                "campus_zone": "Central Campus & Dining",
                "latitude": 17.4449,
                "longitude": 78.3498,
                "event_time": "2026-12-07T10:15:00+00:00",
                "attrs": {"category": "Electronics & Audio", "brand": "SoundCore", "colour": "Matte Black", "surface_condition": "matte finish", "scratches": "light scuff on top right lid corner", "attached_accessories": "none"},
            },
            {
                "id": "cand-2",
                "title": "Black Earbuds Case",
                "description": "SoundCore glossy black earbuds case, clean lid with no scratches, no carabiner",
                "campus_zone": "Central Campus & Dining",
                "latitude": 17.4450,
                "longitude": 78.3497,
                "event_time": "2026-12-07T10:05:00+00:00",
                "attrs": {"category": "Electronics & Audio", "brand": "SoundCore", "colour": "Glossy Black", "surface_condition": "glossy finish", "scratches": "none observed", "attached_accessories": "none"},
            },
            {
                "id": "cand-3",
                "title": "Black Earbuds Case with Clip",
                "description": "SoundCore matte black earbuds case with silver carabiner clip",
                "campus_zone": "Central Campus & Dining",
                "latitude": 17.4449,
                "longitude": 78.3498,
                "event_time": "2026-12-07T10:00:00+00:00",
                "attrs": {"category": "Electronics & Audio", "brand": "SoundCore", "colour": "Matte Black", "surface_condition": "matte finish", "scratches": "heavy scratches", "attached_accessories": "silver carabiner clip"},
            },
        ],
    },
    {
        "name": "Blue Water Bottle (Stickers & Dents)",
        "lost": {
            "report_type": "lost",
            "title": "Blue Insulated Bottle",
            "category": "Water Bottles & Accessories",
            "description": "Blue stainless water bottle left in North Quad",
            "campus_zone": "North Academic Quad",
            "latitude": 17.4472,
            "longitude": 78.3492,
            "event_time": "2026-12-06T12:00:00+00:00",
            "attrs": {"category": "Water Bottles & Accessories", "colour": "Blue", "material": "stainless steel"},
        },
        "true_id": "b-2",
        "clue_answers": {
            "stickers": "mountain trail sticker near base",
            "dents": "no dents",
        },
        "candidates": [
            {
                "id": "b-1",
                "title": "Blue Stainless Bottle",
                "description": "Plain blue stainless steel water bottle, small dent on bottom rim",
                "campus_zone": "North Academic Quad",
                "latitude": 17.4472,
                "longitude": 78.3492,
                "event_time": "2026-12-06T12:20:00+00:00",
                "attrs": {"category": "Water Bottles & Accessories", "colour": "Blue", "material": "stainless steel", "stickers": "none", "dents": "small dent on bottom"},
            },
            {
                "id": "b-2",
                "title": "Blue Bottle with Sticker",
                "description": "Blue stainless water bottle with mountain trail sticker near base, clean body",
                "campus_zone": "North Academic Quad",
                "latitude": 17.4471,
                "longitude": 78.3493,
                "event_time": "2026-12-06T13:10:00+00:00",
                "attrs": {"category": "Water Bottles & Accessories", "colour": "Blue", "material": "stainless steel", "stickers": "mountain trail sticker", "dents": "none"},
            },
            {
                "id": "b-3",
                "title": "Blue Bottle with Carabiner",
                "description": "Blue water bottle with yellow carabiner clip and no stickers",
                "campus_zone": "North Academic Quad",
                "latitude": 17.4472,
                "longitude": 78.3492,
                "event_time": "2026-12-06T12:10:00+00:00",
                "attrs": {"category": "Water Bottles & Accessories", "colour": "Blue", "material": "stainless steel", "stickers": "none", "attached_accessories": "yellow carabiner"},
            },
        ],
    },
    {
        "name": "Brown Leather Wallet (Brand & Wear)",
        "lost": {
            "report_type": "lost",
            "title": "Brown Leather Wallet",
            "category": "Wallets & IDs",
            "description": "Brown leather bifold wallet lost in Main Library",
            "campus_zone": "Library & Student Union",
            "latitude": 17.4461,
            "longitude": 78.3484,
            "event_time": "2026-12-06T14:00:00+00:00",
            "attrs": {"category": "Wallets & IDs", "colour": "Brown", "material": "leather"},
        },
        "true_id": "w-3",
        "clue_answers": {
            "brand": "Fossil",
            "scratches": "corner wear on fold",
        },
        "candidates": [
            {
                "id": "w-1",
                "title": "Brown Leather Wallet",
                "description": "Coach brown leather wallet in pristine condition",
                "campus_zone": "Library & Student Union",
                "latitude": 17.4461,
                "longitude": 78.3484,
                "event_time": "2026-12-06T14:15:00+00:00",
                "attrs": {"category": "Wallets & IDs", "brand": "Coach", "colour": "Brown", "material": "leather", "scratches": "none observed"},
            },
            {
                "id": "w-2",
                "title": "Brown Bifold Wallet",
                "description": "Timberland brown leather wallet",
                "campus_zone": "Library & Student Union",
                "latitude": 17.4461,
                "longitude": 78.3484,
                "event_time": "2026-12-06T14:20:00+00:00",
                "attrs": {"category": "Wallets & IDs", "brand": "Timberland", "colour": "Brown", "material": "leather", "scratches": "none observed"},
            },
            {
                "id": "w-3",
                "title": "Brown Fossil Wallet",
                "description": "Fossil brown leather wallet with corner wear on fold",
                "campus_zone": "Library & Student Union",
                "latitude": 17.4462,
                "longitude": 78.3485,
                "event_time": "2026-12-06T15:00:00+00:00",
                "attrs": {"category": "Wallets & IDs", "brand": "Fossil", "colour": "Brown", "material": "leather", "scratches": "corner wear on fold"},
            },
        ],
    },
    {
        "name": "Silver Keyring (Accessories)",
        "lost": {
            "report_type": "lost",
            "title": "Silver Keyring",
            "category": "Keys",
            "description": "Silver keyring with keys lost near Science Hall",
            "campus_zone": "North Academic Quad",
            "latitude": 17.4468,
            "longitude": 78.3506,
            "event_time": "2026-12-05T10:00:00+00:00",
            "attrs": {"category": "Keys", "colour": "Silver", "material": "metal"},
        },
        "true_id": "k-2",
        "clue_answers": {
            "attached_accessories": "dark fabric wrist tag",
            "stickers": "none",
        },
        "candidates": [
            {
                "id": "k-1",
                "title": "Silver Keyring Plain",
                "description": "Plain silver keyring with 3 keys, no tag",
                "campus_zone": "North Academic Quad",
                "latitude": 17.4468,
                "longitude": 78.3506,
                "event_time": "2026-12-05T10:10:00+00:00",
                "attrs": {"category": "Keys", "colour": "Silver", "material": "metal", "attached_accessories": "none"},
            },
            {
                "id": "k-2",
                "title": "Silver Keyring with Tag",
                "description": "Silver keyring with dark fabric wrist tag",
                "campus_zone": "North Academic Quad",
                "latitude": 17.4467,
                "longitude": 78.3505,
                "event_time": "2026-12-05T10:35:00+00:00",
                "attrs": {"category": "Keys", "colour": "Silver", "material": "metal", "attached_accessories": "dark fabric wrist tag"},
            },
            {
                "id": "k-3",
                "title": "Silver Keyring with Red Lanyard",
                "description": "Silver keyring with red nylon lanyard",
                "campus_zone": "North Academic Quad",
                "latitude": 17.4468,
                "longitude": 78.3506,
                "event_time": "2026-12-05T10:20:00+00:00",
                "attrs": {"category": "Keys", "colour": "Silver", "material": "metal", "attached_accessories": "red lanyard"},
            },
        ],
    },
]


def run_evaluation():
    sim_only_top1 = 0
    clue_top1 = 0
    sim_mrr = 0.0
    clue_mrr = 0.0

    for case in EVAL_CASES:
        lost = case["lost"]
        p_attrs = _attrs(lost["attrs"], confirmed=True)
        p_embs = _embs(f"{lost['title']} {lost['description']}")

        def rank(attrs_dict):
            scored = []
            for c in case["candidates"]:
                bd, _ = score_candidate(
                    lost,
                    attrs_dict,
                    p_embs,
                    {"report_type": "found", **c},
                    _attrs(c["attrs"], confirmed=False),
                    _embs(f"{c['title']} {c['description']}"),
                )
                scored.append({"candidate_report_id": c["id"], "overall_score": bd.overall_score})
            scored.sort(key=lambda x: x["overall_score"], reverse=True)
            return scored

        initial = rank(p_attrs)
        init_ids = [r["candidate_report_id"] for r in initial]
        sim_only_top1 += int(init_ids[0] == case["true_id"])
        sim_mrr += 1.0 / (init_ids.index(case["true_id"]) + 1)

        # Simulate up to 2 Info-Gain deduction questions
        asked = set()
        curr_attrs = dict(p_attrs)
        curr_ranked = initial
        for step in range(2):
            cand_attrs_map = {c["id"]: _attrs(c["attrs"], confirmed=False) for c in case["candidates"]}
            plan = calculate_deduction_plan(curr_ranked, cand_attrs_map, curr_attrs, asked, step)
            q = plan["selected_question"]
            if not q:
                break
            k = q["attribute_key"]
            asked.add(k)
            ans = case["clue_answers"].get(k, "I don't remember")
            extracted = extract_clue_evidence(k, ans, dont_remember=(ans == "I don't remember"))
            for ek, ev in extracted.items():
                curr_attrs[ek] = {
                    "attribute_name": ek,
                    "value": ev,
                    "reliability": 0.95,
                    "confirmed_by_user": True,
                    "visibility": "public",
                }
            curr_ranked = rank(curr_attrs)

        final_ids = [r["candidate_report_id"] for r in curr_ranked]
        clue_top1 += int(final_ids[0] == case["true_id"])
        clue_mrr += 1.0 / (final_ids.index(case["true_id"]) + 1)

        print(
            f"[{case['name']}] Initial top={init_ids[0]} ({initial[0]['overall_score']:.3f}) "
            f"-> After IG clues top={final_ids[0]} ({curr_ranked[0]['overall_score']:.3f}) | Target={case['true_id']}"
        )

    n = len(EVAL_CASES)
    print("\n=== Measured Evaluation Summary ===")
    print(f"Dataset size: {n} multi-candidate ambiguous cases (3 lookalike candidates each)")
    print(f"Similarity-Only Top-1 Accuracy: {sim_only_top1}/{n} ({sim_only_top1/n*100:.1f}%) | MRR: {sim_mrr/n:.3f}")
    print(f"Clue-Based Reranking Top-1 Accuracy: {clue_top1}/{n} ({clue_top1/n*100:.1f}%) | MRR: {clue_mrr/n:.3f}")


if __name__ == "__main__":
    run_evaluation()
