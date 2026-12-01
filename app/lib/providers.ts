export interface ProviderDefinition {
  id: string;
  name: string;
  description: string;
  capabilities: ReadonlyArray<"activities" | "file-import">;
  accent: string;
}

export const providers: ProviderDefinition[] = [
  {
    id: "garmin",
    name: "Garmin Connect",
    description: "Bring your recorded runs and rides into one training history.",
    capabilities: ["activities", "file-import"],
    accent: "#183a74",
  },
];

export const garminProvider = providers[0];
export const garminPersonalKeyUrl = "https://connect.garmin.com/app/settings/personalApiToken";

export function activitySourceLabel(origins: string[] = ["fit_upload"], detailLevel = "full"): string {
  if (origins.includes("garmin_personal_api")) return detailLevel === "summary" ? "Garmin summary" : origins.includes("fit_upload") ? "Garmin + uploaded FIT" : "Garmin FIT";
  return "Uploaded FIT";
}
