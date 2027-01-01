# WASP v19.3.1h0 — Guest Ads and Public Playlists

Open General settings → ADS. Add a named script tag or import a provider file. Upload the provider’s original worker if its website format requires one. Check Enable guest ads and save. Signed-in members and administrators are always ad-free. The guest registration notice is enabled by default. The new settings are stored in the existing database.

WASP includes its own guest loader immediately after the website head opens. It runs provider tags in removable ad frames after checking the guest session. On a successful sign-in, the website clears these frames while the player stays mounted. The root worker adapter imports the uploaded provider code and checks the current session before provider push delivery and notification display. Use trusted provider code. Worker-dependent formats need HTTPS. Acceptance with a real provider zone is part of staging.

Find users shows up to 30 members with public playlists. Counts use published playlists and ties sort by username. Search results appear above the ranking. Server playlists includes server-created and published member playlists in descending creation order. Users playlists remains available. Creator links open public profiles.

Upgrade from v19.3.1h. Advertising starts disabled and requires a configured provider. Standard h library flags carry forward. No new migration. After live acceptance, resume v19.3.1i for Radio and remaining full-catalogue requests. Reserve h1 for repairs to this deployment.
