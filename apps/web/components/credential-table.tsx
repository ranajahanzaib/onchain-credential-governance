"use client";
import {
  createSortedRowModel,
  rowSortingFeature,
  sortFns,
  tableFeatures,
  useTable,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import { ArrowRight } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { date, short } from "../lib/chain";
const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns,
});
type RecordRow = {
  uid: string;
  recipient: string;
  expirationTime: bigint;
  status: number;
  attester: string;
  time: bigint;
};
export function CredentialTable<T extends RecordRow>({
  items,
  name,
  onOpen,
  renderBadge,
  renderCopy,
  visible,
  scanLink,
  offset,
  limit,
}: {
  items: T[];
  name: (r: T) => string;
  onOpen: (uid: string) => void;
  renderBadge: (status: number) => ReactNode;
  renderCopy: (value: string) => ReactNode;
  visible?: string[];
  scanLink?: (uid: string) => string | undefined;
  offset?: number;
  limit?: number;
}) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const columns = useMemo<ColumnDef<typeof features, T>[]>(
    () => [
      { id: "credential", accessorFn: name, header: "Credential" },
      { id: "status", accessorFn: (r) => r.status, header: "Status" },
      { id: "recipient", accessorFn: (r) => r.recipient, header: "Recipient" },
      {
        id: "expires",
        accessorFn: (r) => r.expirationTime,
        header: "Expires",
        sortFn: (a, b) =>
          a.original.expirationTime < b.original.expirationTime
            ? -1
            : a.original.expirationTime > b.original.expirationTime
              ? 1
              : 0,
      },
      ...(visible?.includes("issuer")
        ? [{ id: "issuer", accessorFn: (r: T) => r.attester, header: "Issuer" }]
        : []),
      ...(visible?.includes("issued")
        ? [
            {
              id: "issued",
              accessorFn: (r: T) => r.time,
              header: "Issued at",
              sortFn: (a: { original: T }, b: { original: T }) =>
                a.original.time < b.original.time
                  ? -1
                  : a.original.time > b.original.time
                    ? 1
                    : 0,
            },
          ]
        : []),
      ...(visible?.includes("uid")
        ? [
            {
              id: "uid",
              accessorFn: (r: T) => r.uid,
              header: "Attestation UID",
            },
          ]
        : []),
    ],
    [name, visible],
  );
  const table = useTable({
    features,
    data: items,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
  });
  return (
    <div className="tablewrap">
      <table>
        <thead>
          <tr>
            {table.getHeaderGroups()[0].headers.map((h) => (
              <th
                key={h.id}
                aria-sort={
                  h.column.getIsSorted() === "asc"
                    ? "ascending"
                    : h.column.getIsSorted() === "desc"
                      ? "descending"
                      : "none"
                }
              >
                <button
                  className="link"
                  onClick={h.column.getToggleSortingHandler()}
                >
                  {String(h.column.columnDef.header)}
                </button>
              </th>
            ))}
            <th />
          </tr>
        </thead>
        <tbody>
          {table
            .getRowModel()
            .rows.slice(
              offset ?? 0,
              limit === undefined ? undefined : (offset ?? 0) + limit,
            )
            .map(({ original: r }) => (
              <tr key={r.uid}>
                <td>
                  <button className="link" onClick={() => onOpen(r.uid)}>
                    {name(r)}
                  </button>
                  <small className="mono">{short(r.uid)}</small>
                </td>
                <td>{renderBadge(r.status)}</td>
                <td className="mono">
                  {short(r.recipient)} {renderCopy(r.recipient)}
                </td>
                <td>{date(r.expirationTime)}</td>
                {visible?.includes("issuer") && (
                  <td className="mono">
                    {short(r.attester)} {renderCopy(r.attester)}
                  </td>
                )}
                {visible?.includes("issued") && <td>{date(r.time)}</td>}
                {visible?.includes("uid") && (
                  <td className="mono">
                    {short(r.uid)} {renderCopy(r.uid)}
                  </td>
                )}
                <td>
                  {scanLink?.(r.uid) && (
                    <a
                      href={scanLink(r.uid)}
                      target="_blank"
                      rel="noreferrer"
                      aria-label="Open on EAS Scan"
                    >
                      EAS ↗
                    </a>
                  )}
                  <button
                    className="icon"
                    aria-label="View credential"
                    onClick={() => onOpen(r.uid)}
                  >
                    <ArrowRight size={16} />
                  </button>
                </td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}
