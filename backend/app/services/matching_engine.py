import math
from datetime import datetime
from typing import Any

from ..config import settings
from ..schemas import EvidenceBreakdownOut
from .gemini_service import cosine_similarity

DISTINCTIVE_ATTRS = [
    "brand",
    "model",
    "colour",
    "shape",
    "material",
    "surface_condition",
    "scratches",
    "dents",
    "stickers",
    "repairs",
    "personal_modifications",
    "attached_accessories",
    "distinctive_markings",
]


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def _norm(val: str | None) -> str:
    return (val or "unknown").strip().lower()


def _is_unknown(val: str | None) -> bool:
    return _norm(val) in {"", "unknown", "n/a", "unsure"}


def _is_explicit_none(val: str | None) -> bool:
    return _norm(val) in {"none", "none observed", "no", "clean", "plain", "absent"}


def _token_overlap(a: str, b: str) -> float:
    ta = {w for w in a.replace(",", " ").replace("-", " ").split() if len(w) > 1}
    tb = {w for w in b.replace(",", " ").replace("-", " ").split() if len(w) > 1}
    if not ta or not tb:
        return 0.0
    return len(ta & tb) / len(ta | tb)


def compute_location_score(primary: dict[str, Any], candidate: dict[str, Any]) -> tuple[float | None, list[str], list[str]]:
    supporting: list[str] = []
    conflicts: list[str] = []

    lat1, lon1 = primary.get("latitude"), primary.get("longitude")
    lat2, lon2 = candidate.get("latitude"), candidate.get("longitude")
    z1 = _norm(primary.get("campus_zone"))
    z2 = _norm(candidate.get("campus_zone"))

    if lat1 is not None and lon1 is not None and lat2 is not None and lon2 is not None:
        dist_km = haversine_km(float(lat1), float(lon1), float(lat2), float(lon2))
        dist_m = round(dist_km * 1000)
        # Campus-scale decay: 0m -> 1.0, 200m -> ~0.78, 800m -> ~0.35
        score = math.exp(-dist_km / 0.65)
        if dist_m <= 150:
            supporting.append(f"Reported within ~{dist_m}m of {candidate.get('location_name')}")
        elif z1 == z2 and z1 != "unknown":
            supporting.append(f"Same campus zone ({candidate.get('campus_zone')})")
            score = max(score, 0.72)
        elif dist_m > 1200:
            conflicts.append(f"Different campus area (~{dist_m}m away at {candidate.get('location_name')})")
        return round(score, 4), supporting, conflicts

    if z1 != "unknown" and z2 != "unknown":
        if z1 == z2:
            supporting.append(f"Same campus zone ({candidate.get('campus_zone')})")
            return 0.85, supporting, conflicts
        return 0.35, supporting, [f"Different campus zones ({primary.get('campus_zone')} vs {candidate.get('campus_zone')})"]

    return None, supporting, conflicts


def compute_timestamp_score(primary: dict[str, Any], candidate: dict[str, Any]) -> tuple[float | None, list[str], list[str]]:
    t1_raw = primary.get("event_time")
    t2_raw = candidate.get("event_time")
    if not t1_raw or not t2_raw:
        return None, [], []
    try:
        t1 = datetime.fromisoformat(str(t1_raw).replace("Z", "+00:00"))
        t2 = datetime.fromisoformat(str(t2_raw).replace("Z", "+00:00"))
    except Exception:
        return None, [], []

    # Determine lost vs found direction
    if primary.get("report_type") == "lost":
        lost_dt, found_dt = t1, t2
    else:
        found_dt, lost_dt = t1, t2

    delta_hours = (found_dt - lost_dt).total_seconds() / 3600.0
    if delta_hours < -6.0:
        # Found substantially before reported lost time -> chronological tension
        return 0.15, [], [f"Chronology mismatch: found ~{abs(delta_hours):.1f}h before reported loss time"]
    if -6.0 <= delta_hours < 0.0:
        # Slightly uncertain approximate window
        return 0.65, ["Found within approximate loss time window"], []
    if delta_hours <= 4.0:
        mins = max(1, round(delta_hours * 60))
        return 0.96, [f"Found ~{mins} minutes after reported loss time"], []
    if delta_hours <= 48.0:
        return round(max(0.45, math.exp(-delta_hours / 36.0)), 4), [f"Found {delta_hours:.1f}h after loss"], []
    return round(max(0.15, math.exp(-delta_hours / 96.0)), 4), [], []


