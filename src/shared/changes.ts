// Data model for DS change marks. Pure functions only: no Figma API here, so it is unit-testable.
// The JSON shape of PageChanges is what an agent reads (see AGENT.md). Keep it backwards compatible.

export const PLUGIN_NAMESPACE = 'ds_changes';
export const PAGE_CHANGES_KEY = 'page';
export const FILE_INDEX_KEY = 'index';
export const SCHEMA_VERSION = 1;

export type ChangeStatus = 'new' | 'changed';
export type ItemKind = 'component' | 'other';

export interface ListedItem {
  key: string; // node id, or "text:<id>" for a typed item with no layer
  nodeId: string | null;
  name: string;
  kind: ItemKind;
}

export interface ChangeMark extends ListedItem {
  status: ChangeStatus;
  markedAt: string;
  markedBy: string;
}

export interface PageChanges {
  schemaVersion: number;
  pageId: string;
  pageName: string;
  updatedAt: string | null;
  updatedBy: string | null;
  note: string;
  changes: ChangeMark[];
  addedItems: ListedItem[];
}

export interface Row extends ListedItem {
  checked: boolean;
  status: ChangeStatus;
}

export interface ListSections {
  components: Row[];
  other: Row[];
}

export interface FileIndexEntry {
  pageId: string;
  pageName: string;
  updatedAt: string | null;
  changeCount: number;
  hasNote: boolean;
}

export interface Edit {
  now: string;
  user: string;
}

export function emptyPageChanges(pageId: string, pageName: string): PageChanges {
  return {
    schemaVersion: SCHEMA_VERSION,
    pageId,
    pageName,
    updatedAt: null,
    updatedBy: null,
    note: '',
    changes: [],
    addedItems: [],
  };
}

export function parsePageChanges(raw: string, pageId: string, pageName: string): PageChanges {
  const empty = emptyPageChanges(pageId, pageName);
  if (!raw) return empty;
  try {
    const parsed = JSON.parse(raw) as Partial<PageChanges>;
    return {
      ...empty,
      updatedAt: parsed.updatedAt ?? null,
      updatedBy: parsed.updatedBy ?? null,
      note: typeof parsed.note === 'string' ? parsed.note : '',
      changes: Array.isArray(parsed.changes) ? parsed.changes : [],
      addedItems: Array.isArray(parsed.addedItems) ? parsed.addedItems : [],
    };
  } catch {
    return empty;
  }
}

export function buildListSections(scanned: ListedItem[], pageChanges: PageChanges): ListSections {
  const marksByKey = new Map(pageChanges.changes.map((mark) => [mark.key, mark]));
  const seenKeys = new Set<string>();
  const sections: ListSections = { components: [], other: [] };

  const addRow = (item: ListedItem) => {
    if (seenKeys.has(item.key)) return;
    seenKeys.add(item.key);
    const mark = marksByKey.get(item.key);
    const row: Row = {
      ...item,
      checked: mark !== undefined,
      status: mark ? mark.status : 'changed',
    };
    sections[item.kind === 'component' ? 'components' : 'other'].push(row);
  };

  scanned.forEach(addRow);
  pageChanges.addedItems.forEach(addRow);
  // Marks whose layer was deleted or renamed off the page stay visible, so nothing is lost.
  pageChanges.changes.forEach(addRow);
  return sections;
}

function touch(pageChanges: PageChanges, edit: Edit): PageChanges {
  return { ...pageChanges, updatedAt: edit.now, updatedBy: edit.user };
}

export function setChecked(
  pageChanges: PageChanges,
  item: ListedItem,
  checked: boolean,
  edit: Edit,
): PageChanges {
  const otherMarks = pageChanges.changes.filter((mark) => mark.key !== item.key);
  if (!checked) return touch({ ...pageChanges, changes: otherMarks }, edit);
  const existing = pageChanges.changes.find((mark) => mark.key === item.key);
  if (existing) return pageChanges;
  const mark: ChangeMark = {
    key: item.key,
    nodeId: item.nodeId,
    name: item.name,
    kind: item.kind,
    status: 'changed',
    markedAt: edit.now,
    markedBy: edit.user,
  };
  return touch({ ...pageChanges, changes: [...otherMarks, mark] }, edit);
}

export function setStatus(
  pageChanges: PageChanges,
  key: string,
  status: ChangeStatus,
  edit: Edit,
): PageChanges {
  if (!pageChanges.changes.some((mark) => mark.key === key)) return pageChanges;
  const changes = pageChanges.changes.map((mark) =>
    mark.key === key ? { ...mark, status, markedAt: edit.now, markedBy: edit.user } : mark,
  );
  return touch({ ...pageChanges, changes }, edit);
}

export function addItem(pageChanges: PageChanges, item: ListedItem, edit: Edit): PageChanges {
  const isKnown = pageChanges.addedItems.some((added) => added.key === item.key);
  const withItem = isKnown
    ? pageChanges
    : { ...pageChanges, addedItems: [...pageChanges.addedItems, item] };
  return setChecked(withItem, item, true, edit);
}

export function setNote(pageChanges: PageChanges, note: string, edit: Edit): PageChanges {
  if (pageChanges.note === note) return pageChanges;
  return touch({ ...pageChanges, note }, edit);
}

export function clearChecks(pageChanges: PageChanges, edit: Edit): PageChanges {
  return touch({ ...pageChanges, changes: [] }, edit);
}

export function annotationLabel(mark: ChangeMark): string {
  const statusLabel = mark.status === 'new' ? 'New' : 'Changed';
  return `**DS change: ${statusLabel}** · ${mark.markedBy} · ${formatDate(mark.markedAt)}`;
}

export function updateFileIndex(
  entries: FileIndexEntry[],
  pageChanges: PageChanges,
): FileIndexEntry[] {
  const others = entries.filter((entry) => entry.pageId !== pageChanges.pageId);
  const hasContent = pageChanges.changes.length > 0 || pageChanges.note.trim() !== '';
  if (!hasContent) return others;
  return [
    ...others,
    {
      pageId: pageChanges.pageId,
      pageName: pageChanges.pageName,
      updatedAt: pageChanges.updatedAt,
      changeCount: pageChanges.changes.length,
      hasNote: pageChanges.note.trim() !== '',
    },
  ];
}

export function parseFileIndex(raw: string): FileIndexEntry[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as { pages?: FileIndexEntry[] };
    return Array.isArray(parsed.pages) ? parsed.pages : [];
  } catch {
    return [];
  }
}

export interface Activity {
  at: string | null;
  by: string | null;
}

// The header shows whichever happened last: an edit to the marks or a page rescan.
export function latestActivity(pageChanges: PageChanges, rescan: Activity): Activity {
  const edit: Activity = { at: pageChanges.updatedAt, by: pageChanges.updatedBy };
  if (!edit.at) return rescan;
  if (!rescan.at) return edit;
  return rescan.at > edit.at ? rescan : edit;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()} ${hours}:${minutes}`;
}
