// /**
//  * humanEscalation.js — Human Escalation
//  * 
//  * Last resort when the Debugger can't fix the issue.
//  * Presents the problem and lets the user decide: guide, skip, or simplify.
//  */

// import readline from "readline";

// export async function humanEscalationNode(state) {
//   console.log("\n🆘 [Human Escalation] Need your help!\n");
//   console.log("═".repeat(50));
//   console.log(`Task: ${state.currentTask?.title || "Unknown"}`);
//   console.log(`Error: ${state.executionResult?.errors || "Unknown error"}`);
//   console.log("═".repeat(50));
//   console.log("\nOptions:");
//   console.log("  1. Provide guidance (type your fix suggestion)");
//   console.log("  2. Skip this task (move to next)");
//   console.log("  3. Simplify this feature");
//   console.log("");

//   const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

//   const answer = await new Promise((resolve) => {
//     rl.question("Your choice (1/2/3): ", (ans) => {
//       rl.close();
//       resolve(ans.trim());
//     });
//   });

//   if (answer === "2") {
//     console.log("   ⏭️ Skipping task");
//     return {
//       taskStatuses: { [state.currentTask?.taskId]: "done" },
//       currentTask: null,
//       reviewResult: { verdict: "", issues: [], reviewCycle: 0 },
//       debugState: { tier: 1, attempts: 0, maxAttempts: 3, rollbackAttempted: false },
//     };
//   }

//   if (answer === "3") {
//     console.log("   ✂️ Will simplify task");
//     return {}; // Route to simplifyTask
//   }

//   // Option 1: Get guidance
//   const guidanceRl = readline.createInterface({ input: process.stdin, output: process.stdout });
//   const guidance = await new Promise((resolve) => {
//     guidanceRl.question("Your guidance: ", (ans) => {
//       guidanceRl.close();
//       resolve(ans.trim());
//     });
//   });

//   console.log("   📝 Guidance received, sending back to Coder");

//   return {
//     reviewResult: {
//       verdict: "rejected",
//       issues: [`HUMAN GUIDANCE: ${guidance}`],
//       reviewCycle: 0,
//     },
//     debugState: { tier: 1, attempts: 0, maxAttempts: 3, rollbackAttempted: false },
//   };
// }

// /**
//  * Router: skip → selectNextTask, simplify → simplifyTask, guidance → coderAgent
//  */
// export function humanEscalationRouter(state) {
//   // If task was skipped (marked done)
//   if (state.taskStatuses?.[state.currentTask?.taskId] === "done" || !state.currentTask) {
//     return "selectNextTask";
//   }
//   // If review has human guidance
//   if (state.reviewResult?.issues?.some(i => i.startsWith("HUMAN GUIDANCE"))) {
//     return "coderAgent";
//   }
//   return "simplifyTask";
// }

/**
 * humanEscalation.js — Human Escalation
 *
 * Two scenarios handled:
 *   1. SANDBOX FAILURE — called from sandboxHealthRouter when retries exhausted
 *   2. DEBUG FAILURE   — called from debugger when Coder can't fix the issue
 *
 * Presents the problem and lets the user decide: guide, skip, or simplify.
 */

import readline from "readline";

/**
 * Single reusable prompt helper — avoids double readline instance bug
 */
async function prompt(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(question, (ans) => {
      rl.close();
      resolve(ans.trim());
    });
  });
}

export async function humanEscalationNode(state) {
  console.log("\n🆘 [Human Escalation] Need your help!\n");
  console.log("═".repeat(50));

  // ── Scenario 1: Sandbox failure (no task running yet) ──
  const isSandboxFailure = !state.currentTask && state.error;

  if (isSandboxFailure) {
    console.log("📦 Stage:  Sandbox Setup");
    console.log(`❌ Error:  ${state.error}`);
    console.log("═".repeat(50));
    console.log("\nOptions:");
    console.log("  1. Retry sandbox setup from scratch");
    console.log("  2. Abort pipeline");
    console.log("");

    const answer = await prompt("Your choice (1/2): ");

    if (answer === "1") {
      console.log("   🔁 Retrying sandbox setup...");
      return {
        sandboxId: null,
        sandboxHealthy: false,
        healthRetryCount: 0, // reset so router allows fresh retries
        error: null,
      };
    }

    // answer === "2" or anything else → abort
    console.log("   🛑 Aborting pipeline.");
    return {
      sandboxHealthy: false,
      aborted: true,
      error: "Aborted by user after sandbox failure",
    };
  }

  // ── Scenario 2: Task/debug failure ──
  console.log(`📋 Task:   ${state.currentTask?.title || "Unknown"}`);
  console.log(`❌ Error:  ${state.executionResult?.errors || state.error || "Unknown error"}`);
  console.log("═".repeat(50));
  console.log("\nOptions:");
  console.log("  1. Provide guidance (type your fix suggestion)");
  console.log("  2. Skip this task (move to next)");
  console.log("  3. Simplify this feature");
  console.log("");

  const answer = await prompt("Your choice (1/2/3): ");

  if (answer === "2") {
    console.log("   ⏭️  Skipping task");
    return {
      taskStatuses: { ...(state.taskStatuses || {}), [state.currentTask?.taskId]: "skipped" },
      currentTask: null,
      reviewResult: { verdict: "", issues: [], reviewCycle: 0 },
      debugState: { tier: 1, attempts: 0, maxAttempts: 3, rollbackAttempted: false },
      error: null,
    };
  }

  if (answer === "3") {
    console.log("   ✂️  Simplifying task...");
    return {
      error: null,
    };
  }

  // Option 1: guidance
  const guidance = await prompt("Your guidance: ");
  console.log("   📝 Guidance received — sending back to Coder");

  return {
    reviewResult: {
      verdict: "rejected",
      issues: [`HUMAN GUIDANCE: ${guidance}`],
      reviewCycle: 0,
    },
    debugState: { tier: 1, attempts: 0, maxAttempts: 3, rollbackAttempted: false },
    error: null,
  };
}

/**
 * Router
 *
 * sandbox failure path:
 *   retry     → "setupSandbox"
 *   aborted   → "__end__"
 *
 * task/debug failure path:
 *   skipped   → "selectNextTask"
 *   guidance  → "coderAgent"
 *   simplify  → "simplifyTask"
 */
export function humanEscalationRouter(state) {
  // Pipeline aborted by user
  if (state.aborted) {
    console.log("   🛑 Pipeline aborted.");
    return "__end__";
  }

  // Sandbox retry requested (healthRetryCount was reset to 0)
  if (!state.sandboxHealthy && state.sandboxId === null) {
    return "setupSandbox";
  }

  // Task was skipped
  if (!state.currentTask) {
    return "selectNextTask";
  }

  // Human provided guidance → back to Coder
  if (state.reviewResult?.issues?.some(i => i.startsWith("HUMAN GUIDANCE"))) {
    return "coderAgent";
  }

  // Simplify
  return "simplifyTask";
}