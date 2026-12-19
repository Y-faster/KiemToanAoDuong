"use client";

import { Tabs as BaseTabs } from "@base-ui/react/tabs";
import type { ComponentProps } from "react";
import { cn } from "../cn.js";

export function TabsRoot({ className, ...rest }: ComponentProps<typeof BaseTabs.Root>) {
  return <BaseTabs.Root className={cn("grid gap-3", typeof className === "string" ? className : undefined)} {...rest} />;
}

export function TabsList({ className, ...rest }: ComponentProps<typeof BaseTabs.List>) {
  return (
    <BaseTabs.List
      className={cn("flex flex-wrap gap-1 border-b border-line pb-1", typeof className === "string" ? className : undefined)}
      {...rest}
    />
  );
}

export function TabsTab({ className, ...rest }: ComponentProps<typeof BaseTabs.Tab>) {
  return (
    <BaseTabs.Tab
      className={cn(
        "h-row-compact rounded-control px-3 text-dense font-medium text-ink-2 hover:text-ink",
        "data-[active]:glass-2 data-[active]:text-ink",
        typeof className === "string" ? className : undefined
      )}
      {...rest}
    />
  );
}

export function TabsPanel(props: ComponentProps<typeof BaseTabs.Panel>) {
  return <BaseTabs.Panel {...props} />;
}
