# Library

Your books on floating shelves that grow around you. A React + React Three Fiber web app, installable as a PWA.

## Run it

```bash
npm install
cp .env.example .env.local   # add Supabase URL and publishable key (optional for now)
npm run dev
```

## How it's built

- `src/scene/` – the 3D space. `layout.ts` packs books onto shelves by real spine width and decides where the next shelf appears (front first, then outward, then up and down).
- `src/lib/books.ts` – book formats and real-world sizes (height by format, thickness from page count).
- `src/lib/spineTexture.ts` – draws each spine (title, author, shading, gilt bands) onto a texture.
- `supabase/migrations/` – the `books` table with row-level security, so each library is private to its owner.
