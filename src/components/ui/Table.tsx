// This file exports a responsive table primitive suite.
import type { HTMLAttributes, TableHTMLAttributes } from "react";

// This wrapper adds horizontal overflow support for data tables.
export function Table({ className = "", ...props }: TableHTMLAttributes<HTMLTableElement>) {
  return (
    <div className="w-full overflow-x-auto">
      <table className={`w-full border-collapse text-left text-sm ${className}`} {...props} />
    </div>
  );
}

// This component renders the table header section.
export function TableHeader({ className = "", ...props }: HTMLAttributes<HTMLTableSectionElement>) {
  return <thead className={`border-b border-border bg-background ${className}`} {...props} />;
}

// This component renders the table body section.
export function TableBody({ className = "", ...props }: HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className={`divide-y divide-border ${className}`} {...props} />;
}

// This component renders a table row.
export function TableRow({ className = "", ...props }: HTMLAttributes<HTMLTableRowElement>) {
  return <tr className={`text-muted ${className}`} {...props} />;
}

// This component renders a header table cell.
export function TableHead({ className = "", ...props }: HTMLAttributes<HTMLTableCellElement>) {
  return <th className={`px-4 py-3 text-xs font-bold uppercase tracking-wider text-muted ${className}`} {...props} />;
}

// This component renders a body table cell.
export function TableCell({ className = "", ...props }: HTMLAttributes<HTMLTableCellElement>) {
  return <td className={`px-4 py-4 text-sm ${className}`} {...props} />;
}
