"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { Tabs } from "@/shared/ui/tabs";

const selectTab = createContext<(id: string) => void>(() => undefined);

export function WikiTabs({
  items,
  label,
}: {
  items: readonly { value: string; label: ReactNode; content: ReactNode }[];
  label: string;
}) {
  const [active, setActive] = useState("wiki-overview");
  return (
    <selectTab.Provider value={setActive}>
      <div className="mt-4 min-w-0 max-w-full overflow-hidden">
        <Tabs items={items} value={active} onChange={setActive} label={label} placement="start" />
      </div>
    </selectTab.Provider>
  );
}

export function WikiTabLink({
  target,
  children,
  className,
}: {
  target: string;
  children: ReactNode;
  className: string;
}) {
  const select = useContext(selectTab);
  return (
    <Button className={className} variant="secondary" onClick={() => select(target)}>
      {children}
    </Button>
  );
}
