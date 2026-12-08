# Shubham Gayke Personal LMS

A Next.js + MongoDB Atlas personal Learning Management System built for single-project Vercel deployment. Students can access lecture notes (PDF, PPT/PPTX, Images) in a secure view-only canvas viewer (with selection, copying, printing, and direct file downloading disabled) and open the AWS Cloud Computing Google Drive video playlist.

## Quick Setup

1. Open `.env` in the project root and paste your MongoDB Atlas connection string and admin password:

```env
MONGODB_URI="mongodb+srv://<username>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority"
MONGODB_DB="personal_lms"

ADMIN_USERNAME="shubham gayke"
ADMIN_PASSWORD="your-strong-admin-password"
AUTH_SECRET="your-random-32-plus-char-secret"
```

2. Run locally:

```bash
npm install
npm run dev
```

3. Open:
   - Student Portal: `http://localhost:3000`
   - Admin Portal (`shubham gayke`): `http://localhost:3000/admin`

## Vercel Deployment

Deploy this repository directly on Vercel. Add `MONGODB_URI`, `MONGODB_DB`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, and `AUTH_SECRET` in **Project Settings → Environment Variables**.

- Uploaded PDF, PPT/PPTX, and image files are chunked into 1.5 MB segments inside MongoDB Atlas (`lecture_chunks`), staying safely under Vercel's 4.5 MB serverless request/response body limit and MongoDB's 16 MB document limit.
- No separate backend server or S3 bucket is required.
