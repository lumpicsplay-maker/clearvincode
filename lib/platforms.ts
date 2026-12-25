export type Region = "us" | "eu";
export type Platform = { id: string; name: string; region: Region };

const list = (region: Region, names: string[]): Platform[] =>
  names.map((name) => ({ id: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"), name, region }));

export const PLATFORMS: Platform[] = [
  ...list("us", ["CARFAX", "AutoCheck", "Copart", "IAA", "EpicVIN", "ClearVin", "VINCheck.info", "VinAudit", "Bumper", "Stat.vin", "BidFax", "Poctra"]),
  ...list("eu", ["carVertical", "autoDNA", "mobile.de", "AutoScout24", "eCarsTrade", "BCA Europe", "OPENLANE Europe", "HPI Check", "TotalCarCheck", "Cebia", "HistoVec", "DAT"]),
];
const byId = new Map(PLATFORMS.map((p) => [p.id, p]));
export const isPlatform = (id: string) => byId.has(id);
export const platformName = (id: string) => byId.get(id)?.name ?? id;
