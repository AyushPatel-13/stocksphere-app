// Legacy interface retained for callers until the symbol feed is available.
export const getEvents: (symbol: string) => Promise<never[]> = async () => [];
