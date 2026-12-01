"use client";

import Skeleton from "antd/es/skeleton";

export function SkeletonBone({
  width = "100%",
  height = 12,
}: {
  width?: string | number;
  height?: number;
}) {
  return (
    <Skeleton.Node
      classNames={{ root: "block! max-w-full", content: "block! max-w-full rounded-md!" }}
      styles={{ root: { width }, content: { width: "100%", height, minWidth: 0 } }}
    />
  );
}
