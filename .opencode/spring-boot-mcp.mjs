#!/usr/bin/env node
import { spawn } from "child_process";
import { readFileSync, existsSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = join(__dirname, "..");

const gradlew = existsSync(join(PROJECT_ROOT, "gradlew"))
  ? join(PROJECT_ROOT, "gradlew")
  : "gradle";

// Configurable search roots — override via env vars for use in other projects
// e.g. SEARCH_ROOTS="src/main src/test" or SEARCH_ROOTS="core module starter"
const SEARCH_ROOTS = (process.env.SEARCH_ROOTS || "core module starter").split(" ");
const CONFIG_PROP_ROOTS = (process.env.CONFIG_PROP_ROOTS || "core module").split(" ");
const SETTINGS_FILE = process.env.SETTINGS_FILE || "settings.gradle";
const PROPS_FILE = process.env.PROPS_FILE || "gradle.properties";

function gradleTask(task, project) {
  const args = [];
  const rootName = getRootProjectName();
  // Single-module: if project matches root, run task on root project directly
  if (project && project !== rootName) args.push(`-p`, PROJECT_ROOT, `:${project}:${task}`);
  else args.push(`-p`, PROJECT_ROOT, task);
  return new Promise((resolve) => {
    const proc = spawn(gradlew, args, {
      cwd: PROJECT_ROOT,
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

function getRootProjectName() {
  const settingsPath = join(PROJECT_ROOT, "settings.gradle");
  if (!existsSync(settingsPath)) return null;
  const settings = readFileSync(settingsPath, "utf-8");
  const m = settings.match(/rootProject\.name\s*=\s*['"]([^'"]+)['"]/);
  return m ? m[1] : null;
}

function getModuleMap() {
  const settingsPath = join(PROJECT_ROOT, SETTINGS_FILE);
  if (!existsSync(settingsPath)) return [];
  const settings = readFileSync(settingsPath, "utf-8");
  const modules = [];
  for (const line of settings.split("\n")) {
    const m = line.match(/^\s*include\s+"([^"]+)"/);
    if (m) modules.push(m[1]);
  }
  // Single-module project: return root project name if no includes found
  if (modules.length === 0) {
    const rootName = getRootProjectName();
    if (rootName) modules.push(rootName);
  }
  return modules;
}

function getGradleProps() {
  const props = {};
  const propsPath = join(PROJECT_ROOT, PROPS_FILE);
  if (!existsSync(propsPath)) return props;
  const text = readFileSync(propsPath, "utf-8");
  for (const line of text.split("\n")) {
    const m = line.match(/^(\w+)=(.+)/);
    if (m) props[m[1]] = m[2];
  }
  return props;
}

const tools = [
  {
    name: "get_project_info",
    description: "Get Spring Boot project version and key dependency versions",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "list_modules",
    description: "List all Gradle subproject modules, optionally filtered by prefix (e.g. core, module, starter)",
    inputSchema: {
      type: "object",
      properties: {
        filter: {
          type: "string",
          description: "Module path prefix filter (e.g. 'core', 'module:spring-boot-data')",
        },
      },
    },
  },
  {
    name: "find_module",
    description: "Find which module(s) contain a given Java class name",
    inputSchema: {
      type: "object",
      properties: {
        className: { type: "string", description: "Partial or full class name to search for" },
      },
      required: ["className"],
    },
  },
  {
    name: "run_tests",
    description: "Run tests for a Gradle project (omit project for root/single-module projects)",
    inputSchema: {
      type: "object",
      properties: {
        project: { type: "string", description: "Gradle project path (omit for root project)" },
        testFilter: { type: "string", description: "Optional test name pattern" },
      },
    },
  },
  {
    name: "run_checkstyle",
    description: "Run Checkstyle on a module (omit project for root/single-module projects)",
    inputSchema: {
      type: "object",
      properties: {
        project: { type: "string", description: "Gradle project path (omit for root project)" },
      },
    },
  },
  {
    name: "run_gradle",
    description: "Run an arbitrary Gradle task on a module or the root project",
    inputSchema: {
      type: "object",
      properties: {
        task: { type: "string", description: "Gradle task name (e.g. 'build', 'compileJava', 'check')" },
        project: { type: "string", description: "Gradle project path (omit for root project)" },
      },
      required: ["task"],
    },
  },
  {
    name: "search_config_properties",
    description: "Search for @ConfigurationProperties classes or property keys in the codebase",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Search term (class name, property prefix, etc.)" },
      },
      required: ["query"],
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
    serverInfo: { name: "spring-boot-mcp", version: "1.0.0" },
  }),
  "tools/list": async (params, id) => ({ tools }),
  "tools/call": async (params, id) => {
    const { name, arguments: args } = params;
    try {
      switch (name) {
        case "get_project_info": {
          const props = getGradleProps();
          const modules = getModuleMap();
          let version = props.version;
          if (!version) {
            try {
              const buildGradle = readFileSync(join(PROJECT_ROOT, "build.gradle"), "utf-8");
              const vm = buildGradle.match(/version\s*=\s*['"]([^'"]+)['"]/);
              if (vm) version = vm[1];
            } catch {}
          }
          return {
            content: [{
              type: "text",
              text: JSON.stringify({
                version: version || "unknown",
                springFrameworkVersion: props.springFrameworkVersion || "unknown",
                kotlinVersion: props.kotlinVersion || "unknown",
                junitVersion: props.junitJupiterVersion || "unknown",
                tomcatVersion: props.tomcatVersion || "unknown",
                totalModules: modules.length,
              }, null, 2),
            }],
          };
        }
        case "list_modules": {
          let modules = getModuleMap();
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
            const searchDirs = SEARCH_ROOTS.map((r) => `"${PROJECT_ROOT}/${r}"`).join(" ");
            const result = execSync(
              `find ${searchDirs} -name "*.java" | xargs grep -l "${className}" 2>/dev/null | head -30`,
              { encoding: "utf-8", maxBuffer: 1024 * 1024 }
            );
            const files = result.trim().split("\n").filter(Boolean);
            const matches = files.map((f) => {
              const rel = f.replace(PROJECT_ROOT + "/", "");
              const parts = rel.split("/");
              const mod = parts.length >= 2 ? parts[0] + ":" + parts[1] : parts[0];
              return `${mod}  ${rel}`;
            });
            return {
              content: [{
                type: "text",
                text: matches.length > 0 ? matches.join("\n") : "No matches found",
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
        case "run_checkstyle": {
          const result = await gradleTask("checkstyleMain", args.project);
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
        case "search_config_properties": {
          const { query } = args;
          const { execSync } = await import("child_process");
          try {
            const configDirs = CONFIG_PROP_ROOTS.map((r) => `"${PROJECT_ROOT}/${r}"`).join(" ");
            const javaResult = execSync(
              `find ${configDirs} -name "*.java" | xargs grep -l "@ConfigurationProperties\\|@ConfigurationPropertiesScan" 2>/dev/null | head -20`,
              { encoding: "utf-8", maxBuffer: 1024 * 1024 }
            );
            const propFiles = javaResult.trim().split("\n").filter(Boolean);
            const propMatches = propFiles.filter((f) => {
              try {
                const content = readFileSync(f, "utf-8");
                return content.toLowerCase().includes(query.toLowerCase());
              } catch { return false; }
            });
            const lines = propMatches.map((f) => f.replace(PROJECT_ROOT + "/", ""));
            const propResult = execSync(
              `find ${configDirs} -name "*.java" -path "*/src/main/java/*" | xargs grep -ri "${query}" 2>/dev/null | grep -i "prefix\\|property\\|value" | head -30`,
              { encoding: "utf-8", maxBuffer: 1024 * 1024 }
            );
            return {
              content: [{
                type: "text",
                text: `ConfigurationProperties files:\n${lines.join("\n") || "None found"}\n\nProperty references:\n${propResult.trim() || "None found"}`,
              }],
            };
          } catch {
            return { content: [{ type: "text", text: "Error searching" }], isError: true };
          }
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
        if (msg.method === "initialize") {
          process.stdout.write(jsonrpc(id, result));
        } else {
          process.stdout.write(jsonrpc(id, result));
        }
      }).catch((err) => {
        process.stdout.write(jsonrpcError(id, -32603, err.message));
      });
    } catch (e) {
      // skip unparseable lines (could be partial)
    }
  }
});
