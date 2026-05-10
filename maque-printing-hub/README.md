# Maque Printing Hub

A modern mobile-friendly React, Tailwind CSS, and Supabase web app for a printing shop. Customers can upload JPG, PNG, PDF, and DOCX files, see a live print estimate, choose payment, upload proof of payment, print a receipt, and track order status. Admins can log in, search/filter orders, download files, verify payments, update order status, and delete completed orders.

## Project Folder Structure

```txt
maque-printing-hub/
  index.html
  package.json
  postcss.config.js
  tailwind.config.js
  vite.config.js
  .env.example
  src/
    App.jsx                 # Customer app and admin dashboard
    main.jsx                # React entry point
    styles.css              # Tailwind layers and shared component classes
    lib/
      constants.js          # File rules, statuses, payment methods
      i18n.js               # English and Traditional Chinese labels
      orders.js             # Validation, reference numbers, storage helpers
      pricing.js            # Printing price calculator
      supabase.js           # Supabase client config
  supabase/
    migrations/
      001_maque_printing_hub.sql
    functions/
      new-order-email/
      payment-confirmation/
      auto-delete-completed/
```

## Features Included

- Customer landing page with `Maque Printing Hub` branding
- Mobile-first colorful printing-shop layout
- Dark mode toggle
- English and Traditional Chinese language toggle
- JPG, PNG, PDF, and DOCX validation
- 50MB max upload size
- Image and PDF previews, plus DOCX file preview details
- Upload progress indicator
- Print instructions: color mode, paper size, pages, copies, notes
- Estimated cost before checkout
- Payment methods: GCash, Maya, Credit/Debit Card, Bank Transfer, Cash on Pickup
- QR display for GCash and Maya
- Proof-of-payment upload
- Payment statuses: Unpaid, Paid, Payment Verification Pending
- Order statuses: Pending, Printing, Ready for Pickup, Completed
- Unique transaction/reference number for every order
- Printable digital receipt
- Order tracking by reference number
- Messenger contact button
- Protected Supabase Auth admin dashboard
- Admin search, filters, download links, status updates, payment confirmation, and completed-order deletion
- Supabase Edge Function templates for new-order email, payment confirmation, and optional auto-delete

## Price Calculator Logic

Edit prices in `src/lib/pricing.js`.

Current defaults:

- Black and white, short bond: ₱3 per page
- Black and white, long bond: ₱4 per page
- Colored, short bond: ₱10 per page
- Colored, long bond: ₱12 per page
- JPG/PNG handling fee: ₱2
- PDF/DOCX handling fee: ₱5

Formula:

```txt
estimated cost = pages x copies x per-page price + file handling fee
```

## Supabase Setup

1. Create a project at [Supabase](https://supabase.com).
2. In Supabase SQL Editor, run:

```sql
-- Copy and run everything from:
supabase/migrations/001_maque_printing_hub.sql
```

This creates:

- `orders` table
- `profiles` table
- private storage buckets: `print-files`, `payment-proofs`
- row-level security policies
- admin-only order management rules
- a safe `get_order_status()` RPC for public order tracking

## Create an Admin User

1. Go to Supabase Authentication.
2. Create a user with email and password.
3. Run this SQL, replacing the email:

```sql
update public.profiles
set role = 'admin'
where email = 'admin@example.com';
```

Only users with `role = 'admin'` can read, update, download, or delete orders.

## Environment Variables

Copy `.env.example` to `.env`:

```txt
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-public-anon-key
VITE_MESSENGER_URL=https://m.me/your-page-name
VITE_GCASH_QR_VALUE=GCash payment details for Maque Printing Hub
VITE_MAYA_QR_VALUE=Maya payment details for Maque Printing Hub
```

The QR values can be payment text, account details, or a provider-supported payment URI.

## Run Locally

Install dependencies:

```bash
npm install
```

Start the app:

```bash
npm run dev
```

Open:

```txt
http://localhost:5173
```

Build for production:

```bash
npm run build
```

Preview production build:

```bash
npm run preview
```

## Deploy Online

### Frontend

Recommended hosts:

- Vercel
- Netlify
- Cloudflare Pages

Build settings:

```txt
Build command: npm run build
Publish directory: dist
```

Add the same environment variables from `.env.example` in your hosting provider dashboard.

### Supabase Edge Functions

Install the Supabase CLI, log in, and deploy:

```bash
supabase functions deploy new-order-email
supabase functions deploy payment-confirmation
supabase functions deploy auto-delete-completed
```

Set provider secrets:

```bash
supabase secrets set RESEND_API_KEY=your-key
supabase secrets set TWILIO_AUTH_TOKEN=your-token
```

The function files currently log events and include comments showing where to connect your email or SMS provider.

## Auto-Delete Completed Orders

The app includes an `auto_delete_enabled` column and an `auto-delete-completed` Edge Function. Schedule it with Supabase cron or an external scheduler to remove completed orders older than 30 days when auto-delete is enabled.

## Security Notes

- The frontend never stores service-role keys.
- Storage buckets are private.
- Customers can upload allowed files but cannot browse private files.
- Admin downloads use short-lived signed URLs.
- Admin dashboard requires Supabase Auth plus `profiles.role = 'admin'`.
- Unsupported file types and files over 50MB are blocked in the UI and by Supabase storage bucket settings.
