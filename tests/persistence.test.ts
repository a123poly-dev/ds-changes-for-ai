import { beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyPageChanges, setChecked } from '../src/shared/changes';
import type { Edit, ListedItem } from '../src/shared/changes';
import { mirrorToFile, pageOfNode } from '../src/widget/persistence';

// Test double for the Figma plugin API (platform boundary).
function fakeNode(id: string, type: string, parent: unknown = null) {
  const data = new Map<string, string>();
  return {
    id,
    type,
    parent,
    annotations: [] as Array<Record<string, unknown>>,
    getSharedPluginData: (namespace: string, key: string) => data.get(`${namespace}/${key}`) ?? '',
    setSharedPluginData: (namespace: string, key: string, value: string) => {
      data.set(`${namespace}/${key}`, value);
    },
  };
}

const edit: Edit = { now: '2026-12-03T17:09:00.000Z', user: 'Polina' };
const sidebar: ListedItem = { key: '293:131', nodeId: '293:131', name: 'Sidebar', kind: 'component' };

let root: ReturnType<typeof fakeNode>;
let page: ReturnType<typeof fakeNode>;
let sidebarNode: ReturnType<typeof fakeNode>;
let widgetNode: ReturnType<typeof fakeNode>;

beforeEach(() => {
  root = fakeNode('0:0', 'DOCUMENT');
  page = fakeNode('292:6', 'PAGE', root);
  sidebarNode = fakeNode('293:131', 'COMPONENT_SET', page);
  widgetNode = fakeNode('9:9', 'WIDGET', page);
  sidebarNode.annotations = [{ label: 'Written by a person', categoryId: 'people' }];
  const nodes = new Map<string, unknown>([page, sidebarNode, widgetNode].map((node) => [node.id, node]));
  vi.stubGlobal('figma', {
    root,
    getNodeByIdAsync: async (id: string) => nodes.get(id) ?? null,
    notify: vi.fn(),
    annotations: {
      getAnnotationCategoriesAsync: async () => [{ id: 'ds', label: 'DS change' }],
      addAnnotationCategoryAsync: vi.fn(),
    },
  });
});

describe('pageOfNode', () => {
  it('pageOfNode_widgetOnPage_returnsThatPage', async () => {
    const result = await pageOfNode('9:9');

    expect(result).toBe(page);
  });

  it('pageOfNode_unknownId_returnsNull', async () => {
    expect(await pageOfNode('1:1')).toBeNull();
  });
});

describe('mirrorToFile', () => {
  it('mirrorToFile_checkedComponent_writesPageDataIndexAndAnnotation', async () => {
    const previous = emptyPageChanges('292:6', 'Navigation');
    const next = setChecked(previous, sidebar, true, edit);

    await mirrorToFile(page as unknown as PageNode, previous, next);

    expect(JSON.parse(page.getSharedPluginData('ds_changes', 'page')).changes).toHaveLength(1);
    expect(JSON.parse(root.getSharedPluginData('ds_changes', 'index')).pages[0].pageId).toBe('292:6');
    expect(sidebarNode.annotations).toEqual([
      { label: 'Written by a person', categoryId: 'people' },
      { labelMarkdown: expect.stringContaining('DS change: Changed'), categoryId: 'ds' },
    ]);
  });

  it('mirrorToFile_uncheckedComponent_removesOnlyOwnAnnotation', async () => {
    const empty = emptyPageChanges('292:6', 'Navigation');
    const checked = setChecked(empty, sidebar, true, edit);
    await mirrorToFile(page as unknown as PageNode, empty, checked);

    await mirrorToFile(page as unknown as PageNode, checked, setChecked(checked, sidebar, false, edit));

    expect(sidebarNode.annotations).toEqual([{ label: 'Written by a person', categoryId: 'people' }]);
    expect(JSON.parse(root.getSharedPluginData('ds_changes', 'index')).pages).toEqual([]);
  });
});
