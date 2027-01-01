/** The headings of the full menu, in order. */
export const NAV_SECTIONS = ["Markets", "Research", "Community", "Your money"] as const;

export type NavItem = {
  label: string;
  href: string;
  icon: string;
  section: (typeof NAV_SECTIONS)[number];
  /** Also shown in the top bar on wide screens. Everything is in the full menu. */
  primary?: boolean;
};

/** The navbar's links, in order. Each href is a real route under app/. */
export const navigation: NavItem[] = [
  { label: "Markets", href: "/explore", icon: "📊", section: "Markets", primary: true },
  { label: "Indices", href: "/indices", icon: "🌐", section: "Markets" },
  { label: "ETFs", href: "/etfs", icon: "📦", section: "Markets" },
  { label: "Crypto", href: "/crypto", icon: "₿", section: "Markets" },
  { label: "Bonds", href: "/bonds", icon: "🏛️", section: "Markets" },
  { label: "Commodities", href: "/commodities", icon: "🛢️", section: "Markets" },
  { label: "Watchlist", href: "/watchlist", icon: "⭐", section: "Your money", primary: true },
  { label: "Portfolio", href: "/portfolio", icon: "💼", section: "Your money", primary: true },
  { label: "Paper trade", href: "/paper", icon: "🧪", section: "Your money" },
  { label: "Community", href: "/community", icon: "🌍", section: "Community", primary: true },
  { label: "Predictions", href: "/predictions", icon: "🎯", section: "Community" },
  { label: "Theses", href: "/theses", icon: "✍️", section: "Community" },
  { label: "Trending", href: "/trending", icon: "🔥", section: "Research" },
  { label: "AI Research", href: "/research", icon: "✦", section: "Research" },
  { label: "News", href: "/news", icon: "📰", section: "Research", primary: true },
  { label: "Screener", href: "/screener", icon: "📈", section: "Research", primary: true },
  { label: "Backtest", href: "/backtest", icon: "🧮", section: "Your money" },
  { label: "Events", href: "/events", icon: "📅", section: "Research" },
  { label: "Earnings", href: "/earnings", icon: "🧾", section: "Research" },
  { label: "Impact map", href: "/impact", icon: "🕸️", section: "Research" },
  { label: "IPOs", href: "/ipo", icon: "🚀", section: "Markets" },
  { label: "Heatmap", href: "/heatmap", icon: "🗺️", section: "Markets" },
  { label: "Alerts", href: "/alerts", icon: "🔔", section: "Your money" },
];
