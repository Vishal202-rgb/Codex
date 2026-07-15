// /**
//  * redisDocker.js — Auto-Start Redis in Docker
//  * 
//  * FIRST PRINCIPLES:
//  * Redis stores our LangGraph checkpoints. Without it, a crash
//  * means starting over. With it, we resume from the last saved node.
//  * 
//  * Instead of installing Redis globally (pollutes your system),
//  * we run it in Docker (isolated, easy to remove).
//  * 
//  * VOLUME: aidev-redis-data
//  * Data persists even if the container is destroyed.
//  * Only `docker volume rm aidev-redis-data` deletes checkpoints.
//  * 
//  * AUTO-START LOGIC:
//  * 1. Container running? → use it
//  * 2. Container stopped? → restart it
//  * 3. Container doesn't exist? → create with volume
//  * 4. Wait for PONG → confirm ready
//  */

// import { execSync } from "child_process";

// const CONTAINER_NAME = "aidev-redis";
// const VOLUME_NAME = "aidev-redis-data";

// /**
//  * Ensure Redis is running in Docker.
//  * Returns true if Redis is ready, false if failed.
//  */
// export function ensureRedis(redisUrl) {
//   // Extract port from URL (default 6379)
//   const portMatch = redisUrl?.match(/:(\d+)/);
//   const port = portMatch ? portMatch[1] : "6379";

//   // Check if Docker is available
//   try {
//     execSync("docker info", { stdio: "pipe", timeout: 5000 });
//   } catch (e) {
//     console.warn("⚠️ Docker not available. Redis cannot start.");
//     return false;
//   }

//   // Check if container is already running
//   try {
//     const status = execSync(
//       `docker inspect -f '{{.State.Running}}' ${CONTAINER_NAME} 2>/dev/null`,
//       { encoding: "utf-8", stdio: "pipe" }
//     ).trim();

//     if (status === "true") {
//       if (waitForPong()) {
//         console.log("✅ Redis already running (Docker)");
//         return true;
//       }
//     }
//   } catch (e) {
//     // Container doesn't exist yet
//   }

//   // Try to restart stopped container
//   try {
//     execSync(`docker start ${CONTAINER_NAME}`, { stdio: "pipe", timeout: 10000 });
//     if (waitForPong()) {
//       console.log("✅ Redis container restarted (Docker)");
//       return true;
//     }
//   } catch (e) {
//     // Container doesn't exist — create it
//   }

//   // Create new container with persistent volume
//   try {
//     console.log("🚀 Starting Redis in Docker...");
//     execSync(
//       `docker run -d --name ${CONTAINER_NAME} -p ${port}:6379 -v ${VOLUME_NAME}:/data redis/redis-stack-server:latest`,
//       { stdio: "pipe", timeout: 60000 }
//     );

//     if (waitForPong()) {
//       console.log("✅ Redis started (Docker, persistent volume)");
//       return true;
//     }

//     console.warn("⚠️ Redis container started but not responding");
//     return false;
//   } catch (error) {
//     console.warn(`⚠️ Failed to start Redis: ${error.message}`);
//     return false;
//   }
// }

// /**
//  * Wait for Redis to respond with PONG (max 5 seconds)
//  */
// function waitForPong() {
//   for (let i = 0; i < 10; i++) {
//     try {
//       const result = execSync(
//         `docker exec ${CONTAINER_NAME} redis-cli ping`,
//         { encoding: "utf-8", stdio: "pipe", timeout: 3000 }
//       ).trim();
//       if (result === "PONG") return true;
//     } catch (e) { /* not ready yet */ }

//     execSync("sleep 0.5");
//   }
//   return false;
// }

/**
 * redisDocker.js — Auto-Start Redis in Docker
 *
 * FIRST PRINCIPLES:
 * Redis stores our LangGraph checkpoints. Without it, a crash
 * means starting over. With it, we resume from the last saved node.
 *
 * Instead of installing Redis globally (pollutes your system),
 * we run it in Docker (isolated, easy to remove).
 *
 * VOLUME: aidev-redis-data
 * Data persists even if the container is destroyed.
 * Only `docker volume rm aidev-redis-data` deletes checkpoints.
 *
 * AUTO-START LOGIC:
 * 1. Container running?       → use it
 * 2. Container stopped?       → restart it
 * 3. Container doesn't exist? → create with volume
 * 4. Wait for PONG            → confirm ready
 */

