# DevOps & Infrastructure Architecture: Containers, Gateways & Operational Parity

This guide outlines the infrastructure, containerization, reverse proxying, and deployment strategies designed for zero-CORS production environments, deterministic seeding, and resource-efficient deployments.

---

## 1. Multi-Stage Docker Containerization Patterns

Container builds should minimize attack surfaces, maximize layer caching, and separate build tooling from production runtime environments.

### 1.1 Backend Multi-Stage Build (Compiled Languages: Java, Go, Rust, .NET)
- **Stage 1 (Build)**: Contains the full SDK (e.g., Maven + JDK). 
  - **Layer Caching Rule**: Copy dependency definitions (`pom.xml`, `go.mod`, `package.json`) BEFORE copying source code. Execute dependency download (`mvn dependency:go-offline` or `npm ci`) as a dedicated cached layer.
  - Compile the binary or package with tests skipped (tests are executed independently in CI).
- **Stage 2 (Runtime)**: Minimal JRE or distroless Alpine image.
  - Create a dedicated non-root user (`appuser` with UID 10001) for execution security.
  - Copy ONLY the compiled artifact (`app.jar`) from the build stage.
  - Expose only the required internal port.

### 1.2 Frontend Multi-Stage Build (SPA: Vite, React, Vue, Angular)
- **Stage 1 (Build)**: Node.js Alpine base.
  - Run `npm ci` for deterministic package installation.
  - Inject build-time environment arguments (`ARG VITE_API_BASE_URL`).
  - Generate the static distribution bundle (`npm run build`).
- **Stage 2 (Runtime)**: Pure `nginx:alpine` image.
  - Zero Node.js runtime in production.
  - Copy the generated static `dist/` directory to `/usr/share/nginx/html`.
  - Copy a fine-tuned `nginx.conf` supporting SPA fallback and HTTP caching headers.

---

## 2. Reverse Proxy Gateway Pattern: Eliminating Production CORS

Cross-Origin Resource Sharing (CORS) is a frequent source of latency, complexity, and security loopholes. In production, eliminate CORS completely by placing a **Gateway Reverse Proxy** in front of the services:

```
                          Internet / Clients
                                  |
                                  v
                    +---------------------------+
                    |   Gateway Nginx Proxy     |
                    |   (Port 80 / 443 / 8082)  |
                    +---------------------------+
                       /                     \
                      /                       \
        Path: /api/* /                         \ Path: /*
                    v                           v
        +-----------------------+   +-----------------------+
        |     Backend API       |   |    Frontend Nginx     |
        |  (Spring / Node / Go) |   | (Static HTML/JS/CSS)  |
        |      Port 8080        |   |        Port 80        |
        +-----------------------+   +-----------------------+
```

### 2.1 Benefits of Same-Origin Gateway Architecture
1. **Zero CORS Pre-flight Requests**: Browser requests to `/api` are same-origin (`window.location.origin/api`), eliminating HTTP `OPTIONS` pre-flight round-trips.
2. **Unified Security Boundary**: Centralized TLS termination, body size limits, rate limiting, and header sanitization.
3. **Internal Container Isolation**: Frontend and backend application containers are never directly exposed to the public internet; only the gateway port is published.

### 2.2 SPA Caching Strategy in Nginx
- **`index.html`**: Must be served with `Cache-Control: no-cache, no-store, must-revalidate` so that users receive application updates immediately upon new deployments.
- **Static Assets (`/assets/*.js`, `*.css`, images, fonts)**: Since modern bundlers hash asset filenames (e.g., `index-a9b2c3.js`), serve them with aggressive immutable caching:
  `Cache-Control: public, max-age=604800, immutable` (7 days or 1 year).
- **SPA Fallback**: Use `try_files $uri $uri/ /index.html` to allow client-side routers to handle deep links.

---

## 3. Environment Parity & Docker Compose Composition

Maintain strict environment separation using Docker Compose overrides:

```bash
# Development (bind mounts, hot-reload, direct ports)
docker compose up --build

# Production (pre-built images, gateway proxy, production env file)
docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env.production up -d --build
```

### 3.1 Docker Compose Conventions
- **Development**:
  - Mount source code as volumes for live-reloading.
  - Use a named volume for `node_modules` (`node_modules:/app/node_modules`) to prevent container dependencies from clashing with host filesystem differences.
- **Production**:
  - Zero bind mounts. Everything is self-contained within immutable Docker images.
  - `restart: unless-stopped` on all mission-critical containers.
  - Service health checks ensuring backend waits for database connectivity before starting.

### 3.2 Secrets & Configuration Hygiene
- **`.env.example`** and **`.env.production.example`**: Committed to Git as living templates documenting all required environment variables.
- **Actual `.env` files**: Strictly gitignored. Never commit secrets, credentials, or production tokens into version control.

---

## 4. API-Driven Data Seeding Strategy

When providing automated test fixtures or development bootstrap data:
- **Anti-pattern**: Inserting raw SQL or MongoDB queries directly into the database. This bypasses password hashing, UUID generation, geocoding, business validations, and auditing fields, creating corrupted or unrealistic test states.
- **Architectural Standard**: **API-Driven Seeding Scripts**:
  - Seed scripts interact strictly with the system's public REST API endpoints (using `curl` or `Invoke-RestMethod`).
  - Forces the seed process to exercise real authentication flows, entity validation rules, coordinate lookups, and state machines.
  - Provides instant validation of API contract health upon spinning up a new development environment.
  - Provide cross-platform automation (both Bash `.sh` and PowerShell `.ps1`).

