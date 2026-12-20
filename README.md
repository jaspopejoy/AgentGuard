# AgentGuard

AgentGuard is an organization-based AI agent management platform designed to provide centralized control over agent identities, permissions, credentials, and lifecycle management.

**Live Application:** https://jasagentguard.vercel.app/

**Powered by Codyza**

## Features

### Authentication
- User registration and login
- Logout
- Password recovery and reset
- Protected application routes

### Organization Management
- Organization workspaces
- Organization memberships
- Role-based access control
- Permission-based authorization

### Agent Management
- Agent creation and management
- Agent status controls: activate, suspend, reactivate, and revoke
- Agent search and filtering
- Agent permission scope management

### Credential Management
- Secure credential generation
- Cryptographically generated secrets
- Hashed credential storage
- Credential rotation and revocation
- Credential history and audit records

### Security
- Server-side authorization
- Supabase Row Level Security
- Organization-scoped database access
- Database functions for sensitive operations

## Technology Stack

- Next.js 16
- React 19
- TypeScript
- Tailwind CSS 4
- Supabase Authentication
- PostgreSQL
- Supabase Row Level Security
- Vercel

## Getting Started

### Prerequisites
- Node.js
- npm
- A Supabase project

### Installation

Clone the repository:

```bash
git clone https://github.com/jaspopejoy/AgentGuard.git
cd AgentGuard
```

Install dependencies:

```bash
npm install
```

Create a `.env.local` file using `.env.example` as a reference. Add your own Supabase project configuration and application URL.

Start the development server:

```bash
npm run dev
```

Open http://localhost:3000 in your browser.

## Environment Variables

| Variable | Description |
|---|---|
| NEXT_PUBLIC_SUPABASE_URL | Supabase project URL |
| NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY | Supabase publishable key |
| APP_URL | Application base URL used for invitation links |

For local development, APP_URL should be `http://localhost:3000`.

For production, APP_URL must use the deployed HTTPS application URL.

## Database Setup

Database migrations are located in `supabase/migrations/`.

Apply migrations in chronological order to establish the application schema, organizations, roles, permissions, invitations, agents, credentials, audit records, and API scopes.

Configure Supabase Authentication redirect URLs for local and production environments.

## Available Commands

| Command | Description |
|---|---|
| `npm run dev` | Start development server |
| `npm run build` | Create production build |
| `npm run start` | Start production server |
| `npm run lint` | Run ESLint |

## Current Development Scope

AgentGuard currently focuses on authentication, organization management, role-based permissions, agent lifecycle management, credential management, audit history, and API scope configuration.

The following capabilities remain future development items:

- Human approval workflows
- Agent-facing credential verification API
- Rate limiting
- Usage limits
- Failed-action monitoring
- Notifications
- Analytics dashboards
- Organization-wide audit interface
- User settings management

API scope configuration does not yet represent a complete agent-facing API authorization service.

## Deployment

The production application is deployed through Vercel.

Configure the required environment variables in Vercel project settings. Ensure the production APP_URL uses HTTPS and Supabase Authentication includes the deployed application URL in its redirect configuration.

## License

This project is currently private. No open-source license has been granted.
