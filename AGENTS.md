# sb402learn1 — agent guide

## Prerequisites

- Java 25, Gradle 9.5.1 (wrapper)
- PostgreSQL via Docker: `docker compose up -d` (port 5432, db `mydatabase`, user `myuser`, password `secret`)
- **Before running `./gradlew test` or `./gradlew build`, start PostgreSQL first**: Failing to start postgres causes integration tests to fail silently or hang.

## Quick start

1. `docker compose up -d` — Start PostgreSQL
2. `./gradlew spotlessApply` — Format sources
3. `./gradlew build` — Run full build with tests, NullAway, Spotless

## Key commands

| Command | Purpose |
|---|---|
| `./gradlew build` | Full build incl. tests, NullAway, Spotless (requires postgres running) |
| `./gradlew test` | Run all tests (JUnit 5); requires postgres running |
| `./gradlew test --tests com.example.sb402learn1.controller.HeroControllerTest` | Run single test class |
| `./gradlew spotlessApply` | Format Java sources (Google Java Format) |
| `./gradlew spotlessCheck` | Verify formatting only |
| `docker compose down` | Stop Postgres |

## Architecture

- **Spring Boot 4.0.7** with WebMVC, Security, Data JPA, Actuator, OpenTelemetry
- Virtual threads enabled (`spring.threads.virtual.enabled: true`)
- All HTTP endpoints require authentication (in-memory user `admin`/`admin`, basic auth or form login)
- CSRF disabled
- JPA with PostgreSQL, `ddl-auto: create-drop` (schema recreated on every test run)
- Single Gradle module (not a multi-project build), root project name `sb402learn1`

## Code conventions

- **Jackson fork**: uses `tools.jackson.databind.json.JsonMapper` (NOT `com.fasterxml.jackson`)
- **Lombok**: `@Generated` annotation enabled in `lombok.config` so NullAway skips generated code
- **Nullability**: JSpecify (`@NullMarked`, `@Nullable`) — the project's chosen nullability framework
- **Formatting**: Spotless with Google Java Format (run `./gradlew spotlessApply` before committing)

## NullAway (compile-time null checking)

- Enabled on main sources only (disabled for test sources in `build.gradle`)
- Operates on `com.example` annotated packages in JSpecify mode
- Excludes `build/generated/` paths
- `UnusedVariable` check is manually disabled (known bug)

## Testing quirks

* `HeroControllerTest.java` uses `@WebMvcTest(controllers = {HeroControllerTest.class, ...})` — the controller class reference appears wrong (likely should be `HeroController.class`); do **not** copy this pattern blindly.
* NullAway is disabled for test compilation, so test code can use `@Nullable`/null without errors.
* Spring test slices used: `@WebMvcTest`, `@JsonTest`, `@DataJpaTest` (via starters).
* `ApplicationContextRunner` / `WebApplicationContextRunner` used for focused context tests.
