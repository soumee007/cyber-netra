export type DashboardModuleLink = {
  label: string;
  href: string;
  summary: string;
};

export const dashboardModules: DashboardModuleLink[] = [
  { label: "Overview", href: "/dashboard", summary: "Account activity and security posture." },
  { label: "CASEBRIDGE", href: "/dashboard/casebridge", summary: "Document incidents, track recovery steps, and prepare a report package." },
  { label: "Device Guardian", href: "/dashboard/devices", summary: "Registered devices and defensive checks." },
  { label: "Cyber NETRA", href: "/dashboard/netra", summary: "Media safety and victim-support workflows." },
  { label: "Vulnerability Centre", href: "/dashboard/vulnerabilities", summary: "Review tracked vulnerability records." },
  { label: "Threat Intel & Dark-Web", href: "/dashboard/threats", summary: "Threat views and owned-domain exposure tools." },
  { label: "Security Modules & Posture", href: "/dashboard/security-modules", summary: "Authorised configuration posture checks." },
  { label: "Citizen Safety", href: "/dashboard/citizens", summary: "Cyber safety guidance and citizen tools." },
  { label: "Cyber NETRA RecoveryOS", href: "/dashboard/recovery", summary: "Recovery plans, backup metadata, and tabletop drills." },
  { label: "AI Security Copilot", href: "/dashboard/ai-copilot", summary: "Human-reviewed defensive analysis." },
  { label: "AdversaryMind Lab", href: "/dashboard/lab", summary: "Authorised, defensive security exercises." },
  { label: "CyberSOS", href: "/dashboard/cybersos", summary: "Incident guidance and response records." },
  { label: "Student Academy", href: "/dashboard/academy", summary: "Cybersecurity learning resources." },
  { label: "Reports", href: "/dashboard/reports", summary: "Account-scoped reports and history." },
  { label: "Privacy & MFA", href: "/dashboard/privacy", summary: "Manage account security and privacy." },
  { label: "Admin & Integrations", href: "/dashboard/admin", summary: "Role-limited organisation settings." },
  { label: "Documentation", href: "/dashboard/docs", summary: "Platform setup and module guidance." },
];
