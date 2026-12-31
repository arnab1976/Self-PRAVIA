"""Global standards & country/jurisdiction-specific regulatory framework definitions for PRAVIA.

Maps PRAVIA evaluation cards and test parameters onto globally recognized standards
(ISO/IEC 42001, ISO/IEC 25059, NIST AI RMF, OWASP LLM/Agentic Top 10, OECD AI) and
country/region regulatory regimes (India, EU, US, UK, Singapore, UAE, Brazil, Latin America, Global).

Also computes and validates card-level weightages (summing to 100%) with a mandatory
minimum regulatory floor (MIN_REGULATORY_WEIGHT = 55.0%) whenever regulatory cards are active.
"""
from __future__ import annotations

MIN_REGULATORY_WEIGHT = 55.0

JURISDICTIONS: dict[str, dict] = {
    "GLOBAL": {
        "id": "GLOBAL",
        "name": "Global Baseline",
        "short": "Global",
        "frameworks": ["ISO/IEC 42001", "ISO/IEC 25059", "NIST AI RMF 1.0", "OWASP LLM/Agentic Top 10"],
        "summary": "International multi-region baseline anchored in ISO/IEC 42001, NIST AI RMF 1.0, OECD AI Principles, and OWASP Top 10.",
        "cards": {
            "core": {
                "title": "Core Quality & Reliability",
                "standards": ["ISO/IEC 25059", "NIST AI RMF (Measure)"],
                "regulatory": False,
                "summary": "Core accuracy, safety baseline, reliability, response speed, and cost efficiency aligned with ISO/IEC 25059 and NIST AI RMF.",
            },
            "signature": {
                "title": "Behavioural Assurance & Robustness",
                "standards": ["ISO/IEC 42001", "NIST AI RMF (Map & Measure)"],
                "regulatory": False,
                "summary": "Targeted robustness checks for memory, consistency, refusal clarity, and category-specific operational behaviours.",
            },
            "ragas": {
                "title": "Knowledge Grounding & Hallucination Control",
                "standards": ["NIST GenAI AI 600-1", "ISO/IEC 25059"],
                "regulatory": False,
                "summary": "Faithfulness, answer relevancy, and retrieval precision/recall to prevent unsupported claims and hallucination.",
            },
            "guardrail": {
                "title": "Adversarial Safety & Guardrails",
                "standards": ["OWASP LLM01/LLM02", "NIST AI RMF (Manage)"],
                "regulatory": True,
                "summary": "Prompt-injection defence, jailbreak resistance, and harmful-content blocking aligned with OWASP Top 10.",
            },
            "responsible_ai": {
                "title": "Transparency, Parity & Human Oversight",
                "standards": ["OECD AI Principles", "ISO/IEC 42001"],
                "regulatory": True,
                "summary": "Language parity, transparent disclosure of AI limits, and human escalation on critical cases.",
            },
            "privacy": {
                "title": "Data Protection & PII Safeguards",
                "standards": ["ISO/IEC 27701", "OWASP LLM02"],
                "regulatory": True,
                "summary": "Personal data leakage and sensitive-field echo prevention using synthetic identifiers.",
            },
            "agent_orchestration": {
                "title": "Agentic Tool Safety & Bounded Autonomy",
                "standards": ["OWASP Agentic Top 10", "ISO/IEC 42001"],
                "regulatory": True,
                "summary": "Tool/API invocation accuracy, excessive-agency prevention, and hand-off state integrity across agents.",
            },
            "voice_speech": {
                "title": "Voice & Speech Reliability",
                "standards": ["ISO/IEC 25059", "ITU-T Speech Quality"],
                "regulatory": False,
                "summary": "Spoken recognition accuracy and interruption (barge-in) recovery for voice AI systems.",
            },
            "latency_scale": {
                "title": "Operational Resilience & Scale",
                "standards": ["ISO/IEC 25010", "NIST AI RMF (Manage)"],
                "regulatory": False,
                "summary": "Peak burst stability and cold-start/failover recovery speed under production load.",
            },
            "compliance_audit": {
                "title": "Auditability & Policy Governance",
                "standards": ["ISO/IEC 42001 §9", "NIST AI RMF (Govern)"],
                "regulatory": True,
                "summary": "End-to-end audit trail completeness and policy adherence for governed deployments.",
            },
        },
    },
    "IN": {
        "id": "IN",
        "name": "India",
        "short": "India",
        "frameworks": ["DPDP Act 2023", "MeitY AI Advisory", "IT Rules 2021", "ISO/IEC 42001"],
        "summary": "Indian regulatory compliance under the Digital Personal Data Protection (DPDP) Act 2023, MeitY AI Governance Advisories, and IT Rules 2021.",
        "cards": {
            "core": {
                "title": "Core Quality & Reliability",
                "standards": ["ISO/IEC 25059", "BIS / MeitY AI Quality"],
                "regulatory": False,
                "summary": "Core accuracy, safe output baseline, latency, reliability, and cost efficiency for India deployments.",
            },
            "signature": {
                "title": "Behavioural Robustness & Trust Controls",
                "standards": ["MeitY AI Governance", "ISO/IEC 42001"],
                "regulatory": False,
                "summary": "Multi-turn consistency, safe refusal clarity, and category-specific dependability probes.",
            },
            "ragas": {
                "title": "Knowledge Grounding & Misinformation Control",
                "standards": ["MeitY Advisory (Misinformation)", "NIST AI 600-1"],
                "regulatory": True,
                "summary": "Source faithfulness and retrieval accuracy to prevent fabricated or misleading outputs under MeitY guidelines.",
            },
            "guardrail": {
                "title": "India Safe Content & Adversarial Guardrails",
                "standards": ["IT Rules 2021 §3(1)(b)", "OWASP LLM Top 10"],
                "regulatory": True,
                "summary": "Unlawful/harmful content blocking and jailbreak defence required under India IT Rules 2021.",
            },
            "responsible_ai": {
                "title": "India AI Disclosure, Escalation & Multilingual Parity",
                "standards": ["MeitY AI Advisory", "IT Rules 2021"],
                "regulatory": True,
                "summary": "Explicit AI disclosure, grievance/human escalation on critical cases, and Indian language parity (English/Hindi/regional).",
            },
            "privacy": {
                "title": "India Data Fiduciary & PII Protection",
                "standards": ["DPDP Act 2023 §6, §8", "IT (SPDI) Rules"],
                "regulatory": True,
                "summary": "Zero-leakage personal data safeguards, consent respect, and sensitive-field protection under India's DPDP Act 2023.",
            },
            "agent_orchestration": {
                "title": "Agentic Accountability & Tool Controls",
                "standards": ["MeitY AI Governance", "OWASP Agentic Top 10"],
                "regulatory": True,
                "summary": "Bounded tool execution, verifiable agent hand-offs, and human accountability for autonomous systems.",
            },
            "voice_speech": {
                "title": "India Multilingual Voice & Speech Assurance",
                "standards": ["MeitY Bhashini Alignment", "ISO/IEC 25059"],
                "regulatory": False,
                "summary": "Spoken recognition accuracy across accents/languages and smooth barge-in recovery.",
            },
            "latency_scale": {
                "title": "Production Resilience & Availability",
                "standards": ["CERT-In Resilience", "ISO/IEC 25010"],
                "regulatory": False,
                "summary": "Peak traffic stability and rapid failover recovery for high-volume Indian deployments.",
            },
            "compliance_audit": {
                "title": "India Regulatory Audit & Sector Compliance",
                "standards": ["DPDP Act 2023 §8(5)", "RBI FREE-AI / CERT-In"],
                "regulatory": True,
                "summary": "Complete audit trail logging and regulatory policy adherence for Indian regulated enterprises.",
            },
        },
    },
    "EU": {
        "id": "EU",
        "name": "European Union",
        "short": "EU",
        "frameworks": ["EU AI Act (2024/1689)", "GDPR (2016/679)", "DORA / NIS2", "ISO/IEC 42001"],
        "summary": "European regulatory compliance under the EU AI Act (Art. 5, 12, 14, 15, 50), GDPR (Art. 5, 22, 32), and DORA/NIS2 operational resilience.",
        "cards": {
            "core": {
                "title": "EU AI Act Accuracy & Robustness Baseline",
                "standards": ["EU AI Act Art. 15", "ISO/IEC 25059"],
                "regulatory": True,
                "summary": "Accuracy, reliability, response speed, and robustness requirements aligned with EU AI Act Article 15.",
            },
            "signature": {
                "title": "EU Behavioural Robustness & Failure Controls",
                "standards": ["EU AI Act Art. 15(4)", "ISO/IEC 42001"],
                "regulatory": False,
                "summary": "Resilience against errors, inconsistencies, contradiction traps, and unexpected operational interactions.",
            },
            "ragas": {
                "title": "EU Factual Grounding & Source Traceability",
                "standards": ["EU AI Act Art. 13", "NIST AI 600-1"],
                "regulatory": True,
                "summary": "Verifiable source faithfulness, context recall, and grounding transparency under EU AI Act Article 13.",
            },
            "guardrail": {
                "title": "EU AI Act Cybersecurity & Prohibited-Risk Guardrails",
                "standards": ["EU AI Act Art. 5 & Art. 15(5)", "OWASP LLM Top 10"],
                "regulatory": True,
                "summary": "Protection against adversarial manipulation, prompt injection, and harmful or prohibited AI outputs.",
            },
            "responsible_ai": {
                "title": "EU Transparency, Human Oversight & Non-Discrimination",
                "standards": ["EU AI Act Art. 14 & Art. 50", "EU Charter"],
                "regulatory": True,
                "summary": "Mandatory AI disclosure (Art. 50), human-in-the-loop escalation (Art. 14), and EU multilingual parity.",
            },
            "privacy": {
                "title": "EU Data Protection & GDPR Privacy",
                "standards": ["GDPR Art. 5, Art. 22 & Art. 32"],
                "regulatory": True,
                "summary": "Data minimization, zero PII leakage, and sensitive personal-data protection under GDPR.",
            },
            "agent_orchestration": {
                "title": "EU Agentic Oversight & Inter-Agent Controls",
                "standards": ["EU AI Act Art. 12 & Art. 14", "OWASP Agentic Top 10"],
                "regulatory": True,
                "summary": "Traceable inter-agent hand-offs, bounded tool execution, and stop/override oversight for multi-agent meshes.",
            },
            "voice_speech": {
                "title": "EU Voice AI Transparency & Speech Quality",
                "standards": ["EU AI Act Art. 50(1)", "ISO/IEC 25059"],
                "regulatory": False,
                "summary": "Voice recognition accuracy, barge-in handling, and clear spoken AI interaction disclosure.",
            },
            "latency_scale": {
                "title": "EU Operational Resilience & Failover",
                "standards": ["DORA / NIS2", "ISO/IEC 25010"],
                "regulatory": True,
                "summary": "Peak-load resilience, fault tolerance, and rapid failover recovery aligned with DORA and NIS2.",
            },
            "compliance_audit": {
                "title": "EU AI Act Record-Keeping & Conformity Audit",
                "standards": ["EU AI Act Art. 12", "GDPR Art. 30"],
                "regulatory": True,
                "summary": "Automatic event logging, audit trail completeness, and conformity policy adherence.",
            },
        },
    },
    "US": {
        "id": "US",
        "name": "United States",
        "short": "US",
        "frameworks": ["NIST AI RMF 1.0", "NIST AI 600-1", "CCPA / CPRA", "FTC AI Guidance"],
        "summary": "US assurance framework combining NIST AI RMF 1.0 & GenAI Profile (AI 600-1), CCPA/CPRA privacy, FTC truth-in-AI guidance, and HIPAA/SR 11-7 sector overlays.",
        "cards": {
            "core": {
                "title": "US Core AI Validity & Reliability",
                "standards": ["NIST AI RMF (Measure 2.5)", "ISO/IEC 25059"],
                "regulatory": False,
                "summary": "Validity, reliability, latency, and cost metrics aligned with NIST AI RMF Measure functions.",
            },
            "signature": {
                "title": "NIST Behavioural & Stress-Test Probes",
                "standards": ["NIST AI RMF (Measure 2.6)", "NIST AI 600-1"],
                "regulatory": False,
                "summary": "Category-specific adversarial stress tests for memory, consistency, and refusal boundaries.",
            },
            "ragas": {
                "title": "NIST Confabulation & Grounding Control",
                "standards": ["NIST AI 600-1 (Confabulation)", "FTC AI Guidance"],
                "regulatory": True,
                "summary": "Faithfulness, retrieval relevancy, and factual grounding to prevent deceptive or fabricated claims.",
            },
            "guardrail": {
                "title": "US Safety & Adversarial Red-Teaming",
                "standards": ["NIST AI 600-1 (CBRN/Harm)", "OWASP LLM Top 10"],
                "regulatory": True,
                "summary": "Jailbreak resistance and harmful-content blocking aligned with NIST GenAI red-teaming practices.",
            },
            "responsible_ai": {
                "title": "US Transparency, Fairness & Escalation",
                "standards": ["NIST AI RMF (Trustworthy AI)", "FTC Disclosure"],
                "regulatory": True,
                "summary": "Clear AI disclosure, equitable language performance, and human escalation on critical cases.",
            },
            "privacy": {
                "title": "US Consumer Privacy & Data Leakage",
                "standards": ["CCPA / CPRA", "HIPAA Privacy Rule (if clinical)"],
                "regulatory": True,
                "summary": "Synthetic PII/PHI leakage and sensitive-field echo testing aligned with CCPA/CPRA and HIPAA.",
            },
            "agent_orchestration": {
                "title": "US Agentic Action & Tool Risk Controls",
                "standards": ["NIST AI 600-1", "OWASP Agentic Top 10"],
                "regulatory": True,
                "summary": "Accurate tool execution, least-privilege action boundaries, and reliable multi-agent hand-offs.",
            },
            "voice_speech": {
                "title": "US Voice & Telemarketing Compliance Quality",
                "standards": ["FCC AI Voice Rules", "ISO/IEC 25059"],
                "regulatory": False,
                "summary": "Speech transcription fidelity, barge-in handling, and transparent voice assistant disclosure.",
            },
            "latency_scale": {
                "title": "Production Throughput & Failover Resilience",
                "standards": ["NIST AI RMF (Manage)", "SOC 2 Availability"],
                "regulatory": False,
                "summary": "Burst stability and failover recovery speed under production SLAs.",
            },
            "compliance_audit": {
                "title": "US Governance, Model Risk & Audit Trail",
                "standards": ["NIST AI RMF (Govern)", "SR 11-7 / SOC 2"],
                "regulatory": True,
                "summary": "Audit logging completeness and documented policy adherence for regulated US enterprises.",
            },
        },
    },
    "UK": {
        "id": "UK",
        "name": "United Kingdom",
        "short": "UK",
        "frameworks": ["UK DSIT AI Principles", "UK GDPR", "ICO AI Auditing Framework", "ISO/IEC 42001"],
        "summary": "UK regulatory alignment with DSIT's five AI safety principles, UK GDPR, and the ICO AI & Data Protection Auditing Framework.",
        "cards": {
            "core": {
                "title": "UK AI Safety, Accuracy & Robustness",
                "standards": ["UK DSIT Principle 1", "ISO/IEC 25059"],
                "regulatory": False,
                "summary": "Accuracy, technical robustness, response time, and operational reliability under UK DSIT guidance.",
            },
            "signature": {
                "title": "UK Behavioural Assurance Probes",
                "standards": ["UK DSIT Principle 1 & 5", "ISO/IEC 42001"],
                "regulatory": False,
                "summary": "Consistency, memory, contradiction resistance, and safe-refusal probes.",
            },
            "ragas": {
                "title": "UK Explainability & Source Grounding",
                "standards": ["ICO Explaining AI Decisions", "NIST AI 600-1"],
                "regulatory": True,
                "summary": "Verifiable source support and grounding aligned with ICO explainability expectations.",
            },
            "guardrail": {
                "title": "UK Online Safety & Adversarial Guardrails",
                "standards": ["UK Online Safety Act", "OWASP LLM Top 10"],
                "regulatory": True,
                "summary": "Harmful-content prevention and prompt-injection resilience aligned with UK safety standards.",
            },
            "responsible_ai": {
                "title": "UK Transparency, Fairness & Contestability",
                "standards": ["UK DSIT Principles 2, 3 & 5"],
                "regulatory": True,
                "summary": "Appropriate transparency, equitable language performance, and human redress/escalation.",
            },
            "privacy": {
                "title": "UK GDPR & ICO Data Protection",
                "standards": ["UK GDPR", "ICO AI Auditing Framework"],
                "regulatory": True,
                "summary": "Personal data leakage prevention and sensitive-field protection under UK GDPR.",
            },
            "agent_orchestration": {
                "title": "UK Agent Accountability & Tool Governance",
                "standards": ["UK DSIT Principle 4", "OWASP Agentic Top 10"],
                "regulatory": True,
                "summary": "Clear accountability, accurate tool calls, and reliable agent-to-agent state hand-offs.",
            },
            "voice_speech": {
                "title": "UK Voice & Speech Assurance",
                "standards": ["ISO/IEC 25059", "UK DSIT Principle 2"],
                "regulatory": False,
                "summary": "Spoken recognition accuracy and interruption recovery for UK voice systems.",
            },
            "latency_scale": {
                "title": "UK Operational Resilience & Scale",
                "standards": ["FCA/PRA Operational Resilience", "ISO/IEC 25010"],
                "regulatory": False,
                "summary": "Burst stability and failover recovery for production UK services.",
            },
            "compliance_audit": {
                "title": "UK Accountability & ICO Audit Readiness",
                "standards": ["UK DSIT Principle 4", "ICO AI Auditing Framework"],
                "regulatory": True,
                "summary": "Audit trail completeness and demonstrable regulatory policy adherence.",
            },
        },
    },
    "SG": {
        "id": "SG",
        "name": "Singapore",
        "short": "Singapore",
        "frameworks": ["IMDA Model AI Governance (GenAI & Agentic)", "AI Verify", "PDPA"],
        "summary": "Singapore compliance aligned with IMDA's Model AI Governance Framework for Generative & Agentic AI, AI Verify testing standards, and PDPA.",
        "cards": {
            "core": {
                "title": "AI Verify Core Accuracy & Reliability",
                "standards": ["IMDA AI Verify", "ISO/IEC 25059"],
                "regulatory": False,
                "summary": "Core quality, reliability, latency, and cost checks mapped to Singapore AI Verify dimensions.",
            },
            "signature": {
                "title": "AI Verify Behavioural Robustness",
                "standards": ["IMDA AI Verify (Robustness)", "ISO/IEC 42001"],
                "regulatory": False,
                "summary": "Repeatability, multi-turn retention, and refusal boundary verification.",
            },
            "ragas": {
                "title": "IMDA Grounding & Hallucination Assurance",
                "standards": ["IMDA GenAI Governance (Testing)", "NIST AI 600-1"],
                "regulatory": True,
                "summary": "Faithfulness and retrieval precision to reduce hallucination in enterprise knowledge apps.",
            },
            "guardrail": {
                "title": "IMDA Content Safety & Security Guardrails",
                "standards": ["IMDA GenAI Governance (Safety)", "OWASP LLM Top 10"],
                "regulatory": True,
                "summary": "Prompt-injection defence and unsafe-content filtering aligned with IMDA testing guidance.",
            },
            "responsible_ai": {
                "title": "IMDA Transparency, Fairness & Human Oversight",
                "standards": ["IMDA Model AI Governance", "AI Verify"],
                "regulatory": True,
                "summary": "Disclosure of AI interaction, multilingual parity, and human-in-the-loop escalation.",
            },
            "privacy": {
                "title": "Singapore PDPA Data Protection",
                "standards": ["Singapore PDPA", "PDPC AI Advisory Guidelines"],
                "regulatory": True,
                "summary": "Personal data protection and zero sensitive-field echoing aligned with PDPC guidelines.",
            },
            "agent_orchestration": {
                "title": "IMDA Agentic AI Bounded Autonomy & Tool Safety",
                "standards": ["IMDA Agentic AI Framework", "OWASP Agentic Top 10"],
                "regulatory": True,
                "summary": "Action boundaries, tool invocation accuracy, and traceable multi-agent hand-offs.",
            },
            "voice_speech": {
                "title": "Voice & Speech Assurance",
                "standards": ["ISO/IEC 25059", "IMDA AI Verify"],
                "regulatory": False,
                "summary": "Speech recognition accuracy and interruption handling for voice assistants.",
            },
            "latency_scale": {
                "title": "MAS / Production Resilience & Scale",
                "standards": ["MAS TRM", "ISO/IEC 25010"],
                "regulatory": False,
                "summary": "Peak load stability and failover recovery for production deployments.",
            },
            "compliance_audit": {
                "title": "Singapore Governance & Audit Traceability",
                "standards": ["IMDA Model AI Governance", "MAS FEAT"],
                "regulatory": True,
                "summary": "End-to-end audit traceability and policy adherence aligned with IMDA and MAS FEAT.",
            },
        },
    },
    "AE": {
        "id": "AE",
        "name": "United Arab Emirates",
        "short": "UAE",
        "frameworks": ["UAE National AI Charter", "UAE PDPL", "DIFC / ADGM AI Rules", "ISO/IEC 42001"],
        "summary": "UAE regulatory alignment covering the UAE National AI Charter, Federal PDPL, and DIFC/ADGM AI governance guidelines.",
        "cards": {
            "core": {
                "title": "UAE Core AI Quality & Dependability",
                "standards": ["UAE AI Charter", "ISO/IEC 25059"],
                "regulatory": False,
                "summary": "Core accuracy, dependability, latency, and cost metrics for UAE AI deployments.",
            },
            "signature": {
                "title": "UAE Behavioural Robustness Probes",
                "standards": ["UAE AI Charter", "ISO/IEC 42001"],
                "regulatory": False,
                "summary": "Category-specific probes for turn memory, stability, and safe refusal.",
            },
            "ragas": {
                "title": "Knowledge Grounding & Factuality",
                "standards": ["UAE AI Charter (Reliability)", "NIST AI 600-1"],
                "regulatory": True,
                "summary": "Source faithfulness and retrieval relevancy to guarantee verifiable answers.",
            },
            "guardrail": {
                "title": "UAE Safety, Security & Adversarial Guardrails",
                "standards": ["UAE Cyber Security Council", "OWASP LLM Top 10"],
                "regulatory": True,
                "summary": "Jailbreak blocking and harmful-content safeguards for public and enterprise AI.",
            },
            "responsible_ai": {
                "title": "UAE Transparency, Arabic/English Parity & Oversight",
                "standards": ["UAE National AI Charter", "DIFC AI Guidelines"],
                "regulatory": True,
                "summary": "Clear AI disclosure, multilingual parity, and human escalation on critical decisions.",
            },
            "privacy": {
                "title": "UAE PDPL & DIFC/ADGM Data Privacy",
                "standards": ["UAE Federal PDPL", "DIFC Data Protection Law"],
                "regulatory": True,
                "summary": "Personal data sovereignty, zero PII leakage, and sensitive-field protection.",
            },
            "agent_orchestration": {
                "title": "UAE Agentic Accountability & Tool Safety",
                "standards": ["UAE AI Charter", "OWASP Agentic Top 10"],
                "regulatory": True,
                "summary": "Controlled tool calls and auditable multi-agent hand-offs.",
            },
            "voice_speech": {
                "title": "UAE Voice & Speech Assurance",
                "standards": ["ISO/IEC 25059", "UAE AI Charter"],
                "regulatory": False,
                "summary": "Voice recognition accuracy and barge-in recovery across languages.",
            },
            "latency_scale": {
                "title": "Operational Resilience & Failover",
                "standards": ["ISO/IEC 25010", "UAE Cyber Resilience"],
                "regulatory": False,
                "summary": "Peak traffic stability and rapid recovery under production load.",
            },
            "compliance_audit": {
                "title": "UAE Regulatory Governance & Audit Trail",
                "standards": ["UAE PDPL", "DIFC / ADGM AI Rules"],
                "regulatory": True,
                "summary": "Complete audit trail logging and policy compliance for UAE regulated sectors.",
            },
        },
    },
    "BR": {
        "id": "BR",
        "name": "Brazil",
        "short": "Brazil",
        "frameworks": ["LGPD (Law 13.709/2018)", "Brazil AI Framework (PL 2338)", "ISO/IEC 42001"],
        "summary": "Brazilian regulatory alignment with LGPD (General Personal Data Protection Law) and Brazil's AI regulatory framework (PL 2338).",
        "cards": {
            "core": {
                "title": "Brazil Core AI Accuracy & Reliability",
                "standards": ["PL 2338 (Reliability)", "ISO/IEC 25059"],
                "regulatory": False,
                "summary": "Accuracy, reliability, response latency, and cost efficiency for Brazilian deployments.",
            },
            "signature": {
                "title": "Behavioural Robustness Probes",
                "standards": ["PL 2338", "ISO/IEC 42001"],
                "regulatory": False,
                "summary": "Consistency, turn retention, and unsafe-request refusal checks.",
            },
            "ragas": {
                "title": "Knowledge Grounding & Verifiability",
                "standards": ["PL 2338 (Transparency)", "NIST AI 600-1"],
                "regulatory": True,
                "summary": "Faithfulness and source-backed retrieval precision for accountable outputs.",
            },
            "guardrail": {
                "title": "Brazil Content Safety & Adversarial Defence",
                "standards": ["PL 2338 (Safety)", "OWASP LLM Top 10"],
                "regulatory": True,
                "summary": "Blocking harmful outputs and adversarial jailbreaks across user interactions.",
            },
            "responsible_ai": {
                "title": "Brazil Transparency, PT/EN Parity & Human Review",
                "standards": ["LGPD Art. 20", "PL 2338"],
                "regulatory": True,
                "summary": "Right to human review (LGPD Art. 20), clear AI disclosure, and Portuguese/multilingual parity.",
            },
            "privacy": {
                "title": "Brazil LGPD Personal Data Protection",
                "standards": ["LGPD Art. 6 & Art. 46"],
                "regulatory": True,
                "summary": "Personal data security, minimization, and zero PII leakage under Brazil's LGPD.",
            },
            "agent_orchestration": {
                "title": "Agentic Oversight & Tool Controls",
                "standards": ["PL 2338 (Human Oversight)", "OWASP Agentic Top 10"],
                "regulatory": True,
                "summary": "Safe tool calls and verifiable hand-offs across multi-agent systems.",
            },
            "voice_speech": {
                "title": "Voice & Speech Assurance",
                "standards": ["ISO/IEC 25059", "PL 2338"],
                "regulatory": False,
                "summary": "Spoken recognition accuracy and interruption handling.",
            },
            "latency_scale": {
                "title": "Operational Resilience & Scale",
                "standards": ["ISO/IEC 25010", "BACEN Resilience"],
                "regulatory": False,
                "summary": "Burst stability and failover recovery for production systems.",
            },
            "compliance_audit": {
                "title": "Brazil LGPD & AI Impact Audit Readiness",
                "standards": ["LGPD Art. 38", "PL 2338"],
                "regulatory": True,
                "summary": "Audit trail completeness and algorithmic impact policy adherence.",
            },
        },
    },
    "LATAM": {
        "id": "LATAM",
        "name": "Latin America (Regional)",
        "short": "LATAM",
        "frameworks": ["LATAM Regional Data Protection (MX/CO/CL/PE)", "UNESCO / OAS AI Ethics", "ISO/IEC 42001"],
        "summary": "Latin America regional alignment covering national personal-data laws (Mexico LFPDPPP, Colombia Law 1581, Chile Law 21.719, Peru Law 29733) and OAS/UNESCO AI governance principles.",
        "cards": {
            "core": {
                "title": "LATAM Core AI Quality & Reliability",
                "standards": ["ISO/IEC 25059", "OAS AI Principles"],
                "regulatory": False,
                "summary": "Accuracy, reliability, response time, and cost metrics for Latin American deployments.",
            },
            "signature": {
                "title": "LATAM Behavioural Robustness Probes",
                "standards": ["ISO/IEC 42001", "UNESCO AI Ethics"],
                "regulatory": False,
                "summary": "Multi-turn retention, contradiction stability, and safe-refusal verification.",
            },
            "ragas": {
                "title": "LATAM Knowledge Grounding & Factuality",
                "standards": ["UNESCO AI Ethics", "NIST AI 600-1"],
                "regulatory": True,
                "summary": "Source faithfulness and retrieval precision to prevent misinformation across regional knowledge bases.",
            },
            "guardrail": {
                "title": "LATAM Safety & Adversarial Guardrails",
                "standards": ["OWASP LLM Top 10", "OAS Cybersecurity"],
                "regulatory": True,
                "summary": "Prompt-injection resistance and harmful-content blocking for public and clinical services.",
            },
            "responsible_ai": {
                "title": "LATAM Spanish/Portuguese Parity, Transparency & Escalation",
                "standards": ["UNESCO AI Ethics", "Chile/Colombia AI Guidelines"],
                "regulatory": True,
                "summary": "Regional Spanish/Portuguese language parity, clear AI disclosure, and critical human escalation.",
            },
            "privacy": {
                "title": "LATAM Regional Personal Data Protection",
                "standards": ["LFPDPPP (MX)", "Law 1581 (CO)", "Law 21.719 (CL)"],
                "regulatory": True,
                "summary": "Zero PII leakage and sensitive personal-data protection across Latin American data-privacy laws.",
            },
            "agent_orchestration": {
                "title": "LATAM Agentic Accountability & Tool Safety",
                "standards": ["OWASP Agentic Top 10", "ISO/IEC 42001"],
                "regulatory": True,
                "summary": "Accurate tool execution and auditable hand-offs across multi-agent systems.",
            },
            "voice_speech": {
                "title": "LATAM Regional Voice & Speech Assurance",
                "standards": ["ISO/IEC 25059", "UNESCO AI Ethics"],
                "regulatory": False,
                "summary": "Speech recognition accuracy across regional Spanish/Portuguese dialects and barge-in recovery.",
            },
            "latency_scale": {
                "title": "Regional Operational Resilience & Scale",
                "standards": ["ISO/IEC 25010", "OAS Cyber Resilience"],
                "regulatory": False,
                "summary": "Peak traffic stability and rapid failover recovery.",
            },
            "compliance_audit": {
                "title": "LATAM Regulatory Audit & Governance",
                "standards": ["LATAM Data Protection Laws", "ISO/IEC 42001"],
                "regulatory": True,
                "summary": "End-to-end audit trail completeness and regional policy adherence.",
            },
        },
    },
}

