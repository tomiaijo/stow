import branding from "../../../config/branding.json";

export type AppBranding = {
  productDescription: string;
  productName: string;
  productTagline: string;
};

export const appBranding: AppBranding = branding;

export const buildPageTitle = (pageTitle?: string) =>
  pageTitle ? `${pageTitle} | ${appBranding.productName}` : appBranding.productName;
