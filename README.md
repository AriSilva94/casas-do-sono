# Casas do Sono

Site of Casas do Sono (Praia do Sono, Paraty). Content is managed in Directus and edited through its Visual Editor.

- `backend/`: Directus (Docker), its extensions and the setup script
- `frontend/`: Astro site, rendered on each request from Directus content

## Running locally

```sh
cd backend/directus
cp .env.example .env   # then set DIRECTUS_SECRET, e.g. node -e "console.log(crypto.randomUUID())"
docker compose up -d
```

Create an admin static token in Directus (User Directory > your user > Token), then create the content model, permissions, owner role and initial content:

```sh
cd backend
DIRECTUS_URL=http://localhost:8055 SITE_URL=http://localhost:4321 DIRECTUS_TOKEN=<admin static token> npm run setup
```

The script is safe to re-run: it only adds what is missing and never rewrites existing content. `SITE_URL` must also be allowed in `CONTENT_SECURITY_POLICY_DIRECTIVES__FRAME_SRC` (`backend/directus/.env`) so the Visual Editor can frame the site.

```sh
cd frontend
npm install
npm run dev
```

The site reads Directus from `DIRECTUS_URL` (default `http://localhost:8055`).
