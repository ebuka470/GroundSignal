export type Category = "Flooding" | "Blocked drainage" | "Waste dumping" | "Erosion" | "Water pollution" | "Damaged infrastructure";
export type ReportStatus = "Submitted" | "Under review" | "Verified" | "Monitoring" | "Resolved" | "Rejected";
export interface Observation {
  id: string;
  title: string;
  description: string;
  category: Category;
  location: string;
  state: string;
  date: string;
  status: ReportStatus;
  severity: "Low" | "Moderate" | "High";
  reports: number;
  image?: string;
  lat?: number;
  lng?: number;
  source: "Pilot example" | "Community report" | "Simulated dataset";
  reportDetails?: Record<string, string>;
}