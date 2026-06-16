#!/usr/bin/env node
import { spawn } from "child_process";
import { readFileSync, existsSync, readdirSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const SPRING_FW_ROOT = "/home/b/spring-repos/spring-framework";

const gradlew = existsSync(join(SPRING_FW_ROOT, "gradlew"))
  ? join(SPRING_FW_ROOT, "gradlew")
  : "gradle";

function gradleTask(task, project) {
  const args = [];
  if (project && project !== "spring") args.push(`:${project}:${task}`);
  else args.push(task);
  return new Promise((resolve) => {
    const proc = spawn(gradlew, args, {
      cwd: SPRING_FW_ROOT,
      stdio: ["pipe", "pipe", "pipe"],
      shell: true,
    });
    let stdout = "";
    let stderr = "";
    proc.stdout.on("data", (d) => (stdout += d.toString()));
    proc.stderr.on("data", (d) => (stderr += d.toString()));
    proc.on("close", (code) => resolve({ code, stdout, stderr }));
  });
}

function getModuleList() {
  return [
    "spring-aop", "spring-aspects", "spring-beans", "spring-context",
    "spring-context-indexer", "spring-context-support", "spring-core",
    "spring-core-test", "spring-expression", "spring-instrument",
    "spring-jdbc", "spring-jms", "spring-messaging", "spring-orm",
    "spring-oxm", "spring-r2dbc", "spring-test", "spring-tx",
    "spring-web", "spring-webflux", "spring-webmvc", "spring-websocket",
    "framework-api", "framework-bom", "framework-docs", "framework-platform",
    "integration-tests",
  ];
}

const tools = [
  {
    name: "get_project_info",
    description: "Get Spring Framework version, Java/Kotlin versions, and module count",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "list_modules",
    description: "List all Spring Framework modules, optionally filtered by prefix (e.g. spring-core, spring-web)",
    inputSchema: {
      type: "object",
      properties: {
        filter: {
          type: "string",
          description: "Module name prefix filter (e.g. 'spring-core', 'spring-web')",
        },
      },
    },
  },
  {
    name: "find_module",
    description: "Find which Spring Framework module(s) contain a given Java class name",
    inputSchema: {
      type: "object",
      properties: {
        className: { type: "string", description: "Partial or full class name to search for (e.g. 'AbstractApplicationContext', 'RestTemplate')" },
      },
      required: ["className"],
    },
  },
  {
    name: "run_tests",
    description: "Run tests for a module (omit project for all tests)",
    inputSchema: {
      type: "object",
      properties: {
        project: { type: "string", description: "Module name (e.g. 'spring-core', 'spring-webmvc')" },
        testFilter: { type: "string", description: "Optional test name pattern (e.g. '*.ApplicationContext*')" },
      },
    },
  },
  {
    name: "run_build",
    description: "Compile a module (omit project for entire framework build)",
    inputSchema: {
      type: "object",
      properties: {
        project: { type: "string", description: "Module name (e.g. 'spring-core')" },
        fullBuild: { type: "boolean", description: "Run full build instead of just compileJava" },
      },
    },
  },
  {
    name: "run_gradle",
    description: "Run an arbitrary Gradle task on a module or the root project",
    inputSchema: {
      type: "object",
      properties: {
        task: { type: "string", description: "Gradle task name (e.g. 'build', 'compileJava', 'check', 'javadoc')" },
        project: { type: "string", description: "Module name (omit for root project)" },
      },
      required: ["task"],
    },
  },
  {
    name: "search_sources",
    description: "Search Java source files for a pattern across the framework",
    inputSchema: {
      type: "object",
      properties: {
        pattern: { type: "string", description: "Search term or regex pattern" },
        module: { type: "string", description: "Optional: restrict search to a specific module (e.g. 'spring-core')" },
        maxResults: { type: "number", description: "Maximum results to return (default 30)" },
      },
      required: ["pattern"],
    },
  },
  {
    name: "read_module_build",
    description: "Read a module's build file (e.g. spring-core.gradle) to see its dependencies",
    inputSchema: {
      type: "object",
      properties: {
        module: { type: "string", description: "Module name (e.g. 'spring-core', 'spring-webmvc')" },
      },
      required: ["module"],
    },
  },
];

function jsonrpc(id, result) {
  return JSON.stringify({ jsonrpc: "2.0", id, result }) + "\n";
}

function jsonrpcError(id, code, message) {
  return JSON.stringify({ jsonrpc: "2.0", id, error: { code, message } }) + "\n";
}

const handlers = {
  "initialize": async (params, id) => ({
    protocolVersion: "2024-11-05",
    capabilities: { tools: {} },
    serverInfo: { name: "spring-framework-mcp", version: "1.0.0" },
  }),
  "tools/list": async (params, id) => ({ tools }),
  "tools/call": async (params, id) => {
    const { name, arguments: args } = params;
    try {
      switch (name) {
        case "get_project_info": {
          const props = {};
          const propsPath = join(SPRING_FW_ROOT, "gradle.properties");
          if (existsSync(propsPath)) {
            for (const line of readFileSync(propsPath, "utf-8").split("\n")) {
              const m = line.match(/^(\w+)=(.+)/);
              if (m) props[m[1]] = m[2];
            }
          }
          return {
            content: [{
              type: "text",
              text: JSON.stringify({
                version: props.version || "unknown",
                kotlinVersion: props.kotlinVersion || "unknown",
                byteBuddyVersion: props.byteBuddyVersion || "unknown",
                totalModules: getModuleList().length,
                modules: getModuleList(),
              }, null, 2),
            }],
          };
        }
        case "list_modules": {
          let modules = getModuleList();
          if (args?.filter) {
            modules = modules.filter((m) => m.startsWith(args.filter));
          }
          return {
            content: [{
              type: "text",
              text: modules.join("\n"),
            }],
          };
        }
        case "find_module": {
          const { className } = args;
          const { execSync } = await import("child_process");
          try {
            const modules = getModuleList();
            const results = [];
            for (const mod of modules) {
              const srcDir = join(SPRING_FW_ROOT, mod, "src", "main", "java");
              if (!existsSync(srcDir)) continue;
              const result = execSync(
                `find "${srcDir}" -name "*.java" | xargs grep -l "${className}" 2>/dev/null | head -10`,
                { encoding: "utf-8", maxBuffer: 1024 * 1024 }
              );
              for (const f of result.trim().split("\n").filter(Boolean)) {
                results.push(`${mod}  ${f.replace(SPRING_FW_ROOT + "/", "")}`);
              }
            }
            return {
              content: [{
                type: "text",
                text: results.length > 0 ? results.join("\n") : "No matches found",
              }],
            };
          } catch {
            return { content: [{ type: "text", text: "No matches found" }] };
          }
        }
        case "run_tests": {
          const { project, testFilter } = args;
          const task = testFilter ? `test --tests "${testFilter}"` : "test";
          const result = await gradleTask(task, project);
          const output = result.stdout.slice(-5000) + result.stderr.slice(-2000);
          return {
            content: [{
              type: "text",
              text: `Exit code: ${result.code}\n\n${output}`,
            }],
            isError: result.code !== 0,
          };
        }
        case "run_build": {
          const { project, fullBuild } = args;
          const task = fullBuild ? "build" : "compileJava";
          const result = await gradleTask(task, project);
          const output = result.stdout.slice(-3000) + result.stderr.slice(-2000);
          return {
            content: [{ type: "text", text: `Exit code: ${result.code}\n\n${output}` }],
            isError: result.code !== 0,
          };
        }
        case "run_gradle": {
          const result = await gradleTask(args.task, args.project);
          const output = result.stdout.slice(-5000) + result.stderr.slice(-2000);
          return {
            content: [{ type: "text", text: `Exit code: ${result.code}\n\n${output}` }],
            isError: result.code !== 0,
          };
        }
        case "search_sources": {
          const { pattern, module, maxResults } = args;
          const { execSync } = await import("child_process");
          try {
            const limit = maxResults || 30;
            let searchDirs;
            if (module) {
              searchDirs = `"${join(SPRING_FW_ROOT, module, "src", "main", "java")}"`;
            } else {
              const modules = getModuleList();
              searchDirs = modules
                .map((m) => `"${join(SPRING_FW_ROOT, m, "src", "main", "java")}"`)
                .join(" ");
            }
            const result = execSync(
              `find ${searchDirs} -name "*.java" -path "*/src/main/java/*" 2>/dev/null | xargs grep -l "${pattern}" 2>/dev/null | head -${limit}`,
              { encoding: "utf-8", maxBuffer: 1024 * 1024 }
            );
            const files = result.trim().split("\n").filter(Boolean).map((f) =>
              f.replace(SPRING_FW_ROOT + "/", "")
            );
            return {
              content: [{
                type: "text",
                text: files.length > 0 ? files.join("\n") : "No matches found",
              }],
            };
          } catch {
            return { content: [{ type: "text", text: "No matches found" }] };
          }
        }
        case "read_module_build": {
          const { module: mod } = args;
          const buildFile = join(SPRING_FW_ROOT, mod, `${mod}.gradle`);
          if (!existsSync(buildFile)) {
            return { content: [{ type: "text", text: `Build file not found for module: ${mod}` }], isError: true };
          }
          const content = readFileSync(buildFile, "utf-8");
          return {
            content: [{ type: "text", text: content }],
          };
        }
        default:
          return { content: [{ type: "text", text: `Unknown tool: ${name}` }], isError: true };
      }
    } catch (e) {
      return { content: [{ type: "text", text: `Error: ${e.message}` }], isError: true };
    }
  },
};

let buffer = "";
let msgId = 0;

process.stdin.on("data", (chunk) => {
  buffer += chunk.toString();
  const parts = buffer.split("\n");
  buffer = parts.pop() || "";
  for (const line of parts) {
    if (!line.trim()) continue;
    try {
      const msg = JSON.parse(line);
      const id = msg.id ?? msgId++;
      const handler = handlers[msg.method];
      if (!handler) {
        process.stdout.write(jsonrpcError(id, -32601, `Method not found: ${msg.method}`));
        continue;
      }
      Promise.resolve(handler(msg.params, id)).then((result) => {
        process.stdout.write(jsonrpc(id, result));
      }).catch((err) => {
        process.stdout.write(jsonrpcError(id, -32603, err.message));
      });
    } catch (e) {
      // skip unparseable lines (could be partial)
    }
  }
});
