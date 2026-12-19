import { getCtx } from "@/server/context";
import { buildCoreData } from "@/analytics/core";
import { CoreView } from "@/components/core/CoreView";
import { PageHeader } from "@/components/ui";

export default async function CorePage() {
  const { ctx } = await getCtx();
  const data = buildCoreData(ctx);
  return (
    <div>
      <PageHeader code="02" title="Life Core" subtitle="Each cluster is one life system. Particle detail grows with the amount of information you've recorded in the selected window; neutral grey means nothing recorded. Select a cluster (or use the list) to inspect it; scrub the timeline to replay history using only what was known on each date." />
      <CoreView data={data} variant="full" />
    </div>
  );
}
