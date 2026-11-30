import type { ReactNode } from "react";

type IndexDisclosureProps = {
  label: string;
  row: ReactNode;
  children: ReactNode;
  rowClassName?: string;
};

/** One expandable row of an index list: a native <details> that opens in place. */
export function IndexDisclosure({ label, row, children, rowClassName }: IndexDisclosureProps) {
  return (
    <li className="index-entry">
      <details className="index-disclosure">
        <summary className={rowClassName ? `index-row ${rowClassName}` : "index-row"} aria-label={label}>
          <span className="index-toggle" aria-hidden="true">
            <svg
              width="14"
              height="14"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.25"
              strokeLinecap="round"
            >
              <path d="M3.5 8h9" />
              <path className="index-toggle-vertical" d="M8 3.5v9" />
            </svg>
          </span>
          {row}
        </summary>
        <div className="index-details">{children}</div>
      </details>
    </li>
  );
}
