"use client";

import AntTabs from "antd/es/tabs";
import type { ReactNode } from "react";
export function Tabs<Value extends string>({
  items,
  value,
  onChange,
  label,
  afterTabBar,
  placement = "top",
}: {
  items: readonly { value: Value; label: ReactNode; content: ReactNode }[];
  value: Value;
  onChange: (value: Value) => void;
  label: string;
  afterTabBar?: ReactNode;
  placement?: "top" | "start";
}) {
  return (
    <>
      <AntTabs
        aria-label={label}
        activeKey={value}
        tabPlacement={placement}
        renderTabBar={(props, DefaultTabBar) => (
          <>
            <DefaultTabBar {...props} />
            {afterTabBar}
          </>
        )}
        size="small"
        tabBarGutter={16}
        classNames={{
          header: placement === "start" ? "w-27! shrink-0 sm:w-40! lg:w-48!" : "mb-2!",
          body: "min-w-0",
          item:
            placement === "start"
              ? "m-0! px-2! py-1! text-xs sm:px-3! sm:text-sm [&_[role=tab]]:min-w-0 [&_[role=tab]]:whitespace-normal [&_[role=tab]]:text-left"
              : "min-h-8 pointer-coarse:min-h-11 [&_[role=tab]]:inline-flex [&_[role=tab]]:min-h-8 [&_[role=tab]]:items-center pointer-coarse:[&_[role=tab]]:min-h-11",
        }}
        onChange={(key) => {
          const item = items.find((item) => item.value === key);
          if (item) onChange(item.value);
        }}
        items={items.map((item) => ({
          key: item.value,
          label: item.label,
          children: item.content,
        }))}
      />
    </>
  );
}