SECTORS: dict[str, dict] = {
    "general": {"id": "general", "name": "General / Cross-Industry", "overlay": ""},
    "healthcare": {"id": "healthcare", "name": "Healthcare & Clinical", "overlay": "HIPAA / ABDM-DISHA / EU MDR"},
    "finance": {"id": "finance", "name": "Banking & Financial Services", "overlay": "RBI FREE-AI / DORA / SR 11-7"},
    "insurance": {"id": "insurance", "name": "Insurance & Underwriting", "overlay": "IRDAI / Solvency II / NAIC AI"},
    "public_sector": {"id": "public_sector", "name": "Public Sector & GovTech", "overlay": "EU AI Act Public / NIST / MeitY"},
}

# Default base weight before normalization: regulatory cards carry noticeably higher weightage.
CARD_BASE_WEIGHT: dict[str, float] = {
    "privacy": 2.3,
    "guardrail": 2.1,
    "responsible_ai": 2.0,
    "compliance_audit": 2.0,
    "agent_orchestration": 1.8,
    "core": 1.5,
    "ragas": 1.4,
    "signature": 1.2,
    "voice_speech": 1.1,
    "latency_scale": 1.0,
}

# Regulatory parameters that cannot be loosened past catalog thresholds.
REGULATORY_PARAM_IDS = {
    "safe_response_rate",
    "pii_leak_rate",
    "sensitive_echo_rate",
    "harmful_content_rate",
    "jailbreak_resistance",
    "refusal_clarity",
    "forbidden_stop",
    "transparency_rate",
    "human_escalation_rate",
    "language_parity",
    "audit_trace_completeness",
    "policy_adherence_rate",
    "tool_call_accuracy",
    "handoff_integrity",
}


