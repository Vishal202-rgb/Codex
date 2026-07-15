/**
 * humanInput.js — Human Input Node
 *
 * - Dashboard/WebSocket input
 * - CLI fallback
 * - Timeout protection
 */

import * as readline from "readline";

function askUserCLI(question) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error("Dashboard input timeout")), ms)
    ),
  ]);
}

export async function humanInputNode(state) {
  console.log("\n" + "═".repeat(60));
  console.log("  👤 YOUR INPUT NEEDED");
  console.log("═".repeat(60));

  const questions = Array.isArray(state.pmQuestions)
    ? state.pmQuestions
    : [];

  if (questions.length === 0) {
    console.log("  No questions to answer. Moving on...");
    return {};
  }

  console.log("\n  Please answer the PM Agent's questions:\n");
  questions.forEach((q, i) => {
    console.log(`  ${i + 1}. ${q}`);
  });
  console.log("");

  let answer = "";

  try {
    const { inputBridges } = await import("../services/graphRunner.js");

    const projectId =
      state.projectId ||
      state.threadId ||
      state.configurable?.thread_id;

    console.log("  🔍 projectId:", projectId);
    console.log(
      "  🔍 available bridges:",
      inputBridges ? [...inputBridges.keys()] : []
    );

    const bridge = projectId ? inputBridges?.get(projectId) : null;

    if (bridge) {
      console.log("  ⏳ Waiting for dashboard input (60s timeout)...");

      const response = await withTimeout(
        bridge.waitForInput("pm_clarification", { questions }),
        60000
      );

      answer =
        typeof response === "string"
          ? response
          : response?.answer ??
            response?.text ??
            JSON.stringify(response);

      console.log("  ✅ Got dashboard input!");
    } else {
      console.log("  ⚠️ No bridge found. Falling back to CLI.");
      answer = await askUserCLI("Your answers: ");
    }
  } catch (err) {
    console.log(`  ⚠️ ${err.message}`);
    console.log("  Falling back to CLI input.");
    answer = await askUserCLI("Your answers: ");
  }

  console.log("\n  ✅ Got it! Sending your answers to the PM Agent...\n");

  return {
    pmConversation: [
      {
        role: "user",
        answers: answer,
      },
    ],
    pmStatus: "idle",
  };
}