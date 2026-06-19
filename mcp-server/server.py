import os
import re
import json
from pathlib import Path
from typing import Any

from mcp.server.fastmcp import FastMCP

SPRING_BOOT_SOURCE = os.environ.get("SPRING_BOOT_SOURCE_DIR") or "/Users/surajgurung/spring-repos/spring-boot"
PROJECT_ROOT = Path(SPRING_BOOT_SOURCE)

mcp = FastMCP("spring-boot-mcp")


def read_gradle_properties() -> dict[str, str]:
    props = {}
    props_file = PROJECT_ROOT / "gradle.properties"
    if props_file.exists():
        for line in props_file.read_text().splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                key, _, value = line.partition("=")
                props[key.strip()] = value.strip()
    return props


def read_build_gradle(path: Path) -> dict[str, str | list[str]]:
    if not path.exists():
        return {"description": "", "dependencies": []}
    text = path.read_text()
    desc_match = re.search(r'description\s*=\s*"([^"]*)"', text)
    description = desc_match.group(1) if desc_match else ""
    dep_pattern = r'(?:api|implementation|compileOnly|optional|runtimeOnly)\s*\(\s*'
    string_deps = re.findall(dep_pattern + r'["\']([^"\']+)["\']', text)
    project_deps = re.findall(dep_pattern + r'project\(["\']([^"\']+)["\']\)', text)
    ext_deps = re.findall(dep_pattern + r'(testFixtures\([^)]+\)|platform\([^)]+\)|enforcedPlatform\([^)]+\))', text)
    deps = string_deps + project_deps + ext_deps
    return {"description": description, "dependencies": deps}


def get_starters() -> list[dict[str, Any]]:
    starter_dir = PROJECT_ROOT / "starter"
    starters = []
    if starter_dir.exists():
        for item in sorted(starter_dir.iterdir()):
            if item.is_dir():
                build_info = read_build_gradle(item / "build.gradle")
                starters.append({
                    "name": item.name,
                    "description": build_info["description"],
                    "dependencies": build_info["dependencies"],
                    "path": str(item.relative_to(PROJECT_ROOT)),
                })
    return starters


def get_modules() -> list[dict[str, Any]]:
    module_dir = PROJECT_ROOT / "module"
    modules = []
    if module_dir.exists():
        for item in sorted(module_dir.iterdir()):
            if item.is_dir():
                build_info = read_build_gradle(item / "build.gradle")
                modules.append({
                    "name": item.name,
                    "description": build_info["description"],
                    "dependencies": build_info["dependencies"],
                    "path": str(item.relative_to(PROJECT_ROOT)),
                })
    return modules


def get_core_libraries() -> list[dict[str, Any]]:
    core_dir = PROJECT_ROOT / "core"
    cores = []
    if core_dir.exists():
        for item in sorted(core_dir.iterdir()):
            if item.is_dir():
                build_info = read_build_gradle(item / "build.gradle")
                cores.append({
                    "name": item.name,
                    "description": build_info["description"],
                    "path": str(item.relative_to(PROJECT_ROOT)),
                })
    return cores


# ── Tools ───────────────────────────────────────────────────────────


@mcp.tool()
def get_project_info() -> str:
    """Get basic information about this Spring Boot project (version, managed dependency versions, etc.)."""
    props = read_gradle_properties()
    lines = [f"Spring Boot Version: {props.get('version', 'unknown')}"]
    lines.append(f"Spring Framework Version: {props.get('springFrameworkVersion', 'unknown')}")
    lines.append(f"Java Version: {props.get('javaVersion', '17+')}")
    lines.append(f"Kotlin Version: {props.get('kotlinVersion', 'unknown')}")
    lines.append(f"Tomcat Version: {props.get('tomcatVersion', 'unknown')}")
    lines.append(f"Jackson Version: {props.get('jacksonVersion', 'unknown')}")
    lines.append(f"JUnit Jupiter Version: {props.get('junitJupiterVersion', 'unknown')}")
    lines.append(f"Mockito Version: {props.get('mockitoVersion', 'unknown')}")
    lines.append("")
    lines.append("Managed dependency versions:")
    for key in sorted(props.keys(), key=lambda k: k.lower()):
        if key not in ("version", "org.gradle.caching", "org.gradle.parallel", "org.gradle.jvmargs",
                        "latestVersion", "spring.build-type", "kotlin.stdlib.default.dependency"):
            lines.append(f"  {key}: {props[key]}")
    return "\n".join(lines)


