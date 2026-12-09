"use client";

import { useState } from "react";
import { Segmented, Switch } from "@/components/app/controls";
import { appStyles as s } from "@/components/app/ui";

// The interactive controls of the design-system sheet. Client-side only so they can hold state.
export function Preview() {
  const [view, setView] = useState("grid");
  const [on, setOn] = useState(true);
  return (
    <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "center" }}>
      <input className={s.input} placeholder="Text input" aria-label="Text input" style={{ width: 220 }} />
      <select className={s.input} aria-label="Select" defaultValue="a" style={{ width: 160 }}>
        <option value="a">Select</option>
        <option value="b">Another option</option>
      </select>
      <Segmented
        label="View"
        value={view}
        onChange={setView}
        options={[
          { value: "grid", label: "Grid" },
          { value: "table", label: "Table" },
        ]}
      />
      <Switch checked={on} onChange={setOn} label="Notifications" />
    </div>
  );
}
