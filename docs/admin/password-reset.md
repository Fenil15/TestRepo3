# Password Reset

This flow lets an admin/user request a password reset link and set a new password via a signed, expiring token.

- Request: `POST /auth/reset-request` with `{ email }`. Always returns `{ ok: true }`.
- Email contains a one-time link: `/auth/reset/:token` (expires in ~1 hour).
- Reset: `POST /auth/reset` with `{ token, password }` updates the password and revokes the token.

Tokens are stored hashed (SHA-256) in `LoginToken` and are revoked on use and on expiry.
