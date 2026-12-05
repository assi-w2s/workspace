# To do (owner)

## Cloudflare R2 for backups (about 10 minutes)
- Sign up at dash.cloudflare.com (free).
- Left menu → **R2 Object Storage**. It asks for a card to turn R2 on; the first 10 GB are free.
- **Create bucket** → name `workspace-backup`, location Automatic → Create.
- R2 page → **Manage API tokens** → **Create API token**:
  - Permissions: **Object Read & Write**
  - Specify bucket: **workspace-backup only**
  - TTL: Forever
- **Create**. The secret is shown only once, so keep that page open.
- Create `~/WorkspaceData/r2.env` (don't paste the keys in the chat):
  ```
  R2_ACCESS_KEY_ID=...
  R2_SECRET_ACCESS_KEY=...
  R2_ENDPOINT=https://<your-account-id>.r2.cloudflarestorage.com
  R2_BUCKET=workspace-backup
  ```
- In Terminal: `chmod 600 ~/WorkspaceData/r2.env`
- Tell Claude it's done. Claude sets up Litestream and runs a restore check.