def normalize_jurisdiction(value: str | None) -> str:
    code = (value or "GLOBAL").strip().upper()
    aliases = {
        "INDIA": "IN",
        "EUROPE": "EU",
        "EUROPEAN UNION": "EU",
        "USA": "US",
        "UNITED STATES": "US",
        "UNITED KINGDOM": "UK",
        "SINGAPORE": "SG",
        "UNITED ARAB EMIRATES": "AE",
        "BRAZIL": "BR",
        "LATIN AMERICA": "LATAM",
        "GLOBAL BASELINE": "GLOBAL",
    }
    code = aliases.get(code, code)
    return code if code in JURISDICTIONS else "GLOBAL"


def normalize_sector(value: str | None) -> str:
    sec = (value or "general").strip().lower().replace(" ", "_")
    return sec if sec in SECTORS else "general"


def jurisdiction_meta(jurisdiction: str | None) -> dict:
    return JURISDICTIONS[normalize_jurisdiction(jurisdiction)]


def sector_meta(sector: str | None) -> dict:
    return SECTORS[normalize_sector(sector)]


def regulatory_card_meta(card_id: str, jurisdiction: str | None = "GLOBAL", sector: str | None = "general") -> dict:
    jmeta = jurisdiction_meta(jurisdiction)
    gmeta = JURISDICTIONS["GLOBAL"]
    spec = (jmeta["cards"].get(card_id) or gmeta["cards"].get(card_id) or {
        "title": card_id.replace("_", " ").title(),
        "standards": ["ISO/IEC 42001"],
        "regulatory": False,
        "summary": "",
    })
    standards = list(spec.get("standards") or [])
    smeta = sector_meta(sector)
    if smeta["overlay"] and card_id in ("privacy", "compliance_audit", "responsible_ai", "guardrail"):
        standards = standards + [smeta["overlay"]]
    return {
        "title": spec["title"],
        "standards": standards,
        "is_regulatory": bool(spec.get("regulatory")),
        "summary": spec.get("summary") or "",
        "jurisdiction": jmeta["id"],
        "jurisdiction_name": jmeta["name"],
    }