import { execSync } from "child_process";

const CONTAINER_NAME = "aidev-redis";
const VOLUME_NAME    = "aidev-redis-data";

/**
 * Ensure Redis is running in Docker.
 * Returns true if Redis is ready, false if failed.
 */
export async function ensureRedis(redisUrl) {
  // Extract port from URL (default 6379)
  const portMatch = redisUrl?.match(/:(\d+)/);
  const port = portMatch ? portMatch[1] : "6379";

  // ── Step 1: Docker available? ──
  try {
    execSync("docker info", { stdio: "pipe", timeout: 5000 });
  } catch (e) {
    console.warn("⚠️ Docker not available. Redis cannot auto-start.");
    return false;
  }

  // ── Step 2: Container already running? ──
  try {
    const status = execSync(
      `docker inspect -f "{{.State.Running}}" ${CONTAINER_NAME}`,
      { encoding: "utf-8", stdio: "pipe" }
    ).trim();

    if (status === "true") {
      if (await waitForPong()) {
        console.log("✅ Redis already running (Docker)");
        return true;
      }
      // Running but not responding — restart it
      console.warn("⚠️ Redis container running but not responding — restarting...");
      execSync(`docker restart ${CONTAINER_NAME}`, { stdio: "pipe", timeout: 15000 });
      if (await waitForPong()) {
        console.log("✅ Redis restarted successfully");
        return true;
      }
      console.warn("⚠️ Redis still not responding after restart");
      return false;
    }

    // ── Step 3: Container exists but stopped → restart ──
    if (status === "false") {
      console.log("🔁 Redis container stopped — restarting...");
      execSync(`docker start ${CONTAINER_NAME}`, { stdio: "pipe", timeout: 10000 });
      if (await waitForPong()) {
        console.log("✅ Redis container restarted (Docker)");
        return true;
      }
      console.warn("⚠️ Redis started but not responding");
      return false;
    }
  } catch (e) {
    // inspect failed = container doesn't exist yet → fall through to create
  }

  // ── Step 4: Container doesn't exist → create with persistent volume ──
  try {
    console.log("🚀 Starting Redis in Docker...");
    execSync(
      `docker run -d --name ${CONTAINER_NAME} -p ${port}:6379 -v ${VOLUME_NAME}:/data redis/redis-stack-server:latest`,
      { stdio: "pipe", timeout: 60000 }
    );

    if (await waitForPong()) {
      console.log("✅ Redis started (Docker, persistent volume)");
      return true;
    }

    console.warn("⚠️ Redis container started but not responding to PING");
    return false;
  } catch (error) {
    // Handle race condition: container was created between our inspect and run
    if (error.message?.includes("already in use")) {
      console.warn("⚠️ Container name conflict — attempting recovery...");
      try {
        execSync(`docker start ${CONTAINER_NAME}`, { stdio: "pipe", timeout: 10000 });
        if (await waitForPong()) {
          console.log("✅ Redis recovered from conflict");
          return true;
        }
      } catch (e2) {
        console.warn(`⚠️ Recovery failed: ${e2.message}`);
      }
    }
    console.warn(`⚠️ Failed to start Redis: ${error.message}`);
    return false;
  }
}

/**
 * Wait for Redis to respond with PONG.
 * Max ~5 seconds (10 attempts × 500ms).
 *
 * FIX: was using execSync("sleep 0.5") which crashes on Windows.
 *      Now uses a proper async setTimeout.
 */
async function waitForPong(attempts = 10, intervalMs = 500) {
  for (let i = 0; i < attempts; i++) {
    try {
      const result = execSync(
        `docker exec ${CONTAINER_NAME} redis-cli ping`,
        { encoding: "utf-8", stdio: "pipe", timeout: 3000 }
      ).trim();

      if (result === "PONG") return true;
    } catch (e) {
      // Not ready yet — wait and retry
    }

    await new Promise(r => setTimeout(r, intervalMs));
  }
  return false;
}