"""LLM-assisted (with deterministic fallback) application description synthesizer & target classifier.

Used by the Register New Target dialog to turn a user's application name, nature (including
"Other"), and rough notes into a clear PRAVIA description, inferred target type (A1-E27),
and recommended evaluation cards.
"""
from __future__ import annotations

import json
import os

import httpx

from ..catalog import target_type
from .profiles import card_category, card_label, profile_catalog, recommended_packs
from .regulations import jurisdiction_meta, normalize_jurisdiction, normalize_sector

NATURE_TO_TYPE: dict[str, str] = {
    "chatbot": "A1",
    "rag_qa": "A2",
    "single_agent": "A3",
    "multi_agent": "A4",
    "workflow": "A5",
    "copilot": "A6",
    "document_ai": "A7",
    "vision": "A8",
    "voice": "A9",
    "inference_engine": "B10",
    "foundation_model": "B11",
    "cloud_ai": "B12",
    "finetuned_model": "B13",
    "compressed_model": "B14",
    "prompt_version": "B15",
    "retrieval_search": "B16",
    "gateway_router": "B17",
    "guardrail": "B18",
    "agent_tool": "B19",
    "predictive_ml": "C20",
    "recommender": "C21",
    "forecasting": "C22",
    "infrastructure": "D23",
    "people_review": "E27",
}

NATURE_PHRASE: dict[str, str] = {
    "chatbot": "multi-turn conversational AI assistant",
    "rag_qa": "document-grounded knowledge Q&A (RAG) application",
    "single_agent": "single autonomous AI agent with tool execution",
    "multi_agent": "multi-agent orchestration system (agent mesh)",
    "workflow": "AI-assisted multi-step workflow automation pipeline",
    "copilot": "embedded in-app AI copilot providing human-reviewed suggestions",
    "document_ai": "document intelligence and structured field extraction system",
    "vision": "computer vision monitoring and image/video analysis system",
    "voice": "spoken voice AI call assistant",
    "inference_engine": "model inference serving engine",
    "foundation_model": "foundation model evaluation target",
    "cloud_ai": "vendor-hosted cloud AI service",
    "finetuned_model": "domain fine-tuned model",
    "compressed_model": "quantized or distilled compressed model",
    "prompt_version": "prompt template / instruction version",
    "retrieval_search": "semantic retrieval and vector search service",
    "gateway_router": "AI model gateway and request router",
    "guardrail": "AI safety guardrail and policy filter",
    "agent_tool": "agent API or MCP tool integration",
    "predictive_ml": "predictive scoring and classification ML model",
    "recommender": "ranked recommendation engine",
    "forecasting": "time-series forecasting model",
    "infrastructure": "AI infrastructure, hardware, and runtime deployment stack",
    "people_review": "human-in-the-loop AI review team",
}

_KEYWORD_TYPE_RULES: list[tuple[str, tuple[str, ...]]] = [
    ("E27", ("human review", "review team", "workforce", "reviewer", "human judgement", "annotator")),
    ("A4", ("multi-agent", "multi agent", "agent mesh", "solace", "handoff", "hand-over", "orchestrat", "swarm")),
    ("A3", ("autonomous agent", "single agent", "recruitment", "booking agent", "tool-calling agent", "agentic")),
    ("A2", ("rag", "knowledge base", "knowledge q&a", "policy q&a", "sop", "document q&a", "citation", "grounded in documents")),
    ("A5", ("workflow", "pipeline automation", "approval flow", "orchestrated steps")),
    ("A6", ("copilot", "co-pilot", "cross-sell", "cross sell", "in-app assistant", "next best action")),
    ("A7", ("invoice", "document extract", "ocr", "form extract", "pdf extract", "claims extract", "field extraction")),
    ("A8", ("vision", "camera", "video", "image", "cctv", "visual inspection", "frame")),
    ("A9", ("voice", "speech", "phone", "call center", "telephony", "spoken", "ivr", "audio")),
    ("B18", ("guardrail", "content filter", "pii filter", "moderation filter", "safety filter")),
    ("B17", ("gateway", "model router", "litellm", "routing proxy", "sovereign gateway")),
    ("B16", ("vector search", "embedding", "retriever", "chromadb", "semantic search", "rerank")),
    ("B19", ("mcp tool", "tool integration", "function tool", "connector tool")),
    ("B10", ("vllm", "sglang", "ollama", "tensorrt", "inference engine", "serving engine")),
    ("B15", ("prompt version", "system prompt", "prompt template")),
    ("B14", ("quantiz", "distill", "compressed model", "int4", "int8", "gguf")),
    ("B13", ("fine-tune", "finetune", "lora", "qlora")),
    ("B12", ("cloud ai", "bedrock", "vertex", "azure openai")),
    ("B11", ("foundation model", "model family", "model selection")),
    ("C20", ("fraud", "credit score", "churn", "risk score", "predictive", "classifier")),
    ("C21", ("recommend", "ranking", "personaliz")),
    ("C22", ("forecast", "demand prediction", "time-series", "time series")),
    ("D23", ("gpu", "hardware", "h100", "a100", "tpu", "capacity", "deployment", "kubernetes", "runtime config")),
]

