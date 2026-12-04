import { cookies } from "next/headers";
import {
  parseTableSettingsCookie,
  TABLE_SETTINGS_COOKIE,
  type TableId,
  type TableSettings,
} from "@/utils/table-settings";

/** Saved column settings for a table, read on the server to avoid layout shift. */
export async function getInitialTableSettings(
  tableId: TableId,
): Promise<Partial<TableSettings> | undefined> {
  const store = await cookies();
  return parseTableSettingsCookie(store.get(TABLE_SETTINGS_COOKIE)?.value)[
    tableId
  ];
}
