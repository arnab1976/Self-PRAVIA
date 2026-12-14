# Agents

All 14 agents live in `backend/app/agents/library.py`; metadata (name, role, inputs, outputs, tools) is in `catalog.json -> portal.agents`.

| Phase | Agents | What happens |
|---|---|---|
| validate | orchestrator, suite, privacy, connector | plan, load suite + hash, redact PII, health-check targets |
| traffic | traffic, telemetry | steady + burst replay (simulated or live), engine/GPU metrics |
| score | judge, agenttest, cost, roi, trust, drift | quality, agent reliability, CAOR, ROI, trust drills, drift |
| decide | gate, scribe | policy gates, recommendation, sealed evidence pack |

Only agents listed for the chosen use case run (orchestrator, traffic, judge, cost, scribe always run).
Each agent emits events `{ts, agent_id, agent, message, level}` shown in the journey's agent console and stored with the run.