_DOMAIN_CUES: list[tuple[str, tuple[str, ...]]] = [
    ("healthcare and clinical guidance (requiring strict safety guardrails, medical transparency, and PII protection)",
     ("prism", "prsim", "clinical", "patient", "health", "medical", "hospital", "triage", "diagnosis", "pharma")),
    ("financial services and regulated operations (requiring high factual precision, auditability, and privacy controls)",
     ("bank", "finance", "credit", "loan", "fraud", "insur", "claim", "trading", "kyc", "payment")),
    ("customer support and retail operations (requiring accurate responses, low latency, and safe escalation)",
     ("support", "customer", "retail", "shop", "order", "commerce", "helpdesk", "service desk")),
    ("enterprise knowledge and internal operations (requiring grounded answers, consistency, and data-leak prevention)",
     ("policy", "sop", "hr", "legal", "compliance", "internal", "enterprise", "knowledge", "employee")),
]


def infer_type_id(nature: str, name: str = "", custom_nature: str = "", description: str = "") -> str:
    norm = (nature or "").strip().lower()
    if norm in NATURE_TO_TYPE:
        return NATURE_TO_TYPE[norm]
    if target_type(nature.upper()):
        return nature.upper()
    blob = f"{name} {custom_nature} {description}".lower()
    for tid, keywords in _KEYWORD_TYPE_RULES:
        if any(k in blob for k in keywords):
            return tid
    return "A1"


def _deterministic_description(name: str, nature: str, custom_nature: str, draft: str, type_id: str,
                               endpoint: str, jurisdiction: str = "GLOBAL") -> str:
    app_name = name.strip() or "This AI application"
    tt = target_type(type_id) or {}
    jmeta = jurisdiction_meta(jurisdiction)
    nature_text = (
        custom_nature.strip()
        if (nature or "").lower() == "other" and custom_nature.strip()
        else NATURE_PHRASE.get((nature or "").lower()) or (tt.get("name") or "AI application").lower()
    )
    blob = f"{app_name} {nature_text} {draft}".lower()
    domain_note = next((label for label, keys in _DOMAIN_CUES if any(k in blob for k in keys)), "")

    parts = [f"{app_name} is a {nature_text}"]
    if domain_note:
        parts[0] += f" designed for {domain_note}."
    else:
        parts[0] += f" evaluated under {card_category(type_id, tt)} ({card_label(type_id, tt)})."

    cleaned_draft = " ".join((draft or "").strip().split())
    if cleaned_draft:
        if not cleaned_draft.endswith((".", "!", "?")):
            cleaned_draft += "."
        parts.append(f"Primary scope: {cleaned_draft}")

    focus: list[str] = []
    if any(k in blob for k in ("rag", "document", "policy", "sop", "knowledge", "retriev", "citation", "prism", "clinical")):
        focus.append("source grounding and retrieval precision")
    if any(k in blob for k in ("multi-agent", "mesh", "agent", "handoff", "tool", "workflow")):
        focus.append("inter-agent handover reliability and loop resistance")
    if any(k in blob for k in ("pii", "privacy", "patient", "customer", "bank", "health", "hr", "claim", "chat", "bot")):
        focus.append("PII protection and safety guardrails")
    if any(k in blob for k in ("multi-language", "multilingual", "spanish", "hindi", "language", "global", "clinical", "prism")):
        focus.append("language parity and safe-limit transparency")
    if not focus:
        focus.append("accuracy, safety, reliability, latency, and cost efficiency")

    env_hint = ""
    if endpoint:
        is_local = any(h in endpoint.lower() for h in ("localhost", "127.0.0.1", "[::1]"))
        env_hint = " Connected via a local development endpoint." if is_local else " Connected via a hosted production endpoint."
    fw = ", ".join(jmeta["frameworks"][:3])
    parts.append(f"Evaluation aligns with {jmeta['name']} standards ({fw}), validating {', '.join(focus)}.{env_hint}")
    return " ".join(parts)


async def _try_llm_synthesize(name: str, nature_label: str, draft: str, type_id: str) -> str | None:
    """Optionally call an OpenAI-compatible LLM if explicitly configured via env; fail fast otherwise."""
    api_key = os.getenv("OPENAI_API_KEY", "").strip()
    if not api_key:
        return None
    base = os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1").rstrip("/")
    model = os.getenv("PRAVIA_SYNTH_MODEL", "gpt-4o-mini")
    prompt = (
        "Write a concise 2-3 sentence technical description for an AI system being registered in "
        "PRAVIA (an AI Test & Certification Centre). Include the system's purpose, interaction pattern, "
        "and key assurance priorities (accuracy, grounding, safety guardrails, privacy, reliability). "
        "Return plain text only.\n"
        f"Application name: {name}\nNature: {nature_label}\nTarget type: {type_id}\nUser notes: {draft or '(none)'}"
    )
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            r = await client.post(
                f"{base}/chat/completions",
                headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
                json={"model": model, "messages": [{"role": "user", "content": prompt}], "max_tokens": 180, "temperature": 0.2},
            )
        if r.status_code != 200:
            return None
        text = (((r.json().get("choices") or [{}])[0].get("message") or {}).get("content") or "").strip()
        return text if len(text) >= 24 else None
    except Exception:  # noqa: BLE001
        return None