def evaluate_attribute_compatibility(
    primary_attrs: dict[str, dict[str, Any]],
    candidate_attrs: dict[str, dict[str, Any]],
) -> tuple[float | None, list[str], list[str], list[str], int]:
    """
    Compares Digital Item DNA public attributes.
    Returns (attribute_score, supporting_evidence, conflicting_evidence, missing_information, confirmed_conflicts_count)
    """
    supporting: list[str] = []
    conflicts: list[str] = []
    missing: list[str] = []

    pair_scores: list[float] = []
    confirmed_conflicts = 0

    # Category guard
    p_cat = _norm(primary_attrs.get("category", {}).get("value"))
    c_cat = _norm(candidate_attrs.get("category", {}).get("value"))
    if not _is_unknown(p_cat) and not _is_unknown(c_cat):
        if p_cat == c_cat or _token_overlap(p_cat, c_cat) > 0.35:
            pair_scores.append(1.0)
        else:
            pair_scores.append(0.0)
            conflicts.append(f"Category differs ({primary_attrs['category']['value']} vs {candidate_attrs['category']['value']})")
            confirmed_conflicts += 1

    for key in DISTINCTIVE_ATTRS:
        p_entry = primary_attrs.get(key)
        c_entry = candidate_attrs.get(key)
        pv = _norm(p_entry.get("value") if p_entry else "unknown")
        cv = _norm(c_entry.get("value") if c_entry else "unknown")
        p_rel = float(p_entry.get("reliability", 0.7)) if p_entry else 0.0
        c_rel = float(c_entry.get("reliability", 0.7)) if c_entry else 0.0
        p_conf = bool(p_entry.get("confirmed_by_user")) if p_entry else False
        c_conf = bool(c_entry.get("confirmed_by_user")) if c_entry else False

        if _is_unknown(pv) and _is_unknown(cv):
            continue
        if _is_unknown(pv) and not _is_unknown(cv):
            if key in {"scratches", "stickers", "attached_accessories", "surface_condition", "brand", "dents", "distinctive_markings"}:
                missing.append(key)
            continue
        if not _is_unknown(pv) and _is_unknown(cv):
            continue

        # Both known
        p_none = _is_explicit_none(pv)
        c_none = _is_explicit_none(cv)
        label = key.replace("_", " ")

        if p_none and c_none:
            pair_scores.append(0.95)
            supporting.append(f"Both report no {label}")
        elif p_none != c_none:
            # Explicit absence vs explicit presence!
            pair_scores.append(0.05)
            conflicts.append(
                f"Contradiction on {label}: one states '{pv}', candidate has '{cv}'"
            )
            if p_conf or c_conf or (p_rel >= 0.75 and c_rel >= 0.75):
                confirmed_conflicts += 1
        elif pv == cv or pv in cv or cv in pv:
            pair_scores.append(1.0)
            supporting.append(f"Matching {label}: {c_entry['value']}")
        else:
            ov = _token_overlap(pv, cv)
            if ov >= 0.4:
                pair_scores.append(0.75)
                supporting.append(f"Compatible {label}: {c_entry['value']}")
            elif key == "surface_condition" and (("matte" in pv and "glossy" in cv) or ("glossy" in pv and "matte" in cv)):
                pair_scores.append(0.0)
                conflicts.append(f"Surface finish mismatch ({pv} vs {cv})")
                confirmed_conflicts += 1
            elif key in {"brand", "colour", "attached_accessories", "stickers"}:
                pair_scores.append(0.1)
                conflicts.append(f"Different {label}: expected '{pv}', candidate has '{cv}'")
                if p_conf or c_conf or key in {"brand", "colour"}:
                    confirmed_conflicts += 1
            else:
                pair_scores.append(0.25)
                conflicts.append(f"Possible difference in {label}: '{pv}' vs '{cv}'")

    if not pair_scores:
        return None, supporting, conflicts, missing, confirmed_conflicts

    avg = sum(pair_scores) / len(pair_scores)
    return round(avg, 4), supporting, conflicts, missing, confirmed_conflicts


