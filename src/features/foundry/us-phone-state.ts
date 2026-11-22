import regions from "./us-phone-regions.json" with { type: "json" };

const areaCodes: Record<string, string> = regions.areaCodes;
const states: Record<string, { name: string; lat: number; lng: number }> = regions.states;

export function usPhoneState(phone: string | null, countryCode?: string) {
  if (countryCode !== "US") return null;
  const areaCode = phone?.match(/^\+1(\d{3})/)?.[1];
  const stateCode = areaCode && areaCodes[areaCode];
  const state = stateCode && states[stateCode];
  return state && areaCode ? { ...state, areaCode } : null;
}
