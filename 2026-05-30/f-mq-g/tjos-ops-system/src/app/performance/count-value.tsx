"use client";

import { useEffect, useState } from "react";

type CountValueProps = {
  value: number;
  type: "money" | "count" | "rate";
  className?: string;
  duration?: number;
};

export function CountValue({
  value,
  type,
  className,
  duration = 850,
}: CountValueProps) {
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    let frame = 0;
    const start = performance.now();

    const tick = (now: number) => {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setCurrent(value * eased);

      if (progress < 1) {
        frame = requestAnimationFrame(tick);
      }
    };

    setCurrent(0);
    frame = requestAnimationFrame(tick);

    return () => cancelAnimationFrame(frame);
  }, [duration, value]);

  return <span className={className}>{formatValue(current, type)}</span>;
}

function formatValue(value: number, type: CountValueProps["type"]) {
  if (type === "money") {
    return `¥${Math.round(value).toLocaleString("ja-JP")}`;
  }

  if (type === "rate") {
    return `${Math.round(value * 1000) / 10}%`;
  }

  return Math.round(value).toLocaleString("ja-JP");
}
