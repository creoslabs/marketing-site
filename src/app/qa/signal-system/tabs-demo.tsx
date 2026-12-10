"use client";

import { useState } from "react";
import { Tabs } from "@/components/signal/signal-tabs";

// The state-holding Tabs primitive on the reference sheet (Settings uses link tabs, the report keeps its own).
export function TabsDemo() {
  const [v, setV] = useState("overview");
  return (
    <div>
      <Tabs label="Example tabs" idPrefix="demo" value={v} onChange={setV} options={[{ value: "overview", label: "Overview" }, { value: "creative", label: "Creative" }, { value: "technical", label: "Technical" }]} />
      <div role="tabpanel" id={`demo-panel-${v}`} aria-labelledby={`demo-${v}`} />
    </div>
  );
}
