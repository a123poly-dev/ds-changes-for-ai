// Mirrors the widget's state into the file, so agents and Dev Mode see it (contract in AGENT.md):
// page shared plugin data, a file-level index of pages with marks, and one annotation per marked layer.
import {
  FILE_INDEX_KEY,
  PAGE_CHANGES_KEY,
  PLUGIN_NAMESPACE,
  annotationLabel,
  parseFileIndex,
  updateFileIndex,
} from '../shared/changes';
import type { ChangeMark, PageChanges } from '../shared/changes';
import { replaceOwnAnnotation } from '../shared/annotations';

const ANNOTATION_CATEGORY_LABEL = 'DS change';

export async function pageOfNode(nodeId: string): Promise<PageNode | null> {
  let node: BaseNode | null = await figma.getNodeByIdAsync(nodeId);
  while (node && node.type !== 'PAGE') node = node.parent;
  return node;
}

async function annotationCategoryId(): Promise<string> {
  const categories = await figma.annotations.getAnnotationCategoriesAsync();
  const existing = categories.find((category) => category.label === ANNOTATION_CATEGORY_LABEL);
  if (existing) return existing.id;
  const created = await figma.annotations.addAnnotationCategoryAsync({
    label: ANNOTATION_CATEGORY_LABEL,
    color: 'violet',
  });
  return created.id;
}

// Figma refuses annotations that carry both label and labelMarkdown, so keep only one.
function writableAnnotation(annotation: Annotation): Annotation {
  const { label, labelMarkdown, ...rest } = annotation;
  return labelMarkdown ? { ...rest, labelMarkdown } : { ...rest, label };
}

async function syncAnnotations(previous: PageChanges, next: PageChanges) {
  const nextByNodeId = new Map<string, ChangeMark>();
  next.changes.forEach((mark) => {
    if (mark.nodeId) nextByNodeId.set(mark.nodeId, mark);
  });
  const touchedNodeIds = new Set<string>(nextByNodeId.keys());
  previous.changes.forEach((mark) => {
    if (mark.nodeId) touchedNodeIds.add(mark.nodeId);
  });
  if (touchedNodeIds.size === 0) return;

  const categoryId = await annotationCategoryId();
  for (const nodeId of touchedNodeIds) {
    const node = await figma.getNodeByIdAsync(nodeId);
    if (!node || !('annotations' in node)) continue;
    const mark = nextByNodeId.get(nodeId);
    const own: Annotation | null = mark ? { labelMarkdown: annotationLabel(mark), categoryId } : null;
    node.annotations = replaceOwnAnnotation(node.annotations, categoryId, own).map(writableAnnotation);
  }
}

export async function mirrorToFile(page: PageNode, previous: PageChanges, next: PageChanges) {
  page.setSharedPluginData(PLUGIN_NAMESPACE, PAGE_CHANGES_KEY, JSON.stringify(next));
  const index = parseFileIndex(figma.root.getSharedPluginData(PLUGIN_NAMESPACE, FILE_INDEX_KEY));
  figma.root.setSharedPluginData(
    PLUGIN_NAMESPACE,
    FILE_INDEX_KEY,
    JSON.stringify({ pages: updateFileIndex(index, next) }),
  );
  try {
    await syncAnnotations(previous, next);
  } catch (error) {
    figma.notify(`Saved. Could not update annotations: ${String(error)}`, { error: true });
  }
}