def score_candidate(
    primary: dict[str, Any],
    primary_attrs: dict[str, dict[str, Any]],
    primary_embeddings: dict[str, tuple[str, list[float]]],
    candidate: dict[str, Any],
    candidate_attrs: dict[str, dict[str, Any]],
    candidate_embeddings: dict[str, tuple[str, list[float]]],
) -> tuple[EvidenceBreakdownOut, str]:
    """
    Computes multimodal compatibility score with dynamic weight normalization across available modalities.
    Returns (EvidenceBreakdownOut, status_label).
    """
    # 1. Visual / Text-to-Image Similarity
    visual_score: float | None = None
    p_mm = primary_embeddings.get("multimodal")
    c_mm = candidate_embeddings.get("multimodal")
    if p_mm and c_mm and p_mm[0] == c_mm[0]:
        visual_score = cosine_similarity(p_mm[1], c_mm[1])
    elif primary_embeddings.get("text") and c_mm and primary_embeddings["text"][0] == c_mm[0]:
        # Cross-modal text-to-image embedding similarity when models match
        visual_score = cosine_similarity(primary_embeddings["text"][1], c_mm[1])

    # 2. Semantic Similarity
    semantic_score: float | None = None
    p_txt = primary_embeddings.get("text")
    c_txt = candidate_embeddings.get("text")
    if p_txt and c_txt and p_txt[0] == c_txt[0]:
        semantic_score = cosine_similarity(p_txt[1], c_txt[1])
    else:
        semantic_score = round(
            _token_overlap(
                f"{primary.get('title', '')} {primary.get('description', '')}",
                f"{candidate.get('title', '')} {candidate.get('description', '')}",
            ),
            4,
        )

    # 3. Distinctive Attribute Compatibility (Item DNA)
    attr_score, attr_sup, attr_conf, missing_info, confirmed_conflicts = evaluate_attribute_compatibility(
        primary_attrs, candidate_attrs
    )

    # 4. Location Compatibility
    loc_score, loc_sup, loc_conf = compute_location_score(primary, candidate)

    # 5. Timestamp Compatibility
    time_score, time_sup, time_conf = compute_timestamp_score(primary, candidate)

    supporting = attr_sup + loc_sup + time_sup
    conflicting = attr_conf + loc_conf + time_conf

    # Weight normalization over available modalities
    modalities = [
        (settings.weight_visual, visual_score),
        (settings.weight_semantic, semantic_score),
        (settings.weight_attribute, attr_score),
        (settings.weight_location, loc_score),
        (settings.weight_timestamp, time_score),
    ]
    available = [(w, s) for (w, s) in modalities if s is not None]
    if not available:
        raw_score = 0.0
    else:
        total_w = sum(w for w, _ in available)
        raw_score = sum((w / total_w) * float(s) for w, s in available)

    # Skeptic penalty for confirmed contradictions
    if confirmed_conflicts > 0:
        penalty_factor = max(0.35, 0.72 ** confirmed_conflicts)
        overall_score = round(max(0.0, min(1.0, raw_score * penalty_factor)), 4)
    else:
        overall_score = round(max(0.0, min(1.0, raw_score)), 4)

    # Status classification
    if confirmed_conflicts > 0 or len(conflicting) > 0 and overall_score < 0.65:
        status_label = "conflict"
        assessment = (
            f"Skeptic Agent flagged {len(conflicting)} mismatch(es) despite shared general traits."
        )
        next_action = "Review mismatching details or ask a clarifying question before claiming."
    elif len(missing_info) > 0 and overall_score < 0.88:
        status_label = "needs_info"
        assessment = (
            f"Compatible general profile, but missing distinguishing details ({', '.join(m.replace('_', ' ') for m in missing_info[:2])})."
        )
        next_action = "Answer the highest information-gain clue question to narrow down."
    elif overall_score >= 0.72:
        status_label = "strong"
        assessment = "Strong multimodal and attribute compatibility with no confirmed contradictions."
        next_action = "Proceed to Private Ownership Check."
    else:
        status_label = "needs_info"
        assessment = "Moderate partial match; additional clues recommended."
        next_action = "Provide additional distinguishing clues."

    return (
        EvidenceBreakdownOut(
            overall_score=overall_score,
            raw_score=round(max(0.0, min(1.0, raw_score)), 4),
            visual_score=round(visual_score, 4) if visual_score is not None else None,
            semantic_score=round(semantic_score, 4) if semantic_score is not None else None,
            attribute_score=attr_score,
            location_score=loc_score,
            timestamp_score=time_score,
            supporting_evidence=supporting,
            conflicting_evidence=conflicting,
            missing_information=missing_info,
            assessment=assessment,
            recommended_next_action=next_action,
            is_heuristic_note="Uncalibrated heuristic compatibility score for ranking only; never proof of ownership.",
        ),
        status_label,
    )
