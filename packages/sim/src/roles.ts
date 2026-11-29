import { dollars, type Cents } from "./money.js";

/**
 * Staff roles (GDD section 7). Roles are structural: code branches on them,
 * so they live here rather than in data files. Salaries are placeholders for
 * balancing.
 */
export const ROLES = [
  "researcher",
  "ml_engineer",
  "infra_engineer",
  "data_specialist",
  "product",
  "policy_safety",
  "go_to_market",
] as const;

export type Role = (typeof ROLES)[number];

export interface RoleInfo {
  name: string;
  annualSalary: Cents;
}

export const ROLE_INFO: Record<Role, RoleInfo> = {
  researcher: { name: "Researcher", annualSalary: dollars(160_000) },
  ml_engineer: { name: "ML Engineer", annualSalary: dollars(150_000) },
  infra_engineer: { name: "Infra Engineer", annualSalary: dollars(140_000) },
  data_specialist: { name: "Data Specialist", annualSalary: dollars(110_000) },
  product: { name: "Product", annualSalary: dollars(130_000) },
  policy_safety: { name: "Policy and Safety", annualSalary: dollars(120_000) },
  go_to_market: { name: "Go-to-market", annualSalary: dollars(115_000) },
};

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}
