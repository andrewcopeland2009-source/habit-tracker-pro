"use client";
import { Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui";
import { ActionButton } from "@/components/ui/actions";
import { saveReportSnapshotAction, deleteReportSnapshotAction } from "@/app/actions/misc";

export function SaveSnapshot({ kind, anchor }: { kind: "weekly" | "monthly"; anchor: string }) {
  return <ActionButton run={() => saveReportSnapshotAction(kind, anchor)}><Save size={12} />Save snapshot</ActionButton>;
}
export function DeleteSnapshot({ id }: { id: number }) {
  return <ActionButton variant="ghost" run={() => deleteReportSnapshotAction(id)} confirm="Delete?"><Trash2 size={11} /></ActionButton>;
}
export function PrintButton() {
  return <Button variant="primary" onClick={() => window.print()}>Print / save as PDF</Button>;
}