@mcp.tool()
def list_starters(query: str = "") -> str:
    """List all available Spring Boot starters, optionally filtered by a search query.

    Args:
        query: Optional search term to filter starters by name or description.
    """
    starters = get_starters()
    if query:
        q = query.lower()
        starters = [s for s in starters if q in s["name"].lower() or q in s["description"].lower()]

    if not starters:
        return "No starters found."

    lines = [f"Found {len(starters)} starter(s):", ""]
    for s in starters:
        lines.append(f"  {s['name']}")
        if s["description"]:
            lines.append(f"    Description: {s['description']}")
        lines.append("")
    return "\n".join(lines)


@mcp.tool()
def get_starter_info(starter_name: str) -> str:
    """Get detailed information about a specific Spring Boot starter.

    Args:
        starter_name: The name of the starter (e.g., 'spring-boot-starter-web').
    """
    starters = get_starters()
    starter = next((s for s in starters if s["name"] == starter_name), None)
    if not starter:
        close = [s["name"] for s in starters if starter_name.replace("-starter", "-starter") in s["name"]]
        if close:
            return f"Starter '{starter_name}' not found. Did you mean:\n" + "\n".join(f"  {c}" for c in close[:10])
        all_names = "\n".join(f"  {s['name']}" for s in starters[:20])
        return f"Starter '{starter_name}' not found. Available starters:\n{all_names}"

    lines = [f"Name: {starter['name']}"]
    lines.append(f"Description: {starter['description']}")
    lines.append(f"Path: {starter['path']}")
    lines.append("")
    if starter["dependencies"]:
        lines.append("Dependencies:")
        for dep in starter["dependencies"]:
            lines.append(f"  - {dep}")
    else:
        lines.append("Dependencies: (none declared)")
    return "\n".join(lines)


@mcp.tool()
def list_modules(query: str = "") -> str:
    """List all Spring Boot auto-configuration modules, optionally filtered by query.

    Args:
        query: Optional search term to filter modules by name or description.
    """
    modules = get_modules()
    if query:
        q = query.lower()
        modules = [m for m in modules if q in m["name"].lower() or q in m["description"].lower()]

    if not modules:
        return "No modules found."

    lines = [f"Found {len(modules)} module(s):", ""]
    for m in modules:
        lines.append(f"  {m['name']}")
        if m["description"]:
            lines.append(f"    Description: {m['description']}")
        lines.append("")
    return "\n".join(lines)


@mcp.tool()
def get_module_info(module_name: str) -> str:
    """Get detailed information about a specific Spring Boot module.

    Args:
        module_name: The name of the module (e.g., 'spring-boot-webmvc').
    """
    modules = get_modules()
    module = next((m for m in modules if m["name"] == module_name), None)
    if not module:
        close = [m["name"] for m in modules if module_name.replace("spring-boot-", "") in m["name"]]
        if close:
            return f"Module '{module_name}' not found. Did you mean:\n" + "\n".join(f"  {c}" for c in close[:10])
        all_names = "\n".join(f"  {m['name']}" for m in modules[:20])
        return f"Module '{module_name}' not found. Available modules:\n{all_names}"

    lines = [f"Name: {module['name']}"]
    lines.append(f"Description: {module['description']}")
    lines.append(f"Path: {module['path']}")
    lines.append("")
    if module["dependencies"]:
        lines.append("Dependencies:")
        for dep in module["dependencies"]:
            lines.append(f"  - {dep}")
    else:
        lines.append("Dependencies: (none declared)")
    return "\n".join(lines)


@mcp.tool()
def get_dependency_versions() -> str:
    """Get all managed dependency versions from gradle.properties."""
    props = read_gradle_properties()
    lines = ["Managed dependency versions:", ""]
    for key in sorted(props.keys(), key=lambda k: k.lower()):
        if key not in ("org.gradle.caching", "org.gradle.parallel", "org.gradle.jvmargs",
                        "latestVersion", "spring.build-type", "kotlin.stdlib.default.dependency"):
            lines.append(f"  {key}: {props[key]}")
    return "\n".join(lines)


@mcp.tool()
def search_code(query: str, include: str = "*.java") -> str:
    """Search the Spring Boot source code for a given pattern.

    Args:
        query: The regex pattern to search for.
        include: File pattern to search in (e.g., '*.java', '*.gradle', '*.properties').
    """
    import subprocess
    result = subprocess.run(
        ["rg", "-n", "--max-count", "20", query, "--glob", include, "--type-not", "test",
         str(PROJECT_ROOT)],
        capture_output=True, text=True, timeout=30
    )
    if result.returncode == 0:
        return result.stdout or "No results found."
    if result.returncode == 1:
        return "No matches found."
    return f"Error: {result.stderr}"


if __name__ == "__main__":
    mcp.run()
