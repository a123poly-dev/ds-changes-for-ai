import { describe, expect, it } from 'vitest';
import {
  addItem,
  annotationLabel,
  buildListSections,
  clearChecks,
  emptyPageChanges,
  formatDate,
  latestActivity,
  parseFileIndex,
  parsePageChanges,
  setChecked,
  setNote,
  setStatus,
  updateFileIndex,
} from '../src/shared/changes';
import type { Edit, ListedItem } from '../src/shared/changes';

const edit: Edit = { now: '2026-12-03T17:09:00.000Z', user: 'Polina' };
const laterEdit: Edit = { now: '2026-12-04T09:00:00.000Z', user: 'Polina' };
const sidebar: ListedItem = { key: '293:131', nodeId: '293:131', name: 'Sidebar', kind: 'component' };
const logo: ListedItem = { key: '292:7', nodeId: '292:7', name: 'Logo', kind: 'component' };
const spec: ListedItem = { key: '382:368', nodeId: '382:368', name: 'Spec / Navigation', kind: 'other' };

describe('parsePageChanges', () => {
  it('parsePageChanges_emptyString_returnsEmptyChanges', () => {
    const result = parsePageChanges('', '1:1', 'Navigation');

    expect(result).toEqual(emptyPageChanges('1:1', 'Navigation'));
  });

  it('parsePageChanges_invalidJson_returnsEmptyChanges', () => {
    const result = parsePageChanges('{oops', '1:1', 'Navigation');

    expect(result.changes).toEqual([]);
  });

  it('parsePageChanges_savedData_usesCurrentPageName', () => {
    const saved = setChecked(emptyPageChanges('1:1', 'Old name'), sidebar, true, edit);

    const result = parsePageChanges(JSON.stringify(saved), '1:1', 'New name');

    expect(result.pageName).toBe('New name');
    expect(result.changes).toHaveLength(1);
  });
});

describe('setChecked', () => {
  it('setChecked_checkItem_addsChangedMarkWithAuthorAndTime', () => {
    const result = setChecked(emptyPageChanges('1:1', 'Nav'), sidebar, true, edit);

    expect(result.changes).toEqual([
      { ...sidebar, status: 'changed', markedAt: edit.now, markedBy: 'Polina' },
    ]);
    expect(result.updatedAt).toBe(edit.now);
  });

  it('setChecked_uncheckItem_removesMark', () => {
    const checked = setChecked(emptyPageChanges('1:1', 'Nav'), sidebar, true, edit);

    const result = setChecked(checked, sidebar, false, laterEdit);

    expect(result.changes).toEqual([]);
    expect(result.updatedAt).toBe(laterEdit.now);
  });

  it('setChecked_alreadyChecked_keepsExistingStatus', () => {
    const checked = setChecked(emptyPageChanges('1:1', 'Nav'), sidebar, true, edit);
    const newStatus = setStatus(checked, sidebar.key, 'new', edit);

    const result = setChecked(newStatus, sidebar, true, laterEdit);

    expect(result.changes[0].status).toBe('new');
  });
});

describe('setStatus', () => {
  it('setStatus_checkedItem_updatesStatus', () => {
    const checked = setChecked(emptyPageChanges('1:1', 'Nav'), sidebar, true, edit);

    const result = setStatus(checked, sidebar.key, 'new', laterEdit);

    expect(result.changes[0].status).toBe('new');
    expect(result.changes[0].markedAt).toBe(laterEdit.now);
  });

  it('setStatus_uncheckedItem_returnsSameObject', () => {
    const pageChanges = emptyPageChanges('1:1', 'Nav');

    const result = setStatus(pageChanges, sidebar.key, 'new', edit);

    expect(result).toBe(pageChanges);
  });
});

describe('addItem', () => {
  it('addItem_typedItem_addsToListAndChecksIt', () => {
    const typed: ListedItem = { key: 'text:1', nodeId: null, name: 'Tokens: radius', kind: 'other' };

    const result = addItem(emptyPageChanges('1:1', 'Nav'), typed, edit);

    expect(result.addedItems).toEqual([typed]);
    expect(result.changes.map((mark) => mark.key)).toEqual(['text:1']);
  });

  it('addItem_sameItemTwice_addsItOnce', () => {
    const once = addItem(emptyPageChanges('1:1', 'Nav'), spec, edit);

    const result = addItem(once, spec, edit);

    expect(result.addedItems).toHaveLength(1);
    expect(result.changes).toHaveLength(1);
  });
});

