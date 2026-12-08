/** GE tax: 2% of the sale price per item, rounded down, capped at 5M, items sold under 50 gp are exempt. */
export const GE_TAX_RATE = 0.02;
export const GE_TAX_CAP = 5_000_000;
export const GE_TAX_EXEMPT_BELOW = 50;

export const calculateGeTax = (sellPrice: number): number => {
    if (sellPrice < GE_TAX_EXEMPT_BELOW) return 0;
    return Math.min(Math.floor(sellPrice * GE_TAX_RATE), GE_TAX_CAP);
};

/** Lowest sell price at which, after tax, you get back at least what you paid. */
export const breakEvenSellPrice = (purchasePrice: number): number => {
    if (purchasePrice <= 0) return 0;
    if (purchasePrice < GE_TAX_EXEMPT_BELOW) return purchasePrice;
    // Once the cap applies, tax is a flat 5M.
    if (purchasePrice + GE_TAX_CAP >= GE_TAX_CAP / GE_TAX_RATE) return purchasePrice + GE_TAX_CAP;
    let price = Math.ceil(purchasePrice / (1 - GE_TAX_RATE));
    // Correct for floor() rounding in the tax.
    while (price - 1 - calculateGeTax(price - 1) >= purchasePrice) price--;
    while (price - calculateGeTax(price) < purchasePrice) price++;
    return price;
};
