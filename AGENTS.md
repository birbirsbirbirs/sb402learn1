# sb402learn1 — AGENTS.md

## Stack

- Java 25, Spring Boot 4.0.7-SNAPSHOT (pre-GA), Gradle with configuration cache
- PostgreSQL via Docker Compose (`docker compose up -d`)
- JPA with Hibernate (`ddl-auto: create-drop` — schema from entities)
- Virtual threads enabled (`spring.threads.virtual.enabled: true`)

## Commands

```sh
./gradlew test                    # all tests
./gradlew spotlessApply           # format (googleJavaFormat + removeUnusedImports)
./gradlew spotlessCheck           # verify formatting (CI-equivalent)
./gradlew build                   # full build (compile + spotlessCheck + test)
```

**Order matters**: format before commit. Errorprone/NullAway runs during compilation (main code only, disabled for tests).

## Static analysis (compiler-enforced)

- **NullAway** with JSpecify mode — `@NullMarked` on `package-info.java`, `@Nullable` where needed
- ✅ NullAway is **disabled** for tests (configured in `build.gradle`)
- **UnusedVariable** errorprone check explicitly **disabled** (known bug with overlapping fix suggestions)
- Generated/Lombok code excluded via `excludedPaths`

## Code conventions

- Formatting: Google Java Format via Spotless. Run `spotlessApply` before committing.
- Lombok: `@Data`, `@RequiredArgsConstructor`, `@Builder` used pervasively. `lombok.addLombokGeneratedAnnotation = true` helps NullAway skip generated methods.
- JSpecify nullness annotations on packages (`package-info.java`) — do not add `javax.annotation` or `org.jetbrains.annotations` null annotations.
- Controller constructor injection via `@RequiredArgsConstructor` is the norm.
- Security: HTTP basic + form login (`SecurityConfig.java`).

## Package structure (beware)

- `mode/` (NOT a typo) and `model/` are **separate, intentional packages**. `mode/` has POJOs (`Item`, `User`, `PtmUser`, `SukUser`, `BimalaUser`). `model/` has JPA entities and response DTOs.
- `learnAbstractAndInterface/`, `learnGenerics/` — pedagogical code, not production.
- `repository/HeroRepositroy.java` — class name has a **typo** in the filename and source (`Repositroy`). Do not "fix" it — it would break existing references.

## Testing

- JUnit 5 with `useJUnitPlatform()`. No special runner.
- `@WebMvcTest` for controller slice tests (uses `TestController` in `src/test/java`)
- `@JsonTest` for serialization tests (Jackson and Gson)
- ApplicationContextRunner for conditional bean tests
- Integration tests need Postgres running (`docker compose up -d`)
- HTTP request scratch file: `HeroRequest.http` (IntelliJ HTTP Client format)

## Manual endpoints

```sh
curl http://localhost:8080/hero/hero
curl -X POST http://localhost:8080/hero -H 'Content-Type: application/json' -d '{"name":"hero100","title":"title100"}'
```