describe('setNote and clearChecks', () => {
  it('setNote_sameText_returnsSameObject', () => {
    const pageChanges = emptyPageChanges('1:1', 'Nav');

    expect(setNote(pageChanges, '', edit)).toBe(pageChanges);
  });

  it('setNote_newText_storesNoteAndTime', () => {
    const result = setNote(emptyPageChanges('1:1', 'Nav'), 'Radius 8 → 12', edit);

    expect(result.note).toBe('Radius 8 → 12');
    expect(result.updatedAt).toBe(edit.now);
  });

  it('clearChecks_withMarksAndNote_removesMarksKeepsNote', () => {
    const withNote = setNote(emptyPageChanges('1:1', 'Nav'), 'keep me', edit);
    const checked = setChecked(withNote, sidebar, true, edit);

    const result = clearChecks(checked, laterEdit);

    expect(result.changes).toEqual([]);
    expect(result.note).toBe('keep me');
  });
});

describe('buildListSections', () => {
  it('buildListSections_scannedItems_splitsByKindAndMarksChecked', () => {
    const checked = setChecked(emptyPageChanges('1:1', 'Nav'), logo, true, edit);

    const result = buildListSections([sidebar, logo, spec], checked);

    expect(result.components.map((row) => [row.name, row.checked])).toEqual([
      ['Sidebar', false],
      ['Logo', true],
    ]);
    expect(result.other.map((row) => row.name)).toEqual(['Spec / Navigation']);
  });

  it('buildListSections_markForDeletedLayer_stillShowsRow', () => {
    const checked = setChecked(emptyPageChanges('1:1', 'Nav'), logo, true, edit);

    const result = buildListSections([sidebar], checked);

    expect(result.components.map((row) => row.name)).toEqual(['Sidebar', 'Logo']);
  });

  it('buildListSections_addedItemAlsoScanned_showsItOnce', () => {
    const added = addItem(emptyPageChanges('1:1', 'Nav'), spec, edit);

    const result = buildListSections([spec], added);

    expect(result.other).toHaveLength(1);
    expect(result.other[0].checked).toBe(true);
  });
});

describe('updateFileIndex', () => {
  it('updateFileIndex_pageWithMarks_addsEntry', () => {
    const checked = setChecked(emptyPageChanges('1:1', 'Nav'), sidebar, true, edit);

    const result = updateFileIndex([], checked);

    expect(result).toEqual([
      { pageId: '1:1', pageName: 'Nav', updatedAt: edit.now, changeCount: 1, hasNote: false },
    ]);
  });

  it('updateFileIndex_pageCleared_removesEntry', () => {
    const checked = setChecked(emptyPageChanges('1:1', 'Nav'), sidebar, true, edit);
    const index = updateFileIndex([], checked);

    const result = updateFileIndex(index, clearChecks(checked, laterEdit));

    expect(result).toEqual([]);
  });

  it('parseFileIndex_savedIndex_returnsPages', () => {
    const checked = setChecked(emptyPageChanges('1:1', 'Nav'), sidebar, true, edit);
    const raw = JSON.stringify({ pages: updateFileIndex([], checked) });

    expect(parseFileIndex(raw)).toHaveLength(1);
    expect(parseFileIndex('not json')).toEqual([]);
  });
});

describe('latestActivity', () => {
  const rescan = { at: '2026-12-04T10:00:00.000Z', by: 'Polina' };

  it('latestActivity_noEdits_returnsRescan', () => {
    expect(latestActivity(emptyPageChanges('1:1', 'Nav'), rescan)).toEqual(rescan);
  });

  it('latestActivity_rescanAfterEdit_returnsRescan', () => {
    const edited = setChecked(emptyPageChanges('1:1', 'Nav'), sidebar, true, edit);

    expect(latestActivity(edited, rescan)).toEqual(rescan);
  });

  it('latestActivity_editAfterRescan_returnsEdit', () => {
    const edited = setChecked(emptyPageChanges('1:1', 'Nav'), sidebar, true, {
      now: '2026-12-05T08:00:00.000Z',
      user: 'Alex',
    });

    expect(latestActivity(edited, rescan)).toEqual({ at: '2026-12-05T08:00:00.000Z', by: 'Alex' });
  });

  it('latestActivity_noRescan_returnsEdit', () => {
    const edited = setChecked(emptyPageChanges('1:1', 'Nav'), sidebar, true, edit);

    expect(latestActivity(edited, { at: null, by: null })).toEqual({ at: edit.now, by: 'Polina' });
  });
});

describe('labels', () => {
  it('annotationLabel_newMark_includesStatusAuthorAndDate', () => {
    const checked = setChecked(emptyPageChanges('1:1', 'Nav'), sidebar, true, edit);
    const mark = setStatus(checked, sidebar.key, 'new', edit).changes[0];

    expect(annotationLabel(mark)).toBe(`**DS change: New** · Polina · ${formatDate(edit.now)}`);
  });

  it('formatDate_invalidDate_returnsEmptyString', () => {
    expect(formatDate('nope')).toBe('');
  });

  it('formatDate_validDate_usesDayMonthYearTime', () => {
    expect(formatDate(new Date(2026, 11, 3, 17, 9).toISOString())).toBe('3 Dec 2026 17:09');
  });
});
