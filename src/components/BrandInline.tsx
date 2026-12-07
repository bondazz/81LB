"use client";

import React from "react";

/**
 * Premium pill-framed 81LB CSS wordmark that scales automatically with surrounding typography.
 */
export function Logo81LBInline({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  return (
    <span className={`sk-inline-81lb sk-inline-81lb-${size}`} aria-label="81LB">
      <span className="sk-logo-81lb sk-inline-81lb-mark" aria-hidden="true" />
    </span>
  );
}

/**
 * Inline Bitcoin wordmark using the exact .bitcoin-logo CSS mask.
 * Automatically inherits the exact font-size and color of its surrounding element.
 */
export function BitcoinWordmarkInline(_props: { size?: "sm" | "md" | "lg" }) {
  return <span className="bitcoin-logo" role="img" aria-label="Bitcoin" />;
}
