"use client";

import AntTabs from "antd/es/tabs";
import type { ReactNode } from "react";
export function Tabs<Value extends string>({
  items,
  value,
  onChange,
  label,
}: {
  items: readonly { value: Value; label: ReactNode; content: ReactNode }[];
  value: Value;
  onChange: (value: Value) => void;
  label: string;
}) {
  return (
    <>
      <AntTabs
        aria-label={label}
        activeKey={value}
        size="small"
        tabBarGutter={16}
        classNames={{
          header: "mb-2!",
          item: "min-h-8 pointer-coarse:min-h-11 [&_[role=tab]]:inline-flex [&_[role=tab]]:min-h-8 [&_[role=tab]]:items-center pointer-coarse:[&_[role=tab]]:min-h-11",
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
