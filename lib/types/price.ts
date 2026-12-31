export interface StockPrice {
  price: number;
  change: number;
  changePercent: number;
  open: number;
  high: number;
  low: number;
  previousClose: number;
  volume: number;
  currency: string;
  /** Actual provider and market timestamp, when known. */
  source?: string;
  lastUpdated?: string;
}