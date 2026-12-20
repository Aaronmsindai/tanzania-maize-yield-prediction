# AgriCredit Pro administrator guide

## Organisation administrators

- Update the organisation name and country. The slug stays unchanged.
- Invite staff and wait for the invitee to sign in and accept.
- Change another member's role through the organisation page. The database checks that the caller is an organisation administrator.
- Review join requests. Staff access does not start from a silent match.
- Invite farmers. The farmer must authenticate and approve the link.
- Save organisation review rules. The minimum coverage and overdue flag guide review. They never approve a loan automatically.
- Request subscription invoices, refresh subscription status, and review invoices. These records are not loan payments.
- Read organisation activity and notifications.

## Platform administrators

- Review organisation applications.
- Record agricultural context observations only after a source is marked active. Current weather, climate, and agricultural sources are unconfigured, and no observations have been invented.
- Configure plan amounts only when the commercial terms are known. This repository does not invent prices.

## Security

- Web and mobile clients use the project URL and a publishable or anon key.
- Do not put a service-role key, database password, or signing secret in the client.
- Row level security stays enabled. Frontend hiding is not an access control.
- Testing and production Supabase projects must stay separate. Do not apply migrations to the original hosted project from this branch without explicit approval.
