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

// Items that are often left out of insurance estimates. The photo step only flags one when a photo shows evidence for it
// AND the carrier estimate has no line matching one of its keywords. `keywords` are compared to lowercase letters+digits only.
export const CHECKLIST = [
  { id: "drip_edge", name: "Drip edge", keywords: ["dripedge", "dripedg"], hint: "metal edge flashing along eaves/rakes missing or damaged" },
  { id: "starter", name: "Starter strip", keywords: ["starter"], hint: "eave edge where shingles are replaced" },
  { id: "ice_water", name: "Ice & water shield", keywords: ["icewater", "icewatershield", "iceandwater"], hint: "valleys, eaves or low-slope areas needing waterproof membrane" },
  { id: "underlayment", name: "Synthetic underlayment", keywords: ["underlayment", "felt"], hint: "exposed deck where roofing is removed or damaged" },
  { id: "ridge_cap", name: "Hip & ridge cap", keywords: ["ridgecap", "hipridge", "hipandridge", "ridge"], hint: "damaged or lifted ridge/hip caps" },
  { id: "pipe_jack", name: "Pipe jack / plumbing vent flashing", keywords: ["pipejack", "plumbingvent", "ventflashing", "stackflashing"], hint: "damaged boots around plumbing vents" },
  { id: "step_flashing", name: "Step flashing", keywords: ["stepflashing"], hint: "roof-to-wall junctions" },
  { id: "chimney_flashing", name: "Chimney flashing", keywords: ["chimneyflashing", "counterflashing"], hint: "flashing around a chimney" },
  { id: "valley_metal", name: "Valley metal", keywords: ["valleymetal", "valleyflashing"], hint: "metal valley lining damaged or exposed" },
  { id: "roof_vent", name: "Roof vent / ridge vent", keywords: ["roofvent", "ridgevent", "boxvent", "turbine"], hint: "damaged ventilation components" },
  { id: "debris_haul", name: "Debris removal / haul-off", keywords: ["haul", "debris", "dumpster"], hint: "tear-off waste that must be disposed" },
  { id: "steep_high", name: "Steep roof / high roof charge", keywords: ["steep", "highroof", "2story", "twostory"], hint: "visibly steep pitch or multi-story access" },
] as const;
export type ChecklistId = (typeof CHECKLIST)[number]["id"];
