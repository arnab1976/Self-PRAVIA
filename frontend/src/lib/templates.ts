/** Starting templates for Start Journey. Names are general examples, not a registered application. */
export type JourneyTemplate = {
  id: string;
  type_id: string;
  name: string;
  summary: string;
};

export const JOURNEY_TEMPLATES: JourneyTemplate[] = [
  { id: "tpl-a1", type_id: "A1", name: "Conversational AI Chatbot", summary: "Start here for a chat assistant that talks with users over several turns." },
  { id: "tpl-a2", type_id: "A2", name: "Policy & Knowledge Q&A", summary: "Start here when answers must come from a document set, such as policies or SOPs." },
  { id: "tpl-a3", type_id: "A3", name: "AI Powered Recruitment", summary: "Start here for one agent that uses tools to finish a task, such as screening or booking." },
  { id: "tpl-a4", type_id: "A4", name: "Solace Agent Mesh", summary: "Start here when several agents hand work to each other to finish a task." },
  { id: "tpl-a5", type_id: "A5", name: "AI Workflow Automation", summary: "Start here for a fixed sequence of steps where some steps call AI." },
  { id: "tpl-a6", type_id: "A6", name: "Cross Sell Co-pilot", summary: "Start here for an in-app assistant that suggests the next action for a person to accept." },
  { id: "tpl-a7", type_id: "A7", name: "Document Data Extractor", summary: "Start here when the job is to pull fields out of forms, invoices, or identity documents." },
  { id: "tpl-a8", type_id: "A8", name: "Safety Vision Monitor", summary: "Start here for an application whose main input is images or video." },
  { id: "tpl-a9", type_id: "A9", name: "Voice Call Assistant", summary: "Start here for a voice bot or other application whose main input or output is speech." },
  { id: "tpl-b10", type_id: "B10", name: "Inference Engine", summary: "Start here to test the serving software that runs a model." },
  { id: "tpl-b11", type_id: "B11", name: "Foundation Model Choice", summary: "Start here when comparing model families or sizes on the same serving setup." },
  { id: "tpl-b12", type_id: "B12", name: "Cloud AI Service", summary: "Start here for a vendor-hosted model API." },
  { id: "tpl-b13", type_id: "B13", name: "Fine-tuned Model", summary: "Start here to test your own trained model against its base model." },
  { id: "tpl-b14", type_id: "B14", name: "Compressed Model", summary: "Start here to test a lower-precision copy of a model." },
  { id: "tpl-b15", type_id: "B15", name: "Prompt Version", summary: "Start here when only the instruction text or template changes." },
  { id: "tpl-b16", type_id: "B16", name: "Retrieval & Search", summary: "Start here for embeddings and search that return documents without generating the answer." },
  { id: "tpl-b17", type_id: "B17", name: "Sovereign Model Gateway", summary: "Start here for a gateway that routes each request to a model or provider." },
  { id: "tpl-b18", type_id: "B18", name: "Safety Guardrail", summary: "Start here for a filter that blocks or masks harmful or private content." },
  { id: "tpl-b19", type_id: "B19", name: "Agent Tool Integration", summary: "Start here for an API or MCP tool that agents call." },
  { id: "tpl-c20", type_id: "C20", name: "Fraud Scoring Model", summary: "Start here for a model that scores or classifies one case at a time." },
  { id: "tpl-c21", type_id: "C21", name: "Product Recommender", summary: "Start here for a model that returns a ranked list of items." },
  { id: "tpl-c22", type_id: "C22", name: "Demand Forecast", summary: "Start here for a model that predicts values over future periods." },
  { id: "tpl-d23", type_id: "D23", name: "GPU Hardware Choice", summary: "Start here when the same model and engine run on different hardware." },
  { id: "tpl-d24", type_id: "D24", name: "Capacity Plan", summary: "Start here to test how many servers are needed for a traffic level." },
  { id: "tpl-d25", type_id: "D25", name: "Deployment Option", summary: "Start here when comparing where the same AI system is hosted." },
  { id: "tpl-d26", type_id: "D26", name: "Runtime Configuration", summary: "Start here when only serving settings change, such as caching or batch size." },
  { id: "tpl-e27", type_id: "E27", name: "AI Review Team", summary: "Start here to test how well people catch wrong or unsafe AI output." },
];
