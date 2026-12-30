// OpenList's directory of practices and its country guides. No DOM: the page, the
// action bridge's hidden frame and the Node tests use it.
import { OpenListRules } from "./openlist-core.js";
import { COUNTRIES, DIRECTORY } from "./hub-data.js";

/**
 * Reads the directory and the country guides.
 */
export class Directory {
  /**
   * The practices OpenList knows in a country, those serving the area first.
   *
   * :param args: {country, area}.
   * :return: {country, area, practices, note} or {ok: false, reason}.
   */
  static list(args) {
    const country = args?.country;
    if (!COUNTRIES[country]) {
      return { ok: false, reason: "OpenList covers IE, UK, CA and US." };
    }
    const key = OpenListRules.routingKey(country, args?.area || "");
    const practices = DIRECTORY.filter((p) => p.country === country)
      .map((p) => ({
        id: p.id,
        name: p.name,
        city: p.city,
        areasServed: p.areas,
        servesYourArea: key ? p.areas.includes(key) : null,
        page: p.page,
        networkTool: p.network_tool,
        networkUrl: p.network_url,
        statusFile: p.status_file,
        demo: true,
      }))
      .sort((a, b) => Number(b.servesYourArea) - Number(a.servesYourArea));
    return { country, area: key, practices, note: "Statuses change: ask each practice for today's answer." };
  }

  /**
   * The guide for one country.
   *
   * :param args: {country}.
   * :return: The guide, or {ok: false, reason}.
   */
  static guide(args) {
    const code = args?.country;
    const country = COUNTRIES[code];
    if (!country) {
      return { ok: false, reason: "OpenList covers IE, UK, CA and US." };
    }
    return {
      country: code,
      name: country.name,
      problem: country.problem,
      stats: country.stats,
      patientTypes: country.patient_types,
      areaLabel: country.area_label,
      whenRefused: country.refused_route,
      officialFinder: country.official_finder,
    };
  }
}