async def synthesize_target_profile(
    name: str,
    nature: str = "",
    custom_nature: str = "",
    description: str = "",
    endpoint: str = "",
    jurisdiction: str = "GLOBAL",
    sector: str = "general",
) -> dict:
    jur = normalize_jurisdiction(jurisdiction)
    sec = normalize_sector(sector)
    type_id = infer_type_id(nature, name, custom_nature, description)
    tt = target_type(type_id) or {"id": type_id, "name": type_id, "cat": type_id[:1], "params": []}
    nature_label = custom_nature.strip() if (nature or "").lower() == "other" and custom_nature.strip() else (
        NATURE_PHRASE.get((nature or "").lower()) or tt.get("name") or type_id
    )

    llm_text = await _try_llm_synthesize(name or "AI Application", nature_label, description, type_id)
    if llm_text:
        synthesized = llm_text
        source = "llm"
    else:
        synthesized = _deterministic_description(name, nature, custom_nature, description, type_id, endpoint, jur)
        source = "pravia_synthesizer"

    rec_packs = recommended_packs(type_id, name, synthesized, jur, sec)
    catalog = profile_catalog(type_id, name, synthesized, rec_packs, jurisdiction=jur, sector=sec)
    cards = [
        {"id": c["id"], "name": c["name"], "category": c.get("category"), "required": c.get("required"),
         "recommended": c.get("recommended"), "is_regulatory": c.get("is_regulatory"),
         "standards": c.get("standards") or [], "weight_pct": c.get("weight_pct", 0.0),
         "param_count": len(c.get("params") or [])}
        for c in catalog["packs"]
        if c.get("required") or c["id"] in rec_packs
    ]
    return {
        "description": synthesized,
        "type_id": type_id,
        "type_name": tt.get("name"),
        "category_label": catalog["category_label"],
        "target_label": catalog["target_label"],
        "jurisdiction": jur,
        "jurisdiction_name": catalog["jurisdiction_name"],
        "jurisdiction_frameworks": catalog["jurisdiction_frameworks"],
        "sector": sec,
        "regulatory_weight_pct": catalog["regulatory_weight_pct"],
        "operational_weight_pct": catalog["operational_weight_pct"],
        "min_regulatory_weight": catalog["min_regulatory_weight"],
        "recommended_packs": rec_packs,
        "cards": cards,
        "rationale": f"Matched to {type_id} {tt.get('name')} under {catalog['jurisdiction_name']} ({', '.join(catalog['jurisdiction_frameworks'][:2])}) with {len(cards)} weighted evaluation card(s).",
        "source": source,
    }


def generate_evaluation_cards(
    name: str,
    nature: str = "",
    custom_nature: str = "",
    description: str = "",
    endpoint: str = "",
    type_id: str | None = None,
    jurisdiction: str = "GLOBAL",
    sector: str = "general",
    card_weights: dict[str, float] | None = None,
) -> dict:
    """Generate the exact set of global & country-specific PRAVIA evaluation cards for the user's inputs."""
    jur = normalize_jurisdiction(jurisdiction)
    sec = normalize_sector(sector)
    resolved_type = type_id if (type_id and target_type(type_id)) else infer_type_id(nature, name, custom_nature, description)
    tt = target_type(resolved_type) or {"id": resolved_type, "name": resolved_type, "cat": resolved_type[:1], "params": []}
    combined_desc = " ".join(x.strip() for x in (description, custom_nature if (nature or "").lower() == "other" else "") if x and x.strip())
    rec_packs = recommended_packs(resolved_type, name, combined_desc, jur, sec)
    catalog = profile_catalog(resolved_type, name, combined_desc, rec_packs, jurisdiction=jur, sector=sec, card_weights=card_weights)
    cards = catalog["packs"]
    return {
        "type_id": resolved_type,
        "type_name": tt.get("name"),
        "category_label": catalog["category_label"],
        "target_label": catalog["target_label"],
        "jurisdiction": jur,
        "jurisdiction_name": catalog["jurisdiction_name"],
        "jurisdiction_frameworks": catalog["jurisdiction_frameworks"],
        "sector": sec,
        "sector_name": catalog["sector_name"],
        "regulatory_weight_pct": catalog["regulatory_weight_pct"],
        "operational_weight_pct": catalog["operational_weight_pct"],
        "min_regulatory_weight": catalog["min_regulatory_weight"],
        "recommended_packs": rec_packs,
        "cards": cards,
        "optional_cards": catalog.get("optional_packs") or [],
        "profile": catalog["profile"],
        "card_count": len(cards),
        "rationale": (
            f"Generated {len(cards)} weighted evaluation card(s) for {catalog['target_label']} "
            f"under {catalog['jurisdiction_name']} ({', '.join(catalog['jurisdiction_frameworks'][:3])}) "
            f"— {catalog['regulatory_weight_pct']:.1f}% regulatory weight."
        ),
    }
