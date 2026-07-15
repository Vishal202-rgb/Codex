// /**
//  * sandboxHealthCheck.js — LangGraph Node ⭐ V2 NEW
//  * 
//  * Runs health checks on the sandbox.
//  * If healthy → proceed to dev loop (selectNextTask in Phase 4).
//  * If unhealthy → retry setup (max 2) → human escalation.
//  * 
//  * Zero LLM calls — pure verification logic.
//  */

// import { healthCheck, getSandboxPath } from "../utils/sandboxManager.js";

// const MAX_RETRIES = 2;

// export async function sandboxHealthCheckNode(state) {
//   console.log("\n🏥 [Sandbox Health Check] Verifying workspace...\n");

//   const { sandboxId } = state;

//   if (!sandboxId) {
//     console.log("   ❌ No sandbox ID found");
//     return {
//       sandboxHealthy: false,
//       error: "No sandbox ID — setup may have failed",
//     };
//   }

//   const result = await healthCheck(sandboxId);

//   if (result.healthy) {
//     console.log("   ✅ All health checks passed!");
//     console.log(`   📂 Sandbox path: ${result.sandboxPath}`);
//     return {
//       sandboxHealthy: true,
//     };
//   }

//   // Health check failed
//   console.log("   ❌ Health check failures:");
//   result.failures.forEach(f => console.log(`   • ${f}`));

//   return {
//     sandboxHealthy: false,
//     error: `Sandbox unhealthy: ${result.failures.join("; ")}`,
//   };
// }

// /**
//  * Router for sandbox health check
//  * Returns: "__end__" (healthy/done) | "setupSandbox" (retry) | "humanEscalation" (give up)
//  */
// export function sandboxHealthRouter(state) {
//   if (state.sandboxHealthy) {
//     return "__end__"; // Phase 3 ends. Phase 4 will route to selectNextTask.
//   }

//   // For now, if unhealthy, just end with error.
//   // In Phase 5 we'll add humanEscalation node.
//   console.log("   ⚠️ Sandbox unhealthy — ending with error. Fix manually and retry.");
//   return "__end__";
// }

/**
 * sandboxHealthCheck.js — LangGraph Node ⭐ V2 NEW
 *
 * Runs health checks on the sandbox.
 * If healthy → proceed to dev loop (selectNextTask in Phase 4).
 * If unhealthy → retry setup (max 2) → human escalation.
 *
 * Zero LLM calls — pure verification logic.
 */

/**
 * sandboxHealthCheck.js — LangGraph Node ⭐ V2 NEW
 *
 * Runs health checks on the sandbox.
 * If healthy → proceed to dev loop (selectNextTask in Phase 4).
 * If unhealthy → retry setup (max 2) → human escalation.
 *
 * Zero LLM calls — pure verification logic.
 */

import { healthCheck } from "../utils/sandboxManager.js";

const MAX_RETRIES = 2;

export async function sandboxHealthCheckNode(state) {
  console.log("\n🏥 [Sandbox Health Check] Verifying workspace...\n");

  const { sandboxId } = state;

  if (!sandboxId) {
    console.log("   ❌ No sandbox ID found");
    return {
      sandboxHealthy: false,
      healthRetryCount: (state.healthRetryCount || 0),
      error: "No sandbox ID — setup may have failed",
    };
  }

  const result = await healthCheck(sandboxId);

  if (result.healthy) {
    console.log("   ✅ [Health Check] Sandbox is healthy (local mode)");
    console.log("   ✅ All health checks passed!");
    console.log(`   📂 Sandbox path: ${result.sandboxPath}`);
    return {
      sandboxHealthy: true,
      healthRetryCount: 0,
      error: null,
    };
  }

  // Health check failed
  const currentRetry = state.healthRetryCount || 0;
  console.log("   ❌ Health check failures:");
  result.failures.forEach(f => console.log(`   • ${f}`));
  console.log(`   🔁 Retry attempt: ${currentRetry + 1} / ${MAX_RETRIES}`);

  return {
    sandboxHealthy: false,
    healthRetryCount: currentRetry + 1,
    error: `Sandbox unhealthy: ${result.failures.join("; ")}`,
  };
}

/**
 * Router for sandbox health check
 * Returns:
 *   "selectNextTask"   → healthy, pipeline continues (Phase 4)
 *   "setupSandbox"     → retry sandbox creation (max MAX_RETRIES times)
 *   "humanEscalation"  → retries exhausted, needs manual intervention
 */
export function sandboxHealthRouter(state) {
  if (state.sandboxHealthy) {
    console.log("   ✅ Sandbox healthy — proceeding.");
    return "selectNextTask"; // ← Phase 4 node
  }

  const retries = state.healthRetryCount || 0;

  if (retries <= MAX_RETRIES) {
    console.log(`   🔁 Retrying sandbox setup... (attempt ${retries}/${MAX_RETRIES})`);
    return "setupSandbox";
  }

  console.log("   🚨 Max retries reached — escalating to human.");
  return "humanEscalation";
}