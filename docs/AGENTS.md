# Agents

18 specialist agents carry out every certification. Their descriptions live in `backend/app/data/catalog.json ->
platform.agents` (shown on the Agents page); the pipeline is `backend/app/agents/certify.py`.

| Plane | Agent | Job |
|---|---|---|
| Control | Certification Orchestrator | Plans the run, calls agents in order, checks quota and permissions |
| Control | Target Classifier | Confirms the target sits in exactly one of the 27 types |
| Control | Test Profile | Loads parameters and pass rules; applies tighten-only tenant rules |
| Data | Privacy Guard | Masks personal data in test items (`agents/privacy.py`) |
| Execution | Connector | Reaches the endpoint, records the version under test |
| Execution | Quality Judge | Correct & safe parameters for text targets |
| Execution | Agent Reliability Tester | Correct & safe parameters for agents and tools (A3, A4, B19) |
| Execution | Load & Burst | Fast and Reliable parameters |
| Execution | Cost Analyst | Worth the money parameters |
| Execution | Trust Calibration | Workforce AI trust (E27) |
| Execution (add-on) | Vision / Voice / Retrieval / ML Prediction Scorers | A8 / A9 / B16 / C20-C22 |
| Assurance | Regression & Drift | Compares with the last passing scorecard; monitoring |
| Assurance | Scorecard | Parameter, group and overall scores |
| Assurance | Policy Gate | Status rules: a broken critical rule is FAIL |
| Assurance | Evidence Scribe | Seals and stores the scorecard |

**Which agent measures which group** (`measuring_agent()`): Worth the money -> Cost Analyst; modality types -> their
scorer; Correct & safe -> Agent Reliability Tester for A3/A4/B19, otherwise Quality Judge; Fast / Reliable -> Load & Burst.

Every agent writes events (`agent_id`, `phase` plan/connect/measure/score, `level`, `message`) that the Start Journey page
replays live and that are stored with the scorecard.