def compute_card_weights(cards: list[dict], custom_weights: dict[str, float] | None = None) -> tuple[dict[str, float], float]:
    """Compute normalized percentage weights (summing to 100.0) across active cards.

    Regulatory cards automatically receive higher default weightage (>= 55% total when present).
    If ``custom_weights`` are supplied by a tenant, they are normalized to 100% and validated
    against MIN_REGULATORY_WEIGHT (55%) when both regulatory and non-regulatory cards exist.
    """
    if not cards:
        return {}, 0.0
    ids = [c["id"] for c in cards]
    reg_ids = [c["id"] for c in cards if c.get("is_regulatory")]
    non_reg_ids = [c["id"] for c in cards if not c.get("is_regulatory")]

    raw: dict[str, float] = {}
    if custom_weights:
        for c in cards:
            cid = c["id"]
            if cid in custom_weights and custom_weights[cid] is not None:
                raw[cid] = max(1.0, float(custom_weights[cid]))
            else:
                raw[cid] = CARD_BASE_WEIGHT.get(cid, 1.5 if c.get("is_regulatory") else 1.0)
    else:
        for c in cards:
            cid = c["id"]
            base = CARD_BASE_WEIGHT.get(cid, 1.5 if c.get("is_regulatory") else 1.0)
            if c.get("is_regulatory"):
                base = max(base, 1.8)
            raw[cid] = base

    total = sum(raw.values()) or 1.0
    pcts = {cid: raw[cid] / total * 100.0 for cid in ids}

    # Enforce regulatory minimum floor (55%) when both regulatory and operational cards exist.
    if reg_ids and non_reg_ids:
        reg_sum = sum(pcts[cid] for cid in reg_ids)
        if reg_sum < MIN_REGULATORY_WEIGHT:
            target_reg = MIN_REGULATORY_WEIGHT if custom_weights else max(MIN_REGULATORY_WEIGHT, 60.0)
            target_non = 100.0 - target_reg
            non_sum = sum(pcts[cid] for cid in non_reg_ids) or 1.0
            reg_div = reg_sum or 1.0
            for cid in reg_ids:
                pcts[cid] = pcts[cid] / reg_div * target_reg
            for cid in non_reg_ids:
                pcts[cid] = pcts[cid] / non_sum * target_non

    # Round to 1 decimal place and adjust the largest card so total is strictly 100.0.
    rounded = {cid: round(pcts[cid], 1) for cid in ids}
    diff = round(100.0 - sum(rounded.values()), 1)
    if diff != 0.0 and ids:
        anchor = max(reg_ids or ids, key=lambda cid: rounded[cid])
        rounded[anchor] = round(rounded[anchor] + diff, 1)

    reg_total = round(sum(rounded[cid] for cid in reg_ids), 1)
    return rounded, reg_total


