# Foundry Founder Circle

make it very simple 
Create a minimal full-stack project called Foundry Networks.

IMPORTANT: This is only a backend and infrastructure starter project. I already have a complete custom-designed HTML/CSS/JavaScript frontend that I will migrate into this project using Codex and GitHub.

Do NOT build an elaborate dashboard, globe, design system, or advanced UI.

Use your standard React, Vite, TypeScript, and Tailwind project architecture.

Enable Lovable Cloud for:
- Database
- Authentication
- Backend infrastructure
- Hosting

Create a simple working application with:

1. Email/password authentication.
2. A minimal authenticated page showing founder profiles.
3. A simple member profile view.
4. A basic profile editing form.
5. A basic introduction request workflow.

Create these database tables:
- profiles
- memberships
- companies
- skills
- profile_skills
- introduction_requests
- user_roles

The profiles table should support:
- User ownership
- Name
- Photo
- Professional headline
- Company
- Industry
- City and country
- LinkedIn URL
- Optional private WhatsApp number
- Membership status
- Biography
- Profile visibility
- Last updated timestamp

Use normalized relationships where appropriate.

Set up Row Level Security.

Only approved members should be able to browse the community directory.
Members should be able to edit only their own profiles.
Introduction requests must be readable only by the requester, recipient, and authorized admins.
Private contact fields should not be exposed in general directory queries.
Use a protected role system that regular members cannot modify.

Add five clearly fictional demonstration profiles and identify them as demo data.

Provide a safe way for an administrator to approve membership.

Create and apply the database migrations, and generate the TypeScript database types.

Verify that:
- Authentication works
- A user can log in
- Approved users can access profiles
- A user can update their own profile
- Introduction requests can be created
- The database persists information

The frontend should remain extremely minimal because it will be replaced.

Do not integrate LinkedIn, WhatsApp, external AI, or scraping services.

Prioritize a stable backend and a clean repository that can be connected to GitHub.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/4249c4ae-730b-4c27-b906-5b575cca5619).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
