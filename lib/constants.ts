// Shared constants. Used by both the browser (upload form) and the server (API routes),
// so the rules are written once and can never disagree.

export const BUCKET = "claim-files";
export const MAX_FILE_BYTES = 25 * 1024 * 1024; // 25 MB per file
export const MAX_PHOTOS = 20;

export const FILE_TYPES = ["carrier", "contractor", "measurement", "photo"] as const;
export type FileType = (typeof FILE_TYPES)[number];

export const ALLOWED_MIME: Record<FileType, string[]> = {
  carrier: ["application/pdf"],
  contractor: ["application/pdf"],
  measurement: ["application/pdf"],
  photo: ["image/jpeg", "image/png", "image/webp"],
};

export const CLAIM_STATUSES = ["draft", "processing", "ready", "sent", "failed"] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];
