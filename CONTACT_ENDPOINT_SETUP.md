# Contact Delivery Setup

This app supports 3 delivery modes (in order):
1. Custom HTTP endpoint (`VITE_CONTACT_ENDPOINT`)
2. Netlify Forms (free, no custom server)
3. `mailto:` fallback

## 1) Netlify Forms (recommended on Netlify)
- A static form is already added in `index.html` with `name="contact"`.
- After deploy, submissions should appear in Netlify dashboard:
  - `Forms` -> `contact`
- In Netlify you can enable email notifications for new submissions.

## 2) Optional: Custom endpoint
Create a `.env` file in project root:

VITE_CONTACT_ENDPOINT=https://your-endpoint.example.com/contact

## 3) Endpoint contract
- Method: `POST`
- Content-Type: `application/json`
- Body example:

{
  "fullName": "יעקב ביטון",
  "email": "yakov4100@gmail.com",
  "topic": "תמיכה טכנית",
  "message": "תיאור מלא של הפנייה",
  "source": "family-office-site",
  "submittedAt": "2026-02-20T12:34:56.000Z"
}

## 4) Fallback behavior
If endpoint is missing/fails and Netlify Forms fails, app falls back to `mailto:` automatically.

## 5) Anti-spam currently enabled
- Honeypot hidden field
- Minimum fill time before submit
- Cooldown between submissions

## 6) Recommended next step
If you need guaranteed delivery and CRM flow, connect a backend or automation (Make/Zapier/SendGrid/etc.).
