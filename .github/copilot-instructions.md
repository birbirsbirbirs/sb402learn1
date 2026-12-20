# sb402learn1 - Spring Boot 402 Learn Project

## Build Commands

```bash
# Build and run (with Gradle wrapper)
./gradlew bootRun

# Run tests
./gradlew test

# Run a single test class
./gradlew test --tests "com.example.sb402learn1.controller.HeroControllerTest"

# Run with Spotless formatting
./gradlew spotlessApply

# Run Docker containers (PostgreSQL)
docker compose up -d
docker compose down
```

## Architecture Overview

This is a Spring Boot 4.2.1 web application with the following layers:

### Layer Structure

```
com.example.sb402learn1
├── config/           # Security, native hints, user configurations
├── controller/       # REST endpoints with dependency injection
├── model/            # JPA entities and response DTOs
├── service/          # Business logic layer
├── repository/       # JPA repositories (interface-based)
└── mode/             # Value objects / records with custom Jackson deserialization
```

### Key Design Patterns

2. **Null Safety**: Uses JSpecify's `@NullMarked` and `@Nullable` annotations throughout the codebase. Error Prone's NullAway plugin enforces null safety at compile time (except in tests).

3. **Dependency Injection Patterns**: Controllers use `ObjectProvider<T>` for optional beans to avoid NullPointerExceptions when beans are not present. Service layer uses standard constructor injection.

4. **Custom Jackson Deserialization**: The `mode.Item` class uses custom JSON deserialization via `ItemJackson.ItemDeserializer`. This pattern should be followed when creating other value objects that need custom JSON handling.

5. **Response DTOs**: Response models (`HeroResponse`, etc.) use Lombok's builder pattern and include status/message fields for API responses.

6. **Security Configuration**: Uses Spring Security with form login, in-memory user details manager, and BCrypt password encoding. Admin-only role is configured in `SecurityConfig`.

## Code Conventions

### Imports
- No wildcards; explicit imports only
- Order: third-party → Spring → local packages (enforced by Spotless)

### Annotations
- JSpecify nullability (`@NullMarked`, `@Nullable`) on all classes and methods
- Lombok annotations (`@Data`, `@Builder`, `@RequiredArgsConstructor`) for boilerplate reduction

### Entity Patterns
- JPA entities use `@Entity`, `@Id` with `UUID` generator
- Builder pattern with Lombok
- Include `LocalDateTime birthday` field as a common timestamp pattern

### Service Layer
- Use constructor injection where possible
- For optional dependencies, inject `Provider<T>` in controllers and use `getObject()/get()` for optional beans
- Return nullable types explicitly; don't hide nullability behind Optional unless domain warrants it

### Controller Patterns
- Controllers map to specific resource paths (`@RequestMapping("/hero")`)
- Use `@RequiredArgsConstructor` for service and user providers
- Separate endpoints by HTTP method clearly (`@GetMapping`, `@PostMapping`)

### Testing
- Tests are in `src/test/java/com/example/sb402learn1/`
- Controller tests use `HeroControllerTest` pattern
- Argument capture tests verify service interactions
- JSpecify nullability checks integrated into test classes

## Configuration Notes

- Database: PostgreSQL (configured in `docker-compose.yaml`)
- Java toolchain: 25 (Java 25)
- Spring Cloud: 2026.0.1