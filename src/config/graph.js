import { StateGraph, START, END, MemorySaver } from "@langchain/langgraph";
import { AgentState } from "./state.js";
import { pmAgentNode } from "../agents/pmAgent.js";
import { humanInputNode } from "../nodes/humanInput.js";
import {
  architectStep1Node, architectStep2Node, architectStep3Node,
  architectStep4Node, architectStep5Node,
} from "../agents/architectAgent.js";
import { blueprintValidatorNode, blueprintValidatorRouter } from "../agents/blueprintValidator.js";
import { plannerAgentNode } from "../agents/plannerAgent.js";
import { setupSandboxNode } from "../nodes/setupSandbox.js";
import { sandboxHealthCheckNode, sandboxHealthRouter } from "../nodes/sandboxHealthCheck.js";
import { humanEscalationNode, humanEscalationRouter } from "../nodes/humanEscalation.js";
import { selectNextTaskNode, selectNextTaskRouter } from "../nodes/selectNextTask.js";
import { contextBuilderNode } from "../nodes/contextBuilder.js";
import { coderAgentNode } from "../agents/coderAgent.js";
import { reviewerAgentNode, reviewerRouter } from "../agents/reviewerAgent.js";
import { executorAgentNode, executorRouter } from "../agents/executorAgent.js";

export function buildGraph(options = {}) {
  const { checkpointer } = options;
  const graph = new StateGraph(AgentState);

  // Phase 1
  graph.addNode("pmAgent", pmAgentNode);
  graph.addNode("humanInput", humanInputNode);

  // Phase 2
  graph.addNode("architectStep1", architectStep1Node);
  graph.addNode("architectStep2", architectStep2Node);
  graph.addNode("architectStep3", architectStep3Node);
  graph.addNode("architectStep4", architectStep4Node);
  graph.addNode("architectStep5", architectStep5Node);
  graph.addNode("blueprintValidator", blueprintValidatorNode);

  // Phase 3
  graph.addNode("plannerAgent", plannerAgentNode);
  graph.addNode("setupSandbox", setupSandboxNode);
  graph.addNode("sandboxHealthCheck", sandboxHealthCheckNode);
  graph.addNode("humanEscalation", humanEscalationNode);

  // Phase 4
  graph.addNode("selectNextTask", selectNextTaskNode);
  graph.addNode("contextBuilder", contextBuilderNode);
  graph.addNode("coderAgent", coderAgentNode);
  graph.addNode("reviewerAgent", reviewerAgentNode);
  graph.addNode("executorAgent", executorAgentNode);

  // ─── EDGES: PM Agent ──────────────────────────────────────

  graph.addEdge(START, "pmAgent");

  graph.addConditionalEdges("pmAgent", (state) => {
    if (state.pmStatus === "needs_clarification") return "humanInput";
    if (state.pmStatus === "spec_ready") return "architectStep1";
    return END;
  });

  graph.addEdge("humanInput", "pmAgent");

  // ─── EDGES: Architect ─────────────────────────────────────

  graph.addEdge("architectStep1", "architectStep2");
  graph.addEdge("architectStep2", "architectStep3");
  graph.addEdge("architectStep3", "architectStep4");
  graph.addEdge("architectStep4", "architectStep5");
  graph.addEdge("architectStep5", "blueprintValidator");

  graph.addConditionalEdges("blueprintValidator", blueprintValidatorRouter, {
    __end__:        "plannerAgent",
    architectStep2: "architectStep2",
    architectStep3: "architectStep3",
    architectStep4: "architectStep4",
  });

  // ─── EDGES: Planner → Sandbox ─────────────────────────────

  graph.addEdge("plannerAgent", "setupSandbox");
  graph.addEdge("setupSandbox", "sandboxHealthCheck");

  graph.addConditionalEdges("sandboxHealthCheck", sandboxHealthRouter, {
    selectNextTask:  "selectNextTask",
    setupSandbox:    "setupSandbox",
    humanEscalation: "humanEscalation",
  });

  graph.addConditionalEdges("humanEscalation", humanEscalationRouter, {
    setupSandbox:   "setupSandbox",
    selectNextTask: "selectNextTask",
    __end__:        END,
  });

  // ─── EDGES: Phase 4 dev loop ──────────────────────────────

  graph.addConditionalEdges("selectNextTask", selectNextTaskRouter, {
    contextBuilder:    "contextBuilder",
    phaseVerification: END,
    presentToUser:     END,
  });

  graph.addEdge("contextBuilder", "coderAgent");

  graph.addEdge("coderAgent", "reviewerAgent");

  graph.addConditionalEdges("reviewerAgent", reviewerRouter, {
    executorAgent: "executorAgent",  // ← real node
    coderAgent:    "coderAgent",
    simplifyTask:  END,              // baad mein
  });

  graph.addConditionalEdges("executorAgent", executorRouter, {
    snapshotManager: END,            // baad mein
    debuggerAgent:   END,            // baad mein
  });

  // ─── COMPILE ──────────────────────────────────────────────

  const saver = checkpointer || new MemorySaver();
  const compiled = graph.compile({ checkpointer: saver });

  console.log("✅ Graph compiled (Phase 4: + executorAgent)");
  return compiled;
}

export async function createCheckpointer() {
  const redisUrl = process.env.REDIS_URL;
  if (redisUrl) {
    try {
      const { RedisSaver } = await import("@langchain/langgraph-checkpoint-redis");
      const saver = await RedisSaver.fromUrl(redisUrl);
      console.log("✅ Redis checkpointer connected");
      return saver;
    } catch (error) {
      console.warn(`⚠️ Redis failed: ${error.message}. Using in-memory.`);
    }
  } else {
    console.log("ℹ️  No REDIS_URL. Using in-memory checkpointer.");
  }
  return new MemorySaver();
}