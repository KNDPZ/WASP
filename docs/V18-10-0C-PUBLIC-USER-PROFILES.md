# WASP v18.10.0c — Public User Profiles & Optional Bio Visibility

This small follow-up to v18.10.0b changes the social-profile visibility policy:

- Every registered user is searchable in **Find users** and their profile is viewable by all visitors, including people who are not signed in.
- Profile photos are public whenever uploaded; other visitors see a default avatar placeholder when no photo exists.
- The public playlist count and the user's **public** playlists are always displayed.
- A member may still turn **Show my bio to others** off. The biography is kept for them in their editable Bio profile but omitted from search results and other members' profile views.
- Private playlist names, IDs, tracks, and counts are never returned by the social public endpoints. The owner still sees their private count in their own Bio settings.
- Legacy visibility settings are ignored to make already-registered users visible without asking everyone to update their profile. Older table columns are left intact for non-destructive compatibility.

The profile settings screen now explains the fixed public fields and offers only a biography visibility checkbox. The changes are applied server-side, not merely hidden in the interface.

Upgrade directly from WASP v18.10.0b by uploading the corresponding files into your GitHub repo and rebuilding your existing Docker image. Keep all volumes, music mounts, playlists, D1/R2 state and existing account data. No full music scan or destructive database migration is required.

Known scope: this only changes the new social profile API; it does not make private playlists public. End-to-end browser testing on your live server is still required.
