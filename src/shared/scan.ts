import type { ListedItem } from './changes';

// Minimal node shape so the scan is testable without Figma.
export interface ScannableNode {
  id: string;
  name: string;
  type: string;
  children?: readonly ScannableNode[];
}

const COMPONENT_TYPES = new Set(['COMPONENT', 'COMPONENT_SET']);
const OTHER_TYPES = new Set(['FRAME', 'GROUP', 'INSTANCE']);

// Lists the top level of a page: components and component sets go to "Components",
// other frames (specs, playgrounds) go to "Other". Sections are opened, not listed.
export function scanTopLevel(children: readonly ScannableNode[]): ListedItem[] {
  const items: ListedItem[] = [];
  for (const node of children) {
    if (node.type === 'SECTION') {
      items.push(...scanTopLevel(node.children ?? []));
    } else if (COMPONENT_TYPES.has(node.type)) {
      items.push({ key: node.id, nodeId: node.id, name: node.name, kind: 'component' });
    } else if (OTHER_TYPES.has(node.type)) {
      items.push({ key: node.id, nodeId: node.id, name: node.name, kind: 'other' });
    }
  }
  return items;
}
