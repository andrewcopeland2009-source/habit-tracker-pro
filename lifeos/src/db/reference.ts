/**
 * Reference benchmarks shipped with LIFE//OS. These are official RECOMMENDATIONS, not population distributions,
 * so no percentile is ever computed from them. Values were transcribed from the cited publications by the developer
 * and are labelled "transcribed" — verify against the source before relying on them.
 */
import { eq } from "drizzle-orm";
import * as s from "./schema";
import type { Conn } from "./client";

const REFS = [
  {
    source: { organization: "American Academy of Sleep Medicine (AASM)", title: "Recommended Amount of Sleep for Pediatric Populations: A Consensus Statement (Paruthi et al., J Clin Sleep Med 2016;12(6):785–786)", url: "https://doi.org/10.5664/jcsm.5866", publicationDate: "2016-06", datasetYear: "2016" },
    items: [{ category: "sleep", metricKey: "sleep.duration", label: "Sleep duration — teenagers", definition: "Hours of sleep per 24 hours recommended on a regular basis to promote optimal health.", unit: "h", demographic: "Teenagers 13–18 years", ageRanges: ["13-17"], region: "Consensus statement (United States professional body)", rangeMin: 8, rangeMax: 10, limitations: "Population-level recommendation; individual needs vary. Not a diagnostic threshold." }],
  },
  {
    source: { organization: "AASM & Sleep Research Society", title: "Recommended Amount of Sleep for a Healthy Adult: A Joint Consensus Statement (Watson et al., J Clin Sleep Med 2015;11(6):591–592)", url: "https://doi.org/10.5664/jcsm.4758", publicationDate: "2015-06", datasetYear: "2015" },
    items: [{ category: "sleep", metricKey: "sleep.duration", label: "Sleep duration — adults", definition: "Adults should sleep 7 or more hours per night on a regular basis to promote optimal health.", unit: "h", demographic: "Adults 18–60 years", ageRanges: ["18-24", "25-34", "35-49", "50-64"], region: "Consensus statement (United States professional bodies)", rangeMin: 7, rangeMax: null, limitations: "Minimum recommendation, not an optimum. Individual needs vary; very long sleep may also warrant attention." }],
  },
  {
    source: { organization: "U.S. Department of Health and Human Services", title: "Physical Activity Guidelines for Americans, 2nd edition", url: "https://health.gov/sites/default/files/2019-09/Physical_Activity_Guidelines_2nd_edition.pdf", publicationDate: "2018-11", datasetYear: "2018" },
    items: [
      { category: "activity", metricKey: "act.weeklyMinutes", label: "Physical activity — adults", definition: "At least 150–300 minutes per week of moderate-intensity aerobic activity (or 75–150 vigorous), plus muscle-strengthening on 2 or more days per week.", unit: "min/week", demographic: "Adults 18+", ageRanges: ["18-24", "25-34", "35-49", "50-64", "65+"], region: "United States", rangeMin: 150, rangeMax: 300, limitations: "LIFE//OS logs total activity minutes, not intensity, so the comparison is approximate." },
      { category: "activity", metricKey: "act.dailyMinutes", label: "Physical activity — youth", definition: "60 minutes or more of moderate-to-vigorous physical activity daily, including vigorous, muscle- and bone-strengthening activity on at least 3 days per week.", unit: "min/day", demographic: "Children and adolescents 6–17", ageRanges: ["13-17"], region: "United States", rangeMin: 60, rangeMax: null, limitations: "LIFE//OS logs total activity minutes, not intensity, so the comparison is approximate." },
    ],
  },
];

export function ensureReferenceBenchmarks(c: Conn) {
  const has = c.db.select().from(s.benchmarkSources).where(eq(s.benchmarkSources.verification, "transcribed")).all();
  if (has.length) return;
  c.sqlite.transaction(() => {
    for (const r of REFS) {
      const id = c.db.insert(s.benchmarkSources).values({ ...r.source, verification: "transcribed", notes: "Transcribed by the developer from the cited publication; not re-verified online in this build." }).returning({ id: s.benchmarkSources.id }).get().id;
      for (const it of r.items) c.db.insert(s.benchmarks).values({ sourceId: id, kind: "recommendation", ...it, ageRanges: JSON.stringify(it.ageRanges), sampleInfo: null, median: null, distribution: null }).run();
    }
  })();
}
