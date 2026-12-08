export const ADMIN_DISPLAY_NAME = "Shubham Gayke";
export const DEFAULT_ADMIN_USERNAME = "shubham gayke";

export const AWS_DRIVE_PLAYLIST = {
  id: "aws-cloud-computing-primary",
  title: "AWS Cloud Computing Video Lectures",
  topic: "AWS Cloud Computing",
  description:
    "Full lecture playlist covering AWS core services, EC2, VPC, S3, IAM, Lambda, and cloud architecture. Opens directly in Google Drive.",
  driveUrl:
    "https://drive.google.com/drive/folders/1zRp1fKjTHWcNMSBeSw9SuIvYwth9xt5Z?usp=sharing",
  isPrimary: true,
} as const;

export const ALLOWED_SUBJECTS = [
  "AWS Cloud Computing",
  "Cloud Architecture",
  "Networking & Security",
  "DevOps & Containers",
  "Databases & Storage",
  "General Lecture Notes",
] as const;

// 1.5 MB raw binary per chunk -> ~2 MB base64/multipart JSON, safely under Vercel's 4.5 MB limit
export const UPLOAD_CHUNK_SIZE_BYTES = 1_500_000;
export const MAX_FILE_SIZE_BYTES = 45 * 1024 * 1024; // 45 MB max per lecture note
