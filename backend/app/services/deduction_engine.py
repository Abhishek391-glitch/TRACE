import re
from typing import Any
import numpy as np

from ..config import settings

# Public-only question bank mapped to Digital Item DNA attributes.
# Private verification details are strictly excluded so questions never leak secret answers.
PUBLIC_QUESTION_TEMPLATES: dict[str, dict[str, Any]] = {
    "scratches": {
        "question": "Does your item have any visible scratches, scuff marks, or wear on the exterior?",
        "why_asking": "Candidate items differ in visible surface wear. Knowing whether yours has scratches or scuffs helps rule out lookalikes.",
        "answerability": 0.90,
        "effort": 1.0,
    },
    "attached_accessories": {
        "question": "Does your item have any attached accessories (such as a carabiner clip, keychain, strap, or charm)?",
        "why_asking": "Some candidate items have external attachments while others are bare. This quickly separates lookalike reports.",
        "answerability": 0.95,
        "effort": 0.9,
    },
    "stickers": {
        "question": "Are there any stickers, decals, or labels on the outside of your item?",
        "why_asking": "External stickers or decals are highly distinctive and visible to finders without exposing private internal proof.",
        "answerability": 0.95,
        "effort": 0.9,
    },
    "surface_condition": {
        "question": "Is the exterior finish matte, glossy, textured, or fabric?",
        "why_asking": "Similar black or neutral items often differ in surface finish (e.g., matte vs. glossy).",
        "answerability": 0.85,
        "effort": 1.0,
    },
    "brand": {
        "question": "Do you recall the brand or manufacturer name printed on the item?",
        "why_asking": "Confirming the brand helps eliminate visually similar items from different makers.",
        "answerability": 0.80,
        "effort": 1.0,
    },
    "dents": {
        "question": "Are there any small dents, chips, or bends on the body or corners?",
        "why_asking": "Dents or structural marks distinguish identical mass-produced items.",
        "answerability": 0.85,
        "effort": 1.0,
    },
    "distinctive_markings": {
        "question": "Are there any other outward markings, scuffs, or worn areas we should look for?",
        "why_asking": "Any subtle outward marking helps narrow down competing matches.",
        "answerability": 0.78,
        "effort": 1.15,
    },
}


def compute_entropy(probs: np.ndarray) -> float:
    """Shannon entropy H(C) = -sum(p_i * log2(p_i)) over nonzero weights."""
    p = np.asarray(probs, dtype=np.float64)
    total = float(np.sum(p))
    if total <= 0.0:
        return 0.0
    p = p / total
    mask = p > 1e-12
    return float(-np.sum(p[mask] * np.log2(p[mask])))


def _normalize_value_bucket(val: str | None) -> str:
    v = (val or "unknown").strip().lower()
    if v in {"", "unknown", "n/a", "unsure"}:
        return "unknown"
    if v in {"none", "none observed", "no", "clean", "plain", "absent"}:
        return "absent"
    # Simplify coarse variants so competing attributes cluster cleanly
    if "carabiner" in v or "clip" in v:
        return "carabiner_or_clip"
    if "scuff" in v or "scratch" in v:
        return "has_scuff_or_scratch"
    if "matte" in v:
        return "matte"
    if "glossy" in v:
        return "glossy"
    return v[:40]


