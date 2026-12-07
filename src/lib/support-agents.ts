export interface SupportAgent {
  id: string;
  name: string;
  gender: "female" | "male";
  role: string;
  avatar: string;
}

// 37 International Support Specialists: 17 Women + 20 Men (global roster)
export const SUPPORT_AGENTS: SupportAgent[] = [
  // 17 Women
  { id: "ag-f01", name: "Elena Vance", gender: "female", role: "Senior Vault Concierge", avatar: "https://randomuser.me/api/portraits/women/44.jpg" },
  { id: "ag-f02", name: "Sofia Lindqvist", gender: "female", role: "Bitcoin Custody Specialist", avatar: "https://randomuser.me/api/portraits/women/68.jpg" },
  { id: "ag-f03", name: "Hannah Sterling", gender: "female", role: "Client Relations Lead", avatar: "https://randomuser.me/api/portraits/women/32.jpg" },
  { id: "ag-f04", name: "Clara Moreau", gender: "female", role: "Term Yield Advisor", avatar: "https://randomuser.me/api/portraits/women/65.jpg" },
  { id: "ag-f05", name: "Nadia Al-Mansoor", gender: "female", role: "Settlement Desk", avatar: "https://randomuser.me/api/portraits/women/26.jpg" },
  { id: "ag-f06", name: "Astrid Bergstrom", gender: "female", role: "Vault Concierge", avatar: "https://randomuser.me/api/portraits/women/17.jpg" },
  { id: "ag-f07", name: "Mila Novak", gender: "female", role: "Security & Recovery", avatar: "https://randomuser.me/api/portraits/women/50.jpg" },
  { id: "ag-f08", name: "Valeria Mendoza", gender: "female", role: "Private Desk Specialist", avatar: "https://randomuser.me/api/portraits/women/75.jpg" },
  { id: "ag-f09", name: "Isabella Rossi", gender: "female", role: "Deposit Verification", avatar: "https://randomuser.me/api/portraits/women/21.jpg" },
  { id: "ag-f10", name: "Chloe Bennett", gender: "female", role: "Client Support Specialist", avatar: "https://randomuser.me/api/portraits/women/89.jpg" },
  { id: "ag-f11", name: "Daria Sokolova", gender: "female", role: "Referral Desk Lead", avatar: "https://randomuser.me/api/portraits/women/54.jpg" },
  { id: "ag-f12", name: "Maya Takahashi", gender: "female", role: "Bitcoin Desk", avatar: "https://randomuser.me/api/portraits/women/39.jpg" },
  { id: "ag-f13", name: "Amelie Laurent", gender: "female", role: "Vault Concierge", avatar: "https://randomuser.me/api/portraits/women/12.jpg" },
  { id: "ag-f14", name: "Zara Demir", gender: "female", role: "Account Specialist", avatar: "https://randomuser.me/api/portraits/women/63.jpg" },
  { id: "ag-f15", name: "Freya Hansen", gender: "female", role: "Settlement Advisor", avatar: "https://randomuser.me/api/portraits/women/29.jpg" },
  { id: "ag-f16", name: "Camila Duarte", gender: "female", role: "Client Operations", avatar: "https://randomuser.me/api/portraits/women/81.jpg" },
  { id: "ag-f17", name: "Victoria Klein", gender: "female", role: "Senior Support Advisor", avatar: "https://randomuser.me/api/portraits/women/47.jpg" },

  // 20 Men
  { id: "ag-m01", name: "Marcus Sterling", gender: "male", role: "Head of Vault Desk", avatar: "https://randomuser.me/api/portraits/men/32.jpg" },
  { id: "ag-m02", name: "Daniel Weber", gender: "male", role: "Bitcoin Custody Engineer", avatar: "https://randomuser.me/api/portraits/men/46.jpg" },
  { id: "ag-m03", name: "Ethan Gallagher", gender: "male", role: "Private Client Advisor", avatar: "https://randomuser.me/api/portraits/men/22.jpg" },
  { id: "ag-m04", name: "Lucas Meyer", gender: "male", role: "Settlement Operations", avatar: "https://randomuser.me/api/portraits/men/54.jpg" },
  { id: "ag-m05", name: "Alexei Volkov", gender: "male", role: "Security Specialist", avatar: "https://randomuser.me/api/portraits/men/61.jpg" },
  { id: "ag-m06", name: "Oliver Grant", gender: "male", role: "Vault Concierge", avatar: "https://randomuser.me/api/portraits/men/11.jpg" },
  { id: "ag-m07", name: "Matteo Conti", gender: "male", role: "Bitcoin Desk Specialist", avatar: "https://randomuser.me/api/portraits/men/36.jpg" },
  { id: "ag-m08", name: "Henrik Larsen", gender: "male", role: "Term Yield Advisor", avatar: "https://randomuser.me/api/portraits/men/75.jpg" },
  { id: "ag-m09", name: "Mateo Silva", gender: "male", role: "Client Support Lead", avatar: "https://randomuser.me/api/portraits/men/29.jpg" },
  { id: "ag-m10", name: "Julian Brooks", gender: "male", role: "Deposit Verification", avatar: "https://randomuser.me/api/portraits/men/41.jpg" },
  { id: "ag-m11", name: "Kenji Sato", gender: "male", role: "On-Chain Specialist", avatar: "https://randomuser.me/api/portraits/men/18.jpg" },
  { id: "ag-m12", name: "Roman Kovalenko", gender: "male", role: "Vault Concierge", avatar: "https://randomuser.me/api/portraits/men/67.jpg" },
  { id: "ag-m13", name: "Sebastian Roth", gender: "male", role: "Account Specialist", avatar: "https://randomuser.me/api/portraits/men/52.jpg" },
  { id: "ag-m14", name: "David Lindholm", gender: "male", role: "Client Operations", avatar: "https://randomuser.me/api/portraits/men/25.jpg" },
  { id: "ag-m15", name: "Noah Fischer", gender: "male", role: "Settlement Advisor", avatar: "https://randomuser.me/api/portraits/men/83.jpg" },
  { id: "ag-m16", name: "Gabriel Costa", gender: "male", role: "Bitcoin Desk", avatar: "https://randomuser.me/api/portraits/men/14.jpg" },
  { id: "ag-m17", name: "Adrian Popescu", gender: "male", role: "Security & Recovery", avatar: "https://randomuser.me/api/portraits/men/39.jpg" },
  { id: "ag-m18", name: "Liam O'Connor", gender: "male", role: "Private Desk Specialist", avatar: "https://randomuser.me/api/portraits/men/71.jpg" },
  { id: "ag-m19", name: "Jonas De Vries", gender: "male", role: "Support Specialist", avatar: "https://randomuser.me/api/portraits/men/48.jpg" },
  { id: "ag-m20", name: "Thomas Lind", gender: "male", role: "Senior Vault Advisor", avatar: "https://randomuser.me/api/portraits/men/59.jpg" },
];

