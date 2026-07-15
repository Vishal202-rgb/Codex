/**
 * selectNextTask.js — Task Selector
 */

export function selectNextTaskNode(state) {
  console.log("\n🎯 [Select Next Task] Scanning task queue...\n");

  // Safe defaults
  const taskQueue = state.taskQueue || {};
  const taskStatuses = state.taskStatuses || {};
  const phases = taskQueue.phases || [];

  // Debug logs
  console.log("📋 taskQueue:");
  console.log(JSON.stringify(taskQueue, null, 2));

  console.log("📊 taskStatuses:");
  console.log(JSON.stringify(taskStatuses, null, 2));

  if (phases.length === 0) {
    console.log("⚠️ No phases found in task queue.");

    return {
      currentTask: null,
      currentPhase: "done",
    };
  }

  // Traverse phases in order
  for (const phase of phases) {
    const tasks = phase.tasks || [];

    console.log(
      `\n🔎 Checking Phase ${phase.phaseNumber}: ${phase.phaseName}`
    );

    // Find first pending task
    for (const task of tasks) {
      const status = taskStatuses[task.taskId];

      console.log(
        `   • ${task.taskId} -> ${status || "pending (default)"}`
      );

      if (!status || status === "pending") {
        console.log(
          `\n📌 Selected Task: ${task.taskId} (${task.title})`
        );

        if (Array.isArray(task.filesToCreate)) {
          task.filesToCreate.forEach((file) => {
            console.log(`   📄 ${file}`);
          });
        }

        return {
          currentTask: task,
          currentPhaseIndex: phase.phaseNumber - 1,

          // IMPORTANT: preserve previous statuses
          taskStatuses: {
            ...taskStatuses,
            [task.taskId]: "in_progress",
          },

          currentPhase: "dev_loop",
        };
      }
    }

    // Check if phase completed
    const allDone = tasks.every(
      (task) => taskStatuses[task.taskId] === "done"
    );

    const phaseVerified =
      taskStatuses[`phase-${phase.phaseNumber}-verified`] === "done";

    if (allDone && !phaseVerified) {
      console.log(
        `✅ Phase ${phase.phaseNumber} complete. Waiting for verification.`
      );

      return {
        currentTask: {
          taskId: `phase-${phase.phaseNumber}-verify`,
          title: `Verify Phase ${phase.phaseNumber}`,
          type: "phase_verification",
          phase,
        },

        currentPhase: "phase_verification",
      };
    }
  }

  console.log("\n🎉 All phases and tasks completed!");

  return {
    currentTask: null,
    currentPhase: "done",
  };
}

/**
 * Router
 */
export function selectNextTaskRouter(state) {
  switch (state.currentPhase) {
    case "done":
      return "presentToUser";

    case "phase_verification":
      return "phaseVerification";

    case "dev_loop":
      return "contextBuilder";

    default:
      return state.currentTask ? "contextBuilder" : "presentToUser";
  }
}