def calculate_deduction_plan(
    candidates: list[dict[str, Any]],
    candidate_attrs_map: dict[str, dict[str, dict[str, Any]]],
    primary_attrs: dict[str, dict[str, Any]],
    already_asked_keys: set[str],
    questions_asked_count: int,
) -> dict[str, Any]:
    """
    Mathematical Information-Gain Deduction Engine using NumPy.
    - Combines normalized retrieval scores + explicit unknown/no-match hypothesis H_0.
    - Computes H(C) and expected IG(Q) = H(C) - sum_a P(a) * H(C | a).
    - Respects observation reliability, privacy (public only), answerability, and user effort.
    - Never hardcodes the winner or question sequence.
    """
    if not candidates:
        return {
            "entropy_bits": 0.0,
            "unknown_hypothesis_weight": 1.0,
            "posterior_weights": {},
            "ranked_questions": [],
            "selected_question": None,
            "is_ambiguous": False,
        }

    # Build uncalibrated heuristic weights for candidates + no-match hypothesis H_0
    scores = np.array([max(0.05, float(c["overall_score"])) for c in candidates], dtype=np.float64)
    # Sharpen slightly to reflect score differences without collapsing near-ties
    exp_weights = np.exp(scores * 3.5)
    top_score = float(np.max(scores))
    # Explicit unknown/no-valid-match hypothesis weight increases when top score is weak
    no_match_weight = float(np.exp(max(0.25, 1.0 - top_score) * 2.2))

    all_weights = np.append(exp_weights, no_match_weight)
    probs = all_weights / np.sum(all_weights)

    candidate_probs = probs[:-1]
    unknown_prob = float(probs[-1])
    h_before = compute_entropy(probs)

    posterior_map = {
        candidates[i]["candidate_report_id"]: round(float(candidate_probs[i]), 4)
        for i in range(len(candidates))
    }

    # Check if top candidate clearly dominates and ambiguity is low
    sorted_p = np.sort(candidate_probs)[::-1]
    is_ambiguous = len(candidates) > 1 and (
        sorted_p[0] < 0.62 or (len(sorted_p) > 1 and (sorted_p[0] - sorted_p[1]) < 0.25)
    )

    if questions_asked_count >= settings.max_deduction_questions:
        return {
            "entropy_bits": round(h_before, 4),
            "unknown_hypothesis_weight": round(unknown_prob, 4),
            "posterior_weights": posterior_map,
            "ranked_questions": [],
            "selected_question": None,
            "is_ambiguous": is_ambiguous,
        }

    ranked_questions: list[dict[str, Any]] = []

    for attr_key, meta in PUBLIC_QUESTION_TEMPLATES.items():
        if attr_key in already_asked_keys:
            continue
        # Skip if primary item already has a user-confirmed known value for this attribute
        p_entry = primary_attrs.get(attr_key)
        if p_entry and p_entry.get("confirmed_by_user") and _normalize_value_bucket(p_entry.get("value")) != "unknown":
            continue

        # Build likelihood matrix L[i, a] for candidates i=0..K-1 and no-match i=K
        # First collect observed non-unknown buckets across candidates
        buckets: list[str] = []
        cand_buckets: list[str] = []
        cand_rels: list[float] = []
        for c in candidates:
            cid = c["candidate_report_id"]
            attr = candidate_attrs_map.get(cid, {}).get(attr_key)
            # Privacy check: never select private attributes
            if attr and attr.get("visibility") == "private":
                b = "unknown"
                rel = 0.0
            else:
                b = _normalize_value_bucket(attr.get("value") if attr else "unknown")
                rel = float(attr.get("reliability", 0.7)) if attr else 0.5
            cand_buckets.append(b)
            cand_rels.append(rel)
            if b != "unknown" and b not in buckets:
                buckets.append(b)

        # Must have at least 2 distinct states (or 1 known + absent/other) across candidates to discriminate
        if not buckets:
            continue
        if "absent" not in buckets:
            buckets.append("absent")
        # Include "dont_remember" outcome so IG accounts for uncertain user recall
        answer_outcomes = buckets + ["dont_remember"]

        # Expected conditional entropy sum_a P(a) * H(C | a)
        expected_h_after = 0.0
        dont_remember_prob = max(0.05, 1.0 - float(meta["answerability"]))

        for outcome in answer_outcomes:
            likelihoods = np.zeros(len(probs), dtype=np.float64)
            if outcome == "dont_remember":
                # "I don't remember" is uninformative & does not penalize any candidate
                likelihoods[:] = dont_remember_prob
            else:
                recall_mass = 1.0 - dont_remember_prob
                for idx in range(len(candidates)):
                    b = cand_buckets[idx]
                    rel = max(0.5, min(0.98, cand_rels[idx]))
                    if b == "unknown":
                        # Unknown attribute on candidate stays uniform across non-remember outcomes
                        likelihoods[idx] = recall_mass / len(buckets)
                    elif b == outcome:
                        likelihoods[idx] = recall_mass * rel
                    else:
                        likelihoods[idx] = recall_mass * (1.0 - rel) / max(1, len(buckets) - 1)
                # No-match hypothesis H_0 can produce any outcome uniformly
                likelihoods[-1] = recall_mass / len(buckets)

            joint = probs * likelihoods
            p_a = float(np.sum(joint))
            if p_a > 1e-12:
                posterior_given_a = joint / p_a
                expected_h_after += p_a * compute_entropy(posterior_given_a)

        raw_ig = max(0.0, h_before - expected_h_after)
        avg_rel = float(np.mean(cand_rels)) if cand_rels else 0.75
        utility = raw_ig * avg_rel * float(meta["answerability"]) / float(meta["effort"])

        if raw_ig > 1e-4:
            ranked_questions.append(
                {
                    "attribute_key": attr_key,
                    "question_text": meta["question"],
                    "why_asking": meta["why_asking"],
                    "information_gain": round(raw_ig, 4),
                    "utility_score": round(utility, 4),
                    "entropy_before": round(h_before, 4),
                    "expected_entropy_after": round(expected_h_after, 4),
                }
            )

    ranked_questions.sort(key=lambda x: x["utility_score"], reverse=True)
    selected = ranked_questions[0] if (ranked_questions and (is_ambiguous or top_score < 0.85)) else None

    return {
        "entropy_bits": round(h_before, 4),
        "unknown_hypothesis_weight": round(unknown_prob, 4),
        "posterior_weights": posterior_map,
        "ranked_questions": ranked_questions,
        "selected_question": selected,
        "is_ambiguous": is_ambiguous,
    }