/**
 * Deterministic-yet-organic 24/7 shift selector:
 * - Weekdays (Mon–Fri): 19–27 specialists online (always >= 19, mixed women & men)
 * - Weekends (Sat–Sun): 4–7 specialists online (mixed women & men)
 * Rotates smoothly every 20 minutes.
 */
export function getOnlineSupportAgents(now: Date = new Date()): SupportAgent[] {
  const day = now.getDay(); // 0 = Sun, 6 = Sat
  const isWeekend = day === 0 || day === 6;
  const slot = Math.floor(now.getTime() / (20 * 60 * 1000));

  const targetCount = isWeekend
    ? 4 + (slot % 4) // 4, 5, 6, or 7
    : 19 + (slot % 9); // 19..27 (always >= 19)

  // Mix women and men evenly in the online pool
  const women = SUPPORT_AGENTS.filter((a) => a.gender === "female");
  const men = SUPPORT_AGENTS.filter((a) => a.gender === "male");

  const womenCount = Math.min(women.length, Math.max(2, Math.floor(targetCount * 0.46)));
  const menCount = Math.min(men.length, targetCount - womenCount);

  const picked: SupportAgent[] = [];
  for (let i = 0; i < womenCount; i++) {
    picked.push(women[(slot * 3 + i * 2) % women.length]);
  }
  for (let i = 0; i < menCount; i++) {
    picked.push(men[(slot * 5 + i * 3) % men.length]);
  }

  // Interleave women & men for the avatar stack
  const mixed: SupportAgent[] = [];
  const maxLen = Math.max(womenCount, menCount);
  for (let i = 0; i < maxLen; i++) {
    if (i < womenCount) mixed.push(picked[i]);
    if (i < menCount) mixed.push(picked[womenCount + i]);
  }
  return mixed;
}

export function pickRandomOnlineAgent(now: Date = new Date()): SupportAgent {
  const online = getOnlineSupportAgents(now);
  return online[Math.floor(Math.random() * online.length)] ?? SUPPORT_AGENTS[0];
}
