# Frontend Architecture: Layered SPA with Functional Services & Custom Hooks

This guide establishes the architectural standard for modern, robust frontend Single Page Applications (React/TypeScript, Vue, or similar frameworks). It emphasizes strict separation of concerns, declarative routing, and minimal global state.

---

## 1. Directory Structure: Separation by Concern and Domain

```
src/
├── api/              # Centralized HTTP client abstraction
│   └── client.ts     # Request interceptors, Bearer token injection, global 401 handling
├── config/           # Application environment configuration (URLs, flags)
├── types/            # Shared domain types, enums, and API interfaces
├── utils/            # Generic utilities (error normalization, formatting)
├── services/         # Functional API service layer (pure HTTP & DTO adapters)
│   ├── authService.ts
│   ├── accountService.ts
│   └── resourceService.ts
├── hooks/            # Custom hooks: asynchronous screen state & orchestration
│   ├── useResourceList.ts
│   └── useWorkspaceState.ts
├── context/          # React Context providers (Global State ONLY: Auth/Session)
│   └── AuthContext.tsx
├── routes/           # Centralized routing definitions, guards, and role routing
│   ├── index.tsx
│   ├── RouteGuards.tsx
│   └── roleRouting.ts
├── components/
│   ├── ui/           # Generic Design System primitives (no domain knowledge)
│   │   ├── AppButton.tsx
│   │   ├── AppCard.tsx
│   │   ├── FormInput.tsx
│   │   └── InlineAlert.tsx
│   └── [feature]/    # Feature-specific composite components
│       ├── ResourceCard.tsx
│       └── ResourceFilterBar.tsx
└── pages/            # Thin page orchestrators (views connected to route)
    ├── LoginPage.tsx
    ├── DashboardPage.tsx
    └── ResourceDetailPage.tsx
```

---

## 2. Core Architectural Principles

### 2.1 The Four-Layer Frontend Flow

```
[Page Component (View)]
         | consumes state & actions
         v
[Custom Hook (State Machine & Orchestration)]
         | calls async data operations
         v
[Functional Service (HTTP Adapter & DTO Normalization)]
         | executes HTTP requests
         v
[API Client (Centralized Interceptors, Auth Headers, Error Transformation)]
```

### 2.2 "Thin Pages, Fat Hooks"
- **Pages**: Pure declarative layout. They must contain ZERO direct `fetch`/`axios` calls, zero complex state transitions, and zero direct business algorithms. A page simply calls its dedicated custom hook and renders the returned state and action callbacks.
- **Custom Hooks**: Encapsulate loading states, error handling, debouncing, derived calculations, and effect coordination. This decouples logic from rendering, making both easily unit-testable.

### 2.3 Functional Service Layer (No Classes)
- Implement services as **modules of pure functions**, not object-oriented classes:
  ```typescript
  // resourceService.ts
  export async function fetchResources(params: ResourceQueryParams): Promise<ResourceListResponse> {
    return apiClient.get<ResourceListResponse>('/resources', { params });
  }

  export async function updateResource(id: string, payload: UpdateResourceDTO): Promise<ResourceDTO> {
    return apiClient.patch<ResourceDTO>(`/resources/${id}`, payload);
  }
  ```
- **Responsibilities**:
  1. Build endpoint URLs and query parameters.
  2. Normalize and validate response payloads before returning to hooks.
  3. Keep DTO contracts typed and explicit.

### 2.4 Minimal Global State (Colocation Principle)
- **Anti-pattern**: Storing application form state, list filters, or temporary page data in global Redux/Zustand/Context stores.
- **Architectural Standard**: 
  - **Global Context**: Reserved strictly for universal, cross-cutting concerns (User Authentication, Session Tokens, Global Theme).
  - **Local State**: Screen-level and feature-level state lives inside custom hooks and is instantiated only when that page/component is mounted.

---

## 3. Centralized API Client & Error Normalization

### 3.1 HTTP Client Abstraction (`api/client.ts`)
- Never invoke raw `fetch()` or disparate Axios instances inside components or services.
- Provide a single configured client instance that automatically:
  - Injects the `Authorization: Bearer <token>` header from the active auth session.
  - Automatically serializes and deserializes JSON.
  - Intercepts `401 Unauthorized` responses to clear invalid sessions and redirect to login.
  - Normalizes server error responses into a typed `ApiError`.

### 3.2 Structured Error Handling (`utils/apiError.ts`)
```typescript
export interface FieldValidationError {
  field: string;
  message: string;
}

export class ApiError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly message: string,
    public readonly fieldErrors: FieldValidationError[] = [],
    public readonly originalError?: unknown
  ) {
    super(message);
    this.name = 'ApiError';
  }

  static fromResponse(statusCode: number, data: any): ApiError {
    const message = data?.message || 'An unexpected error occurred';
    const fieldErrors = Array.isArray(data?.errors)
      ? data.errors.map((e: any) => ({ field: e.field, message: e.defaultMessage || e.message }))
      : [];
    return new ApiError(statusCode, message, fieldErrors, data);
  }
}
```

---

## 4. Routing Architecture & Declarative Route Guards

### 4.1 Route Guard Pattern
Separate navigation protection into composable guard wrapper components:

```typescript
// RouteGuards.tsx
export function ProtectedRoute({ children, requiredRoles }: { children: React.ReactNode; requiredRoles?: string[] }) {
  const { user, isAuthenticated, loading } = useAuth();
  const location = useLocation();

  if (loading) return <FullScreenSpinner />;
  if (!isAuthenticated) return <Navigate to="/login" state={{ from: location }} replace />;

  if (requiredRoles && !requiredRoles.some(role => user?.roles.includes(role))) {
    return <Navigate to="/access-denied" replace />;
  }

  return <>{children}</>;
}

export function PublicOnlyRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, user, loading } = useAuth();

  if (loading) return <FullScreenSpinner />;
  if (isAuthenticated) {
    const redirectPath = resolvePostLoginPath(user?.roles || []);
    return <Navigate to={redirectPath} replace />;
  }

  return <>{children}</>;
}
```

### 4.2 Declarative Post-Login Role Routing (`routes/roleRouting.ts`)
- Keep role-to-landing-page mappings in a single pure function.
- Avoid scattering conditional redirect checks across multiple login or registration components.

---

## 5. UI Architecture: Primitives vs Feature Components

- **`components/ui/` (Design System Primitives)**:
  - Completely domain-agnostic (`AppButton`, `Modal`, `DataTable`, `FormInput`).
  - Receive visual props and event handlers; zero awareness of domain models.
  - Enforce brand consistency, accessibility, and standardized focus/active styles.
- **`components/[feature]/` (Composite Domain Components)**:
  - Domain-aware (`UserProfileCard`, `OrderSummaryTable`).
  - Compose UI primitives together with domain formatting rules.