def extract_clue_evidence(attribute_key: str, answer_text: str, dont_remember: bool) -> dict[str, str]:
    """
    Extracts structured attribute updates from a user's open-ended clue answer.
    Returns {attribute_name: value}. Never penalizes 'I don't remember'.
    """
    if dont_remember:
        return {}
    text = (answer_text or "").strip().lower()
    if not text or any(p in text for p in ["don't remember", "dont remember", "not sure", "no idea"]):
        return {}

    updates: dict[str, str] = {}

    if any(neg in text for neg in ["no scratch", "no scuff", "no mark", "pristine", "clean", "nothing on", "none", "nope"]):
        if attribute_key in {"scratches", "distinctive_markings"}:
            updates["scratches"] = "none observed"
        elif attribute_key == "attached_accessories":
            updates["attached_accessories"] = "none"
        elif attribute_key == "stickers":
            updates["stickers"] = "none"
        elif attribute_key == "dents":
            updates["dents"] = "none"
    else:
        # Extract positive observations across multiple attributes if mentioned together
        m_scuff = re.search(r"([^.,;]*(?:scuff|scratch|scrape|mark)[^.,;]*)", text)
        if m_scuff:
            updates["scratches"] = m_scuff.group(1).strip()
        elif attribute_key == "scratches":
            updates["scratches"] = answer_text.strip()[:120]

        m_acc = re.search(r"([^.,;]*(?:carabiner|clip|keychain|strap|lanyard|tag)[^.,;]*)", text)
        if m_acc and "no carabiner" not in text and "no clip" not in text:
            updates["attached_accessories"] = m_acc.group(1).strip()
        elif "no carabiner" in text or "no clip" in text or "without" in text:
            updates["attached_accessories"] = "none"
        elif attribute_key == "attached_accessories":
            updates["attached_accessories"] = answer_text.strip()[:120]

        m_stk = re.search(r"([^.,;]*(?:sticker|decal|label)[^.,;]*)", text)
        if m_stk and "no sticker" not in text:
            updates["stickers"] = m_stk.group(1).strip()
        elif "no sticker" in text:
            updates["stickers"] = "none"
        elif attribute_key == "stickers":
            updates["stickers"] = answer_text.strip()[:120]

        if "matte" in text:
            updates["surface_condition"] = "matte finish"
        elif "glossy" in text or "shiny" in text:
            updates["surface_condition"] = "glossy finish"

        if attribute_key not in updates and attribute_key in PUBLIC_QUESTION_TEMPLATES:
            updates[attribute_key] = answer_text.strip()[:120]

    return updates
