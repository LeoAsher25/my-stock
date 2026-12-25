import type { Stock } from "./screen";

export type ScreenerData = {
  updated: string;
  priceDate: string;
  divYears: number[];
  fsYears: number[];
  stocks: Stock[];
};

export type Notes = {
  date: string;
  stocks: Record<string, string>;
};
