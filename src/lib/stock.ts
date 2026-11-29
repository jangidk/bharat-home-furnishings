export type StockStatus = "in" | "low" | "out";
export const stockStatus = (stock: number, lowAt: number): StockStatus => (stock <= 0 ? "out" : stock <= lowAt ? "low" : "in");