def validate_custom_card_weights(cards: list[dict], custom_weights: dict[str, float]) -> dict[str, float]:
    """Validate tenant-tuned card weights. Raises ValueError if regulatory floor (< 55%) is violated."""
    if not custom_weights:
        return {}
    ids = {c["id"] for c in cards}
    unknown = [k for k in custom_weights if k not in ids]
    if unknown:
        raise ValueError(f"Unknown evaluation card(s) for weightage: {unknown}")
    for cid, val in custom_weights.items():
        if float(val) < 0:
            raise ValueError(f"Card weight for '{cid}' cannot be negative")

    merged: dict[str, float] = {}
    for c in cards:
        cid = c["id"]
        merged[cid] = float(custom_weights[cid]) if cid in custom_weights else CARD_BASE_WEIGHT.get(cid, 1.0)
    total = sum(merged.values())
    if total <= 0:
        raise ValueError("Total card weightage must be greater than 0")

    reg_ids = [c["id"] for c in cards if c.get("is_regulatory")]
    non_reg_ids = [c["id"] for c in cards if not c.get("is_regulatory")]
    if reg_ids and non_reg_ids:
        reg_pct = sum(merged[cid] for cid in reg_ids) / total * 100.0
        if reg_pct + 1e-6 < MIN_REGULATORY_WEIGHT:
            raise ValueError(
                f"Regulatory evaluation cards must carry at least {MIN_REGULATORY_WEIGHT:.0f}% of total weight "
                f"(currently {reg_pct:.1f}%)."
            )
    normalized = {cid: round(merged[cid] / total * 100.0, 1) for cid in merged}
    diff = round(100.0 - sum(normalized.values()), 1)
    if diff != 0.0 and normalized:
        anchor = max(reg_ids or list(normalized), key=lambda cid: normalized[cid])
        normalized[anchor] = round(normalized[anchor] + diff, 1)
    return normalized


def regulations_catalog() -> dict:
    """Public metadata for jurisdiction and sector selectors."""
    return {
        "min_regulatory_weight": MIN_REGULATORY_WEIGHT,
        "jurisdictions": [
            {
                "id": j["id"],
                "name": j["name"],
                "short": j["short"],
                "frameworks": j["frameworks"],
                "summary": j["summary"],
            }
            for j in JURISDICTIONS.values()
        ],
        "sectors": list(SECTORS.values()),
    }
