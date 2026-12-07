import type { Metadata } from "next";

export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") || "https://81lb.com";

export const SITE_NAME = "81LB";
export const SITE_TITLE = "81LB — Locked Bitcoin Term Wallet";
export const SITE_DESCRIPTION =
  "8 (Continuity) · 1 (Single Asset — Bitcoin) · LB (Locked Bitcoin). Choose a fixed Bitcoin term (Monthly, Quarterly, Annual), preview your internal BTC valuation and commission upfront, and protect your account with 12-word cryptographic recovery.";

export const FAQ_ITEMS = [
  {
    q: "What does 81LB stand for?",
    qAz: "81LB adı nəyi ifadə edir?",
    a: "8 represents continuity (∞) and long-term discipline; 1 stands for a single core asset — Bitcoin only; and LB stands for Locked Bitcoin, reflecting fixed-term commitment with transparent rules.",
    aAz: "8 — sonsuzluq (∞) və davamlılığı; 1 — yalnız bir əsas aktivi (Bitcoin); LB isə Locked Bitcoin (Kilidli Bitcoin) — sabit müddətli və şəffaf intizamı ifadə edir.",
  },
  {
    q: "What happens at maturity?",
    qAz: "Müddət bitdikdə nə baş verir?",
    a: "Your Locked Bitcoin principal returns automatically to your available balance, and accrued term earnings are credited to your settled USD balance.",
    aAz: "Kilidlənmiş BTC əsas məbləğiniz avtomatik olaraq sərbəst balansınıza qayıdır, hesablanmış müddət gəliri isə sərbəst USD balansınıza köçürülür.",
  },
  {
    q: "How is my commission calculated?",
    qAz: "Komissiya və gəlir necə hesablanır?",
    a: "Multiply the BTC amount by the opening internal USD price (market quote plus spread) and the selected term's commission rate (1% Monthly, 5% Quarterly, or 22% Annual plus any qualifying referral boost).",
    aAz: "BTC məbləği açılış daxili USD qiymətinə (bazar qiyməti + spred) və seçilmiş müddətin faiz dərəcəsinə (Aylıq 1%, Rüblük 5%, İllik 22% + referal əlavəsi) vurulur.",
  },
  {
    q: "Can I unlock a Locked Bitcoin position early?",
    qAz: "Kilidli Bitcoin pozisiyasını vaxtından əvvəl aça bilərəmmi?",
    a: "A confirmed Locked Bitcoin position stays locked until its exact maturity date. Review the term horizon, internal valuation, and unlock date carefully before confirming.",
    aAz: "Təsdiqlənmiş Kilidli Bitcoin pozisiyası konkret bitmə tarixinə qədər kilidli qalır. Təsdiqdən əvvəl müddəti və açılma tarixini yoxlayın.",
  },
  {
    q: "Where are my account and 12 recovery words stored?",
    qAz: "Hesabım və 12 bərpa sözü harada saxlanılır?",
    a: "Your profile, balances, and positions are protected with encrypted server-side access controls. Your 12 BIP39 recovery words never leave your device—only a derived Ed25519 public key is stored for cryptographic password recovery.",
    aAz: "Profiliniz, balanslarınız və pozisiyalarınız şifrələnmiş server təhlükəsizliyi ilə qorunur. 12 bərpa sözü heç vaxt cihazınızı tərk etmir — serverdə yalnız törədilmiş Ed25519 açıq açar saxlanılır.",
  },
  {
    q: "How does the referral boost work?",
    qAz: "Referal bonusu necə işləyir?",
    a: "Share your invite code when friends register. Once an invited profile opens a qualifying Locked Bitcoin position of at least 0.001 BTC, you receive +1 percentage point annualized (+1/12% Monthly, +1/4% Quarterly, +1% Annual) on future positions.",
    aAz: "Dəvət kodunuzu paylaşın. Dəvət olunan hesab ən azı 0.001 BTC həcmində uyğun Kilidli Bitcoin pozisiyası açdıqdan sonra gələcək paketlərinizə illik +1 faiz bəndi əlavə olunur.",
  },
] as const;

export function buildRootMetadata(): Metadata {
  return {
    metadataBase: new URL(SITE_URL),
    title: {
      default: SITE_TITLE,
      template: `%s · ${SITE_NAME}`,
    },
    description: SITE_DESCRIPTION,
    applicationName: SITE_NAME,
    keywords: [
      "81LB",
      "Locked Bitcoin",
      "Bitcoin term wallet",
      "BTC term plans",
      "single asset Bitcoin wallet",
      "12-word recovery wallet",
      "Kilidli Bitcoin",
      "Bitcoin müddətli cüzdan",
    ],
    authors: [{ name: SITE_NAME, url: SITE_URL }],
    creator: SITE_NAME,
    publisher: SITE_NAME,
    alternates: {
      canonical: "/",
      languages: {
        en: "/",
        az: "/?lang=az",
      },
    },
    openGraph: {
      type: "website",
      locale: "en_US",
      alternateLocale: ["az_AZ"],
      url: SITE_URL,
      siteName: SITE_NAME,
      title: SITE_TITLE,
      description: SITE_DESCRIPTION,
      images: [
        {
          url: "/media/hero-cards.webp",
          width: 1200,
          height: 630,
          alt: "81LB Locked Bitcoin virtual wallet cards",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: SITE_TITLE,
      description: SITE_DESCRIPTION,
      images: ["/media/hero-cards.webp"],
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-video-preview": -1,
        "max-image-preview": "large",
        "max-snippet": -1,
      },
    },
    category: "finance",
  };
}

export function buildStructuredDataGraph() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${SITE_URL}/#organization`,
        name: SITE_NAME,
        url: SITE_URL,
        logo: {
          "@type": "ImageObject",
          url: `${SITE_URL}/icon.svg`,
        },
      },
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#website`,
        url: SITE_URL,
        name: SITE_NAME,
        description: SITE_DESCRIPTION,
        publisher: { "@id": `${SITE_URL}/#organization` },
        inLanguage: ["en", "az"],
      },
      {
        "@type": "SoftwareApplication",
        "@id": `${SITE_URL}/#app`,
        name: "81LB — Locked Bitcoin Term Wallet",
        applicationCategory: "FinanceApplication",
        operatingSystem: "Web, iOS, Android",
        url: SITE_URL,
        description: SITE_DESCRIPTION,
        offers: {
          "@type": "Offer",
          price: "0",
          priceCurrency: "USD",
        },
        publisher: { "@id": `${SITE_URL}/#organization` },
      },
      {
        "@type": "FAQPage",
        "@id": `${SITE_URL}/#faq`,
        mainEntity: FAQ_ITEMS.map((item) => ({
          "@type": "Question",
          name: item.q,
          acceptedAnswer: {
            "@type": "Answer",
            text: item.a,
          },
        })),
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${SITE_URL}/#breadcrumb`,
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Home",
            item: SITE_URL,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "Locked Bitcoin Plans",
            item: `${SITE_URL}/#plans`,
          },
          {
            "@type": "ListItem",
            position: 3,
            name: "Wallet",
            item: `${SITE_URL}/#overview`,
          },
        ],
      },
    ],
  };
}
