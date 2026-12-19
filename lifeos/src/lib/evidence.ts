/**
 * Longevity-relevant factors shown in the evidence map. Each entry summarises what the cited source states in
 * general terms; LIFE//OS never converts these into life-expectancy, "biological age" or years-gained estimates.
 * Evidence levels:
 *  - established: consistent conclusions in official public-health guidance.
 *  - observational: strong, repeated associations in large observational studies; causality less certain.
 *  - emerging: newer or less replicated findings.
 * Sources were transcribed by the developer; verify before relying on them.
 */
export type EvidenceLevel = "established" | "observational" | "emerging";
export interface EvidenceFactor {
  key: string; label: string; system: string; level: EvidenceLevel; summary: string; measure: string;
  sources: { org: string; title: string; url: string; year: string }[];
}

export const EVIDENCE: EvidenceFactor[] = [
  { key: "activity", label: "Regular physical activity", system: "fitness", level: "established",
    summary: "Public-health guidance concludes that regular moderate-to-vigorous physical activity is associated with lower risk of all-cause mortality and many chronic conditions, with benefits beginning at amounts below the recommended level.",
    measure: "Active days and minutes from your check-ins.",
    sources: [{ org: "U.S. HHS", title: "Physical Activity Guidelines for Americans, 2nd edition", url: "https://health.gov/sites/default/files/2019-09/Physical_Activity_Guidelines_2nd_edition.pdf", year: "2018" }] },
  { key: "sedentary", label: "Less prolonged sitting", system: "fitness", level: "established",
    summary: "The same guidelines advise moving more and sitting less; replacing sedentary time with activity of any intensity is described as beneficial.",
    measure: "Recreational screen time as a partial proxy (it does not capture all sitting).",
    sources: [{ org: "U.S. HHS", title: "Physical Activity Guidelines for Americans, 2nd edition", url: "https://health.gov/sites/default/files/2019-09/Physical_Activity_Guidelines_2nd_edition.pdf", year: "2018" }] },
  { key: "sleep", label: "Sufficient sleep", system: "health", level: "established",
    summary: "Professional consensus statements recommend 8–10 hours for teenagers and 7 or more hours for adults on a regular basis to promote optimal health.",
    measure: "Sleep duration from bedtime/onset and wake time.",
    sources: [
      { org: "AASM", title: "Recommended Amount of Sleep for Pediatric Populations (J Clin Sleep Med 2016)", url: "https://doi.org/10.5664/jcsm.5866", year: "2016" },
      { org: "AASM & SRS", title: "Recommended Amount of Sleep for a Healthy Adult (J Clin Sleep Med 2015)", url: "https://doi.org/10.5664/jcsm.4758", year: "2015" }] },
  { key: "regularity", label: "Regular sleep timing", system: "recovery", level: "emerging",
    summary: "Large observational studies have reported that more regular sleep–wake timing is associated with lower mortality risk, in some analyses independently of duration. Findings are recent and observational.",
    measure: "Bedtime variability (standard deviation) from your check-ins.",
    sources: [{ org: "SLEEP (journal)", title: "Windred et al., Sleep regularity is a stronger predictor of mortality risk than sleep duration", url: "https://doi.org/10.1093/sleep/zsad253", year: "2024" }] },
  { key: "tobacco", label: "Avoiding tobacco and nicotine", system: "habits", level: "established",
    summary: "Public-health agencies identify tobacco use as a leading preventable cause of disease and death; nicotine is addictive and harmful to adolescent brain development.",
    measure: "Any cessation habit you track (successful days, cravings).",
    sources: [{ org: "U.S. CDC", title: "Smoking and Tobacco Use", url: "https://www.cdc.gov/tobacco/", year: "current" }] },
  { key: "social", label: "Social connection", system: "social", level: "observational",
    summary: "A U.S. Surgeon General advisory reviews evidence that social isolation and loneliness are associated with higher risk of premature death and several health conditions.",
    measure: "Social time, conversations and meaningful interactions.",
    sources: [{ org: "U.S. Surgeon General", title: "Our Epidemic of Loneliness and Isolation (Advisory)", url: "https://www.hhs.gov/sites/default/files/surgeon-general-social-connection-advisory.pdf", year: "2023" }] },
  { key: "fitness", label: "Cardiorespiratory fitness", system: "fitness", level: "observational",
    summary: "Large cohort studies report that higher measured cardiorespiratory fitness is associated with lower long-term mortality. LIFE//OS does not measure fitness directly.",
    measure: "Not measured — training sessions and activity are indirect context only.",
    sources: [{ org: "JAMA Network Open", title: "Mandsager et al., Association of Cardiorespiratory Fitness With Long-term Mortality", url: "https://doi.org/10.1001/jamanetworkopen.2018.3605", year: "2018" }] },
  { key: "diet", label: "Overall dietary pattern", system: "health", level: "established",
    summary: "National dietary guidelines emphasise a healthy dietary pattern across life stages. LIFE//OS records only meal regularity, not diet quality, and does not track calories.",
    measure: "Meal regularity (yes / partial / no).",
    sources: [{ org: "USDA & HHS", title: "Dietary Guidelines for Americans, 2020–2025", url: "https://www.dietaryguidelines.gov/", year: "2020" }] },
  { key: "stress", label: "Managing stress", system: "mind", level: "observational",
    summary: "Health agencies describe long-term stress as able to affect physical and mental health, and recommend coping strategies and seeking support when stress feels overwhelming.",
    measure: "Self-rated stress and coping strategies.",
    sources: [{ org: "NIMH", title: "I'm So Stressed Out! Fact Sheet", url: "https://www.nimh.nih.gov/health/publications/so-stressed-out-fact-sheet", year: "current" }] },
];
